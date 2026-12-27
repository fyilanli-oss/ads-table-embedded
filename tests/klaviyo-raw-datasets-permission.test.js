import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import test from "node:test";
import {klaviyoRawDatasetsFixture} from "./fixtures/klaviyo-raw-datasets-fixture.js";
import {createKlaviyoRawCaptureExecution,readKlaviyoRawCapturePlan} from "../app/lib/refresh/klaviyo-raw-server.server.js";
import {createConfiguredSourceEvidenceCipher} from "../app/lib/database/source-evidence-config.server.js";
import {prepareKlaviyoRawDatasetPackages} from "../app/lib/database/klaviyo-dataset-source-store.server.js";
import {collectKlaviyoRawDatasets, createKlaviyoRawPacer} from "../app/lib/refresh/klaviyo-raw-collection.server.js";
import {klaviyoClickDestination} from "../app/lib/providers/klaviyo-click-source.server.js";
import {KLAVIYO_CATALOG_QUERY, verifyKlaviyoClickProducts} from "../app/lib/shopify/klaviyo-click-product-verification.server.js";
import {datasetSourceBindingFixture} from "./fixtures/dataset-source-binding-fixture.js";
import {bindStoredDatasetSources} from "../app/lib/database/dataset-source-binding.server.js";
import {shopifyAdminIdentityFamily} from "../app/lib/refresh/shopify-admin-identity-quota.server.js";
const metrics=names=>Response.json({data:names.map((name,i)=>({type:"metric",id:"m"+i,attributes:{name,integration:{name:"Shopify"}}})),links:{next:null}});
test("Klaviyo refresh and Dataset keep the two send dates of same-day clicks",async()=>{
 const fixture=klaviyoRawDatasetsFixture({linkClicksReady:true});
 const {target}=fixture.plan,day=target.window.from;
 const priorDay=new Date(Date.parse(day+"T00:00:00Z")-86400000).toISOString().slice(0,10);
 const lotus="https://store.example/products/lotus";
 const collection="https://store.example/collections/bracelets";
 const clickRequests=[];
 fixture.hooks.fetch=url=>{
  if(url.pathname==="/api/metrics"&&url.searchParams.get("filter")==="equals(integration.name,'Klaviyo')"){
   return Response.json({data:[{type:"metric",id:"clicked-native",attributes:{name:"Clicked Email",integration:{name:"Klaviyo"}}}],links:{next:null}});
  }
  if(url.pathname!=="/api/events"||!url.searchParams.get("filter")?.includes("clicked-native"))return;
  clickRequests.push(url);
  const next=!url.searchParams.has("page[cursor]");
  const sent=Date.parse((next?priorDay:day)+"T09:00:00Z")/1000;
  return Response.json({data:[{type:"event",id:"click-"+clickRequests.length,attributes:{
   datetime:day+"T12:00:00Z",event_properties:{$message:"flow-msg","$_cohort$message_send_cohort":sent+":flow-msg",
    URL:next?lotus+"?utm_content=private-recipient":collection},
  },relationships:{metric:{data:{type:"metric",id:"clicked-native"}}}}],
  links:{next:next?"https://a.klaviyo.com/api/events?page%5Bcursor%5D=next-page":null}});
 };
 const execution=createKlaviyoRawCaptureExecution(fixture.options);
 try {
  const result=await execution.run();
  assert.equal(result.status,"stored",JSON.stringify(result));
  assert.equal(result.contentVerified,true);
 } finally {await execution.close();}
 assert.equal(clickRequests.length,2);
 assert.equal(clickRequests[1].searchParams.get("page[cursor]"),"next-page");
 assert.equal(clickRequests[0].searchParams.get("filter"),clickRequests[1].searchParams.get("filter"));
 const stored=fixture.writes[1],cipher=createConfiguredSourceEvidenceCipher(fixture.environment);
 const page=stored.pages.find(row=>row.family==="klaviyo_link_clicks");
 const payload=cipher.open({owner:stored.owner,attemptId:stored.attemptId,ordinal:0,page});
 assert.equal(payload.coverage,"complete");
 assert.equal(payload.dateBasis,"click_and_send_date");
 assert.deepEqual(payload.records,[
  {messageId:"flow-msg",sendDate:priorDay,clickDate:day,destinationDigest:klaviyoClickDestination(lotus).digest,clicks:"1"},
  {messageId:"flow-msg",sendDate:day,clickDate:day,destinationDigest:klaviyoClickDestination(collection).digest,clicks:"1"},
 ]);
 assert.doesNotMatch(JSON.stringify(payload),/store\.example|private-recipient|next-page/);
 const metricPage=stored.pages.map(page=>cipher.open({owner:stored.owner,attemptId:stored.attemptId,ordinal:0,page}))
  .find(item=>item.family==="klaviyo_metrics"&&item.records.some(record=>record.id==="clicked-native"));
 const dataset=await datasetSourceBindingFixture("klaviyo",{owner:stored.owner,cipher,klaviyoClickPages:[metricPage,payload]});
 const catalogRequests=[];
 const shopifyShop={id:stored.owner.shopId,myshopifyDomain:stored.owner.shopDomain};
 const catalog=(shop=shopifyShop)=>({async graphql(query,{variables}){
  assert.equal(query,KLAVIYO_CATALOG_QUERY);
  assert.equal(shopifyAdminIdentityFamily(JSON.stringify({query,variables})),"identity_klaviyo_catalog");
  catalogRequests.push(variables.after);
  const first=variables.after===null;
  return Response.json({data:{shop,products:{
   nodes:first?[]:[{id:"gid://shopify/Product/42",legacyResourceId:"42",onlineStoreUrl:lotus}],
   pageInfo:{hasNextPage:first,endCursor:first?"next-product-page":null},
  }}});
 }});
 const identity={owner:dataset.owner,admin:catalog(),grantedScopes:["read_products"],maxPages:2};
 const receipt=await bindStoredDatasetSources({...dataset,klaviyoClickIdentity:identity});
 assert.equal(receipt.status,"stored");
 assert.deepEqual(catalogRequests,[null,"next-product-page"]);
 const clickFact=dataset.writes[0].rows.find(item=>item.row.entity_type==="klaviyo_link_clicks").row;
 assert.equal(clickFact.business_date,day);
 assert.deepEqual(clickFact.metric_extensions.rows,[{...payload.records[0],productId:"42"},{...payload.records[1],productId:null}]);
 assert.equal(clickFact.purchase,null);
 assert.doesNotMatch(JSON.stringify(clickFact),/store\.example|private-recipient|next-product-page/);
 assert.deepEqual((await bindStoredDatasetSources({...dataset,klaviyoClickIdentity:{...identity,maxPages:1}})).status,"stored");
 assert.deepEqual(dataset.writes.at(-1).rows.find(item=>item.row.entity_type==="klaviyo_link_clicks").row.metric_extensions.rows,payload.records);
 await assert.rejects(bindStoredDatasetSources({...dataset,klaviyoClickIdentity:{...identity,
  admin:catalog({...shopifyShop,id:"gid://shopify/Shop/999999999"}),
 }}),/KLAVIYO_CLICK_PRODUCT_RESPONSE_INVALID/);
 const shop={authority:"shopify_admin_verified",shopId:target.shopId,myshopifyDomain:target.shopDomain};
 const requested=[];
 const admin={async graphql(_query,{variables}){
  requested.push(variables.identifier.handle);
  return Response.json({data:{shop:{id:shop.shopId,myshopifyDomain:shop.myshopifyDomain},
   productByIdentifier:{id:"gid://shopify/Product/42",legacyResourceId:"42",onlineStoreUrl:lotus}}});
 }};
 const bindings=await verifyKlaviyoClickProducts({shop,admin,destinations:[lotus,collection,"https://other.example/products/lotus"]});
 assert.deepEqual(requested,["lotus"]);
 assert.deepEqual([...bindings],[[payload.records[0].destinationDigest,"42"]]);
 assert.equal(bindings.has(payload.records[1].destinationDigest),false);
 const wrongShop={...shop,shopId:"gid://shopify/Shop/999999999"};
 await assert.rejects(verifyKlaviyoClickProducts({shop:wrongShop,admin,destinations:[lotus]}),/RESPONSE_INVALID/);
});
test("Klaviyo closed day collects two purchase reports and verifies all three encrypted envelopes",async()=>{
 const x=klaviyoRawDatasetsFixture(),e=createKlaviyoRawCaptureExecution(x.options),r=await e.run();await e.close();
 assert.equal(r.status,"stored",JSON.stringify(r));assert.equal(r.jobPaused,true);assert.equal(r.contentVerified,true);assert.equal(r.empty,false);
 assert.equal(x.writes.length,3);assert.equal(r.datasets.account_performance.recordCount,0);assert.equal(r.datasets.product_performance.recordCount,0);
 assert.equal(x.f.http.filter(u=>u.hostname==="a.klaviyo.com").length,7);
 assert.deepEqual(x.f.http.filter(u=>u.pathname.includes("values-reports")).map(u=>u.pathname),
  ["/api/campaign-values-reports","/api/flow-values-reports"]);
 assert.deepEqual(x.writes[1].read.coverage.map(row=>row.family),["campaign:Placed Order","flow:Placed Order"]);
 assert.ok(x.writes.every(w=>w.owner.selectionEpoch===null&&w.read.operationId===x.plan.target.operationId));
 assert.doesNotMatch(JSON.stringify(r),/SYNTHETIC|ciphertext|access_token/);await assert.rejects(e.run(),/EXECUTION_USED/);
});
for(const names of [[],["Placed Order"],["Ordered Product"]])test("missing Shopify metrics are unavailable, never synthetic zero: "+names,async()=>{
 const x=klaviyoRawDatasetsFixture();x.hooks.fetch=u=>u.pathname==="/api/metrics"?metrics(names):undefined;
 const r=await createKlaviyoRawCaptureExecution(x.options).run();assert.equal(r.status,"partial",JSON.stringify(r));assert.equal(r.jobPaused,true);assert.equal(r.sourceStored,true);
 const purchaseAvailable=names.includes("Placed Order");
 assert.equal(r.datasets.account_performance.recordCount,purchaseAvailable?0:null);
 assert.equal(r.datasets.account_performance.empty,purchaseAvailable?true:null);assert.equal(r.recordCount,null);
 assert.equal(x.writes.length,3);assert.equal(x.writes[1].body.sourceState,purchaseAvailable?"complete":"partial");
 if(!names.includes("Ordered Product")){assert.equal(r.datasets.product_performance.status,"unavailable");assert.equal(r.datasets.product_performance.empty,null);}
});
for(const mode of ["403","429","errors","duplicate_metrics","foreign_cursor","repeat_cursor","wrong_account","wrong_date","lost_write","tampered_page","lost_receipt","missing_page","extra_page","authority_drift"])
test("Klaviyo first failure stops with unknown counts and no replay: "+mode,async()=>{
 const x=klaviyoRawDatasetsFixture();let requests=0,commits=0;
 x.hooks.fetch=u=>{
  if(u.pathname.includes("values-reports")){
   requests++;if(mode==="403"||mode==="429")return Response.json({errors:[{detail:"SECRET"}]},{status:Number(mode)});
   if(mode==="errors")return Response.json({errors:[{code:"private"}]});
   if(mode==="authority_drift")x.f.authority.connectionVersion++;
  }
  if(mode==="duplicate_metrics"&&u.pathname==="/api/metrics")return metrics(["Placed Order","Placed Order"]);
  if(["foreign_cursor","repeat_cursor"].includes(mode)&&u.pathname==="/api/metrics")return Response.json({data:[],links:{next:mode==="foreign_cursor"?"https://evil.example/api/metrics?page%5Bcursor%5D=a":"https://a.klaviyo.com/api/metrics?page%5Bcursor%5D=a"}});
  if(mode==="wrong_account"&&u.pathname==="/api/accounts/")return Response.json({data:[]});
  if(mode==="wrong_date"&&u.pathname==="/api/events")return Response.json({data:[{type:"event",id:"e",attributes:{datetime:"2000-01-01",event_properties:{}},relationships:{metric:{data:{type:"metric",id:"metric3"}}}}],links:{next:null}});
 };
 x.hooks.source=(sql,args)=>{
  if(sql.startsWith("select evidence.commit_klaviyo_dataset_source(")){commits++;if(mode==="lost_write"&&commits===2)throw Error("SECRET");}
  if(x.writes.length===2&&sql.startsWith("select evidence.read_source_receipt(")&&mode==="lost_receipt")return {rows:[{result:{status:"unknown"}}]};
  if(x.writes.length===2&&sql.startsWith("select evidence.read_source_pages(")){
   if(mode==="tampered_page")x.writes[1].pages[0].ciphertext="00";
   if(mode==="missing_page")return {rows:[{result:[]}]};
   if(mode==="extra_page"&&BigInt(args[3])>=BigInt(x.writes[1].pages.at(-1).id))return {rows:[{result:[{...x.writes[1].pages[0],id:"9999"}]}]};
  }
 };
 const r=await createKlaviyoRawCaptureExecution(x.options).run();assert.notEqual(r.status,"stored",JSON.stringify(r));assert.equal(r.recordCount,null);assert.equal(r.empty,null);
 assert.equal(x.f.state.paused,0);assert.ok(commits<=3);assert.doesNotMatch(JSON.stringify(r),/SECRET|SYNTHETIC|ciphertext/);
 if(["403","429","errors"].includes(mode))assert.equal(requests,1);
 if(mode==="lost_write")assert.equal(x.calls.filter(c=>c.sql.startsWith("select evidence.read_source_receipt(")).length,1);
});
test("per-endpoint pacing is 31 seconds; abort stops before another report",async()=>{
 let time=0;const waits=[],controller=new AbortController(),pace=createKlaviyoRawPacer({now:()=>time,signal:controller.signal,delay:async ms=>{waits.push(ms);time+=ms;}});
 await pace("campaign");await pace("flow");await pace("campaign");await pace("flow");await pace("campaign");assert.deepEqual(waits,[31000,31000]);
 controller.abort();await assert.rejects(pace("campaign"),/read_aborted/);
});
test("Klaviyo plan rejects Reporting Account epoch and caller query selectors",()=>{
 for(const mutate of [p=>p.target.selectionId="71",p=>p.query="arbitrary",p=>p.limits.maxRequests=22,p=>p.target.window={from:"2026-02-30",to:"2026-02-30"}]){
  const x=klaviyoRawDatasetsFixture();mutate(x.plan);x.setPlan();assert.throws(()=>readKlaviyoRawCapturePlan(x.environment,x.options.now()));assert.equal(x.calls.length,0);
 }
});

