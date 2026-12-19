import {createKlaviyoSourceCapture} from "../providers/klaviyo-source-capture.server.js";
import {KLAVIYO_ACCOUNTS_ENDPOINT,KLAVIYO_API_REVISION} from "../providers/klaviyo-api.server.js";
import {buildKlaviyoShopifyMetricsRequest,buildKlaviyoNativeMetricsRequest,buildKlaviyoCampaignValuesRequest,buildKlaviyoFlowValuesRequest,
 buildKlaviyoPdValuesRequest,buildKlaviyoOrderedProductEventsRequest,normalizeKlaviyoReportRow,
 normalizeKlaviyoOrderedProductEvent,klaviyoBusinessDayTimeframe,selectKlaviyoPdShopifyMetrics,KLAVIYO_PD_CONVERSION_METRICS} from "../providers/klaviyo-reporting.server.js";
import {readKlaviyoClickEvents} from "../providers/klaviyo-click-events.server.js";
import {KLAVIYO_LINK_CLICK_FAMILY, KLAVIYO_CLICK_MEDIA} from "../providers/klaviyo-click-source.server.js";
import {aggregateKlaviyoProductIntent, klaviyoIntentInteractionId, klaviyoOpenCampaignCandidate, klaviyoIntentSendDate, klaviyoProductIntentFamily, klaviyoProductIntentMetrics} from "../providers/klaviyo-intent-events.server.js";
import {createKlaviyoIntentOpenReader} from "../providers/klaviyo-intent-opens.server.js";
const fail=code=>{throw Error(code);};
export function klaviyoRawDelay(ms,signal){return new Promise((resolve,reject)=>{
 if(signal.aborted)return reject(Error("read_aborted"));
 const abort=()=>{clearTimeout(timer);signal.removeEventListener("abort",abort);reject(Error("read_aborted"));};
 const timer=setTimeout(()=>{signal.removeEventListener("abort",abort);resolve();},ms);signal.addEventListener("abort",abort,{once:true});
});}
// Per-endpoint pacing supplements (never replaces) the shared SQL quota boundary.
export function createKlaviyoRawPacer({now,signal,delay=klaviyoRawDelay,deadlineAt=Infinity}){
 const last=new Map();return async kind=>{const spacing={campaign:31000,flow:31000,accounts:4100,metrics:410,events:20}[kind];if(!spacing)return;
  for(;;){if(signal.aborted)fail("read_aborted");const wait=last.has(kind)?spacing-(now()-last.get(kind)):0;if(now()+Math.max(0,wait)>=deadlineAt)fail("read_deadline_exceeded");if(wait<=0)break;await delay(wait,signal);}
  last.set(kind,now());
 };
}
function cursorOf(body,path,parameter){
 if(!body.links||!Object.hasOwn(body.links,"next"))fail("response_invalid");if(body.links.next===null)return null;
 let next;try{next=new URL(body.links.next);}catch{fail("response_invalid");}
 const cursor=next.searchParams.get(parameter);
 if(next.origin!=="https://a.klaviyo.com"||next.pathname!==path||next.username||next.password||next.hash
  ||next.searchParams.getAll(parameter).length!==1||typeof cursor!=="string"||!cursor||cursor.length>4096||cursor!==cursor.trim())fail("response_invalid");
 return cursor;
}
// Only fixed approved builders; no composition, identity mapping or Profile API.
export async function collectKlaviyoRawDatasets({accessToken,accountId,source,window,limits,transport,guard,signal,now,delay,dailyReport=false,includeDailyIntent=false,includeProductIntent=false,includeMobileClicks=false,linkClickScopes=null,deadlineAt=Infinity,pacerFactory=createKlaviyoRawPacer,loadHistoricalSends,canReadIntentOpen,canVerifyIntentCampaign=false,onStartDataset=()=>{},onDataset}){
 const check=()=>{if(signal.aborted)fail("read_aborted");if(now()>=deadlineAt)fail("read_deadline_exceeded");};
 const capture=createKlaviyoSourceCapture({maxBytes:limits.maxBytes,check,signal});
 const pace=pacerFactory({now,signal,delay,deadlineAt}),accountPages=[];let account=null,total=0;
 const headers={authorization:"Bearer "+accessToken,accept:"application/vnd.api+json",revision:KLAVIYO_API_REVISION};
 async function read(request,kind=null,intentMetric){
  await pace(kind??(new URL(request.url).pathname.includes("accounts")?"accounts":new URL(request.url).pathname.includes("metrics")?"metrics":"events"));check();await guard();check();const response=await transport(request.url,{method:request.method,headers:request.headers,...request.body==null?{}:{body:request.body}});
  if(!response.ok)fail("provider_http_error");const body=await capture.read(response,request.url,intentMetric).catch(error=>{check();throw error;});
  if(!body||Array.isArray(body)||body.errors!==undefined&&(!Array.isArray(body.errors)||body.errors.length))fail("response_invalid");
  await guard();check();const page=capture.finish().at(-1),url=new URL(request.url);
  return {body,page:{family:page.family,...page.payload,request:{method:request.method,path:url.pathname,
   fields:Object.fromEntries([...url.searchParams].filter(([k])=>k.startsWith("fields["))),
   ...request.body==null?{}:{body:JSON.parse(request.body)}},selectedFields:request.body?JSON.parse(request.body).data.attributes.statistics:["records"]}};
 }
 async function readAccount(){const result=await read({url:KLAVIYO_ACCOUNTS_ENDPOINT+"?fields%5Baccount%5D=id%2Cpreferred_currency%2Ctimezone",method:"GET",headers});
  const a=result.body.data;if(!Array.isArray(a)||a.length!==1||a[0]?.type!=="account"||a[0].id!==accountId
   ||a[0].attributes?.timezone!==source.timezone||typeof a[0].attributes?.preferred_currency!=="string"
   ||!/^[A-Z]{3}$/.test(a[0].attributes.preferred_currency))fail("authority_changed");
  const selected={id:a[0].id,timezone:a[0].attributes.timezone,currency:a[0].attributes.preferred_currency};
  if(source.currency!==undefined&&source.currency!==selected.currency)fail("authority_changed");
  if(account&&JSON.stringify(account)!==JSON.stringify(selected))fail("authority_changed");
  account=selected;accountPages.push(result.page);
 }
 onStartDataset("configuration");await readAccount();const timeframe=klaviyoBusinessDayTimeframe({businessDate:window.from,timeZone:account.timezone});
 async function collect(build,{kind=null,validate=()=>{},intentMetric}={}){
  let cursor=null;const seen=new Set(),pages=[],items=[];
  for(let n=0;n<limits.maxPages;n++){
   const request=build(cursor),result=await read(request,kind,intentMetric),body=result.body;
   const rows=kind===null?body.data:body.data?.attributes?.results;
   if(!Array.isArray(rows)||kind!==null&&body.data?.type!==kind+"-values-report"||body.included!==undefined&&!Array.isArray(body.included))fail("response_invalid");
   total+=rows.length+(body.included?.length??0);if(total>limits.maxRows)fail("row_limit");
   for(const row of rows)validate(row);items.push(...rows);pages.push(result.page);
   const next=cursorOf(body,new URL(request.url).pathname,kind===null?"page[cursor]":"page_cursor");if(next===null)return {pages,items};
   if(seen.has(next))fail("cursor_loop");seen.add(next);cursor=next;
  }fail("page_limit");
 }
 const metrics=await collect(cursor=>buildKlaviyoShopifyMetricsRequest({accessToken,cursor}),{validate:row=>{
  if(row?.type!=="metric"||typeof row.id!=="string"||!/^[A-Za-z0-9_-]{1,256}$/.test(row.id)
   ||typeof row.attributes?.name!=="string"||row.attributes.integration?.name!=="Shopify")fail("response_invalid");
 }});
 if(new Set(metrics.items.map(m=>m.id)).size!==metrics.items.length)fail("response_invalid");
 const selected=selectKlaviyoPdShopifyMetrics(metrics.items),ordered=metrics.items.filter(m=>m.attributes.name==="Ordered Product");
 if(ordered.length>1)fail("response_invalid");
 const proof=[...accountPages,...metrics.pages],entry=(family,metricId,pages,state="present")=>({family,metricId,state,pageCount:pages.length,recordCount:pages.reduce((n,p)=>n+p.records.length,0)});
 await onDataset({dataset:"configuration",pages:proof,complete:true,coverage:[entry("accounts",null,accountPages),entry("metrics",null,metrics.pages)],recordCount:metrics.items.length});
 onStartDataset("account_performance");const reportPages=[],coverage=[];
 let sends, reservedRequests=limits.maxPages+2; // Ordered Product pages and two planned account checks.
 const openReader=includeProductIntent&&canReadIntentOpen?
  createKlaviyoIntentOpenReader({transport,guard,canRead:()=>canReadIntentOpen(reservedRequests),accessToken,timeZone:account.timezone,maxPages:limits.maxPages,signal}):null;
 let campaignVerificationMissing=false;
 async function sendsFor(pages){
  const included=new Map(pages.flatMap(page=>page.included.filter(row=>row.type==="attribution").map(row=>[row.id,row])));
  const ids=new Set();
  for(const page of pages)for(const record of page.records){
   const id=klaviyoIntentInteractionId(record,included);
   if(id!==null&&!sends?.has(id))ids.add(id);
  }
  if(!ids.size)return {included,evidence:sends,campaignProofs:new Map()};
  const history=loadHistoricalSends?await loadHistoricalSends([...ids]):[];
  const evidence=new Map([...history,...(sends??[])]),campaignProofs=new Map();
  if(!openReader&&[...ids].some(id=>!evidence.has(id)))campaignVerificationMissing=true;
  if(openReader){
   for(const id of ids){
    if(evidence.has(id))continue;
    const open=await openReader.open(id);
    if(open)evidence.set(id,open);
   }
   for(const page of pages)for(const record of page.records){
    const candidate=klaviyoOpenCampaignCandidate(record,included,evidence);
    if(!candidate)continue;
    if(!canVerifyIntentCampaign){campaignVerificationMissing=true;continue;}
    if(await openReader.campaignOwnsMessage(candidate.campaignId,candidate.messageId))campaignProofs.set(record.id,candidate);
    else campaignVerificationMissing=true;
   }
  }
  return {included,evidence,campaignProofs};
 }
 const closedDay = dailyReport && now() >= Date.parse(timeframe.end) + 1000;
 const reportMetrics = closedDay
  ? KLAVIYO_PD_CONVERSION_METRICS.filter(name => name === "Placed Order" || includeDailyIntent && selected[name].state === "present")
  : KLAVIYO_PD_CONVERSION_METRICS;
 for(const name of reportMetrics)for(const kind of ["campaign","flow"]){
  const m=selected[name],family=kind+":"+name;
  if(m.state!=="present"){coverage.push(entry(family,null,[],"account_configuration_missing"));continue;}
  const result=await collect(pageCursor=>{const input={accessToken,businessDate:window.from,timeZone:account.timezone,conversionMetricId:m.metric_id,pageCursor};
   return name==="Placed Order"?(kind==="campaign"?buildKlaviyoCampaignValuesRequest:buildKlaviyoFlowValuesRequest)(input):buildKlaviyoPdValuesRequest({...input,kind,conversionMetricName:name});
  },{kind,validate:row=>{normalizeKlaviyoReportRow(kind,row);}});
  reportPages.push(...result.pages);coverage.push(entry(family,m.metric_id,result.pages));
 }
 if(closedDay&&linkClickScopes?.includes("metrics:read")&&linkClickScopes.includes("events:read")){
  const nativeMetrics=await collect(cursor=>buildKlaviyoNativeMetricsRequest({accessToken,cursor}));
  const media=includeMobileClicks?["email","sms","whatsapp"]:["email"];
  for(const medium of media){
   const clicked=nativeMetrics.items.filter(metric=>metric.attributes?.integration?.name==="Klaviyo"
    && KLAVIYO_CLICK_MEDIA[metric.attributes?.name]===medium);
   if(clicked.length>1)fail("response_invalid");
   if(clicked.length===0)continue;
   let mediumSends;
   const result=await readKlaviyoClickEvents({transport,checkCurrent:async()=>{await guard();check();return true;},accessToken,
    grantedScopes:linkClickScopes,clickedMetric:clicked[0],timeZone:account.timezone,businessDate:window.from,limits,signal,
    onVerifiedSend:includeProductIntent ? evidence => {mediumSends=evidence;} : undefined});
   const page={family:KLAVIYO_LINK_CLICK_FAMILY,businessDate:result.businessDate,timeZone:result.timeZone,
    dateBasis:"click_and_send_date",coverage:result.status,metricId:clicked[0].id,
    selectedFields:["messageId","sendDate","clickDate","destinationDigest","clicks"],
    records:result.rows.map(row=>({...row,clicks:String(row.clicks)}))};
   if(medium!=="email"){
    page.providerMedium=medium;
    page.selectedFields.push("medium:"+medium);
   }
   if(mediumSends?.size){
    sends??=new Map();
    for(const [id,evidence] of mediumSends){
     const previous=sends.get(id);
     if(previous&&JSON.stringify(previous)!==JSON.stringify(evidence))fail("response_invalid");
     sends.set(id,evidence);
    }
   }
   if(loadHistoricalSends&&mediumSends?.size){
    page.selectedFields.push("interactionSends");
    page.interactionSends=[...mediumSends].sort(([a],[b])=>a.localeCompare(b)).map(([id,evidence])=>({id,...evidence}));
   }
   total+=page.records.length;if(total>limits.maxRows)fail("row_limit");
   const metricPage=nativeMetrics.pages.find(item=>item.records.some(record=>record.id===clicked[0].id));
   reportPages.push({...metricPage,records:metricPage.records.filter(record=>record.id===clicked[0].id)},page);
  }
 }
 if (closedDay && includeProductIntent) {
  for (const [metric, field] of Object.entries(klaviyoProductIntentMetrics)) {
   if (field === "product_views") continue;
   const matches = metrics.items.filter(item => item.attributes.name === metric);
   if (matches.length !== 1) continue;
   const metricId = matches[0].id;
   const events = await collect(cursor => buildKlaviyoOrderedProductEventsRequest({
    accessToken, orderedProductMetricId: metricId, businessDate: window.from, timeZone: account.timezone, cursor,
   }), {intentMetric: metric});
   const {evidence,campaignProofs}=await sendsFor(events.pages);
   const records=aggregateKlaviyoProductIntent(events.pages,{metric,metricId,...timeframe,sends:evidence,campaignProofs});
   total += records.length;
   if (total > limits.maxRows) fail("row_limit");
   reportPages.push({family: klaviyoProductIntentFamily, businessDate: window.from, timeZone: account.timezone,
    dateBasis: "event_date", metric, metricId, selectedFields: ["campaignType","campaignId","channelId","productId","count",
      ...(records.some(row => row.sendDays) ? ["sendDays"] : [])], records});
 }
 }
 await readAccount();
 const complete=coverage.every(v=>v.state==="present");
 await onDataset({dataset:"account_performance",pages:[...proof,...reportPages,accountPages.at(-1)],complete,coverage,
  recordCount:complete?reportPages.reduce((n,p)=>n+p.records.length,0):null});
 onStartDataset("product_performance");let events={pages:[],items:[]};
 if(ordered.length){const metricId=ordered[0].id;events=await collect(cursor=>buildKlaviyoOrderedProductEventsRequest({accessToken,orderedProductMetricId:metricId,businessDate:window.from,timeZone:account.timezone,cursor}),{validate:row=>{
   const e=normalizeKlaviyoOrderedProductEvent(row),time=Date.parse(e.occurred_at);
   if(e.provider_metric_id!==metricId||!Number.isFinite(time)||time<Date.parse(timeframe.start)||time>Date.parse(timeframe.end))fail("response_invalid");
  }});
 }
 await readAccount();
 reservedRequests=0;
 if(includeProductIntent) {
  const {included,evidence,campaignProofs}=await sendsFor(events.pages);
  for(const page of events.pages) for(const record of page.records) {
   const messages=new Set((record.relationships?.attributions?.data??[]).flatMap(ref=>{
    const rel=included.get(ref.id)?.relationships;
    return [rel?.["campaign-message"]?.data?.id,rel?.["flow-message"]?.data?.id].filter(Boolean);
   }));
   const campaignProof=campaignProofs.get(record.id);
   if(campaignProof) {
    record.intentOpenCampaign=campaignProof;
    messages.add(campaignProof.messageId);
   }
   if(messages.size!==1)continue;
   const sendDate=klaviyoIntentSendDate(record,included,evidence,messages.values().next().value);
   if(sendDate!==null) record.intentSendDate=sendDate;
  }
 }
 await onDataset({dataset:"product_performance",pages:[...proof,...events.pages,accountPages.at(-1)],complete:ordered.length===1,
  coverage:[entry("ordered_product_events",ordered[0]?.id??null,events.pages,ordered.length?"present":"account_configuration_missing")],recordCount:ordered.length?events.items.length:null});
 return {intentAttributionPartial:openReader?.partial===true||campaignVerificationMissing};
}
