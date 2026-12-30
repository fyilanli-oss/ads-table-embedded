import assert from "node:assert/strict";
import test from "node:test";
import {googleRawDatasetsFixture} from "./fixtures/google-raw-datasets-fixture.js";
import {createGoogleRawCaptureExecution,readGoogleRawCapturePlan} from "../app/lib/refresh/google-raw-server.server.js";
import {handleGoogleRawCaptureRequest} from "../app/lib/refresh/google-raw-request.server.js";
import {createConfiguredSourceEvidenceCipher} from "../app/lib/database/source-evidence-config.server.js";
import {sourcePayloadHash} from "../app/lib/database/source-evidence-store.server.js";
import {projectGoogleConversionFacts} from "../app/lib/reporting/google-product-conversions.server.js";
import {summarizeConversions} from "../app/lib/reporting/conversion-metrics.server.js";
import {projectShopifyConversionsDraft} from "../app/lib/reporting/shopify-conversions-draft.server.js";
import {DATASET_RECONCILE_READ_SQL, SCHEDULED_DATASET_RECONCILE_SQL, SCHEDULED_DATASET_FINISH_SQL,
  reconcileStoredDatasetSources} from "../app/lib/database/dataset-reconciliation.server.js";
import {parseGoogleRawJson,projectGoogleRawPage} from "../app/lib/providers/google-raw-projection.server.js";

for(const lost of [false,true])test("Google package writes preserve per-package acknowledgement state: "+lost,async()=>{
 const x=googleRawDatasetsFixture();x.plan.storageLimits.maxRows=5;x.setPlan();let commits=0;
 x.hooks.source=(sql)=>{if(sql.startsWith("select evidence.commit_google_dataset_source(")&&++commits===2&&lost)throw Error("lost second acknowledgement");};
 const e=createGoogleRawCaptureExecution(x.options),r=await e.run();await e.close();
 if(lost){assert.equal(r.status,"unconfirmed");assert.equal(r.sourceStored,null);assert.equal(commits,2);assert.equal(x.writes.length,1);}
 else{assert.equal(r.status,"partial");assert.equal(r.datasets.account_performance.packageReceipts.length,2);assert.equal(r.datasets.product_performance.packageReceipts.length,2);}
});

test("Google total capture permits 2000 rows while envelope bounds stay at 1000",()=>{
 const x=googleRawDatasetsFixture();x.plan.limits.maxRows=2000;x.setPlan();
 const plan=readGoogleRawCapturePlan(x.environment,x.options.now());
 assert.equal(plan.limits.maxRows,2000);assert.equal(plan.storageLimits.maxRows,1000);
 x.plan.limits.maxRows=2001;x.setPlan();assert.throws(()=>readGoogleRawCapturePlan(x.environment,x.options.now()));
 x.plan.limits.maxRows=2000;x.plan.storageLimits.maxRows=1001;x.setPlan();
 assert.throws(()=>readGoogleRawCapturePlan(x.environment,x.options.now()));
 assert.equal(x.calls.length,0);assert.equal(x.f.http.length,0);
});

test("Google envelope ceiling is 2 MiB while HTTP response bytes stay at 1 MiB",()=>{
 const x=googleRawDatasetsFixture();x.plan.storageLimits.maxBytes=2097152;x.setPlan();
 assert.equal(readGoogleRawCapturePlan(x.environment,x.options.now()).storageLimits.maxBytes,2097152);
 x.plan.storageLimits.maxBytes=2097153;x.setPlan();assert.throws(()=>readGoogleRawCapturePlan(x.environment,x.options.now()));
 x.plan.storageLimits.maxBytes=2097152;x.plan.limits.maxBytes=1048577;x.setPlan();
 assert.throws(()=>readGoogleRawCapturePlan(x.environment,x.options.now()));
 assert.equal(x.calls.length,0);assert.equal(x.f.http.length,0);
});

test("the intact 499-sale native page still rejects the old 1 MiB envelope limit",async()=>{
 const x=googleRawDatasetsFixture({googleProducts:500,googleSalesProducts:499});
 x.plan.limits.maxRows=2000;x.plan.storageLimits.maxBytes=1048576;x.setPlan();
 const e=createGoogleRawCaptureExecution(x.options),r=await e.run();await e.close();
 assert.equal(r.status,"unconfirmed");assert.equal(r.datasets.account_performance.status,"stored");
 assert.notEqual(r.datasets.product_performance.status,"stored");assert.equal(r.empty,null);
});