test("Klaviyo daily plan separates the read budget from the raw storage budget",()=>{
 const x=klaviyoRawDatasetsFixture();
 x.plan.limits.maxRows=2000;
 x.plan.storageLimits.maxRows=1000;
 x.setPlan();
 assert.equal(readKlaviyoRawCapturePlan(x.environment,x.options.now()).limits.maxRows,2000);

 x.plan.limits.maxRows=2001;
 x.setPlan();
 assert.throws(()=>readKlaviyoRawCapturePlan(x.environment,x.options.now()),/CAPTURE_CONFIGURATION_REQUIRED/);

 x.plan.limits.maxRows=2000;
 x.plan.storageLimits.maxRows=1001;
 x.setPlan();
 assert.throws(()=>readKlaviyoRawCapturePlan(x.environment,x.options.now()),/CAPTURE_CONFIGURATION_REQUIRED/);
 assert.equal(x.calls.length,0);
});

test("Klaviyo collects 1,000 product events and campaign/flow reports for one business day", async () => {
 const fixture = klaviyoRawDatasetsFixture();
 const {target, limits} = fixture.plan;
 const eventIds = Array.from({length: 1000}, (_, i) => "product-event-" + i);
 const pageSize = 100;
 const pageCount = eventIds.length / pageSize;
 const datasets = [];
 fixture.hooks.fetch = url => {
  if (url.pathname.includes("values-reports")) {
   const kind = url.pathname.includes("campaign") ? "campaign" : "flow";
   return Response.json({
    data: {type: kind + "-values-report", attributes: {results: [{
     groupings: {[kind + "_id"]: "parent", [kind + "_message_id"]: "message",
      [kind + "_message_name"]: "message name", send_channel: "email"},
     statistics: {conversions: 1, conversion_value: 10},
    }]}},
    links: {next: null},
   });
  }
  if (url.pathname !== "/api/events") return;
  const page = Number(url.searchParams.get("page[cursor]") ?? 0);
  assert.ok(Number.isInteger(page) && page >= 0 && page < pageCount);
  const data = eventIds.slice(page * pageSize, (page + 1) * pageSize).map(id => ({
   type: "event", id,
   attributes: {datetime: target.window.from + "T12:00:00Z",
    event_properties: {ProductID: id, Quantity: 1, "$value": 10}},
   relationships: {metric: {data: {type: "metric", id: "metric3"}}},
  }));
  return Response.json({data, links: {next: page === pageCount - 1 ? null :
   "https://a.klaviyo.com/api/events?page%5Bcursor%5D=" + (page + 1)}});
 };
 await collectKlaviyoRawDatasets({
  accessToken: "synthetic-collector-token",
  accountId: target.accountId,
  source: fixture.f.source,
  window: target.window,
  limits: {...limits, maxRows: 2000, maxPages: 10, maxRequests: 21},
  transport: fixture.options.fetchFn,
  guard: async () => {},
  signal: new AbortController().signal,
  now: fixture.options.now,
  delay: fixture.options.delay,
  onDataset: data => datasets.push(data),
 });
 assert.deepEqual(datasets.map(d => [d.dataset, d.complete, d.recordCount]), [
  ["configuration", true, 4], ["account_performance", true, 6], ["product_performance", true, 1000],
 ]);
 const product = datasets[2];
 assert.deepEqual(product.pages.filter(p => p.family === "klaviyo_ordered_product_events")
  .flatMap(p => p.records.map(r => r.id)), eventIds);
 const events = fixture.f.http.filter(url => url.pathname === "/api/events");
 assert.deepEqual(events.map(url => url.searchParams.get("page[cursor]")),
  Array.from({length: pageCount}, (_, i) => i === 0 ? null : String(i)));
 const filters = new Set(events.map(url => url.searchParams.get("filter")));
 assert.equal(filters.size, 1);
 assert.ok([...filters][0].includes(target.window.from));

 const owner = {
  workspaceId: target.workspaceId, installationId: "42", generation: target.installGeneration,
  shopId: target.shopId, shopDomain: target.shopDomain, provider: "klaviyo",
  connectionId: target.connectionId, connectionVersion: String(target.connectionVersion),
  credentialId: target.credentialId, accountId: target.accountId, selectionEpoch: null,
 };
 const options = {
  owner, attemptId: randomUUID(), pages: product.pages, complete: true,
  cipher: createConfiguredSourceEvidenceCipher(fixture.environment),
  policy: fixture.plan.sourcePolicy, now: new Date(fixture.options.now()).toISOString(),
  limits: fixture.plan.storageLimits,
 };
 assert.throws(() => prepareKlaviyoRawDatasetPackages(options), /SOURCE_STORE_BOUNDS/);
 const packages = prepareKlaviyoRawDatasetPackages({...options, maxPackages: 2});
 assert.deepEqual(packages.map(write => write.ordinal), [0, 1]);
 for (const write of packages) {
  assert.equal(write.attemptId, options.attemptId);
  assert.ok(write.body.pages.length + write.body.references.length <= options.limits.maxRows);
  assert.ok(Buffer.byteLength(JSON.stringify(write.body)) <= options.limits.maxBytes);
 }
 assert.deepEqual(packages.flatMap(write => write.body.pages.map(page => options.cipher.open({
  owner, attemptId: write.attemptId, ordinal: write.ordinal, page,
 }))), product.pages);
 assert.throws(() => prepareKlaviyoRawDatasetPackages({
  ...options, maxPackages: 2, limits: {...options.limits, maxBytes: 100},
 }), /SOURCE_STORE_BOUNDS/);
});

