import assert from "node:assert/strict";
import {readBackgroundProductCandidates} from "../../app/lib/refresh/background-product-candidates.server.js";
import {Session} from "@shopify/shopify-api";
import {setAbstractFetchFunc} from "@shopify/shopify-api/runtime";
import {shopifyApp, AppDistribution, ApiVersion} from "@shopify/shopify-app-react-router/server";
import {createEncryptedShopifySessionStorage} from "../../app/lib/shopify/encrypted-session-storage.server.js";
import {initializeShopifyAdminRefreshSdk} from "../../app/lib/refresh/shopify-admin-sdk-bootstrap.server.js";
import {SHOPIFY_PERMISSION_SCOPES_QUERY} from "../../app/lib/shopify/permission-scope-protocol.server.js";
import {quotaRouteIdentity} from "../../app/lib/refresh/quota-scope-resolver.server.js";

let bridge;
export async function assertBackgroundCandidate(f, id, metaReport=false, dailyReader) {
  const {config, q} = f;
  const {workspaceId,installGeneration,provider} = config.claim;
  const shopId = "gid://shopify/Shop/12", shopDomain = "test.myshopify.com";
  const database = {async query(sql, params) {
    assert.match(sql,/load_active_installation_owner/);
    assert.deepEqual(params,[workspaceId,Number(installGeneration),shopId,shopDomain]);
    return {rows:[{installation_id:"42",workspace_id:workspaceId,install_generation:Number(installGeneration),
      shop_id:shopId,shop_domain:shopDomain,installation_status:"active"}]};
  }};
  let encrypted;
  const sessionStorage = createEncryptedShopifySessionStorage({
    environment:{ADSTABLE_SESSION_ENCRYPTION_KEY_V1:Buffer.alloc(32,7).toString("base64url")},
    repository:{async store(value){encrypted=value;},async load(key){
      assert.equal(key,"offline_"+shopDomain);return encrypted;
    }},
  });
  await sessionStorage.storeSession(new Session({shop:shopDomain,id:"offline_"+shopDomain,state:"synthetic",
    accessToken:"offline-only",scope:"read_products",isOnline:false}));
  setAbstractFetchFunc(bridge?.fetch ?? globalThis.fetch);
  bridge=initializeShopifyAdminRefreshSdk();
  const shopify=shopifyApp({sessionStorage,apiKey:"a".repeat(32),
    apiSecretKey:"b".repeat(32),appUrl:"https://embedded.adstable.app",apiVersion:ApiVersion.October26,
    distribution:AppDistribution.AppStore,scopes:["read_products"],future:{expiringOfflineAccessTokens:true}});
  const scopeKey=quotaRouteIdentity(q.adminContext,{provider:"shopify_admin",family:"permission_scopes",
    accountId:shopDomain,organizationId:null,version:"2026-10",includes:[]}).routeKey;
  const resolve=config.quotaStore.resolveRoute, send=config.fetchFn;
  config.quotaStore.resolveRoute=async x=>x.routeKey===scopeKey?scopeKey:resolve(x);
  const queries=[];
  config.fetchFn=async (url,init)=>{
    if(new URL(url).hostname===shopDomain){
      assert.equal(init.headers.get("x-shopify-access-token"),"offline-only");
      const {query}=JSON.parse(init.body);
      queries.push(query);
      if(query===SHOPIFY_PERMISSION_SCOPES_QUERY)return Response.json({
        data:{shop:{id:shopId,myshopifyDomain:shopDomain},currentAppInstallation:{
          id:"gid://shopify/AppInstallation/42",accessScopes:[{handle:"read_products"}]}},
        extensions:{cost:{requestedQueryCost:5,actualQueryCost:4,
          throttleStatus:{maximumAvailable:1000,currentlyAvailable:996,restoreRate:50}}}});
    }
    return send(url,init);
  };
  const {verified, sdkBridge, ...job}=config;
  const result=dailyReader ? await dailyReader({job,database,encrypted,shopId,shopDomain})
    : await readBackgroundProductCandidates({...job, runtimeDatabase:database, shopify, shopId, shopDomain, metaReport});
  assert.equal(result.product_identity_candidates.candidates[0].shopify_product_id,"gid://shopify/Product/"+id);
  assert.equal(queries[0],SHOPIFY_PERMISSION_SCOPES_QUERY);
  assert.equal(queries.length,2);
  assert.ok(f.adminLoads.length>0&&f.adminLoads.every(x=>x.claim.provider===provider&&x.claim.id===config.claim.id));
  assert.equal(f.reservations.length,f.settles.length);
}
