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
  const [state] = await read("select lifecycle_changed_at as changed from integrations.provider_connections where provider='meta' and lifecycle_status='connected'");
  assert(state);
  while (Math.floor(Date.now()/1000)*1000 <= state.changed.getTime()) await new Promise(resolve=>setTimeout(resolve,100));
  const encoded = Buffer.from(JSON.stringify({
    algorithm:"HMAC-SHA256",user_id:userId,issued_at:Math.floor(Date.now()/1000),
  })).toString("base64url");
  const signature = createHmac("sha256",config.META_APP_SECRET).update(encoded).digest("base64url");
  const req = new Request("https://embedded.adstable.app/webhooks/meta/deauthorize",{
    method:"POST",body:new URLSearchParams({signed_request:signature+"."+encoded}),
  });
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
