import "@shopify/shopify-app-react-router/adapters/node";
import "@shopify/shopify-api/adapters/node";
import {Session} from "@shopify/shopify-api";
import {createEncryptedShopifySessionStorage} from "../app/lib/shopify/encrypted-session-storage.server.js";
import {SHOPIFY_PERMISSION_SCOPES_QUERY} from "../app/lib/shopify/permission-scope-protocol.server.js";
import assert from "node:assert/strict";
import test from "node:test";
import {metaRawDatasetsFixture} from "./fixtures/meta-raw-datasets-fixture.js";
import {createMetaDailyRefreshExecution} from "../app/lib/refresh/meta-raw-server.server.js";
import {executeProductsResume} from "../app/lib/refresh/products-resume-worker.server.js";
import {readMetaIntentShopifyProduct} from "../app/lib/database/meta-intent-product-binding.server.js";
import {sourcePayloadHash} from "../app/lib/database/source-evidence-store.server.js";
import {DATASET_RECONCILE_READ_SQL, SCHEDULED_DATASET_RECONCILE_SQL, SCHEDULED_DATASET_FINISH_SQL} from "../app/lib/database/dataset-reconciliation.server.js";
function job(provider, t) {
  const owner = {
    workspaceId:t.workspaceId, installationId:"1", generation:t.installGeneration, shopId:t.shopId,
    shopDomain:t.shopDomain, provider, accountId:t.accountId, credentialId:t.credentialId,
    selectionEpoch:t.selectionId, connectionId:t.connectionId, connectionVersion:String(t.connectionVersion),
  };
  return {id:t.operationId,day:t.window.from,owner,progress:{state:"not_started"}};
}


