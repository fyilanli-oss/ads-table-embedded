import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {handleMetaDeauthorize, resolveMetaDeauthorization} from "../../app/lib/oauth/meta-deauthorize.server.js";

// Synthetic local Settings driver. The observer counts candidates independently of the runtime role.
export async function checkMetaDeauthorization({database, read, config, userId, expected, snapshot}) {
  const [scope] = await read("select current_database() as db,host(inet_server_addr()) as host");
  assert.match(scope.db, /^f_[0-9a-f]{12}$/);
  assert.equal(scope.host,"127.0.0.1");
  const digest = createHmac("sha256",config.META_APP_SECRET)
    .update(JSON.stringify(["adstable/meta/oauth-subject/v1",config.META_APP_ID,userId])).digest();
  const [info] = await read(`select count(*)::int as matches,
    has_table_privilege('adstable_runtime','integrations.current_meta_oauth_subjects','SELECT') as direct,
    has_function_privilege('adstable_runtime','integrations.resolve_meta_deauthorization(bytea)','EXECUTE') as allowed,
    has_function_privilege('anon','integrations.resolve_meta_deauthorization(bytea)','EXECUTE') as anonymous
    from integrations.current_meta_oauth_subjects where meta_subject_digest=$1`,[digest]);
  assert.deepEqual(info,{matches:expected,direct:false,allowed:true,anonymous:false});
  const request = () => {
    const encoded = Buffer.from(JSON.stringify({algorithm:"HMAC-SHA256",user_id:userId})).toString("base64url");
    const signature = createHmac("sha256",config.META_APP_SECRET).update(encoded).digest("base64url");
    return new Request("https://embedded.adstable.app/webhooks/meta/deauthorize",{
      method:"POST",body:new URLSearchParams({signed_request:signature+"."+encoded}),
    });
  };
  const before = await snapshot();
  const result = await resolveMetaDeauthorization(request(),config,database);
  if (expected === 1) {
    const [current] = await read(`select workspace_id, installation_id, install_generation,
      connection_id, connection_version, credential_id from integrations.current_meta_oauth_subjects
      where meta_subject_digest=$1`,[digest]);
    assert.deepEqual(result,{status:"matched",connection:current});
  } else {
    assert.deepEqual(result,{status:"unresolved"});
  }
  const response = await handleMetaDeauthorize(request(),config,database);
  assert.equal(response.status,503);
  assert.equal(await response.text(),"");
  assert.deepEqual(await snapshot(),before);
  return result.status;
}

export async function checkMetaRemoval({database, read, config, userId, snapshot, countCalls, readMeta}) {
  const [scope] = await read("select current_database() as db,host(inet_server_addr()) as host");
  assert.match(scope.db,/^f_[0-9a-f]{12}$/);
  assert.equal(scope.host,"127.0.0.1");
  const before = await snapshot();
  const calls = countCalls();
  const req = await removalRequest(read,config,userId);
  const result = await handleMetaDeauthorize(req,config,database);
  assert.equal(result.status,200);
  assert.equal(await result.text(),"");
  assert.deepEqual(countCalls(),calls);
  await assert.rejects(readMeta,/CONNECTED_META_CONNECTION_REQUIRED/);
  assert.deepEqual(countCalls(),calls);
  const [summary] = await read(`select
    (select count(*)::int from integrations.provider_connections where provider='meta' and lifecycle_status='disconnected' and credential_id is null) as closed,
    (select count(*)::int from integrations.provider_credential_envelopes where provider='meta') as credentials,
    (select count(*)::int from integrations.provider_accounts where provider='meta' and active) as selected,
    (select count(*)::int from integrations.current_meta_oauth_subjects) as bindings,
    (select count(*)::int from integrations.provider_connection_lifecycle_events where provider='meta' and erasure_verified_at is not null) as erased,
    (select count(*)::int from integrations.provider_connections where provider in ('google_ads','klaviyo') and lifecycle_status='connected') as others`);
  assert.deepEqual(summary,{closed:1,credentials:0,selected:0,bindings:0,erased:1,others:2});
  const after = await snapshot();
  for (const [table,row] of Object.entries(before)) {
    if (table.startsWith("analytics.") || table.startsWith("evidence.")) assert.equal(after[table].n,0);
    if (table.includes("google_") || table.includes("klaviyo_") || table.startsWith("shopify.")) assert.deepEqual(after[table],row);
  }
  return summary;
}

