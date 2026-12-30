import {randomUUID} from "node:crypto";
import {KLAVIYO_REPORTING_API_REVISION,klaviyoBusinessDayTimeframe} from "../providers/klaviyo-reporting.server.js";
import {collectKlaviyoRawDatasets} from "./klaviyo-raw-collection.server.js";
import {createIdentityRuntimeAuthorityLoader} from "../providers/identity-runtime-authority.server.js";
import {createConfiguredSourceEvidenceCipher} from "../database/source-evidence-config.server.js";
import {createKlaviyoSourcePostgresClient,KLAVIYO_CHANNEL_INTENT_READY_SQL,KLAVIYO_CLICK_HISTORY_SQL} from "../database/klaviyo-source-postgres.server.js";
import {createRefreshWorkRepository} from "../database/refresh-work-repository.server.js";
import {createSharedQuotaRepository} from "../database/shared-quota-repository.server.js";
import {storeKlaviyoRawDataset} from "../database/klaviyo-dataset-source-store.server.js";
import {createRefreshKlaviyoRawTransport} from "./quota-authority-binding.server.js";
import {isKlaviyoBackgroundOwner} from "./klaviyo-background-owner.server.js";
import {runIdentityReadDeadline} from "../providers/identity-read-deadline.server.js";
import {klaviyoIntentDate} from "../providers/klaviyo-intent-events.server.js";
import {quotaRouteIdentity} from "./quota-scope-resolver.server.js";

export const KLAVIYO_RAW_DATASETS=Object.freeze({configuration:"klaviyo_account",account_performance:"klaviyo_campaign_report",product_performance:"klaviyo_ordered_product_events"});
const fail=code=>{throw Error(code);};
export const KLAVIYO_DAILY_INTENT_MAX_MS = 90_000;
const boundary={mappingVerified:false,DatasetWritePerformed:false,authorizesActivation:false,catalogueIdentityVerified:false};
export function createKlaviyoClickHistory({database,cipher,owner,guard,businessDate,timeZone,maxBytes}) {
 const sends=new Map();let cursor="0",bytes=0,exhausted=false;
 return async function findSends(ids){
  while(!exhausted&&ids.some(id=>!sends.has(id))){
   await guard();
   const result=await database.query(KLAVIYO_CLICK_HISTORY_SQL,[JSON.stringify(owner),businessDate,timeZone,cursor]);
   await guard();
   const batch=result.rows?.length===1?result.rows[0].result:undefined;
   if(!Array.isArray(batch)||batch.length>1)fail("response_invalid");
   if(!batch.length){exhausted=true;break;}
   const [{attemptId,ordinal,day,page}]=batch;
   if(!/^[1-9]\d*$/.test(page?.id??"")||cursor!=="0"&&BigInt(page.id)>=BigInt(cursor)||!klaviyoIntentDate(day)||day>=businessDate
    ||ordinal!==0||page.family!=="klaviyo_link_clicks"||page.origin!=="klaviyo"||page.available!==true
    ||page.expired!==false||page.retentionPruned!==false||!Number.isSafeInteger(page.plainBytes)||page.plainBytes<1)fail("response_invalid");
   cursor=page.id;bytes+=page.plainBytes;
   if(bytes>maxBytes)fail("klaviyo_click_history_read_limit");
   const payload=cipher.open({owner,attemptId,ordinal,page});
   if(payload.family!==page.family||payload.coverage!=="complete"||payload.businessDate!==day||payload.timeZone!==timeZone
    ||!Array.isArray(payload.interactionSends))fail("response_invalid");
   const timeframe=klaviyoBusinessDayTimeframe({businessDate:day,timeZone});
   const start=Date.parse(timeframe.start),end=Date.parse(timeframe.end)+999;
   for(const entry of payload.interactionSends){
    const {id,messageId,sendDate,interactionTime}=entry;
    if(!/^[A-Za-z0-9_-]{1,256}$/.test(id??"")||!/^[A-Za-z0-9_-]{1,256}$/.test(messageId??"")
     ||!klaviyoIntentDate(sendDate)||sendDate>day||!Number.isSafeInteger(interactionTime)
     ||interactionTime<start||interactionTime>end)fail("response_invalid");
    const previous=sends.get(id);
    if(previous&&(previous.messageId!==messageId||previous.sendDate!==sendDate||previous.interactionTime!==interactionTime))fail("response_invalid");
    sends.set(id,{messageId,sendDate,interactionTime});
   }
  }
  return ids.flatMap(id=>sends.has(id)?[[id,sends.get(id)]]:[]);
 };
}