test("lossless report/event numeric tokens survive encryption and PII never enters source pages",async()=>{
 const x=klaviyoRawDatasetsFixture();x.hooks.fetch=u=>{
  if(u.pathname.includes("values-reports")){const k=u.pathname.includes("campaign")?"campaign":"flow";return new Response('{"data":{"type":"'+k+'-values-report","attributes":{"results":[{"groupings":{"'+k+'_id":"c","'+k+'_message_id":"m","'+k+'_message_name":"name","send_channel":"email"},"statistics":{"conversions":9007199254740993,"conversion_value":"0.1234567890123456789"}}]}},"links":{"next":null}}');}
  if(u.pathname==="/api/events")return new Response('{"data":[{"type":"event","id":"e","attributes":{"datetime":"2026-11-01T12:00:00Z","event_properties":{"Quantity":9007199254740993,"$value":"0.1234567890123456789","email":"SECRET"}},"relationships":{"metric":{"data":{"type":"metric","id":"metric3"}},"profile":{"data":{"type":"profile","id":"SECRET"}}}}],"links":{"next":null}}');
 };
 const r=await createKlaviyoRawCaptureExecution(x.options).run();assert.equal(r.status,"stored",JSON.stringify(r));
 const cipher=createConfiguredSourceEvidenceCipher(x.environment),plain=x.writes.flatMap(w=>w.pages.map(p=>cipher.open({owner:w.owner,attemptId:w.attemptId,ordinal:0,page:p})));
 const report=plain.find(p=>p.family==="klaviyo_campaign_report"),event=plain.find(p=>p.family==="klaviyo_ordered_product_events");
 assert.deepEqual(report.records[0].statistics.conversions,{jsonNumber:"9007199254740993"});assert.equal(report.records[0].statistics.conversion_value,"0.1234567890123456789");
 assert.deepEqual(event.records[0].attributes.event_properties.Quantity,{jsonNumber:"9007199254740993"});assert.doesNotMatch(JSON.stringify(plain),/SECRET|authorization|access_token/);
 assert.ok(x.writes.every(w=>!JSON.stringify(w.body).includes("9007199254740993")));
});
test("expired/insufficient credential stops before Klaviyo data HTTP without token endpoint attempt",async()=>{
 const x=klaviyoRawDatasetsFixture();x.setToken({expires_at:new Date(x.options.now()+120000).toISOString()});
 const r=await createKlaviyoRawCaptureExecution(x.options).run();assert.equal(r.reason,"credential_refresh_required");assert.equal(x.writes.length,0);assert.equal(x.f.http.filter(u=>u.hostname==="a.klaviyo.com").length,0);
});
test("failure of account reports preserves the already verified configuration receipt",async()=>{
 const x=klaviyoRawDatasetsFixture();x.hooks.fetch=u=>u.pathname.includes("values-reports")?Response.json({errors:[]},{status:403}):undefined;
 const transitions=[];
 x.hooks.runtime=(sql,args)=>{
  if(!sql.includes("integrations.transition_provider_connection_lifecycle"))return;
  transitions.push(args);
  return {rows:[{connection_id:args[1],connection_version:args[5]+1,lifecycle_status:args[6]}]};
 };
 const r=await createKlaviyoRawCaptureExecution(x.options).run();
 assert.equal(r.datasets.configuration.status,"stored");assert.equal(r.datasets.configuration.contentVerified,true);assert.equal(r.datasets.account_performance.status,"failed");
 assert.equal(r.reason,"provider_permission_denied");
 assert.equal(transitions.length,1);
 const denial=x.calls.filter(c=>c.sql.includes("operations.stop_shared_api_quota_scoped")&&c.args[3]===true);
 assert.equal(denial.length,1);
 assert.equal(transitions[0][0],denial[0].args[1]);
 assert.equal(transitions[0][1],x.plan.target.connectionId);
 assert.equal(transitions[0][5],x.plan.target.connectionVersion);
 assert.equal(transitions[0][6],"reauthorization_required");
});
test("cursor rebuild retains fixed request and stores all metric pages without cursor URLs",async()=>{
 const x=klaviyoRawDatasetsFixture();let n=0;x.hooks.fetch=u=>{if(u.pathname!=="/api/metrics")return;n++;if(n===1)return Response.json({data:[],links:{next:"https://a.klaviyo.com/api/metrics?page%5Bcursor%5D=opaque"}});};
 const r=await createKlaviyoRawCaptureExecution(x.options).run();assert.equal(r.status,"stored",JSON.stringify(r));assert.equal(n,2);
 const w=x.writes[0],cipher=createConfiguredSourceEvidenceCipher(x.environment);assert.equal(w.pages.filter(p=>p.family==="klaviyo_metrics").length,2);
 for(const p of w.pages)assert.doesNotMatch(JSON.stringify(cipher.open({owner:w.owner,attemptId:w.attemptId,ordinal:0,page:p})),/opaque|page%5Bcursor%5D/);
});