test("an explicit 1000-row capture plan still stops the 1501-native-row workload",async()=>{
 const x=googleRawDatasetsFixture({googleProducts:500,googleSalesProducts:499});
 const e=createGoogleRawCaptureExecution(x.options);const r=await e.run();await e.close();
 assert.equal(r.reason,"row_limit");assert.equal(r.datasets.product_performance.status,"failed");
 assert.equal(r.datasets.account_performance.status,"stored");assert.equal(r.datasets.merchant_identity.status,"not_attempted");
 assert.equal(r.recordCount,null);assert.equal(r.empty,null);
 assert.equal(x.writes.length,1);assert.equal(x.f.http.filter(u=>u.hostname==="googleads.googleapis.com").length,12);
});

for(const merchant of [false,true])test("three fixed datasets: successful Ads zero; Merchant "+(merchant?"complete":"absent is not zero"),async()=>{
 const x=googleRawDatasetsFixture({merchant}),e=createGoogleRawCaptureExecution(x.options),r=await e.run();await e.close();
 assert.equal(r.status,merchant?"stored":"partial",JSON.stringify({r,sql:x.calls.map(c=>c.sql)}));
 assert.equal(r.datasets.account_performance.recordCount,0);assert.equal(r.datasets.product_performance.recordCount,0);
 assert.equal(r.datasets.merchant_identity.status,merchant?"stored":"unavailable");assert.equal(r.datasets.merchant_identity.recordCount,merchant?2:null);
 assert.equal(r.jobPaused,true);assert.equal(r.contentVerified,true);assert.equal(x.writes.length,3);
 assert.equal(x.writes[0].body.pages.length,9);assert.equal(x.writes[1].body.pages.length,8);
 assert.equal(x.writes[1].read.reportPlan,undefined);
 assert.ok(x.writes.every(w=>w.read.operationId===x.plan.target.operationId));
 assert.equal(x.writes[2].body.sourceState,merchant?"complete":"partial");
 assert.equal(x.f.http.filter(u=>u.hostname==="merchantapi.googleapis.com").length,merchant?1:0);
 assert.equal(x.f.http.filter(u=>u.hostname==="googleads.googleapis.com").length,merchant?19:18);
 await assert.rejects(e.run(),/EXECUTION_USED/);
 assert.doesNotMatch(JSON.stringify(r),/SYNTHETIC|ciphertext|access_token|refresh_token/);
});

test("synthetic Search catalogue segment passes through guarded native collection and encrypted readback when explicitly enabled", async () => {
 const x=googleRawDatasetsFixture();
 x.hooks.fetch=(url,init)=>{
  if(url.hostname!=="googleads.googleapis.com"||!JSON.parse(init.body).query.includes("segments.ad_using_product_data"))return;
  return Response.json({results:[{customer:{id:"123"},campaign:{id:"80",advertisingChannelType:"SEARCH"},
   segments:{date:"2026-11-01",adUsingProductData:false},metrics:{impressions:"20"}}]});
 };
 const execution=createGoogleRawCaptureExecution({...x.options,collectCatalogUsage:true});
 const result=await execution.run();await execution.close();
 assert.equal(result.status,"partial",JSON.stringify(result));
 assert.equal(result.datasets.account_performance.status,"stored");
 const w=x.writes[0],p=w.pages.find(page=>page.family==="search_campaign_catalog_usage_daily");
 const plain=createConfiguredSourceEvidenceCipher(x.environment).open({owner:w.owner,attemptId:w.attemptId,ordinal:0,page:p});
 assert.deepEqual(plain.records[0].fields.find(entry=>entry.field==="segments.ad_using_product_data"),
  {field:"segments.ad_using_product_data",value:false});
});

