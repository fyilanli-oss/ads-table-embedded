import {bindGoogleDevelopmentIdentity} from "../app/lib/refresh/google-development-identity.server.js";
import assert from "node:assert/strict";
import {randomUUID,randomBytes} from "node:crypto";
import {readFileSync} from "node:fs";
import "@shopify/shopify-api/adapters/node";
import {shopifyApi,ApiVersion,LogSeverity,Session} from "@shopify/shopify-api";
import {abstractFetch,setAbstractFetchFunc} from "@shopify/shopify-api/runtime";
import {createShopifyAdminIdentitySdkBridge} from "../app/lib/refresh/shopify-admin-sdk-quota-bridge.server.js";
import {prepareGoogleDailyProductIdentity} from "../app/lib/refresh/google-daily-product-identity.server.js";
import {quotaRouteIdentity} from "../app/lib/refresh/quota-scope-resolver.server.js";

const sdkRoot=import.meta.resolve("@shopify/shopify-app-react-router/server");
const {graphqlClientFactory}=await import(new URL("./clients/admin/graphql.mjs",sdkRoot));
const {handleClientErrorFactory}=await import(new URL("./authenticate/admin/helpers/handle-client-error.mjs",sdkRoot));
const {products}=JSON.parse(readFileSync(new URL("../tests/fixtures/Conversions-525-USD-01.json",import.meta.url)));
function local(client){
  assert.equal(client.connectionParameters.host,"127.0.0.1");
  assert.equal(Number(client.connectionParameters.port),54322);
}

export async function setupAdminQuota(client,owner){
  local(client);
  const scope=()=>randomBytes(32).toString("hex");
  const ctx={provider:"shopify_admin",clientScopeKey:scope(),connectionScopeKey:scope(),connectionEpoch:1,
    accountId:owner.shopDomain,organizationId:null,apiVersion:"2026-10"};
  await client.query("insert into operations.refresh_quota_contexts(workspace_id,install_generation,provider,installation_id,account_id,client_scope_key,connection_scope_key,connection_epoch,api_version,enabled) values($1,$2,'shopify_admin',$3,$4,$5,$6,1,'2026-10',true)",
    [owner.workspaceId,owner.generation,owner.installationId,owner.shopDomain,ctx.clientScopeKey,ctx.connectionScopeKey]);
  const {routeKey}=quotaRouteIdentity(ctx,{provider:"shopify_admin",family:"identity_product_variant",accountId:owner.shopDomain,organizationId:null,version:ctx.apiVersion,includes:[]});
  const p=randomUUID();
  await client.query("insert into operations.api_quota_failure_domains(id,provider) values($1,'shopify_admin')",[ctx.connectionScopeKey]);
  await client.query("insert into operations.api_quota_operations(operation_key,provider,enabled,route_required,reserved_requested_cost) values($1,'shopify_admin',true,true,10)",[routeKey]);
  await client.query("insert into operations.api_quota_policies(id,provider,cost_unit,window_ms,max_units,interactive_reserve,dispatch_delay_ms,max_outstanding) values($1,'shopify_admin','shopify_admin_query_points',60000,10000,0,5000,1)",[p]);
  await client.query("insert into operations.api_quota_bindings values($1,$2,10)",[routeKey,p]);
  await client.query("insert into operations.api_quota_failure_bindings values($1,$2)",[routeKey,ctx.connectionScopeKey]);
  await client.query("insert into operations.api_quota_route_profiles values($1,$2,operations.shared_api_quota_fingerprint($1),true)",[routeKey,ctx.connectionScopeKey]);
  await client.query("insert into operations.api_quota_routes values($1,$1,true)",[routeKey]);
}