test("Klaviyo Intent uses both paced endpoints and closes a complete synthetic capture within 90 seconds", async () => {
  const x = klaviyoRawDatasetsFixture({intentReady:true});
  const started = x.options.now(), calls = [];
  x.hooks.fetch = (url, init) => {
    if (url.pathname.includes("values-reports")) {
      calls.push({path:url.pathname, metric:JSON.parse(init.body).data.attributes.conversion_metric_id, at:x.options.now()-started});
    }
  };
  const result = await createKlaviyoRawCaptureExecution(x.options).run();
  assert.equal(result.status, "stored", JSON.stringify(result));
  assert.equal(result.jobPaused,true);
  assert.deepEqual(calls.map(call => call.metric), ["metric0","metric0","metric1","metric1","metric2","metric2"]);
  for (const kind of ["campaign","flow"]) {
    const times = calls.filter(call=>call.path.includes(kind)).map(call=>call.at);
    assert.deepEqual(times.slice(1).map((time,index)=>time-times[index]), [31_000,31_000]);
  }
  assert.ok(x.options.now()-started >= 62_000 && x.options.now()-started < 90_000);
  assert.equal(x.writes[1].read.coverage.length,6);
});

test("Klaviyo keeps Purchase and the available Intent metric when the other metric is absent", async () => {
  const x=klaviyoRawDatasetsFixture({intentReady:true});
  x.hooks.fetch=url=>url.pathname==="/api/metrics"?metrics(["Placed Order","Added to Cart","Ordered Product"]):undefined;
  const result=await createKlaviyoRawCaptureExecution(x.options).run();
  assert.equal(result.status,"stored",JSON.stringify(result));
  assert.deepEqual(x.writes[1].read.coverage.map(({family})=>family),[
    "campaign:Placed Order","flow:Placed Order","campaign:Added to Cart","flow:Added to Cart",
  ]);
});