test("Google capture and scheduled Dataset write use the same dated PMax exact-filter sale", async () => {
 const x = googleRawDatasetsFixture({googleProducts:1});
 x.hooks.fetch = (url, init) => {
  if (url.hostname !== "googleads.googleapis.com") return;
  const {query} = JSON.parse(init.body);
  if (query.includes("FROM cart_data_sales_view") && query.includes("= 'PERFORMANCE_MAX'")) {
   return Response.json({results:[{customer:{id:"123"},campaign:{id:"10",advertisingChannelType:"PERFORMANCE_MAX"},
    segments:{date:"2026-11-01",productItemId:"item-1",productSoldItemId:"item-1",productMerchantId:"99",productFeedLabel:"US",productLanguage:"en"},
    metrics:{unitsSold:"2",revenueMicros:"12500000",leadUnitsSold:"2",leadRevenueMicros:"12500000"}}]});
  }
  if (!query.includes("FROM asset_group_product_group_view")) return;
  return Response.json({results:[{customer:{id:"123"},campaign:{id:"10",shoppingSetting:{merchantId:"99",feedLabel:"US"}},
   assetGroup:{id:"40"},assetGroupListingGroupFilter:{id:"80",type:"UNIT_INCLUDED",listingSource:"SHOPPING",
    caseValue:{productItemId:{value:"item-1"}}},segments:{date:"2026-11-01"},
   metrics:{leadUnitsSold:"2",leadRevenueMicros:"12500000"}}]});
 };
 const execution = createGoogleRawCaptureExecution(x.options);
 const result = await execution.run();
 await execution.close();
 assert.equal(result.datasets.product_performance?.status, "stored", JSON.stringify(result));
 const write = x.writes.find(entry => entry.read.dataset === "product_performance");
 const page = write.pages.find(entry => entry.family === "pmax_product_group_aggregate_daily");
 const captured = createConfiguredSourceEvidenceCipher(x.environment).open({owner:write.owner,attemptId:write.attemptId,ordinal:0,page});
 assert.deepEqual(Object.fromEntries(captured.records[0].fields.map(({field,value}) => [field,value])),
  {"customer.id":"123","campaign.id":"10","asset_group.id":"40","asset_group_listing_group_filter.id":"80",
   "campaign.shopping_setting.merchant_id":"99","campaign.shopping_setting.feed_label":"US",
   "asset_group_listing_group_filter.case_value.product_item_id.value":"item-1",
   "asset_group_listing_group_filter.type":"UNIT_INCLUDED","asset_group_listing_group_filter.listing_source":"SHOPPING",
   "metrics.lead_units_sold":"2","metrics.lead_revenue_micros":"12500000","segments.date":"2026-11-01"});

 await reconcileCapturedGoogle(x, rows => {
  const sales = rows.filter(({table,row}) => table === "cpd_product_sales_facts" && row.campaign_type === "PERFORMANCE_MAX");
  assert.deepEqual(sales.map(({row}) => [row.native_sold_product_id,row.channel_id,row.sales_quantity,row.sales_value]),
   [["item-1","40","2","12.5"]]);
 });
});

async function reconcileCapturedGoogle(x, assertRows) {
 let receipt, writtenRows;
 x.hooks.dataset = (sql, args) => {
  if (sql === SCHEDULED_DATASET_RECONCILE_SQL) {
   const write = JSON.parse(args[1]), context = JSON.parse(args[2]);
   writtenRows = write.rows;
   receipt = {status:"consumed",comparison:"matched",consumerReceipt:true,checkpointAdvanced:true,
    operationId:write.operationId,requestDigest:sourcePayloadHash({write,context}),rowCount:write.rows.length,revision:1};
   receipt.digest = sourcePayloadHash(receipt);
   return {rows:[{result:receipt}]};
  }
  if (sql === DATASET_RECONCILE_READ_SQL) return {rows:[{result:structuredClone(receipt)}]};
  if (sql === SCHEDULED_DATASET_FINISH_SQL) return {rows:[{result:args[3] === receipt.operationId && args[4] === receipt.digest}]};
 };
 const {jobId,fence,window} = x.writes.find(entry => entry.read.dataset === "product_performance").read;
 const dataset = await reconcileStoredDatasetSources({...x.datasetInputs(),scheduled:true,expectedRevision:0,
  admittedScope:{jobId,fence,...window}});
 assert.equal(dataset.jobCompleted,true);
 assertRows(writtenRows);
}

