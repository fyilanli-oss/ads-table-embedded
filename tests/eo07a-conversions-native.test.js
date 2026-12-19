import test from "node:test";
import assert from "node:assert/strict";
import {datasetSourceBindingFixture,googleDatasetNativeRows} from "./fixtures/dataset-source-binding-fixture.js";
import {googleCostResponses,googleResponses,klaviyoIdentity,klaviyoResponse} from "../tools/eo07a-conversions-native-fixture.mjs";
import {readStoredDatasetSources} from "../app/lib/database/dataset-source-reader.server.js";
import {projectStoredGoogleDataset} from "../app/lib/providers/stored-dataset-projection.server.js";
import {projectStoredKlaviyoDataset} from "../app/lib/providers/stored-klaviyo-dataset.server.js";
import {bindKlaviyoClickShopifyProducts,bindKlaviyoSaleShopifyProducts} from "../app/lib/database/klaviyo-click-product-binding.server.js";
import {collectKlaviyoRawDatasets} from "../app/lib/refresh/klaviyo-raw-collection.server.js";
import {createQuotaManagedFetch} from "../app/lib/refresh/quota-native-fetch.server.js";
import {quotaRouteIdentity} from "../app/lib/refresh/quota-scope-resolver.server.js";
import {parseGoogleRawJson,projectGoogleRawPage} from "../app/lib/providers/google-raw-projection.server.js";
import {buildGoogleReportingQueries,buildGoogleCatalogUsageQuery,GOOGLE_CATALOG_USAGE_FAMILY,GOOGLE_REPORTING_QUERY_FAMILIES,GOOGLE_DAILY_PRODUCT_QUERY_FAMILIES} from "../app/lib/providers/google-reporting.server.js";

// Actual capture, encryption, decryption and Dataset projection. SQL receipts
// here are in memory. Only the staged F01 probe can attest PostgreSQL delivery.
for(const cost of [false,true])test("Google USD raw to dated facts "+(cost?"cost-only offers":"four campaign routes"),async()=>{
  const day="2026-11-01",dateWindow={start:day,end:day};
  const queries={...buildGoogleReportingQueries({dateWindow,pmaxDatedSales:true,campaignFeedTypes:true}),
    [GOOGLE_CATALOG_USAGE_FAMILY]:buildGoogleCatalogUsageQuery(dateWindow)};
  const x=await datasetSourceBindingFixture("google_ads",{googleDailyReport:true,nativeCapture:{read(owner){
    const accountId=owner.accountId,responses=cost?googleCostResponses(accountId,day).responses:googleResponses(accountId,day);
    const page=family=>projectGoogleRawPage(parseGoogleRawJson(JSON.stringify({results:responses[family]
      ??(family==="account_identity"?googleDatasetNativeRows(family,accountId):[])})),
      {family,query:queries[family],ordinal:0,accountId,requestId:"synthetic"});
    return [{dataset:"account_performance",pages:[...GOOGLE_REPORTING_QUERY_FAMILIES.slice(0,9),GOOGLE_CATALOG_USAGE_FAMILY].map(page)},
      {dataset:"product_performance",pages:GOOGLE_DAILY_PRODUCT_QUERY_FAMILIES.map(page)}];
  }}});
  const result=projectStoredGoogleDataset(await readStoredDatasetSources(x));
  assert.deepEqual(result.holds,[]);
  const sold=result.rows.filter(x=>x.table==="cpd_product_sales_facts").map(x=>x.row);
  if(cost){
    assert.equal(sold.length,6);
    assert.equal(sold.reduce((n,r)=>n+Number(r.sales_value),0),325);
    const traffic=result.rows.filter(x=>x.table==="cpd_product_performance_facts");
    assert.equal(traffic.length,8);
    assert.equal(traffic.reduce((n,x)=>n+Number(x.row.spend_value),0),79);
    assert.ok(sold.filter(r=>r.root_entity_id==="1").every(r=>r.channel_id==="11"));
    return;
  }
  assert.equal(sold.length,4);
  assert.equal(sold.reduce((n,r)=>n+Number(r.sales_quantity),0),8);
  assert.equal(sold.find(r=>r.root_entity_id==="11").channel_id,"40");
});

for(const day of ["2026-12-12","2026-12-18"])test("Klaviyo USD native clicks and sales "+day,async()=>{
  const window={from:day,to:day},pages=[];
  const x=await datasetSourceBindingFixture("klaviyo",{nativeCapture:{window,async read(owner){
    const datasets=[];
    const context={provider:"klaviyo",clientScopeKey:"a".repeat(64),connectionScopeKey:"b".repeat(64),
      connectionEpoch:1,accountId:owner.accountId,organizationId:null,apiVersion:"2026-10-15"};
    const transport=createQuotaManagedFetch({provider:"klaviyo",lane:"background",
      resolveOperation:descriptor=>quotaRouteIdentity(context,descriptor).routeKey,
      guard:{async execute({beforeDispatch,run}){
        assert.equal(await beforeDispatch(),true);
        const result=await run();
        assert.equal(result.outcome,"success");
        return {status:"returned",value:result.value};
      }},
      async fetchFn(url){
        const response=klaviyoResponse(url,owner,day,day);
        if(new URL(url).searchParams.get("filter")?.includes("'email'")){
          const {data}=await response.clone().json();
          pages.push(new Set(data.map(e=>JSON.stringify([e.attributes.event_properties.$message,e.attributes.event_properties.URL]))).size);
        }
        return response;
      }});
    await collectKlaviyoRawDatasets({accessToken:"SYNTHETIC",accountId:owner.accountId,source:{timezone:"UTC",currency:"USD"},
      window,limits:{maxPages:10,maxRows:2000,maxBytes:1048576},signal:new AbortController().signal,
      now:()=>Date.parse("2026-12-19T12:00:00Z"),guard:async()=>{},transport,dailyReport:true,includeMobileClicks:true,linkClickScopes:["events:read","metrics:read"],
      pacerFactory:()=>async()=>{},onDataset:async d=>{assert.equal(d.complete,true);datasets.push(d);}});
    return datasets;
  }}});
  const source=await readStoredDatasetSources(x);
  const {rows,holds}=projectStoredKlaviyoDataset(source);
  assert.deepEqual(holds,[]);
  const identity=klaviyoIdentity(x.owner,day);
  for(const bind of [bindKlaviyoClickShopifyProducts,bindKlaviyoSaleShopifyProducts])
    await bind(source,rows,identity,()=>{},new AbortController().signal);
  const clicks=rows.filter(({row})=>row.entity_type==="klaviyo_link_clicks").map(({row})=>row.metric_extensions.rows);
  const sales=rows.filter(({table})=>table==="cpd_product_sales_facts");
  const paged=day==="2026-12-18";
  assert.deepEqual(pages,paged?[30,21]:[4]);
  // Three media were read. 18 December has no mobile clicks.
  const deliveries=rows.filter(({row})=>row.entity_type==="klaviyo_link_clicks");
  assert.deepEqual(deliveries.map(({row})=>[row.entity_id,row.metric_extensions.rows.length]),
    paged?[["0",50],["1",1],["sms:0",0],["whatsapp:0",0]]:[["0",4],["sms:0",8],["whatsapp:0",4]]);
  for(const click of clicks.flat())assert.ok(click.productId);
  assert.equal(clicks.flat().reduce((n,r)=>n+Number(r.clicks),0),paged?272:285);
  assert.equal(sales.length,paged?2:24);
  for(const {row} of sales)assert.ok(row.product_context.shopify_sale_product?.product_title);
});
