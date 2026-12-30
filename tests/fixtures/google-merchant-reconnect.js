import assert from "node:assert/strict";

// C07.42. Use the isolated Google setup fixture after disconnect, OAuth,
// advertiser selection and re-verification of the original Merchant.
// The test owner supplies an independent route; runtime never grants one.
export async function checkGoogleReconnect({read, database}, params, target, pool) {
  const keys = params.slice(0, 3);
  const snapshot = async () => {
    const rows = await read(`select q.connection_version::text as version,
      q.merchant_credential_id=c.credential_id as current_credential,
      q.merchant_binding_epoch::text as epoch,
      to_jsonb(q)-array['merchant_binding_epoch','merchant_credential_id','connection_version'] as fixed
      from operations.refresh_quota_contexts q join integrations.provider_connections c on c.id=q.connection_id
      where q.workspace_id=$1 and q.install_generation=$2 and q.connection_id=$3 and q.provider='google_ads'`, keys);
    assert.equal(rows.length, 1);
    return rows[0];
  };
  const prepare = async () => (await database.query(
    "select integrations.prepare_google_merchant_refresh($1,$2,$3,$4,$5,$6) as result", params
  )).rows[0].result;
  const before = await snapshot();
  assert.equal(before.current_credential, false);
  assert.ok(BigInt(before.version) < BigInt(params[3]));
  assert.equal(await prepare(), null);
  assert.deepEqual(await snapshot(), before);
  const warning = async () => (await read(
    "select refresh_warning from integrations.google_merchant_bindings where selection_id=$1", [params[5]]
  ))[0].refresh_warning;
  assert.equal(await warning(), "merchant_quota_missing");

  // Test-only substitute for owner review. Never copy a pool from the old row.
  await read(`insert into operations.google_merchant_quota_routes
    (workspace_id,install_generation,connection_id,connection_version,credential_id,account_id,merchant_id,quota_account_id)
    select workspace_id,install_generation,id,connection_version,credential_id,$5,$6,$7
    from integrations.provider_connections where workspace_id=$1 and install_generation=$2 and id=$3
    and connection_version=$4 and provider='google_ads'`, [...params.slice(0,5),target,pool]);
  const result = await prepare();
  assert.deepEqual(result, {targetAccountId:target, quotaAccountId:pool,
    bindingEpoch:Number(before.epoch)+1, apiVersion:"products/v1"});
  assert.equal(await warning(), null);
  const after = await snapshot();
  assert.deepEqual(after, {...before, version:String(params[3]), current_credential:true, epoch:String(result.bindingEpoch)});
  assert.deepEqual(await prepare(), result);
  assert.deepEqual(await snapshot(), after);
}