for (const pmaxPurchaseReady of [false,true]) test("normal Google capture reads Shopping and PMax Purchase, v3="+pmaxPurchaseReady, async () => {
 const x = googleRawDatasetsFixture({googleProducts:1,productIntentReady:true,pmaxPurchaseReady});
 const customer = {id:"123"}, date = "2026-11-01";
 const pmax = {customer, campaign:{id:"11",name:"PMax",advertisingChannelType:"PERFORMANCE_MAX"},
  segments:{date,productItemId:"pmax-item",productMerchantId:"99",productFeedLabel:"US",productLanguage:"en"}};
 x.hooks.fetch = (url, init) => {
  if (url.hostname !== "googleads.googleapis.com") return;
  const {query} = JSON.parse(init.body);
  assert.ok(!query.includes("segments.ad_using_product_data"));
  if (query.includes("FROM asset_group_product_group_view") && query.includes("= 'PURCHASE'")) {
   assert.equal(pmaxPurchaseReady,true);
   return Response.json({results:[{customer,campaign:{id:"11",shoppingSetting:{merchantId:"99",feedLabel:"US"}},
    assetGroup:{id:"40"},assetGroupListingGroupFilter:{id:"41",type:"UNIT_INCLUDED",listingSource:"SHOPPING",caseValue:{productItemId:{value:"pmax-item"}}},
    segments:{date,conversionActionCategory:"PURCHASE"},metrics:{conversions:"1.5"}}]});
  }
  if (query.includes("FROM shopping_performance_view")) {
   if (query.includes("segments.conversion_action_category")) {
    if (query.includes("= 'PERFORMANCE_MAX'")) return Response.json({results:[{...pmax,
     segments:{...pmax.segments,conversionActionCategory:"PURCHASE"},metrics:{conversions:"1.5"}}]});
    return Response.json({results:[{customer,campaign:{id:"10",advertisingChannelType:"SHOPPING"},adGroup:{id:"20"},
     segments:{date,productItemId:"product-1",productMerchantId:"99",productFeedLabel:"US",conversionActionCategory:"PURCHASE"},
     metrics:{conversions:"2"}}]});
   }
   if (query.includes("= 'PERFORMANCE_MAX'")) return Response.json({results:[{...pmax,
    metrics:{impressions:"7",clicks:"2",costMicros:"2000000"}}]});
   return Response.json({results:[{customer,campaign:{id:"10",name:"Shopping",advertisingChannelType:"SHOPPING"},
    adGroup:{id:"20"},segments:{date,productItemId:"product-1",productMerchantId:"99",productFeedLabel:"US"},
    metrics:{impressions:"7",clicks:"2",costMicros:"1230000"}}]});
  }
  if (query.includes("FROM cart_data_sales_view") && query.includes("= 'PERFORMANCE_MAX'")) {
   return Response.json({results:[{...pmax,segments:{...pmax.segments,productSoldItemId:"pmax-item"},
    metrics:{unitsSold:"4",revenueMicros:"30000000",leadUnitsSold:"4",leadRevenueMicros:"30000000"}}]});
  }
 };
 const execution = createGoogleRawCaptureExecution(x.options);
 const result = await execution.run();
 await execution.close();
 assert.equal(result.datasets.product_performance?.status, "stored", JSON.stringify(result));
 assert.equal(x.writes.find(entry => entry.read.dataset === "product_performance").read.reportPlan,pmaxPurchaseReady?"google-daily-product-purchase-v3":"google-daily-product-intent-v2");
 await reconcileCapturedGoogle(x, rows => {
  const reportRows = rows.filter(({table,row}) => table !== "pd_facts" || row.campaign_type === "SEARCH");
  const conversionsFacts = reportRows.map(({table,row}) => ({
   ...row, table_name:table, intent_counts:table === "cpd_product_performance_facts" ? row.metric_extensions : null,
   channel_id:table === "pd_facts" ? row.parent_entity_id : row.channel_id,
   channel_type:table === "pd_facts" ? row.parent_entity_type : row.channel_type,
   sales_quantity:table === "pd_facts" ? row.purchase : row.sales_quantity,
   sales_value:table === "pd_facts" ? row.purchase_value : row.sales_value,
   catalog_evidence:row.provenance.catalog_evidence,
   pmax_purchase_asset_group_id:row.provenance.pmax_purchase_asset_group?.channelId,
   pmax_purchase_report:pmaxPurchaseReady&&row.campaign_type==="PERFORMANCE_MAX",
  }));
  const {product,channel} = projectGoogleConversionFacts(conversionsFacts);
  const summary = summarizeConversions(product,channel);
  const draft = projectShopifyConversionsDraft(summary);
  assert.deepEqual(draft.product.map(({attributes}) =>
   [attributes.product,attributes.conversion_purchase_count,attributes.quantity_ordered_count]),
  pmaxPurchaseReady ? [["product-1",undefined,2],["pmax-item",undefined,4],["pmax-item",undefined,undefined]]
   : [["product-1",undefined,2],["pmax-item",undefined,4]]);
  assert.ok(draft.channel.every(({attributes}) => !Object.hasOwn(attributes,"purchase_count")));
 });
});