export async function prepareDailyFixture(client,{catalog,poolFactory,unavailableProducts=[],...input}){
  local(client);
  const {owner,environment}=input,{shopDomain,shopId}=owner;
  environment.ADSTABLE_GOOGLE_REPORT_LINK_DATABASE_URL=environment.ADSTABLE_GOOGLE_SOURCE_DATABASE_URL.replace("google_source_runner","google_report_link_runner");
  environment.ADSTABLE_GOOGLE_REPORT_LINK_DB_TIMEOUT_MS="5000";
  const api=shopifyApi({apiKey:"a".repeat(32),apiSecretKey:"b".repeat(32),hostName:"example.com",apiVersion:ApiVersion.October26,isEmbeddedApp:true,logger:{level:LogSeverity.Error,log:()=>{}}});
  const session=new Session({id:"offline_"+shopDomain,shop:shopDomain,state:"synthetic",isOnline:false,accessToken:"SYNTHETIC-ADMIN",scope:"read_products"});
  const admin={graphql:graphqlClientFactory({params:{api,logger:{debug:()=>{}}},session,handleClientError:handleClientErrorFactory({request:new Request("https://example.com"),onError:async()=>{}})})};
  const verified={installationAuthority:{authority:"shopify_installation_verified",status:"active",workspaceId:owner.workspaceId,installGeneration:Number(owner.generation)},
    identity:{session:{authority:"shopify_id_token_verified",shopDomain},shop:{authority:"shopify_admin_verified",shopId,myshopifyDomain:shopDomain}},context:{admin}};
  const context={merchant_id:"99",feed_label:"US",content_language:"en",data_source:"accounts/99/dataSources/7",legacy_local:false};
  const rule={state:"verified_source_rule",source_reference:"synthetic-reviewed-native-configuration",scope:{workspace_id:owner.workspaceId,installation_generation:Number(owner.generation),provider_connection_id:owner.connectionId,platform:"google_ads",platform_account_id:owner.accountId},product_context:context,shop_id:shopId,format:"shopify_market_product_variant",market:"US"};
  const sdkBridge=createShopifyAdminIdentitySdkBridge(),previous=abstractFetch,observed=new Set(),planned=new Set();
  const review=async request=>({status:"approved",decisionId:randomUUID(),snapshotHash:request.snapshotHash,proposalHash:request.proposalHash,validUntil:request.expiresAt});
  setAbstractFetchFunc(sdkBridge.fetch);
  try{
    const plan={target:{...owner,installGeneration:owner.generation,selectionId:owner.selectionEpoch,
      operationId:input.claim.id,window:input.window},merchant:{targetAccountId:"99"}};
    const options=bindGoogleDevelopmentIdentity(plan,{verified,sdkBridge,
      poolFactory:poolFactory("adstable_google_report_link_runner"),sourcePoolFactory:poolFactory("adstable_google_source_runner"),
      limits:{maxBytes:2097152,maxElapsedMs:60000,maxLinkPages:1,maxLinks:100,maxPages:10,maxRows:1000},
      sourceRules:[rule],readDecision({kind,operationId,request}){
        assert.equal(operationId,input.claim.id);
        assert.equal(kind,request.claim?"report_link":"source_rule");
        return review(request);
      },
      planFor({identity}){
        assert.deepEqual(identity.context,context);
        assert.ok(catalog.products.some(x=>x.offerId===identity.nativeId));
        planned.add(identity.nativeId);
        const until=new Date(Date.now()+3600000).toISOString(),policy={version:"synthetic",until};
        return {ruleProposal:{ruleKey:"synthetic-google-"+identity.nativeId.split("_").at(-1),previousRuleId:null,
          basis:{version:"product-source-rule-v1",provider:"google_ads",format:rule.format,market:rule.market},
          from:new Date(Date.now()-1000).toISOString(),until,maxObservationAgeMs:3600000},rulePolicy:policy,mappingPolicy:policy};
      }});
    const register=await prepareGoogleDailyProductIdentity({...input,merchantId:"99",options,
      async fetchFn(url,init){
        const host=new URL(url).hostname;
        if(host==="googleads.googleapis.com"){
          assert.match(JSON.parse(init.body).query,/FROM product_link/i);
          return Response.json({results:[{productLink:catalog.link}]});
        }
        if(host==="merchantapi.googleapis.com")return Response.json({products:catalog.products});
        assert.equal(host,shopDomain);
        const {variables}=JSON.parse(init.body);
        const item=products.find(p=>"gid://shopify/ProductVariant/"+p.variantId===variables.variantId);
        assert.ok(item);
        const product={id:"gid://shopify/Product/"+item.productId,legacyResourceId:item.productId,title:item.title};
        assert.equal(product.id,variables.productId);
        observed.add("shopify_US_"+item.productId+"_"+item.variantId);
        const absent=unavailableProducts.includes(String(item.productId));
        return Response.json({data:{shop:{id:shopId,myshopifyDomain:shopDomain},product:absent?null:product,
          productVariant:absent?null:{id:variables.variantId,legacyResourceId:item.variantId,product}},
          extensions:{cost:{requestedQueryCost:8,actualQueryCost:5,throttleStatus:{maximumAvailable:1000,currentlyAvailable:995,restoreRate:50}}}});
      }});
    assert.deepEqual(observed,planned);
    for(const id of unavailableProducts)assert.ok([...observed].some(offer=>offer.startsWith("shopify_US_"+id+"_")));
    console.log("GOOGLE_MATRIX_PARENT_CHECKS",input.window.from,{planned:planned.size,observed:observed.size,absent:unavailableProducts.length});
    return register;
  }finally{setAbstractFetchFunc(previous);}
}