test("Klaviyo daily Intent cannot dispatch another report beyond the 90-second limit", async () => {
  const x=klaviyoRawDatasetsFixture({intentReady:true});
  const times=[],started=x.options.now();
  x.hooks.fetch=url=>{
    if(!url.pathname.includes("values-reports"))return;
    times.push(x.options.now()-started);
    if(times.length===1)return Response.json({
      data:{type:"campaign-values-report",attributes:{results:[]}},
      links:{next:"https://a.klaviyo.com/api/campaign-values-reports?page_cursor=next"},
    });
  };
  const result=await createKlaviyoRawCaptureExecution(x.options).run();
  assert.equal(result.reason,"read_deadline_exceeded",JSON.stringify(result));
  assert.equal(result.empty,null);
  assert.ok(times.length<6&&times.every(t=>t<90_000));
  assert.equal(x.writes.some(({read})=>read.dataset==="account_performance"),false);
});

test("Klaviyo Intent does not retry the first throttled report or commit a partial reporting snapshot", async () => {
  const x=klaviyoRawDatasetsFixture({intentReady:true});
  const sent=[];
  x.hooks.fetch=(url,init)=>{
    if(!url.pathname.includes("values-reports"))return;
    sent.push(JSON.parse(init.body).data.attributes.conversion_metric_id);
    if(sent.length===3)return Response.json({errors:[{code:"throttled"}]}, {status:429,headers:{"retry-after":"31"}});
  };
  const result=await createKlaviyoRawCaptureExecution(x.options).run();
  assert.equal(result.reason,"provider_throttled");
  assert.deepEqual(sent,["metric0","metric0","metric1"]);
  assert.deepEqual(x.writes.map(({read})=>read.dataset),["configuration"]);
});