test("nonempty performance is encrypted; exact decimal and unsafe integer lexical tokens survive decrypt",async()=>{
 const x=googleRawDatasetsFixture();x.hooks.fetch=(u,init)=>{
  if(u.hostname==="googleads.googleapis.com"&&JSON.parse(init.body).query.includes("FROM ad_group_ad")&&!JSON.parse(init.body).query.includes("conversion_action"))
   return new Response('{"results":[{"customer":{"id":"123"},"metrics":{"costMicros":9007199254740993,"conversionsValue":0.1234567890123456789},"segments":{"date":"2026-11-01"}}]}',{headers:{"content-type":"application/json"}});
 };
 const r=await createGoogleRawCaptureExecution(x.options).run();assert.equal(r.status,"partial",JSON.stringify(r));assert.equal(r.datasets.account_performance.recordCount,1);
 const w=x.writes[0],cipher=createConfiguredSourceEvidenceCipher(x.environment),page=w.pages.find(p=>p.family==="search_ad_channel_daily");
 const plain=cipher.open({owner:w.owner,attemptId:w.attemptId,ordinal:0,page});
 assert.deepEqual(plain.records[0].fields.find(f=>f.field==="metrics.cost_micros").value,{jsonNumber:"9007199254740993"});
 assert.deepEqual(plain.records[0].fields.find(f=>f.field==="metrics.conversions_value").value,{jsonNumber:"0.1234567890123456789"});
 assert.ok(!JSON.stringify(w.body).includes("0.1234567890123456789"));
});

for(const mode of ["403","partial_page","wrong_account","oversize","lost_write","tampered_page","missing_page","extra_page","lost_receipt","authority_drift"])
test("first failure stops, retains known earlier envelopes and never claims zero: "+mode,async()=>{
 const x=googleRawDatasetsFixture();let calls=0,writeCalls=0;
 x.hooks.fetch=(u,init)=>{
  if(u.hostname!=="googleads.googleapis.com")return;calls++;const q=JSON.parse(init.body).query;
  if(calls===10){
   if(mode==="403")return Response.json({error:{message:"SYNTHETIC-PRIVATE"}},{status:403});
   if(mode==="partial_page")return Response.json({results:[],nextPageToken:"next"});
   if(mode==="wrong_account")return Response.json({results:[{customer:{id:"999"}}]});
   if(mode==="oversize")return new Response("x".repeat(1048577));
   if(mode==="authority_drift")x.f.authority.connectionVersion++;
  }
 };
 x.hooks.source=(sql,args)=>{
  if(sql.startsWith("select evidence.commit_google_dataset_source(")){writeCalls++;if(mode==="lost_write"&&writeCalls===2)throw Error("SYNTHETIC-LOST");}
  if(sql.startsWith("select evidence.read_source_receipt(")&&x.writes.length===2&&mode==="lost_receipt")return {rows:[{result:{status:"unknown"}}]};
  if(sql.startsWith("select evidence.read_source_pages(")&&x.writes.length===2){const w=x.writes.at(-1);
   if(mode==="missing_page")return {rows:[{result:[]}]};
   if(mode==="tampered_page"){w.pages[0].ciphertext="00";}
   if(mode==="extra_page"&&args[4]===1&&BigInt(args[3])>=BigInt(w.pages.at(-1).id))return {rows:[{result:[{...w.pages[0],id:"9999"}]}]};
  }
 };
 const r=await createGoogleRawCaptureExecution(x.options).run();assert.notEqual(r.status,"stored");assert.notEqual(r.status,"partial");assert.equal(r.recordCount,null);assert.equal(r.empty,null);
 assert.equal(r.datasets.account_performance.status,"stored",JSON.stringify(r));assert.equal(r.datasets.merchant_identity.status,"not_attempted");
 assert.ok(writeCalls<=2);assert.ok(calls<=17);
 if(mode==="403"){assert.equal(r.reason,"provider_permission_denied");assert.equal(r.datasets.product_performance.reason,"provider_permission_denied");}
 if(mode==="lost_write")assert.equal(x.calls.filter(c=>c.sql.startsWith("select evidence.read_source_receipt(")&&x.writes.some(w=>w.read.dataset==="product_performance"&&w.attemptId===c.args[1])).length,0);
});

