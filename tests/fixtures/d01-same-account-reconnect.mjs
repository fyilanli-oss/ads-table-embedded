import assert from "node:assert/strict";

// The isolated Settings driver performs the provider-specific disconnect,
// OAuth, account selection and (where applicable) Merchant or cost step.
export async function verifySameAccountReconnect({read, reconnect, provider, stored, queue}) {
  const identity = async () => {
    const rows = await read(`select c.workspace_id,c.install_generation,c.id,c.connection_version,
        a.provider_account_id as account,operations.products_reconnect_day(statement_timestamp(),a.timezone_name)::text as day,
        operations.refresh_preflight_source(c.workspace_id,c.install_generation,c.provider,a.provider_account_id) as src
      from integrations.provider_connections c join integrations.provider_accounts a on a.connection_id=c.id
      where c.provider=$1 and c.lifecycle_status='connected' and a.active`, [provider]);
    const current = rows.filter(r=>r.src);
    assert.equal(current.length,1);
    return current[0];
  };
  const old = await identity();
  const keys = [old.workspace_id,old.install_generation,provider,old.account,old.day];
  const proof = async () => (await read(`select operations.switch_day_stored($1,$2,$3,$4,$5) as stored,
    (select count(*)::int from operations.refresh_runs where workspace_id=$1 and install_generation=$2
      and provider=$3 and account_id=$4) as jobs`,keys))[0];
  const before=await proof();
  assert.equal(before.stored,stored);
  if (!stored) {
    const [stats] = await read("select count(*)::int as n from operations.refresh_quota_contexts where provider=$1",[provider]);
    assert.equal(stats.n,0);
  }
  await reconnect();
  const now=await identity();
  assert.equal(now.id,old.id);
  assert.equal(now.account,old.account);
  assert.ok(BigInt(now.connection_version)>BigInt(old.connection_version));
  const tickets=await read(`select account_id, connection_id, connection_version,selection_id,
      business_day::text as day,state,outcome
    from operations.products_resume_work where workspace_id=$1 and generation=$2 and provider=$3`,keys.slice(0,3));
  assert.deepEqual(tickets,[{
    account_id:old.account,connection_id:old.id,connection_version:now.connection_version,
    selection_id:now.src.selectionId,day:now.day,state:stored?"finished":"pending",
    outcome:stored?"previously_stored":null
  }]);
  assert.deepEqual(await proof(),before);
  if (!stored) {
    const [boundary]=await read(`select (extract(epoch from ($1::date::timestamp at time zone $2))*1000)::bigint as ms`,
      [now.day,now.src.timezone]);
    assert.equal(now.src.eligibleFromMs,Number(boundary.ms));
    const {candidates}=await queue();
    assert.equal(candidates.length,1);
    assert.equal(candidates[0].accountId,now.account);
    assert.equal(candidates[0].provider,provider);
    assert.equal(candidates[0].connectionVersion,now.src.connectionVersion);
    assert.equal(candidates[0].eligibleFromMs,now.src.eligibleFromMs);
  }
  return tickets[0];
}