export function createKlaviyoRawDatasetReader({environment,verified,tokenVault,execution,configuration,signal,now=Date.now,poolFactory,delay,pacerFactory,fetchFn=globalThis.fetch}){
 if(!isKlaviyoBackgroundOwner(verified)||execution?.claim?.provider!=="klaviyo")fail("KLAVIYO_RAW_OWNER_REQUIRED");
 const env={...environment},c=structuredClone(configuration),scope=structuredClone(execution),l=c.limits;
 const database=createKlaviyoSourcePostgresClient({environment:env,poolFactory,datasetMode:true}),workStore=createRefreshWorkRepository(database),quota=createSharedQuotaRepository(database);
 let deniedAttempt;
 const quotaStore=Object.freeze({...quota,async stop(input){
  const confirmed=await quota.stop(input);
  if(confirmed&&input.connectionFailure)deniedAttempt=input.attemptId;
  return confirmed;
 }});
 const cipher=createConfiguredSourceEvidenceCipher(env);
 let used=false,running=false,closed=false;
 return Object.freeze({async run(){
  if(used||closed)fail("KLAVIYO_RAW_EXECUTION_USED");used=true;running=true;
  const datasets=Object.fromEntries(Object.keys(KLAVIYO_RAW_DATASETS).map(k=>[k,{status:"not_attempted",recordCount:null,empty:null}]));
  let bytes=0,requests=0,rows=0,active=null,writeSent=false,writeKnown=false,providerFailure=null;
  const maxElapsedMs=Math.min(l.maxElapsedMs,KLAVIYO_DAILY_INTENT_MAX_MS);
  try{return await runIdentityReadDeadline({signal,timeoutMs:maxElapsedMs,run:async child=>{
   const deadlineAt=now()+maxElapsedMs,check=()=>{if(child.aborted)fail("read_aborted");if(now()>=deadlineAt)fail("read_deadline_exceeded");};
   const readiness=(await database.query(KLAVIYO_CHANNEL_INTENT_READY_SQL)).rows?.[0];check();
   const includeDailyIntent=readiness?.enabled===true;
   const loader=createIdentityRuntimeAuthorityLoader({verified,database,tokenVault,provider:"klaviyo",signal:child,now:()=>new Date(now())});
   const current=await loader.loadCurrent(),initial=await workStore.loadQuotaContext({...scope,provider:"klaviyo"});check();
   if(!initial||initial.accountId!==current.account.id||current.account.id!==scope.claim.accountId||initial.apiVersion!==KLAVIYO_REPORTING_API_REVISION)fail("authority_changed");
   let linkClickScopes=null;
   if(readiness?.link_clicks_enabled===true&&current.grantedScopes.includes("metrics:read")&&current.grantedScopes.includes("events:read")){
    const identity=quotaRouteIdentity(initial,{provider:"klaviyo",family:"events",accountId:null,
     organizationId:null,version:KLAVIYO_REPORTING_API_REVISION,includes:["metric"]});
    if(await quotaStore.resolveRoute(identity)===identity.routeKey)linkClickScopes=current.grantedScopes;
    check();
   }
   const guard=async()=>{check();await loader.loadCurrent();if(JSON.stringify(await workStore.loadQuotaContext({...scope,provider:"klaviyo"}))!==JSON.stringify(initial))fail("authority_changed");check();};
   const transport=createRefreshKlaviyoRawTransport({workStore,quotaStore,...scope,now,fetchFn:async(url,init)=>{
    check();if(++requests>l.maxRequests)fail("request_limit");
    const response=await fetchFn(url,{...init,signal:child,redirect:"error"});check();
    if(!response.ok)providerFailure=[401,403].includes(response.status)?"provider_permission_denied":response.status===429?"provider_throttled":"provider_http_error";
    const stream=response.body?.getReader();if(!stream)fail("response_invalid");const chunks=[];
    const cancel=()=>{void stream.cancel().catch(()=>{});};child.addEventListener("abort",cancel,{once:true});
    try{for(;;){check();const p=await stream.read();check();if(p.done)break;bytes+=p.value.byteLength;if(bytes>l.maxBytes){cancel();fail("response_limit");}chunks.push(p.value);}
     return new Response(Buffer.concat(chunks),{status:response.status,headers:response.headers});
    }finally{child.removeEventListener("abort",cancel);stream.releaseLock();}
   }});
   if(Date.parse(current.tokenSet.expires_at)<=now()+maxElapsedMs+60000)fail("credential_refresh_required");
   const source=c.source;if(!source||source.provider!=="klaviyo"||source.accountId!==current.account.id)fail("authority_changed");
   const owner={workspaceId:verified.installationAuthority.workspaceId,installationId:current.installationId,generation:String(verified.installationAuthority.installGeneration),
    shopId:verified.identity.shop.shopId,shopDomain:verified.identity.shop.myshopifyDomain,provider:"klaviyo",connectionId:current.connectionId,
    connectionVersion:String(current.connectionVersion),credentialId:current.credentialId,accountId:current.account.id,selectionEpoch:current.selectionEpoch};
   const includeProductIntent=readiness?.product_intent_enabled===true&&linkClickScopes!==null;
   const canUseRoute=async (family,includes)=>{
    const descriptor=quotaRouteIdentity(initial,{provider:"klaviyo",family,accountId:null,organizationId:null,
     version:KLAVIYO_REPORTING_API_REVISION,includes});
    const ready=await quotaStore.resolveRoute(descriptor)===descriptor.routeKey;check();return ready;
   };
   const openReadsEnabled=includeProductIntent&&await canUseRoute("event_detail",["metric"]);
   const canVerifyIntentCampaign=openReadsEnabled&&current.grantedScopes.includes("campaigns:read")
    &&await canUseRoute("campaign_message_relationships",[]);
   const loadHistoricalSends=readiness?.click_history_enabled===true&&linkClickScopes!==null
    ? createKlaviyoClickHistory({database,cipher,owner,guard,maxBytes:l.maxBytes,businessDate:scope.window.from,timeZone:source.timezone}) : undefined;
   const {intentAttributionPartial}=await collectKlaviyoRawDatasets({accessToken:current.tokenSet.access_token,accountId:current.account.id,source,window:scope.window,limits:l,transport,guard,signal:child,now,delay,dailyReport:true,includeDailyIntent,includeProductIntent,includeMobileClicks:readiness?.mobile_clicks_enabled===true,linkClickScopes,loadHistoricalSends,deadlineAt,pacerFactory,
    canReadIntentOpen:openReadsEnabled?reserved=>requests+reserved<Math.min(20,l.maxRequests):undefined,canVerifyIntentCampaign,
    onStartDataset:dataset=>{active=dataset;writeSent=false;writeKnown=false;},
    onDataset:async({dataset,pages,complete,coverage,recordCount})=>{
     active=dataset;writeSent=false;writeKnown=false;await guard();writeSent=true;
     const attemptId=randomUUID();
     const receipt=await storeKlaviyoRawDataset({database,owner,attemptId,dataset,pages,complete,cipher,policy:c.sourcePolicy,limits:c.storageLimits,now:new Date(now()).toISOString(),onCommitted:()=>{writeKnown=true;},
      read:{jobId:scope.claim.id,fence:String(scope.claim.fence),window:scope.window,observedAt:scope.entitlementReceipt.observedAt,operationId:c.operationId,quotaContext:initial,
       completedAt:new Date(now()).toISOString(),deadlineAt:new Date(deadlineAt).toISOString(),coverage}});
     await guard();datasets[dataset]={status:complete?"stored":coverage.every(v=>v.state!=="present")?"unavailable":"partial",recordCount,empty:recordCount===null?null:recordCount===0,attemptId,...receipt};
    }});
   const complete=Object.values(datasets).every(v=>v.status==="stored");
   rows=complete?Object.values(datasets).reduce((n,v)=>n+v.recordCount,0):null;
   return {status:complete?"stored":"partial",sourceStored:true,receiptVerified:true,contentVerified:true,recordCount:rows,empty:rows===null?null:rows===0,datasets,responseBytes:bytes,...(intentAttributionPartial?{intentAttributionPartial:true}:{}),...boundary};
  }});}catch(error){
   const permitted=new Set(["authority_changed","read_aborted","response_invalid","response_limit","request_limit","klaviyo_click_history_read_limit","page_limit","row_limit","cursor_loop","credential_refresh_required","read_deadline_exceeded"]);
   const reason=providerFailure??(error?.code==="IDENTITY_RUNTIME_CREDENTIAL_REFRESH_REQUIRED"?"credential_refresh_required":error?.code==="IDENTITY_READ_DEADLINE_EXCEEDED"?"read_deadline_exceeded":error?.code==="IDENTITY_READ_ABORTED"?"read_aborted":permitted.has(error?.message)?error.message:
    ["GOOGLE_RAW_RESPONSE_INVALID","KLAVIYO_RAW_RESPONSE_INVALID"].includes(error?.message)?"response_invalid":"capture_unconfirmed");
   if(active)datasets[active]={status:writeSent?"unconfirmed":"failed",reason,recordCount:null,empty:null};
   return {...(deniedAttempt?{deniedAttempt}:{}),status:writeSent&&!writeKnown?"unconfirmed":"stopped",reason,sourceStored:writeSent&&!writeKnown?null:writeKnown||Object.values(datasets).some(v=>v.receiptVerified===true),
    receiptVerified:false,contentVerified:false,recordCount:null,empty:null,datasets,...boundary};
  }finally{running=false;}
 },async close(){if(running)fail("KLAVIYO_RAW_BUSY");if(closed)return;closed=true;await database.close();}});
}