test("server projection exposes separate partial state and safe content receipts",async()=>{
 const x=googleRawDatasetsFixture();Object.assign(x.environment,{VERCEL_ENV:"production",SHOPIFY_APP_URL:"https://embedded.adstable.app",ADSTABLE_GOOGLE_RAW_CAPTURE_SERVER_SECRET:"s".repeat(43)});
 const req=new Request("https://embedded.adstable.app/internal/google/raw-capture",{method:"POST",headers:{authorization:"Bearer "+"s".repeat(43),"content-type":"application/json"},body:JSON.stringify({operationId:x.options.operationId})});
 const response=await handleGoogleRawCaptureRequest(req,{environment:x.environment,now:x.options.now,createExecution:()=>createGoogleRawCaptureExecution(x.options)}),r=await response.json();
 assert.equal(response.status,207,JSON.stringify(r));assert.equal(r.complete,false);assert.equal(r.datasets.merchant_identity.empty,null);assert.equal(r.contentVerified,true);
 assert.doesNotMatch(JSON.stringify(r),/credential|token|ciphertext|SYNTHETIC/);
});

test("expired token is renewed once inside the admitted three-dataset job",async()=>{
 const x=googleRawDatasetsFixture();x.expire();const r=await createGoogleRawCaptureExecution(x.options).run();
 assert.equal(r.status,"partial",JSON.stringify(r));assert.equal(x.f.http.filter(u=>u.hostname==="oauth2.googleapis.com").length,1);
 assert.equal(x.calls.filter(c=>c.sql.startsWith("select * from integrations.commit_google_refresh_renewal(")).length,1);
 assert.equal(x.writes.length,3);
});
test("all pages use the same fixed query and stay in one linked dataset envelope",async()=>{
 const x=googleRawDatasetsFixture();x.plan.limits.maxPages=2;x.setPlan();let first=true;
 x.hooks.fetch=(u,init)=>{if(u.hostname!=="googleads.googleapis.com")return;const b=JSON.parse(init.body);
  if(b.query.includes("FROM customer")&&first){first=false;return Response.json({results:[],nextPageToken:"next",totalResultsCount:"0"});}
  if(b.query.includes("FROM customer")){assert.equal(b.pageToken,"next");return Response.json({results:[],totalResultsCount:"0"});}
 };
 const r=await createGoogleRawCaptureExecution(x.options).run();assert.equal(r.status,"partial",JSON.stringify(r));assert.equal(x.writes[0].body.pages.length,10);
 assert.equal(x.writes[0].body.pages.filter(p=>p.family==="account_identity").length,2);
});
for(const mode of ["wrong_date","total_mismatch","repeated_cursor","unlinked_target"])
 test("scope/completeness cannot be inferred from an HTTP200: "+mode,async()=>{
 const x=googleRawDatasetsFixture({merchant:mode==="unlinked_target"});x.plan.limits.maxPages=2;x.setPlan();
 x.hooks.fetch=(u,init)=>{if(u.hostname!=="googleads.googleapis.com")return;const q=JSON.parse(init.body).query;
  if(mode==="unlinked_target"&&q.includes("FROM product_link"))return Response.json({results:[]});
  if(mode==="total_mismatch"&&q.includes("FROM customer"))return Response.json({results:[],totalResultsCount:"2"});
  if(mode==="repeated_cursor"&&q.includes("FROM customer"))return Response.json({results:[],nextPageToken:"repeat"});
  if(mode==="wrong_date"&&q.includes("FROM ad_group_ad"))return Response.json({results:[{customer:{id:"123"},segments:{date:"2000-01-01"}}]});
 };
 const r=await createGoogleRawCaptureExecution(x.options).run();assert.notEqual(r.status,"stored");assert.notEqual(r.status,"partial");assert.equal(r.empty,null);
 assert.equal(x.f.http.filter(u=>u.hostname==="merchantapi.googleapis.com").length,0);
});

