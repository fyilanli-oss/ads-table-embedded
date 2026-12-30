import assert from "node:assert/strict";

// Pass two independent clients from an isolated D01 installation seeded with
// a completed refresh. All writes below are rolled back.
export async function verifyDisconnectAdmission(a, b, provider) {
  const {rows:[run]} = await a.query(
    "select workspace_id,install_generation,fence from operations.refresh_runs where provider=$1 and status='completed' limit 1", [provider]);
  assert.ok(run);
  const scope=[run.workspace_id,run.install_generation,provider];
  const check=async (client, args=scope) => (await client.query(
    "select integrations.try_provider_change($1,$2,$3) as ok",args)).rows[0].ok;
  const start = () => b.query(`insert into operations.refresh_runs
    (workspace_id,install_generation,provider,account_id,job_id,fence,cost,status)
    select workspace_id,install_generation,provider,account_id,'g042',fence+20000,cost,'running'
    from operations.refresh_runs where fence=$1`,[run.fence]);
  const publish=()=>b.query("insert into operations.refresh_publications(workspace_id,generation,fence) values($1,$2,$3)",
    [...scope.slice(0,2),run.fence]);
  const deliver=()=>b.query(`insert into operations.shopify_report_deliveries
    (idempotency_key,workspace_id,installation_id,installation_generation,source_batch_id,business_date,
     publication_digest,event_handle,logical_row_hash,payload_hash)
    select repeat('1',64),workspace_id,installation_id,installation_generation,id,current_date-1,
      repeat('2',64),'local_conversions',repeat('3',64),repeat('4',64)
    from evidence.source_batches where workspace_id=$1 and installation_generation=$2 and primary_source=$3 limit 1`,scope);
  for (const admit of [start,publish,deliver]) {
    try {
      await a.query("begin");
      await a.query("set local role adstable_runtime");
      assert.equal(await check(a),true);
      await b.query("begin");
      await assert.rejects(admit(),/PROVIDER_CHANGE_IN_PROGRESS/);
      await b.query("rollback");
      await a.query("rollback");
      await b.query("begin");
      assert.equal((await admit()).rowCount,1);
      // Same transaction sees the actual running / publishing / dispatching row.
      assert.equal(await check(b),false);
      // The competing session must stop even before that row commits.
      assert.equal(await check(a),false);
      for (const other of ["google_ads","meta","klaviyo"].filter(p=>p!==provider))
        assert.equal(await check(a,[...scope.slice(0,2),other]),true);
      await b.query("rollback");
      assert.equal(await check(a),true);
    } finally {
      await Promise.all([a.query("rollback"),b.query("rollback")]);
    }
  }
}
