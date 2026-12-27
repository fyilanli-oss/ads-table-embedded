import {openDailyProductsGate,stopBeforeDailyRead} from "./daily-products-gate.server.js";
import pg from "pg";
import {createProviderConnectionLifecycle} from "../oauth/provider-connection-lifecycle.server.js";
import {createHash} from "node:crypto";
import {readRuntimeDatabaseConfig} from "../database/runtime-postgres.server.js";
import {createGoogleServerRuntime} from "./google-server-runtime.server.js";
import {createKlaviyoRawCoordinatorPostgresClient} from "../database/klaviyo-raw-coordinator-postgres.server.js";
import {openKlaviyoDailyProducts} from "./quota-authority-binding.server.js";
import {createKlaviyoSourcePostgresClient,readKlaviyoSourceDatabaseConfig} from "../database/klaviyo-source-postgres.server.js";
import {createIdentityAuthorityRepository} from "../database/identity-authority-repository.server.js";
import {createRefreshWorkRepository} from "../database/refresh-work-repository.server.js";
import {createSharedQuotaRepository} from "../database/shared-quota-repository.server.js";
import {createTokenVault} from "../oauth/token-vault.server.js";
import {createConfiguredSourceEvidenceCipher} from "../database/source-evidence-config.server.js";
import {readShopifyPartnerRuntimeConfig} from "../shopify/partner-api.server.js";
import {loadKlaviyoBackgroundOwner} from "./klaviyo-background-owner.server.js";
import {planRefreshPreflightAdmissions} from "./admission-policy.server.js";
import {createAuthorityQuotaEntitlementVerifier} from "./entitlement-check.server.js";
import {readKlaviyoRawDatasetPlan} from "./klaviyo-raw-dataset-plan.server.js";
import {createKlaviyoRawDatasetReader} from "./klaviyo-raw-datasets.server.js";
import {validateKlaviyoRawEligibility} from "./klaviyo-raw-eligibility.server.js";

const fail=()=>{throw Error("KLAVIYO_RAW_CAPTURE_CONFIGURATION_REQUIRED");};
const boundary=Object.freeze({mappingVerified:false,DatasetWritePerformed:false,authorizesActivation:false,hourlyRefreshActivated:false});
// Configuration is server-owned, finite and default closed. Its target uses the
// existing strict identity/window validator; it never enables the browser route.
export function readKlaviyoRawCapturePlan(environment,now=Date.now()) {
 if(environment?.ADSTABLE_KLAVIYO_RAW_CAPTURE_ENABLED!=="true")return null;
 const raw=environment.ADSTABLE_KLAVIYO_RAW_CAPTURE_PLAN;
 if(typeof raw!=="string"||Buffer.byteLength(raw)>16384)fail();
 let p;try{p=JSON.parse(raw);}catch{fail();}
 return readKlaviyoRawDatasetPlan(p,now);
}