for(const text of ['{"results":[],"results":[]}','{"__proto__":{}}','{"x":01}','{"x":1} trailing'])
 test("strict source parser rejects conflicting/invalid JSON "+text,()=>assert.throws(()=>parseGoogleRawJson(text)));
test("unselected private fields cannot enter the source projection",()=>{
 const p=projectGoogleRawPage(parseGoogleRawJson('{"results":[{"customer":{"id":"123","email":"private"},"metrics":{"clicks":1}}]}'),{
  query:"SELECT customer.id, metrics.clicks FROM customer",accountId:"123",family:"account_identity",ordinal:0,requestId:null});
 assert.doesNotMatch(JSON.stringify(p),/private|email/);
});
for(const mode of ["extra_target","merchant_forgery","request_limit","pagination_limit","missing_version"])
 test("v2 plan is fixed, bounded and does not infer Merchant identity: "+mode,()=>{
 const x=googleRawDatasetsFixture();if(mode==="extra_target")x.plan.target.query="SELECT anything";
 if(mode==="merchant_forgery")x.plan.merchant={targetAccountId:"99"};if(mode==="request_limit")x.plan.limits.maxRequests=81;
 if(mode==="pagination_limit")x.plan.limits.maxPages=11;if(mode==="missing_version")delete x.plan.version;x.setPlan();
 assert.throws(()=>readGoogleRawCapturePlan(x.environment,x.options.now()));assert.equal(x.calls.length,0);
});

function linkedMerchants(ids) {
  return Response.json({results:ids.map(id=>({productLink:{
    resourceName:"customers/123/productLinks/"+id,productLinkId:id,type:"MERCHANT_CENTER",merchantCenter:{merchantCenterId:id},
  }}))});
}

async function merchantCapture({selected,planned=selected,links,automatic=false,quota=true,warning,denyProducts=false}) {
  const x=googleRawDatasetsFixture({merchant:true});
  // The execution plan, verified quota context and active selection are separate inputs.
  x.plan.merchant={...x.plan.merchant,targetAccountId:planned,bindingEpoch:planned==="99"?1:2};
  x.f.f.context.merchant={...x.plan.merchant};
  if(automatic)x.plan.merchant="active";
  const saves=[],preparations=[];
  x.setPlan();
  x.hooks.runtime=(sql,args)=>{
    if(sql.includes("current_google_merchant"))return {rows:[{
      selection_id:selected==="99"?"8":"9",merchant_id:selected,merchant_name:"Silver Jewelry",warning,
    }]};
    if(sql.includes("prepare_google_merchant_refresh")){
      preparations.push(args[5]);
      return {rows:[{merchant:quota?{...x.f.f.context.merchant}:null}]};
    }
    if(sql.includes("set_google_merchant_warning")){
      saves.push(args.slice(5));
      return {rows:[{saved:true}]};
    }
  };
  const queries=[],products=[];
  let index=0;
  x.hooks.fetch=(url,init)=>{
    if(url.hostname==="googleads.googleapis.com"){
      const {query}=JSON.parse(init.body);
      queries.push(query);
      if(query.includes("FROM product_link"))return linkedMerchants(links[index++]);
    }
    if(url.hostname==="merchantapi.googleapis.com"){
      products.push(url.pathname);
      if(denyProducts)return Response.json({error:{code:403,status:"PERMISSION_DENIED"}},{status:403});
      return Response.json({products:[{name:"accounts/"+selected+"/products/en~US~silver",offerId:"silver",
        feedLabel:"US",contentLanguage:"en",dataSource:"accounts/"+selected+"/dataSources/7"}]});
    }
  };
  const result=await createGoogleRawCaptureExecution(x.options).run();
  return {result,queries,products,writes:x.writes,saves,preparations,productPause:x.f.state.productPause,stopReason:x.f.state.stopReason};
}

