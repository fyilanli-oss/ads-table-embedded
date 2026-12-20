import {checkSearchDataset} from "../tools/eo07a-conversions-525-matrix.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {datasetSourceBindingFixture,googleDatasetNativeRows} from "./fixtures/dataset-source-binding-fixture.js";
import {searchOnlyDay,googleCostResponses,googleResponses,klaviyoIdentity,klaviyoResponse} from "../tools/eo07a-conversions-native-fixture.mjs";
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


import {readFileSync} from "node:fs";
async function googleMatrixSource(day, {omittedTotal,googleStorageMaxBytes}={}){
  const dateWindow={start:day,end:day};
  const queries={...buildGoogleReportingQueries({dateWindow,pmaxDatedSales:true,campaignFeedTypes:true}),
    [GOOGLE_CATALOG_USAGE_FAMILY]:buildGoogleCatalogUsageQuery(dateWindow)};
  const x=await datasetSourceBindingFixture("google_ads",{googleDailyReport:true,googleStorageMaxBytes,nativeCapture:{window:{from:day,to:day},
    observation:{observedAt:day+"T12:00:00Z",completedAt:day+"T12:00:01Z"},read(owner){
    const accountId=owner.accountId,responses=googleCostResponses(accountId,day,day,true).responses;
    if(omittedTotal){
      const traffic=responses.search_ad_channel_daily.find(r=>r.adGroup.id==="16");
      delete traffic.metrics[omittedTotal];
    }
    const pages=family=>{
      const rows=responses[family]??(family==="account_identity"?googleDatasetNativeRows(family,accountId):[]);
      const size=googleStorageMaxBytes?2:Math.max(rows.length,1);
      return Array.from({length:Math.max(1,Math.ceil(rows.length/size))},(_,ordinal)=>{
        const end=(ordinal+1)*size;
        const body={results:rows.slice(ordinal*size,end),nextPageToken:end<rows.length?String(end):undefined};
        return projectGoogleRawPage(parseGoogleRawJson(JSON.stringify(body)),
          {family,query:queries[family],ordinal,accountId,requestId:"synthetic"});
      });
    };
    return [{dataset:"account_performance",pages:[...GOOGLE_REPORTING_QUERY_FAMILIES.slice(0,9),GOOGLE_CATALOG_USAGE_FAMILY].flatMap(pages)},
      {dataset:"product_performance",pages:GOOGLE_DAILY_PRODUCT_QUERY_FAMILIES.flatMap(pages)}];
  }}});
  return readStoredDatasetSources(x);
}
for(const day of ["2026-12-12","2026-12-13","2026-12-14","2026-12-15"])test("Google #525 native "+day,async()=>{
  const source=await googleMatrixSource(day);
  const result=projectStoredGoogleDataset(source);
  assert.deepEqual(result.holds,[]);
  const search=result.rows.filter(x=>x.row.campaign_type==="SEARCH");
  checkSearchDataset(day,search.map(({table,row})=>({...row,table_name:table,catalog_evidence:row.provenance.catalog_evidence,
    ...(table==="pd_facts"?{channel_id:row.parent_entity_id,sales_value:row.purchase_value}:{})})),{sameDay:true});
  if(day==="2026-12-13"){
    const ads=result.rows.filter(x=>x.table==="pd_facts"&&x.row.campaign_type==="SEARCH").map(x=>x.row);
    const ad=ads.find(r=>r.entity_id==="916");
    const actions=source.datasets.find(d=>d.dataset==="account_performance").pages
      .find(p=>p.family==="search_ad_conversion_action_daily");
    assert.ok(!actions.payload.records.some(r=>r.fields.some(f=>f.field==="ad_group_ad.ad.id"&&f.value==="916")));
    assert.deepEqual([ad.ad_click,ad.spend_value,ad.purchase_value,ad.purchase],["10","10","0",null]);
    assert.equal(ad.observation_state.purchase_value,"present");
    assert.ok(ad.provenance.sources.some(s=>s.page_id===actions.ref.page_id));
    assert.equal(ads.find(r=>r.entity_id==="918").purchase_value,"80");
    assert.equal(ads.find(r=>r.entity_id==="915").purchase_value,"60");
  }
  const sold=result.rows.filter(x=>x.table==="cpd_product_sales_facts").map(x=>x.row);
  const expected=day.endsWith("15")?searchOnlyDay.googleCart:JSON.parse(readFileSync(new URL("./fixtures/Conversions-525-USD-01.json", import.meta.url))).googleCart.filter(c=>c.date===day);
  assert.equal(sold.length,expected.length);
  assert.equal(sold.reduce((n,r)=>n+Number(r.sales_value),0),expected.reduce((n,r)=>n+r.revenueMicros/1e6,0));
  const groups=sold.filter(r=>r.campaign_type==="PERFORMANCE_MAX").map(r=>r.channel_id);
  if(day.endsWith("15")){
    assert.ok(result.rows.every(({row})=>row.campaign_type==="SEARCH"));
    assert.deepEqual(sold.map(r=>r.channel_id).sort(),["81","91"]);
    assert.equal(result.rows.filter(x=>x.table==="pd_facts").length,2);
  }else if(day.endsWith("14"))assert.deepEqual(groups,[null]);
  else assert.ok(groups.length && groups.every(Boolean));
});
for(const day of ["2026-12-12","2026-12-13"])test("Google #525 daily package boundaries preserve all report facts "+day,async()=>{
  const single=await googleMatrixSource(day);
  const multi=await googleMatrixSource(day,{googleStorageMaxBytes:18000});
  const expected=projectStoredGoogleDataset(single);
  const actual=projectStoredGoogleDataset(multi,{googleDailyPackages:true});
  assert.deepEqual(actual.holds,[]);
  for(const dataset of multi.datasets){
    assert.ok(dataset.packageReceipts?.length>1,dataset.dataset);
    assert.equal(dataset.receipt.sourceState,"partial");
  }
  const facts=result=>result.rows.map(({table,row:{provenance,source_batch_id,...values}})=>({table,...values}));
  assert.ok(expected.rows.length>0 && expected.rows.every(({row})=>row.source_completeness==="complete"));
  assert.deepEqual(facts(actual),facts(expected));
});
test("Google #525 verified Search zero survives storage packaging without rewriting receipt status",async()=>{
  const source=await googleMatrixSource("2026-12-13",{googleStorageMaxBytes:18000});
  const account=source.datasets.find(d=>d.dataset==="account_performance");
  assert.ok(account.packageReceipts?.length>1);
  const ad=projectStoredGoogleDataset(source).rows.find(x=>x.table==="pd_facts"&&x.row.entity_id==="916").row;
  assert.deepEqual([ad.source_completeness,ad.purchase_value,ad.purchase],["partial","0",null]);
});
for(const omitted of ["conversions","conversionsValue"])test("Google #525 Search missing "+omitted+" stays missing",async()=>{
  for(const googleStorageMaxBytes of [undefined,18000]){
    const source=await googleMatrixSource("2026-12-13",{omittedTotal:omitted,googleStorageMaxBytes});
    const result=projectStoredGoogleDataset(source,{googleDailyPackages:true});
    const ad=result.rows.find(x=>x.table==="pd_facts"&&x.row.entity_id==="916").row;
    assert.deepEqual([ad.spend_value,ad.purchase_value,ad.observation_state.purchase_value],["10",null,"missing"]);
  }
});
test("Klaviyo #525 capture 13-17 December including earlier sends",async()=>{
 const sample=JSON.parse(readFileSync(new URL("./fixtures/Conversions-525-USD-01.json",import.meta.url)));
 const history=new Map();
 for (const n of [13,14,15,16,17]){
  const day="2026-12-"+n;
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
      includeProductIntent:true,canReadIntentOpen:()=>true,canVerifyIntentCampaign:true,
      loadHistoricalSends:async ids=>ids.filter(id=>history.has(id)).map(id=>[id,history.get(id)]),
      now:()=>Date.parse("2026-12-19T12:00:00Z"),guard:async()=>{},transport,dailyReport:true,includeMobileClicks:true,linkClickScopes:["events:read","metrics:read"],
      pacerFactory:()=>async()=>{},onDataset:async d=>{assert.equal(d.complete,true);datasets.push(d);
        for(const p of d.pages)for(const {id,...entry} of p.interactionSends??[])history.set(id,entry);}});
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
  assert.equal(sales.length,({13:12,14:0,15:1,16:0,17:1})[n]);
  assert.equal(clicks.flat().reduce((a,c)=>a+Number(c.clicks),0),sample.links.filter(l=>l.clickDate===day).reduce((a,l)=>a+l.clicks,0));
  if(n===13){
    assert.equal(sales.filter(s=>s.row.native_sales_metrics?.klaviyo_open_sale).length,1);
    assert.equal(sales.filter(s=>s.row.sales_role_evidence?.reason==="attribution_not_observed").length,1);
    assert.equal(clicks.flat().filter(c=>!c.productId).length,1);
  }
  if(n===17)assert.equal(sales[0].row.native_sales_metrics.klaviyo_intent_send_date,"2026-12-14");
 }
});