// Dedicated server process only. No route/request/session/verified-caller input,
// OAuth execution, role provisioning or owner-table SQL. The daily handoff
// initializes the shared background SDK only when it needs product access.
export function createKlaviyoRawCaptureExecution({environment,operationId,signal,now=Date.now,fetchFn=globalThis.fetch,
 runtimePoolFactory=options=>new pg.Pool(options),coordinatorPoolFactory,readerPoolFactory,delay,pacerFactory,dailyDatasetHandoff}={}) {
 const env={...environment},configuration=readKlaviyoRawCapturePlan(env,now()),p=configuration?.target;
 if(!p||p.operationId!==operationId||typeof now!=="function"||typeof fetchFn!=="function"
  ||dailyDatasetHandoff!==undefined&&typeof dailyDatasetHandoff!=="function"
  ||typeof runtimePoolFactory!=="function"||signal!==undefined&&!(signal instanceof AbortSignal))fail();
 readRuntimeDatabaseConfig(env);readKlaviyoSourceDatabaseConfig(env);readShopifyPartnerRuntimeConfig(env);
 createConfiguredSourceEvidenceCipher(env);
 if(Number(env.ADSTABLE_KLAVIYO_SOURCE_DB_TIMEOUT_MS)>5000||Number(env.ADSTABLE_GOOGLE_ACCEPTANCE_COORDINATOR_DB_TIMEOUT_MS)>5000)fail();
 let runtime,coordinator;
 try{
  runtime=createGoogleServerRuntime({environment:env,poolFactory:runtimePoolFactory});
  coordinator=createKlaviyoRawCoordinatorPostgresClient({environment:env,poolFactory:coordinatorPoolFactory});
 }catch{void runtime?.close().catch(()=>{});fail();}
 const work=createRefreshWorkRepository(coordinator),quota=createSharedQuotaRepository(coordinator),identity=createIdentityAuthorityRepository(runtime);
 const vault=createTokenVault({database:runtime,environment:env,now:()=>new Date(now())});
 let used=false,running=false,closed=false,reader=null;
 async function close(){if(running)throw Error("KLAVIYO_RAW_CAPTURE_BUSY");if(closed)return;closed=true;
  const results=await Promise.allSettled([reader?.close(),coordinator.close(),runtime.close()]);
  if(results.some(r=>r.status==="rejected"))throw Error("KLAVIYO_RAW_CAPTURE_CLOSE_UNCONFIRMED");}
 return Object.freeze({async run(...args){
  if(args.length||used||closed)throw Error("KLAVIYO_RAW_CAPTURE_EXECUTION_USED");used=true;running=true;
  const controller=new AbortController(),forward=()=>controller.abort();signal?.addEventListener("abort",forward,{once:true});if(signal?.aborted)forward();
  const start=now(),deadline=Math.min(start+150000,Date.parse(p.expiresAt)),timer=setTimeout(forward,Math.max(1,deadline-start));
  // Reserve both native observations and the bounded encrypted write. These are
  // derived worst-case costs of this single plan, never provider quota defaults.
  
  const cost={connections:3,
   requests:configuration.limits.maxRequests+1,
   rows:configuration.limits.maxRows+3*configuration.storageLimits.maxRows,
   bytes:configuration.limits.maxBytes+3*configuration.storageLimits.maxBytes,
   dbWrites:96+6*configuration.storageLimits.maxRows+6};
  let products;
  let claim,phase=null,admissionSent=false,paused=false,captured=null;
  const current=()=>{const t=now();return !controller.signal.aborted&&Number.isSafeInteger(t)&&t>=start&&t<deadline;};
  const stopped=(reason)=>Object.freeze({status:captured?.status==="unconfirmed"||captured?.sourceStored===true?"unconfirmed":"stopped",reason,sourceStored:captured?captured.sourceStored:false,
   receiptVerified:captured?.receiptVerified??false,recordCount:null,empty:null,reservationMayExist:admissionSent&&!paused,...boundary});
  const owner={workspaceId:p.workspaceId,installGeneration:Number(p.installGeneration),shopId:p.shopId,shopDomain:p.shopDomain};
  const readIdentity=()=>identity.load({...owner,provider:"klaviyo"});
  const bound=a=>a?.workspaceId===p.workspaceId&&String(a.installGeneration)===p.installGeneration&&a.status==="connected"
   &&a.connectionId===p.connectionId&&a.selectionEpoch===p.selectionId&&a.reportingAccountId===null&&a.accounts?.length===1&&a.accounts[0]?.id===p.accountId
   &&a.connectionVersion===p.connectionVersion&&a.credentialId===p.credentialId;
  const sourceMatches=s=>s?.workspaceId===p.workspaceId&&s.installGeneration===p.installGeneration&&s.provider==="klaviyo"
   &&s.accountId===p.accountId&&s.connectionId===p.connectionId&&s.connectionVersion===p.connectionVersion&&s.selectionId===p.selectionId;
  const context=()=>({claim,window:p.window});
  async function stop(reason){
   if(claim){try{const snapshot=await work.readAdmissionSnapshot();await work.recordStop({job:claim,reason,expectedRevision:snapshot.state.revision});}catch{}}
   return stopped(reason);
  }
  async function advance(stage){if(!current()||await work.advanceStage({...context(),expectedStage:phase,stage})!==true)throw Error("KLAVIYO_RAW_CAPTURE_STAGE_UNCONFIRMED");phase=stage;}
  async function execute(){
   if(!current())return stopped("stopped_before_call");
   const verified=await loadKlaviyoBackgroundOwner({database:runtime,owner});
   if(!current()||!bound(await readIdentity())||!current())return stopped("authority_required");
   const snapshot=await work.readPreflightSnapshot();if(!current())return stopped("stopped_before_call");
   if(snapshot?.configured!==true)return stopped("configuration_missing");
   const candidates=snapshot.candidates?.filter(sourceMatches);if(candidates?.length!==1)return stopped("authority_required");
   const source=candidates[0],jobId=createHash("sha256").update(JSON.stringify(["klaviyo_raw_capture_v1",p.operationId,p.workspaceId,p.installGeneration,p.accountId])).digest("hex");
   const proposal=planRefreshPreflightAdmissions({...snapshot,now:now(),candidates:[{id:jobId,workspaceId:p.workspaceId,installGeneration:p.installGeneration,
    provider:"klaviyo",accountId:p.accountId,scheduledHour:source.scheduledHour,queuedAt:source.queuedAt,workClass:"bootstrap",
    cost,authority:{installationVerified:true,connected:true,setupComplete:true,allowedWindow:true}}]});
   if(proposal.status!=="proposed")return stopped("admission_waiting");
   if(!current()||deadline-now()<140000)return stopped("stopped_before_call");
   admissionSent=true;
   if(await work.commitKlaviyoRawPreflight({expectedRevision:snapshot.state.revision,queueRevision:snapshot.queueRevision,nextState:proposal.nextState,
    source,window:p.window,operationId:p.operationId,deadlineAt:deadline})!==true)return stopped("admission_not_accepted");
   claim=proposal.admitted[0];await advance("checking_authority");
   if(!current()||!bound(await readIdentity())||!current()||!await work.loadBoundAuthority(context())||!current())return stop("authority_required");
   await advance("request_intent");
   const verifier=createAuthorityQuotaEntitlementVerifier({store:work,quotaStore:quota,appId:env.SHOPIFY_APP_GID,environment:env,fetchFn,now,
    limits:{requestTimeoutMs:10000,finishReserveMs:10000,deadlineAt:deadline}});
   const entitlement=await verifier.verify(context());
   if(entitlement?.status!=="verified")return stop(entitlement?.externalOutcome==="unknown"?"request_outcome_unknown":"entitlement_required");
   const execution={...context(),entitlementReceipt:entitlement.receipt},q=await work.loadQuotaContext({...execution,provider:"klaviyo"});
   if(!q||q.accountId!==p.accountId)return stop("configuration_missing");
   if(!current()||deadline-now()<130000||!bound(await readIdentity())||!current())return stop("authority_required");
   if(dailyDatasetHandoff){
    try{
     products=await openDailyProductsGate({
      environment:env,database:runtime,verified,execution,signal:controller.signal,now,fetchFn,
      sourceClient:createKlaviyoSourcePostgresClient,poolFactory:readerPoolFactory,openProducts:openKlaviyoDailyProducts,
     });
     if(!current()||!bound(await readIdentity())||!current())throw Error("DAILY_AUTHORITY_CHANGED");
    }catch{
     paused=await stopBeforeDailyRead(work,claim);
     return stopped(paused?"authority_required":"closure_unconfirmed");
    }
   }
   const tokenVault=Object.freeze({loadProviderTokenSet:v=>vault.loadProviderTokenSet(v)});
   reader=createKlaviyoRawDatasetReader({environment:env,verified,tokenVault,execution,configuration:{...configuration,operationId:p.operationId,source},
    signal:controller.signal,now,fetchFn,poolFactory:readerPoolFactory,delay,pacerFactory});
   captured=await reader.run();await reader.close();
   if(!["stored","partial"].includes(captured.status)){
    const denial=captured.reason==="provider_permission_denied";
    const result=await stop(denial||captured.reason==="provider_throttled"?captured.reason:"request_outcome_unknown");
    if(denial&&bound(await readIdentity())){
     await createProviderConnectionLifecycle({database:runtime,now:()=>new Date(now())}).markReauthorizationRequired({
      installationAuthority:verified.installationAuthority,connectionId:p.connectionId,provider:"klaviyo",
      eventId:captured.deniedAttempt,expectedVersion:p.connectionVersion,reason:"klaviyo_reporting_authorization_rejected",
     });
    }
    return {...result,datasets:captured.datasets,reason:captured.reason};
   }
   for(const dataset of Object.values(captured.datasets))validateKlaviyoRawEligibility(dataset.eligibility,{window:p.window,source});
   if(!current()||deadline-now()<10000)return stop("authority_check_failed_after_request");
   const currentIdentity=await readIdentity();
   if(!current()||!bound(currentIdentity)||!await work.loadBoundAuthority(context())
    ||await work.isEntitlementCurrent({...context(),receipt:entitlement.receipt})!==true)return stop("authority_check_failed_after_request");
   if(dailyDatasetHandoff){
    const datasets=Object.values(captured.datasets);
    if(captured.contentVerified!==true||datasets.some(dataset=>dataset.status!=="stored"||dataset.eligibility.includesPreConnectionHours)){
     await advance("response_received");
     const reason=datasets.some(dataset=>dataset.eligibility?.includesPreConnectionHours)
      ?"klaviyo_day_contains_preconnection_hours":"klaviyo_source_incomplete";
     return Object.freeze({...captured,operationId:p.operationId,...boundary,status:"awaiting_dataset",
      datasetStatus:"held",datasetReason:reason,jobPaused:false,reservationMayExist:true});
    }
    let ready=false;
    const result=await dailyDatasetHandoff({
     async withProducts(prepare){
      if(!current()||phase!=="request_intent")throw Error("KLAVIYO_PRODUCT_AUTHORITY_REQUIRED");
      return prepare(products.access);
     },
     async markReady(){
      if(ready||!current()||!bound(await readIdentity())||!await work.loadBoundAuthority(context())
       ||await work.isEntitlementCurrent({...context(),receipt:entitlement.receipt})!==true||!current())
       throw Error("KLAVIYO_PRODUCT_AUTHORITY_REQUIRED");
      await advance("response_received");
      await advance("ready_for_dataset");
      ready=true;
     },
     owner:{workspaceId:p.workspaceId,installationId:currentIdentity.installationId,generation:p.installGeneration,
      shopId:p.shopId,shopDomain:p.shopDomain,provider:"klaviyo",connectionId:p.connectionId,
      connectionVersion:String(currentIdentity.connectionVersion),credentialId:currentIdentity.credentialId,
      accountId:p.accountId,selectionEpoch:currentIdentity.selectionEpoch},
     batches:datasets.map(({attemptId})=>({attemptId,ordinal:0})),claim,window:p.window,signal:controller.signal,
     limits:{maxPages:300,maxRows:20000,maxBytes:16777216,deadlineAt:deadline},
    });
    if(!ready)await advance("response_received");
    if(!ready&&result.closed)throw Error("KLAVIYO_RAW_CAPTURE_STAGE_UNCONFIRMED");
    return Object.freeze({...captured,operationId:p.operationId,...boundary,status:result.closed?"completed":"awaiting_dataset",
     datasetStatus:result.status,...(result.reason?{datasetReason:result.reason}:{}),DatasetWritePerformed:result.closed,
     jobPaused:false,reservationMayExist:!result.closed});
   }
   await advance("response_received");
   if(!current()||await work.finishClaim({claim,outcome:"paused"})!==true)return stopped("closure_unconfirmed");paused=true;
   if(!current()||!bound(await readIdentity()))return stopped("authority_check_failed_after_request");
   return Object.freeze({...captured,operationId:p.operationId,jobPaused:true,reservationMayExist:false,...boundary});
  }
  let result;
  try{try{result=await execute();}finally{await products?.close();}}catch{
   result=stopped(claim?"execution_unconfirmed":"admission_unconfirmed");
   if(captured?.reason==="provider_permission_denied")result={...result,datasets:captured.datasets};
  }
  finally{clearTimeout(timer);signal?.removeEventListener("abort",forward);controller.abort();running=false;}
  try{await close();}catch{return Object.freeze({...result,status:"unconfirmed",reason:"close_unconfirmed",recordCount:null,empty:null});}
  return result;
 },close});
}
