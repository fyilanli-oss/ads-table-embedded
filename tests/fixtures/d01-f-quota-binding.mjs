// D01-F isolated PG. Run around the normal Settings action, after provisioning both
// targets in the fixture. The checker never changes the binding or the work queue.
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {quotaRouteIdentity} from "./main/app/lib/refresh/quota-scope-resolver.server.js";

export async function watchQuota(query, provider) {
  async function snapshot(){
    const rows = await query(
      "select * from operations.refresh_quota_contexts where provider=$1 and enabled",[provider]);
    assert.equal(rows.length,1);
    return rows[0];
  }
  async function resolve(q,family) {
    const merchant = family==="merchant_products";
    const context = {
      provider, accountId:q.account_id, organizationId:null, apiVersion:q.api_version,
      connectionEpoch:Number(q.connection_epoch), clientScopeKey:q.client_scope_key,
      connectionScopeKey:q.connection_scope_key
    };
    if(q.merchant_enabled) context.merchant={
      targetAccountId:q.merchant_target_account_id, quotaAccountId:q.merchant_quota_account_id,
      apiVersion:q.merchant_api_version, bindingEpoch:Number(q.merchant_binding_epoch)
    };
    const {routeKey} = quotaRouteIdentity(context,{
      provider, family, includes:[], organizationId:null,
      accountId:merchant ? context.merchant.targetAccountId : provider==="klaviyo" ? null : q.account_id,
      version:merchant ? context.merchant.apiVersion : q.api_version
    });
    const [row] = await query("select operations.resolve_shared_api_quota_route($1,$2,$3) as op",
      [routeKey,context.connectionScopeKey,provider]);
    assert.equal(row.op,routeKey);
    return routeKey;
  }
  const family={meta:"insights",google_ads:"reporting_query",klaviyo:"account_discovery"}[provider];
  const before=await snapshot(), op=await resolve(before,family), attempt=randomUUID();
  const [reservation]=await query("select operations.reserve_shared_api_quota($1,$2,'background') as result",[op,attempt]);
  assert.equal(reservation.result.status,"reserved");
  const [settled]=await query("select operations.settle_shared_api_quota($1,$2) as ok",[op,attempt]);
  assert.equal(settled.ok,true);
  const readDebit=()=>query("select * from operations.api_quota_debits where attempt_id=$1 order by policy_id",[attempt]);
  const debit=await readDebit();
  assert(debit.length && debit.every(v=>v.settled));
  return async (expected,merchant=null)=>{
    const after=await snapshot();
    assert.equal(after.account_id,expected);
    const [c]=await query("select connection_version,credential_id from integrations.provider_connections where id=$1",[after.connection_id]);
    assert.equal(after.connection_version,c.connection_version);
    for(const field of ["connection_id","installation_id","workspace_id","install_generation","connection_scope_key","client_scope_key","connection_epoch"])
      assert.equal(after[field],before[field]);
    assert.deepEqual(await readDebit(),debit);
    const route=await resolve(after,family);
    assert.equal(route===op,before.account_id===expected);
    if(merchant){
      assert.equal(after.merchant_target_account_id,merchant);
      assert.equal(after.merchant_credential_id,c.credential_id);
      assert.equal(Number(after.merchant_binding_epoch),Number(before.merchant_binding_epoch)+1);
      await resolve(after,"merchant_products");
    }
    const [old]=await query("select operations.refresh_preflight_source($1,$2,$3,$4) as src",
      [before.workspace_id,before.install_generation,provider,before.account_id]);
    if(before.account_id!==expected) assert.equal(old.src,null);
    else assert.equal(Number(old.src.connectionVersion),Number(after.connection_version));
    return {account:expected,version:after.connection_version,merchant,priorDebitPreserved:true,routeVerified:true};
  };
}