// E01.5 daily boundary. Meta Insights reports the advertised ID. No sold-product assumption.
for (const sale of [false,true]) test(sale
  ? "E01.5 Meta verifies the advertised product but does not infer a sold product from a purchase"
  : "E01.5 Meta daily resolves products and variants before writing, without catalog source discovery", async()=>{
  const x=metaRawDatasetsFixture(), f={x,options:x.options};
  const day=x.plan.target.window.from;
  x.f.source.eligibleFromMs=Date.parse(day+"T00:00:00Z")-86400000;
  Object.assign(x.environment, {
    ADSTABLE_REFRESH_DATASET_DATABASE_URL: "postgresql://adstable_refresh_dataset_runner.podpwkrpmjiksskxhwsu:"
      + "d".repeat(32) + "@aws-0-eu-central-1.pooler.supabase.com:6543/postgres?sslmode=require",
    ADSTABLE_REFRESH_DATASET_DB_TIMEOUT_MS: "5000",
  });
  const steps=[];
  let written, receipt, closed=false;
  const response=result=>({rows:[{result}]});
  const datasetPoolFactory = () => ({
    on() {}, async end() {},
    async connect() {return {release() {}, async query(sql, params) {
      if (["begin", "commit", "rollback"].includes(sql) || sql.startsWith("select pg_catalog.set_config")) return {rows: []};
      if (sql.includes("as profile_ready")) return {rows: [{role: "adstable_refresh_dataset_runner", profile_ready: true}]};
      if (sql.includes("assert_source_owner")) return response(null);
      if (sql.includes("read_dataset_source_context")) return {rows: [{source: x.f.source, snapshot_hash: "a".repeat(64)}]};
      if (sql.includes("read_source_receipt") || sql.includes("read_source_pages")) {
        const bundle = x.writes.find(w => w.attemptId === params[1]);
        if (sql.includes("read_source_pages")) return response(bundle.pages.filter(p => BigInt(p.id)>BigInt(params[3])).slice(0,params[4]));
        return response({...bundle.receipt, manifest: {...bundle.receipt.manifest,
          metaDatasetRead: bundle.read, metaDatasetInputDigest: bundle.receipt.digest}});
      }
      if (sql === SCHEDULED_DATASET_RECONCILE_SQL) {
        assert.equal(x.f.state.phase, "ready_for_dataset");
        const write = JSON.parse(params[1]), context = JSON.parse(params[2]);
        written = write.rows;
        receipt = {status: "consumed", comparison: "matched", consumerReceipt: true,
          checkpointAdvanced: true, revision: 1, rowCount: written.length, operationId: write.operationId,
          businessDate: context.businessDate, timeZone: context.timeZone, batchIds: context.batchIds,
          requestDigest: sourcePayloadHash({write, context}), digest: sourcePayloadHash(context)};
        steps.push("write");
        return response(receipt);
      }
      if (sql === DATASET_RECONCILE_READ_SQL) {steps.push("readback");return response(receipt);}
      if (sql === SCHEDULED_DATASET_FINISH_SQL) {
        assert.deepEqual(params.slice(1,3),[x.writes[0].read.jobId,x.writes[0].read.fence]);
        closed = true; steps.push("closed"); return response(true);
      }
      assert.fail(sql);
    }};},
  });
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
    if(sql.includes("operations.refresh_publication"))return response("00000000-0000-4000-8000-000000000001");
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
    if(sql.includes("record_shopify_admin_quota_feedback"))return result(true);
    return previous?.(sql,args);
  };
  f.options.fetchFn=async(url,init)=>{
    if(new URL(url).hostname!==shopDomain)return send(url,init);
    const {query,variables}=JSON.parse(init.body);
    assert.equal(init.headers.get("x-shopify-access-token"),"offline-only");
    assert.equal(f.x.f.state.phase,"request_intent");

    const shop={id:shopId,myshopifyDomain:shopDomain};
    let data;
    if(query===SHOPIFY_PERMISSION_SCOPES_QUERY){
      seen.push("scope");
      data={shop,currentAppInstallation:{id:"gid://shopify/AppInstallation/42",accessScopes:[{handle:"read_products"}]}};
    }else{
      const id=variables.productId.split("/").at(-1);
      seen.push(id);
      assert.equal(variables.variantId,"gid://shopify/ProductVariant/"+id);
      const parent=legacyResourceId=>({id:"gid://shopify/Product/"+legacyResourceId,legacyResourceId});
      data={shop,product:id==="101"?parent("101"):null,
        productVariant:id==="202"?{id:variables.variantId,legacyResourceId:"202",product:parent("102")}:null};
    }

    return Response.json({data,extensions:{cost:{requestedQueryCost:5,actualQueryCost:4,
      throttleStatus:{maximumAvailable:1000,currentlyAvailable:996,restoreRate:50}}}});
  };
  const requests=[];
  x.hooks.fetch=u=>{
    if(u.hostname!=="graph.facebook.com")return;
    requests.push(u.pathname);
    if(!u.pathname.endsWith("/insights"))return;
    const product=u.searchParams.has("breakdowns");
    const row=(ad,product_id,clicks)=> {
      const purchased=sale && ad==="13" && (!product || product_id==="202");
      const action_type=product?"onsite_web_purchase":"offsite_conversion.fb_pixel_purchase";
      return {account_id:"123",campaign_id:"11",adset_id:"12",ad_id:ad,date_start:day,date_stop:day,
        impressions:String(100*clicks),spend:String(2*clicks),
        ...(product ? {clicks:String(clicks)} : {outbound_clicks:[{action_type:"outbound_click",value:String(clicks)}]}),
        ...(product?{product_id}:{}),actions:[{action_type,value:purchased?"1":"0"}],action_values:[{action_type,value:purchased?"80":"0"}]};
    };
    return Response.json({data:product?[row("13","101",3),row("13","202",2),row("14","101",1)]
      :[row("13",null,5),row("14",null,1)]});
  };
  if (sale) {
    const run=createMetaDailyRefreshExecution({...x.options,datasetPoolFactory,
      async deliver(){steps.push("handoff");return true;}});
    const result=await run.run();
    assert.equal(result.status,"awaiting_dataset");
    assert.equal(result.datasetReason,"meta_sale_evidence_unresolved");
    assert.deepEqual(seen.sort(),["101","202","scope"]);
    assert.deepEqual(steps,[]);
    return;
  }
  const result=await executeProductsResume(job("meta",x.plan.target),{...x.options,datasetPoolFactory,
    async deliver({receipt}){assert.ok(closed&&receipt.jobCompleted);steps.push("handoff");return true;}});
  assert.equal(result,"delivered",JSON.stringify({result,requests,seen,steps}));
  assert.deepEqual(steps,["write","readback","closed","handoff"]);
  assert.deepEqual(seen.sort(),["101","202","scope"]);
  assert.ok(requests.every(path=>/\/(insights|debug_token)$/.test(path)));
  const products=written.filter(r=>r.table==="cpd_product_performance_facts").map(r=>r.row);
  assert.equal(products.length,3);
  assert.deepEqual(products.map(row=>{
    const verified=readMetaIntentShopifyProduct(row);
    return [row.channel_id,verified.product_id,verified.variant_id,Number(row.click),Number(row.spend_value)];
  }).sort(),[["13","101",null,3,6],["13","102","202",2,4],["14","101",null,1,2]]);
  const ads=written.filter(r=>r.table==="pd_facts").map(r=>r.row);
  assert.deepEqual(ads.map(r=>[r.entity_id,Number(r.ad_click),Number(r.spend_value)]).sort(),[["13",5,10],["14",1,2]]);
});