async function removalRequest(read,config,userId) {
  const [state] = await read("select lifecycle_changed_at as changed from integrations.provider_connections where provider='meta' and lifecycle_status='connected'");
  assert(state);
  while (Math.floor(Date.now()/1000)*1000 <= state.changed.getTime()) await new Promise(resolve=>setTimeout(resolve,100));
  const encoded = Buffer.from(JSON.stringify({
    algorithm:"HMAC-SHA256",user_id:userId,issued_at:Math.floor(Date.now()/1000),
  })).toString("base64url");
  const signature = createHmac("sha256",config.META_APP_SECRET).update(encoded).digest("base64url");
  return new Request("https://embedded.adstable.app/webhooks/meta/deauthorize",{
    method:"POST",body:new URLSearchParams({signed_request:signature+"."+encoded}),
  });
}

// G03.9: replay identical bytes, including the original signature and timestamp.
// Interrupt only the isolated final transaction after PostgreSQL executes the
// normal eraser, before COMMIT. The second delivery has no injected fault.
export async function checkMetaRemovalReplay({database, read, config, userId, snapshot, countCalls, interrupt}) {
  const [scope] = await read("select current_database() as db,host(inet_server_addr()) as host");
  assert.match(scope.db,/^f_[0-9a-f]{12}$/);
  assert.equal(scope.host,"127.0.0.1");
  const calls = countCalls();
  const before = await snapshot();
  const req = await removalRequest(read, config, userId);
  let finalizations = 0;
  const queries = [];
  const observed = {
    withTransaction: work => database.withTransaction(work),
    async query(sql,args) {
      queries.push(sql);
      const result = await database.query(sql,args);
      if (sql.includes("integrations.finalize_provider_disconnect(")) {
        finalizations++;
        if (interrupt && finalizations === 1) throw Error("LOCAL_BEFORE_COMMIT");
      }
      return result;
    },
  };
  const first = await handleMetaDeauthorize(req.clone(),config,observed);
  assert.equal(first.status,interrupt ? 503 : 200);
  assert.equal(finalizations,1);
  const after = await snapshot();
  const [state] = await read(`select lifecycle_status as status,
    (select count(*)::int from integrations.provider_connection_lifecycle_events e
      where e.connection_id=c.id and e.erasure_requested_at is not null) as requests,
    (select count(*)::int from integrations.provider_connection_lifecycle_events e
      where e.connection_id=c.id and e.erasure_verified_at is not null) as completed
    from integrations.provider_connections c where provider='meta'`);
  assert.deepEqual(state,{status:interrupt?"disconnect_pending":"disconnected",requests:1,completed:interrupt?0:1});
  for (const [table,row] of Object.entries(before)) {
    if (table.startsWith("analytics.") || table.startsWith("evidence.")) {
      if (interrupt) assert.deepEqual(after[table],row);
      else assert.equal(after[table].n,0);
    }
    if (table.includes("google_") || table.includes("klaviyo_") || table.startsWith("shopify.")) assert.deepEqual(after[table],row);
  }
  queries.length = 0;
  const second = await handleMetaDeauthorize(req,config,observed);
  assert.equal(second.status,503);
  assert.equal(await second.text(),"");
  assert.equal(queries.length,1);
  assert.match(queries[0],/integrations\.resolve_meta_deauthorization/);
  assert.equal(finalizations,1);
  assert.deepEqual(await snapshot(),after);
  assert.deepEqual(countCalls(),calls);
  return {...state,first:first.status,second:second.status,finalizations};
}
