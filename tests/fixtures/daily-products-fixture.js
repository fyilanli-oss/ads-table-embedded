import "@shopify/shopify-app-react-router/adapters/node";
import "@shopify/shopify-api/adapters/node";
import {Session} from "@shopify/shopify-api";
import {createEncryptedShopifySessionStorage} from "../../app/lib/shopify/encrypted-session-storage.server.js";
import {SHOPIFY_PERMISSION_SCOPES_QUERY} from "../../app/lib/shopify/permission-scope-protocol.server.js";
import assert from "node:assert/strict";

export async function installDailyProductsFixture(f, granted = true) {
  const {shopId,shopDomain}=f.x.plan.target;
  let encrypted;
  const sessionStorage = createEncryptedShopifySessionStorage({
    environment:{ADSTABLE_SESSION_ENCRYPTION_KEY_V1:Buffer.alloc(32,7).toString("base64url")},
    repository:{async store(value){encrypted=value;},async load(key){
      assert.equal(key,"offline_"+shopDomain);return encrypted;
    }},
  });
  await sessionStorage.storeSession(new Session({shop:shopDomain,id:"offline_"+shopDomain,state:"synthetic",
    accessToken:"offline-only",scope:"read_products",isOnline:false}));
  Object.assign(f.options.environment,{SHOPIFY_API_KEY:"a".repeat(32),SHOPIFY_API_SECRET:"b".repeat(32),
    SHOPIFY_APP_URL:"https://embedded.adstable.app",SCOPES:"read_products",
    ADSTABLE_SESSION_ENCRYPTION_KEY_V1:Buffer.alloc(32,7).toString("base64url")});
  const runtime=f.x.hooks.runtime;
  f.x.hooks.runtime=(sql,args)=>{
    if(!sql.includes("shopify.load_runtime_session"))return runtime?.(sql,args);
    assert.deepEqual(args,["offline_"+shopDomain]);
    return {rows:[{session_id:encrypted.sessionId,shop_domain:encrypted.shopDomain,
      payload_ciphertext:encrypted.payloadCiphertext,nonce:encrypted.nonce,auth_tag:encrypted.authTag,
      key_version:encrypted.keyVersion,expires_at:encrypted.expiresAt}]};
  };


  const previous=f.x.hooks.source, send=f.options.fetchFn, seen=[];
  let adminPhase=false;
  f.x.hooks.source=(sql,args)=>{
    const result=value=>({rows:[{result:value}]});
    if(sql.includes("load_refresh_quota_context")&&args[8]==="shopify_admin") {
      adminPhase=true;
      return result({provider:"shopify_admin",clientScopeKey:"c".repeat(64),connectionScopeKey:"d".repeat(64),
        connectionEpoch:3,accountId:shopDomain,organizationId:null,apiVersion:"2026-10"});
    }
    if(adminPhase&&sql.includes("reserve_shared_api_quota"))
      return result({status:"reserved",operationKey:args[0],attemptId:args[1],dispatchBeforeMs:f.options.now()+10000,
        dispatchBudgetMs:10000,costBudget:{unit:"shopify_admin_query_points",reservedRequestedCost:10}});
    if(sql.includes("record_shopify_admin_quota_feedback")){adminPhase=false;return result(true);}
    return previous?.(sql,args);
  };
  f.options.fetchFn=async(url,init)=>{
    if(new URL(url).hostname!==shopDomain)return send(url,init);
    const {query,variables}=JSON.parse(init.body);
    assert.equal(init.headers.get("x-shopify-access-token"),"offline-only");
    assert.equal(query, SHOPIFY_PERMISSION_SCOPES_QUERY);
    seen.push("scope");
    const data={shop:{id:shopId,myshopifyDomain:shopDomain},
      currentAppInstallation:{id:"gid://shopify/AppInstallation/42",accessScopes:granted?[{handle:"read_products"}]:[{handle:"read_orders"}]}};
    return Response.json({data,extensions:{cost:{requestedQueryCost:5,actualQueryCost:4,
      throttleStatus:{maximumAvailable:1000,currentlyAvailable:996,restoreRate:50}}}});
  };
  return seen;
}
