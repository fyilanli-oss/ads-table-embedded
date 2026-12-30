import assert from "node:assert/strict";

// Isolated PostgreSQL + Settings with simulated provider HTTP. No fake erasure receipt.
export async function verifyErasureRequest(x, h, p) {
  await h.install(x, "MGK");
  const provider = h.provider(p);
  const target = x.fx[p];
  const before = await target.state();
  const read = x.h.read;
  const requests = () => read(`
    select e.event_id, e.connection_id, e.provider, e.version_after::int as version,
           e.erasure_verified_at, c.disconnect_outcome, c.lifecycle_status
      from integrations.provider_connection_lifecycle_events e
      join integrations.provider_connections c on c.id=e.connection_id
       and c.workspace_id=e.workspace_id and c.install_generation=e.install_generation
       and c.provider=e.provider and c.connection_version=e.version_after
     where e.event_type='disconnect_requested' and e.erasure_requested_at is not null`);
  const preserved = async () => {
    const rows = [];
    for (const table of ["provider_accounts","reporting_account_bindings","google_merchant_bindings",
      "klaviyo_email_spend_periods","provider_credential_envelopes"]) {
      const [row] = await read(`select count(*)::int as n,
        md5(string_agg(to_jsonb(t)::text, '|' order by to_jsonb(t)::text)) as digest
        from integrations.${table} t`);
      assert.ok(row.n > 0);
      rows.push(row);
    }
    return rows;
  };
  // Simulate an interrupted verification write only in the disposable test DB.
  // Never create a positive receipt. The real finalizer must roll back its deletes.
  const [scope] = await read("select current_database() as db, host(inet_server_addr()) as host");
  assert.match(scope.db, /^f_[0-9a-f]{12}$/);
  assert.equal(scope.host,"127.0.0.1");
  await read(`create function integrations.test_block_erasure_verification()
    returns trigger language plpgsql as 'begin return null; end;';
    create trigger test_block_erasure_verification before update of erasure_verified_at
      on integrations.provider_connection_lifecycle_events
      for each row execute function integrations.test_block_erasure_verification()`);
  const initial = await preserved();
  assert.deepEqual(await requests(), []);
  const calls = [];
  let atRevoke;
  for (const key of "MGK") x.fx[key].settings.during = async () => {
    calls.push(key);
    atRevoke = await requests();
  };
  const form = {...(p==="K" ? {provider,intent:"disconnect"} : {feature:provider,intent:"permission_disconnect"}),
    connectionId:before.id, version:String(before.version)};
  const result = await x.a.action(form);
  assert.ok(p==="K" ? result.code==="DISCONNECT_ERASURE_PENDING" : result.disconnectPending===true);
  assert.deepEqual(calls,[p]);
  assert.equal(atRevoke.length,1);
  assert.equal(atRevoke[0].disconnect_outcome,null);
  assert.equal(atRevoke[0].connection_id,before.id);
  assert.equal(atRevoke[0].version,Number(before.version)+1);
  assert.equal(atRevoke[0].provider,provider);
  assert.equal(atRevoke[0].lifecycle_status,"disconnect_pending");
  assert.equal(atRevoke[0].erasure_verified_at,null);
  const saved = await requests();
  assert.deepEqual(saved,[{...atRevoke[0],disconnect_outcome:"revoked"}]);
  assert.deepEqual(await preserved(),initial);
  await x.a.open();
  const screen = x.a.loaded();
  const card = p==="G" ? screen : screen[provider];
  assert.equal(card.view,"disconnect_pending");
  assert.match(x.a.render(),/Data collection has been paused/);
  assert.doesNotMatch(x.a.render(),/was disconnected/);
  const duplicate = await x.a.action(form);
  assert.ok(p==="K" ? duplicate.ok===false : duplicate.kind==="unknown");
  const retry = await x.a.action({provider,intent:"retry_disconnect",connectionId:card.connectionId,version:String(card.version)});
  assert.equal(retry.ok,false);
  assert.equal(retry.code,"DISCONNECT_ERASURE_PENDING");
  assert.deepEqual(calls,[p]);
  assert.deepEqual(await requests(),saved);
  assert.deepEqual(await preserved(),initial);
  assert.equal((await read("select count(*)::int n from integrations.provider_connection_lifecycle_events where event_type='disconnect_requested'"))[0].n,1);
  assert.equal((await read("select count(*)::int n from integrations.provider_connection_lifecycle_events where event_type='disconnect_finalized'"))[0].n,0);
  assert.equal((await x.a.action({intent:"permission_connect",feature:provider})).disconnectPending,true);
  const queue = await h.queue(x,"pending");
  assert.equal(queue.assessments.find(a=>a.provider===provider)?.reason,"disconnect_pending");
  for (const other of "MGK") if (other!==p) assert.equal((await x.fx[other].state()).status,"connected");
  assert.ok(x.a.grants.has("read_products"));
  await read("drop trigger test_block_erasure_verification on integrations.provider_connection_lifecycle_events; drop function integrations.test_block_erasure_verification()");
  await x.a.action({provider,intent:"retry_disconnect",connectionId:card.connectionId,version:String(card.version)});
  assert.equal((await target.state()).status,"disconnected");
  assert.deepEqual(calls,[p]);
  assert.equal((await read("select count(*)::int n from integrations.provider_connection_lifecycle_events where erasure_verified_at is not null"))[0].n,1);
}
