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
  return signedRemoval(config,userId,Math.floor(Date.now()/1000));
}

function signedRemoval(config,userId,issued_at) {
  const encoded = Buffer.from(JSON.stringify({
    algorithm:"HMAC-SHA256",user_id:userId,issued_at,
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

// G03.10. Only the OAuth case creates a notification before a real local
// reconnect. A populated daily fixture separately checks the timestamp boundary.
export async function checkDelayedMetaRemoval({database,read,config,userId,snapshot,countCalls,reconnect,readMeta}) {
  const [scope] = await read("select current_database() as db,host(inet_server_addr()) as host");
  assert.match(scope.db,/^f_[0-9a-f]{12}$/);
  assert.equal(scope.host,"127.0.0.1");
  const current = async () => {
    const rows = await read(`select c.credential_id,c.lifecycle_changed_at as changed
      from integrations.current_meta_oauth_subjects s join integrations.provider_connections c
      on c.id=s.connection_id and c.connection_version=s.connection_version`);
    assert.equal(rows.length,1);
    return rows[0];
  };
  const old = await current();
  const delayed = reconnect ? await removalRequest(read,config,userId) : null;
  if (reconnect) {
    assert.equal((await resolveMetaDeauthorization(delayed.clone(),config,database)).status,"matched");
    await reconnect();
  }
  const active = await current();
  if (reconnect) assert.notEqual(active.credential_id,old.credential_id);
  const second = Math.floor(active.changed.getTime()/1000);
  const before = await snapshot();
  const calls = countCalls();
  const outcomes = {};
  for (const [label,request] of [
    ["old", delayed ?? signedRemoval(config,userId,second-1)],
    ["sameSecond", signedRemoval(config,userId,second)],
    ["undated", signedRemoval(config,userId,undefined)],
  ]) {
    const match = await resolveMetaDeauthorization(request.clone(),config,database);
    assert.equal(match.status,"matched");
    assert.equal(match.connection.credential_id,active.credential_id);
    const ops = [];
    const result = await handleMetaDeauthorize(request,config,{
      withTransaction: work => database.withTransaction(work),
      async query(sql,args) {
        const response = await database.query(sql,args);
        ops.push(sql.match(/integrations\.(\w+)/)?.[1]);
        return response;
      },
    });
    assert.equal(result.status,503);
    assert.equal(await result.text(),"");
    assert.deepEqual(ops,label==="undated" ? [] : [
      "resolve_meta_deauthorization","try_provider_change","load_provider_connection_lifecycle_by_owner",
    ]);
    assert.deepEqual(await snapshot(),before);
    assert.deepEqual(countCalls(),calls);
    outcomes[label]=result.status;
  }
  const evidence = await readMeta();
  assert(evidence.channel.length && evidence.product.length && evidence.calls.length);
  return {...outcomes,channel:evidence.channel.length,product:evidence.product.length};
}

// G03.11. Invoke during response_received on the isolated daily Meta driver.
// Hold the callback's actual runtime transaction open to test concurrent admission.
export async function checkActiveMetaRemoval({database,read,client,config,userId,countCalls}) {
  const [scope] = await read("select current_database() as db,host(inet_server_addr()) as host");
  assert.match(scope.db,/^f_[0-9a-f]{12}$/);
  assert.equal(scope.host,"127.0.0.1");
  const calls = countCalls();
  const request = await removalRequest(read,config,userId);
  async function admission(provider) {
    const db = await client();
    try {
      await db.query("begin");
      const probe = await db.query(`insert into operations.refresh_runs
        (workspace_id,install_generation,provider,account_id,job_id,fence,cost,status)
        select workspace_id,install_generation,$1,account_id,job_id||'-next',fence+1,cost,'running'
        from operations.refresh_runs where provider='meta' and status='running'`,[provider]);
      assert.equal(probe.rowCount,1);
      return "admitted";
    } catch (e) {
      if (e.code==="55P03") return "locked";
      if (e.message==="META_DISCONNECT_IN_PROGRESS") return "pending";
      throw e;
    } finally {
      await db.query("rollback");
      db.release();
    }
  }
  const [current] = await read("select lifecycle_changed_at as changed from integrations.provider_connections where provider='meta'");
  const stale = signedRemoval(config,userId,Math.floor(current.changed.getTime()/1000)-1);
  assert.equal((await handleMetaDeauthorize(stale,config,database)).status,503);
  const marker = async () => (await read("select meta_removal_at as stamp from integrations.provider_connections where provider='meta'"))[0].stamp;
  assert.equal(await marker(),null);
  const results = {};
  const observed = {
    withTransaction: work => database.withTransaction(work),
    query: (sql,args) => database.withTransaction(async()=>{
      const rows = await database.query(sql,args);
      if (sql.includes("integrations.defer_meta_removal(")) {
        results.concurrent = await admission("meta");
      }
      return rows;
    }),
  };
  const response = await handleMetaDeauthorize(request.clone(),config,observed);
  assert.equal(response.status,202);
  const stamp = await marker();
  assert(stamp);
  assert.equal((await handleMetaDeauthorize(request,config,database)).status,202);
  assert.deepEqual(await marker(),stamp);
  assert.equal(results.concurrent,"locked");
  results.meta = await admission("meta");
  assert.equal(results.meta,"pending");
  for (const provider of ["google_ads","klaviyo"]) {
    results[provider] = await admission(provider);
    assert.equal(results[provider],"admitted");
  }
  assert.deepEqual(countCalls(),calls);
  return {...results,response:response.status};
}

export async function checkPendingMetaRead({readMeta,countCalls}) {
  const calls = countCalls();
  await assert.rejects(readMeta,/CONNECTED_META_CONNECTION_REQUIRED/);
  assert.deepEqual(countCalls(),calls);
}

export async function checkMetaRemovalAfterClose({read,readMeta,countCalls}) {
  const [state] = await read(`select lifecycle_status as status,meta_removal_at is null as cleared,
    credential_id is null as removed,
    (select count(*)::int from integrations.provider_connection_lifecycle_events e
      where e.connection_id=c.id and e.erasure_requested_at is not null) as requests,
    (select count(*)::int from integrations.provider_connection_lifecycle_events e
      where e.connection_id=c.id and e.erasure_verified_at is not null) as erased,
    (select count(*)::int from evidence.source_batches where primary_source='meta') as batches,
    (select count(*)::int from analytics.pd_facts where platform='meta') as facts,
    (select count(*)::int from operations.refresh_runs where provider='meta' and status='running') as running
    from integrations.provider_connections c where c.provider='meta'`);
  assert.deepEqual(state,{status:"disconnected",cleared:true,removed:true,requests:1,erased:1,batches:0,facts:0,running:0});
  const calls = countCalls();
  await assert.rejects(readMeta,/CONNECTED_META_CONNECTION_REQUIRED/);
  assert.deepEqual(countCalls(),calls);
  return state;
}

// G03.12. Run after a local finalization failure with a committed Meta receipt.
// Both the direct callback and deferred refresh closure use the Settings retry.
export async function checkMetaErasureRetry({read,snapshot,countCalls,readMeta,settings,submit}) {
  const [scope] = await read("select current_database() as db,host(inet_server_addr()) as host");
  assert.match(scope.db,/^f_[0-9a-f]{12}$/);
  assert.equal(scope.host,"127.0.0.1");
  const inspect = async () => {
    const rows = await read(`select id,connection_version::int as version,lifecycle_status as status,
      disconnect_outcome as receipt,credential_id is null as cleared,
      (select count(*)::int from integrations.provider_connection_lifecycle_events e
        where e.connection_id=c.id and e.erasure_requested_at is not null) as requests,
      (select count(*)::int from integrations.provider_connection_lifecycle_events e
        where e.connection_id=c.id and e.erasure_verified_at is not null) as completed,
      (select count(*)::int from integrations.provider_connections
        where provider in ('google_ads','klaviyo') and lifecycle_status='connected') as others
      from integrations.provider_connections c where provider='meta'`);
    assert.equal(rows.length,1);
    return rows[0];
  };
  const pending = await inspect();
  assert.equal(pending.status,"disconnect_pending");
  assert.equal(pending.receipt,"already_invalid");
  assert.equal(pending.requests,1);
  assert.equal(pending.completed,0);
  assert.equal(pending.others,2);
  // Settings revalidates the installation on both loader and action.
  const installation = async () => {
    const [row] = await read(`select to_jsonb(i)-'last_verified_at'-'updated_at' as stable,
      last_verified_at,updated_at from shopify.installations i where status='active'`);
    assert(row);
    return row;
  };
  const unchanged = (prior,next) => {
    assert.deepEqual(next.stable,prior.stable);
    assert(next.last_verified_at >= prior.last_verified_at);
    assert(next.updated_at >= prior.updated_at);
  };
  const initial = await installation();
  const before = await snapshot();
  const ui = await settings();
  const opened = await installation();
  unchanged(initial,opened);
  assert.equal(ui.notice,false);
  assert(ui.heading.includes("Disconnection incomplete"));
  assert(ui.retry && !ui.retry.props.disabled);
  const calls = countCalls();
  await assert.rejects(readMeta,/CONNECTED_META_CONNECTION_REQUIRED/);
  assert.deepEqual(countCalls(),calls);
  ui.retry.props.onClick();
  assert.equal(ui.submitted.length,1);
  const form = ui.submitted[0];
  assert.deepEqual(form,{intent:"retry_disconnect",provider:"meta",connectionId:pending.id,version:String(pending.version)});
  assert.equal(await submit(form),"/settings?meta_status=disconnected");
  assert.deepEqual(countCalls(),calls);
  const done = await inspect();
  assert.equal(done.id,pending.id);
  assert.equal(done.status,"disconnected");
  assert.equal(done.cleared,true);
  assert.equal(done.requests,1);
  assert.equal(done.completed,1);
  assert.equal(done.others,2);
  unchanged(opened,await installation());
  const after = await snapshot();
  for (const [table,row] of Object.entries(before)) {
    if (table.startsWith("analytics.") || table.startsWith("evidence.")) assert.equal(after[table].n,0);
    if (table==="shopify.installations") {
      assert.equal(after[table].n,row.n);
      continue;
    }
    if (table.includes("google_") || table.includes("klaviyo_") || table.startsWith("shopify.")) assert.deepEqual(after[table],row);
  }
  const closed = await settings();
  assert(!closed.retry);
  assert(closed.connect);
  return {before:pending.status,after:done.status,requests:done.requests,completed:done.completed};
}

// G03.8. Two independent sessions. No second notification or refresh-close event.
export async function checkMetaLockRelease({database,read,client,config,userId,readMeta,countCalls,release}) {
  const [scope] = await read("select current_database() as db,host(inet_server_addr()) as host");
  assert.match(scope.db,/^f_[0-9a-f]{12}$/);
  assert.equal(scope.host,"127.0.0.1");
  assert(["commit","rollback"].includes(release));
  const request = await removalRequest(read,config,userId);
  const calls = countCalls();
  const holder = await client();
  let callback;
  try {
    await holder.query("begin");
    await holder.query("set local role adstable_runtime");
    const [owner] = await read("select workspace_id,install_generation from integrations.provider_connections where provider='meta'");
    const {rows:[lock]} = await holder.query(
      "select integrations.try_provider_change($1,$2,'meta') as acquired,pg_backend_pid() as pid",
      [owner.workspace_id,owner.install_generation]);
    assert.equal(lock.acquired,true);
    callback = handleMetaDeauthorize(request,config,database);
    const deadline = Date.now()+10000;
    for (;;) {
      const [state] = await read(`select meta_removal_at is not null as waiting,
        exists(select from pg_locks where locktype='advisory' and not granted
          and $1::int=any(pg_blocking_pids(pid))) as blocked
        from integrations.provider_connections where provider='meta'`,[lock.pid]);
      if (state.waiting && state.blocked) break;
      assert(Date.now()<deadline,"callback did not wait after committing marker");
      await new Promise(resolve=>setTimeout(resolve,25));
    }
    await checkPendingMetaRead({readMeta,countCalls});
    await holder.query(release);
  } finally {
    try {await holder.query("rollback");} finally {holder.release();}
    if (callback) await callback;
  }
  assert.equal((await callback).status,200);
  assert.deepEqual(countCalls(),calls);
  return checkMetaRemovalAfterClose({read,readMeta,countCalls});
}

// G03.12. Interrupt both sides of the atomic transition and its first readback.
export async function checkMetaReceiptBoundary({database,read,config,userId,snapshot,countCalls}) {
  const [scope] = await read("select current_database() as db,host(inet_server_addr()) as host");
  assert.match(scope.db,/^f_[0-9a-f]{12}$/);
  assert.equal(scope.host,"127.0.0.1");
  const calls = countCalls();
  const request = await removalRequest(read,config,userId);
  const initial = await snapshot();
  const inspect = async () => (await read(`select lifecycle_status as status,
    disconnect_outcome as outcome,disconnect_attempt is not null as occupied
    from integrations.provider_connections where provider='meta'`))[0];
  const states = {};
  for (const stage of ["beforeWrite","beforeCommit","afterCommit"]) {
    let hit = false;
    const observed = {
      withTransaction: work => database.withTransaction(work),
      async query(sql,args) {
        if (!sql.includes("integrations.disconnect_receipt(")) return database.query(sql,args);
        if (stage === "afterCommit" ? args[5] === null : args[5] === "already_invalid") {
          if (stage === "beforeCommit") await database.query(sql,args);
          hit = true;
          throw Error("LOCAL_RECEIPT_INTERRUPTION");
        }
        return database.query(sql,args);
      },
    };
    assert.equal((await handleMetaDeauthorize(request.clone(),config,observed)).status,503);
    assert.equal(hit,true);
    states[stage] = await inspect();
    if (stage === "afterCommit") {
      assert.deepEqual(states[stage],{status:"disconnect_pending",outcome:"already_invalid",occupied:false});
      assert.equal((await handleMetaDeauthorize(request.clone(),config,database)).status,503);
      assert.deepEqual(await inspect(),states[stage]);
    } else {
      assert.deepEqual(states[stage],{status:"connected",outcome:null,occupied:false});
      assert.deepEqual(await snapshot(),initial);
    }
    assert.deepEqual(countCalls(),calls);
  }
  return states;
}