test("C07.31 removing an unrelated Merchant before or during capture preserves the selected link",async()=>{
  for(const initial of [["99"],["97","99"]]){
    const {result,queries,products}=await merchantCapture({selected:"99",links:[initial,["99"]]});
    assert.equal(result.status,"stored",JSON.stringify(result));
    assert.match(queries[0],/FROM product_link/);
    assert.deepEqual(products,["/products/v1/accounts/99/products"]);
    assert.equal(queries.filter(q=>q.includes("FROM product_link")).length,2);
  }
});

test("C07.32 a fresh authorised plan uses the new Merchant, an obsolete job never contacts Google",async()=>{
  const links=[["97","99"],["97","99"]];
  const current=await merchantCapture({selected:"97",links});
  assert.equal(current.result.status,"stored",JSON.stringify(current.result));
  assert.deepEqual(current.products,["/products/v1/accounts/97/products"]);
  const productQueries=current.queries.filter(q=>q.includes("FROM shopping_performance_view"));
  assert.ok(productQueries.length>=2);
  assert.ok(productQueries.every(q=>q.endsWith("segments.product_merchant_id = 97")));
  const old=await merchantCapture({selected:"97",planned:"99",links});
  assert.equal(old.result.reason,"authority_required");
  assert.deepEqual([old.queries,old.products,old.writes],[[],[],[]]);
});

test("C07.30 a missing selected link stops before Ads data and storage, even if another Merchant remains",async()=>{
  for(const remaining of [["97"],[]]){
    const {result,queries,products,writes,saves,stopReason}=await merchantCapture({selected:"99",links:[remaining]});
    assert.equal(stopReason,"authority_check_failed_after_request");
    assert.equal(result.jobPaused,true);
    assert.equal(result.reservationMayExist,false);
    assert.equal(result.status,"stopped");
    assert.equal(result.reason,"merchant_target_not_linked");
    assert.equal(result.sourceStored,false);
    assert.equal(result.datasets.merchant_identity.status,"failed");
    assert.equal(queries.length,1);
    assert.match(queries[0],/FROM product_link/);
    assert.deepEqual([products,writes],[[],[]]);
    assert.deepEqual(saves,[["8","merchant_target_not_linked"]]);
  }
});

test("F02.14 Merchant product access denial pauses the job and a verified read clears the warning",async()=>{
  const args={selected:"99",links:[["99"],["99"]],automatic:true};
  const failed=await merchantCapture({...args,denyProducts:true});
  assert.equal(failed.products.length,1);
  assert.equal(failed.stopReason,"provider_permission_denied");
  assert.equal(failed.result.jobPaused,true);
  assert.equal(failed.result.reservationMayExist,false);
  assert.equal(failed.productPause[5],"8");
  assert.deepEqual(failed.saves,[]);
  const restored=await merchantCapture({...args,warning:"merchant_products_access_denied"});
  assert.equal(restored.result.datasets.merchant_identity.status,"stored");
  assert.deepEqual(restored.saves,[["8",null]]);
});

test("C07.32 fresh active job resolves the current Merchant once, then clears C07.30 after a linked read",async()=>{
  const args={selected:"97",links:[["99","97"],["97"]],automatic:true};
  const fresh=await merchantCapture({...args,warning:"merchant_target_not_linked"});
  assert.equal(fresh.result.status,"stored",JSON.stringify(fresh.result));
  assert.deepEqual(fresh.preparations,["9"]);
  assert.deepEqual(fresh.products,["/products/v1/accounts/97/products"]);
  assert.deepEqual(fresh.saves,[["9",null]]);
  const blocked=await merchantCapture({...args,quota:false});
  assert.equal(blocked.result.status,"stopped");
  assert.deepEqual(blocked.preparations,["9"]);
  assert.deepEqual([blocked.queries,blocked.products,blocked.writes,blocked.saves],[[],[],[],[]]);
});
