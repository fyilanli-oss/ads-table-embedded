import assert from "node:assert/strict";

// Run against a disposable migrated database after a real Settings reconnect.
// The coordinator is configured by the isolated driver. Never dispatch a refresh.
export async function verifyReconnectDay({read, connection, account, provider, queue}) {
  const [scope] = await read("select current_database() as db, host(inet_server_addr()) as host");
  assert.match(scope.db, /^f_[0-9a-f]{12}$/);
  assert.equal(scope.host, "127.0.0.1");
  const [current] = await read(`select c.connection_version as version,
      operations.refresh_preflight_source(c.workspace_id,c.install_generation,c.provider,$2) as src
    from integrations.provider_connections c
    where c.id=$1 and c.provider=$3 and c.lifecycle_status='connected'`, [connection, account, provider]);
  assert.ok(current?.src);
  const [calendar] = await read(`select
      ((statement_timestamp() at time zone $1)::date - 1)::text as yesterday,
      operations.products_reconnect_day('2026-12-11 12:00:00+00'::timestamptz,$1)::text as fixed,
      to_char(to_timestamp($2::double precision / 1000) at time zone $1,'YYYY-MM-DD HH24:MI:SS') as boundary`,
    [current.src.timezone, current.src.eligibleFromMs]);
  assert.equal(calendar.fixed, "2026-12-10");
  assert.equal(calendar.boundary, calendar.yesterday + " 00:00:00");
  const tickets = await read(`select account_id,connection_version,selection_id,business_day::text as day,state,outcome
    from operations.products_resume_work where connection_id=$1 and provider=$2`, [connection, provider]);
  assert.deepEqual(tickets, [{account_id: account, connection_version: current.version,
    selection_id: current.src.selectionId, day: calendar.yesterday, state: "pending", outcome: null}]);
  const candidates = queue.candidates.filter(c => c.provider === provider);
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].accountId, account);
  assert.equal(candidates[0].connectionVersion, current.src.connectionVersion);
  assert.equal(candidates[0].eligibleFromMs, current.src.eligibleFromMs);
  if (provider === "klaviyo") {
    const periods = await read(`select provider_account_id,estimated_30_day_email_spend::float as amount
      from integrations.klaviyo_email_spend_periods where connection_id=$1`, [connection]);
    assert.deepEqual(periods, [{provider_account_id: account, amount: 120}]);
  }
}
