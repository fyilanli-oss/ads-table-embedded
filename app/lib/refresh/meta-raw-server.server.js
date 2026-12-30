import {createProviderConnectionLifecycle} from "../oauth/provider-connection-lifecycle.server.js";
import {openDailyProductsGate,stopBeforeDailyRead} from "./daily-products-gate.server.js";
import pg from "pg";
import {createHash} from "node:crypto";
import {readRuntimeDatabaseConfig} from "../database/runtime-postgres.server.js";
import {createGoogleServerRuntime} from "./google-server-runtime.server.js";
import {createMetaRawCoordinatorPostgresClient} from "../database/meta-raw-coordinator-postgres.server.js";
import {createDailyRefreshExecution} from "./daily-refresh.server.js";
import {prepareMetaDailyWrite} from "../database/dataset-reconciliation.server.js";
import {openMetaDailyProducts} from "./quota-authority-binding.server.js";
import {createMetaSourcePostgresClient,readMetaSourceDatabaseConfig} from "../database/meta-source-postgres.server.js";
import {createIdentityAuthorityRepository} from "../database/identity-authority-repository.server.js";
import {createRefreshWorkRepository} from "../database/refresh-work-repository.server.js";
import {createSharedQuotaRepository} from "../database/shared-quota-repository.server.js";
import {createTokenVault} from "../oauth/token-vault.server.js";
import {createConfiguredSourceEvidenceCipher} from "../database/source-evidence-config.server.js";
import {readShopifyPartnerRuntimeConfig} from "../shopify/partner-api.server.js";
import {loadMetaBackgroundOwner} from "./meta-background-owner.server.js";
import {planRefreshPreflightAdmissions} from "./admission-policy.server.js";
import {createAuthorityQuotaEntitlementVerifier} from "./entitlement-check.server.js";
import {readMetaRawDatasetPlan} from "./meta-raw-dataset-plan.server.js";
import {createMetaRawDatasetReader} from "./meta-raw-datasets.server.js";
import {validateMetaRawEligibility} from "./meta-raw-eligibility.server.js";

const fail=()=>{throw Error("META_RAW_CAPTURE_CONFIGURATION_REQUIRED");};
const boundary=Object.freeze({mappingVerified:false,DatasetWritePerformed:false,authorizesActivation:false,hourlyRefreshActivated:false});
// Configuration is server-owned, finite and default closed. Its target uses the
// existing strict identity/window validator; it never enables the browser route.
export function readMetaRawCapturePlan(environment,now=Date.now()) {
 if(environment?.ADSTABLE_META_RAW_CAPTURE_ENABLED!=="true")return null;
 const raw=environment.ADSTABLE_META_RAW_CAPTURE_PLAN;
 if(typeof raw!=="string"||Buffer.byteLength(raw)>16384)fail();
 let p;try{p=JSON.parse(raw);}catch{fail();}
 return readMetaRawDatasetPlan(p,now);
}

// Dedicated server process only. No route/request/session/verified-caller input,
// OAuth execution, role provisioning or owner-table SQL.
export function createMetaRawCaptureExecution(options) {
 return createMetaCapture(options);
}

export function createMetaDailyRefreshExecution({deliver,datasetPoolFactory,...capture}={}) {
 return createDailyRefreshExecution({
  capture,deliver,datasetPoolFactory,prepareDataset:prepareMetaDailyWrite,
  createCapture:({dailyDatasetHandoff,...options})=>createMetaCapture(options,dailyDatasetHandoff),
 });
}

function createMetaCapture({environment,operationId,signal,now=Date.now,fetchFn=globalThis.fetch,
 runtimePoolFactory=options=>new pg.Pool(options),coordinatorPoolFactory,readerPoolFactory,collectCatalogUsage=false}={},dailyDatasetHandoff) {
 const env={...environment},configuration=readMetaRawCapturePlan(env,now()),p=configuration?.target;
 if(!p||p.operationId!==operationId||typeof collectCatalogUsage!=="boolean"||typeof now!=="function"||typeof fetchFn!=="function"
  ||typeof runtimePoolFactory!=="function"||signal!==undefined&&!(signal instanceof AbortSignal))fail();
 readRuntimeDatabaseConfig(env);readMetaSourceDatabaseConfig(env);readShopifyPartnerRuntimeConfig(env);
 createConfiguredSourceEvidenceCipher(env);
 if(Number(env.ADSTABLE_META_SOURCE_DB_TIMEOUT_MS)>5000||Number(env.ADSTABLE_GOOGLE_ACCEPTANCE_COORDINATOR_DB_TIMEOUT_MS)>5000)fail();
 let runtime,coordinator;
 try{
  runtime=createGoogleServerRuntime({environment:env,poolFactory:runtimePoolFactory});
  coordinator=createMetaRawCoordinatorPostgresClient({environment:env,poolFactory:coordinatorPoolFactory});
 }catch{void runtime?.close().catch(()=>{});fail();}
 const work=createRefreshWorkRepository(coordinator),quota=createSharedQuotaRepository(coordinator),identity=createIdentityAuthorityRepository(runtime);
 const vault=createTokenVault({database:runtime,environment:env,now:()=>new Date(now())});
 let used=false,running=false,closed=false,reader=null;
 async function close(){if(running)throw Error("META_RAW_CAPTURE_BUSY");if(closed)return;closed=true;
  const results=await Promise.allSettled([reader?.close(),coordinator.close(),runtime.close()]);
  if(results.some(r=>r.status==="rejected"))throw Error("META_RAW_CAPTURE_CLOSE_UNCONFIRMED");}
 return Object.freeze({async run(...args){
  if(args.length||used||closed)throw Error("META_RAW_CAPTURE_EXECUTION_USED");used=true;running=true;
  const controller=new AbortController(),forward=()=>controller.abort();signal?.addEventListener("abort",forward,{once:true});if(signal?.aborted)forward();
  const start=now(),deadline=Math.min(start+90000,Date.parse(p.expiresAt)),timer=setTimeout(forward,Math.max(1,deadline-start));
  // Reserve both native observations and the bounded encrypted write. These are
  // derived worst-case costs of this single plan, never provider quota defaults.
  
  const cost={connections:3,
   requests:configuration.limits.maxRequests+1,
   rows:configuration.limits.maxRows+2*configuration.storageLimits.maxRows,
   bytes:configuration.limits.maxBytes+2*configuration.storageLimits.maxBytes,
   dbWrites:64+4*configuration.storageLimits.maxRows+4};
  let products;
  let claim,phase=null,admissionSent=false,paused=false,captured=null;
  const current=()=>{const t=now();return !controller.signal.aborted&&Number.isSafeInteger(t)&&t>=start&&t<deadline;};
  const stopped=(reason)=>Object.freeze({status:reason==="closure_unconfirmed"||captured?.status==="unconfirmed"||captured?.sourceStored===true?"unconfirmed":"stopped",reason,sourceStored:captured?captured.sourceStored:false,
   receiptVerified:captured?.receiptVerified??false,recordCount:null,empty:null,reservationMayExist:admissionSent&&!paused,...boundary});
  const owner={workspaceId:p.workspaceId,installGeneration:Number(p.installGeneration),shopId:p.shopId,shopDomain:p.shopDomain};
  const readIdentity=()=>identity.load({...owner,provider:"meta"});
  const bound=a=>a?.workspaceId===p.workspaceId&&String(a.installGeneration)===p.installGeneration&&a.status==="connected"
   &&a.connectionId===p.connectionId&&a.selectionEpoch===p.selectionId&&a.reportingAccountId===p.accountId
   &&a.connectionVersion===p.connectionVersion&&a.credentialId===p.credentialId;
  const sourceMatches=s=>s?.workspaceId===p.workspaceId&&s.installGeneration===p.installGeneration&&s.provider==="meta"
   &&s.accountId===p.accountId&&s.connectionId===p.connectionId&&s.connectionVersion===p.connectionVersion&&s.selectionId===p.selectionId;
  const context=()=>({claim,window:p.window});
  async function stop(reason,sourceReason=reason,deniedAttempt){
   if(!claim)return stopped(sourceReason);
   let receipt;
   try{
    const snapshot=await work.readAdmissionSnapshot();
    receipt=await work.recordStop({job:claim,reason,deniedAttempt,expectedRevision:snapshot.state.revision});
   }catch{return stopped("closure_unconfirmed");}
   if(receipt?.recorded!==true)return stopped("closure_unconfirmed");
   // An uncertain stop is recorded, but the job still holds its reservation.
   if(receipt.state==="uncertain")return Object.freeze({...stopped(sourceReason),status:"unconfirmed"});
   if(!["paused","blocked"].includes(receipt.state))return stopped("closure_unconfirmed");
   paused=true;
   return stopped(sourceReason);
  }
  async function advance(stage){if(!current()||await work.advanceStage({...context(),expectedStage:phase,stage})!==true)throw Error("META_RAW_CAPTURE_STAGE_UNCONFIRMED");phase=stage;}
  async function execute(){
   if(!current())return stopped("stopped_before_call");
   const verified=await loadMetaBackgroundOwner({database:runtime,owner});
   if(!current()||!bound(await readIdentity())||!current())return stopped("authority_required");
   const snapshot=await work.readPreflightSnapshot();if(!current())return stopped("stopped_before_call");
   if(snapshot?.configured!==true)return stopped("configuration_missing");
   const candidates=snapshot.candidates?.filter(sourceMatches);if(candidates?.length!==1)return stopped("authority_required");
   const source=candidates[0],jobId=createHash("sha256").update(JSON.stringify(["meta_raw_capture_v1",p.operationId,p.workspaceId,p.installGeneration,p.accountId])).digest("hex");
   const proposal=planRefreshPreflightAdmissions({...snapshot,now:now(),candidates:[{id:jobId,workspaceId:p.workspaceId,installGeneration:p.installGeneration,
    provider:"meta",accountId:p.accountId,scheduledHour:source.scheduledHour,queuedAt:source.queuedAt,workClass:"bootstrap",
    cost,authority:{installationVerified:true,connected:true,setupComplete:true,allowedWindow:true}}]});
   if(proposal.status!=="proposed")return stopped("admission_waiting");
   if(!current()||deadline-now()<80000)return stopped("stopped_before_call");
   admissionSent=true;
   if(await work.commitMetaRawPreflight({expectedRevision:snapshot.state.revision,queueRevision:snapshot.queueRevision,nextState:proposal.nextState,
    source,window:p.window,operationId:p.operationId,deadlineAt:deadline})!==true)return stopped("admission_not_accepted");
   claim=proposal.admitted[0];await advance("checking_authority");
   if(!current()||!bound(await readIdentity())||!current()||!await work.loadBoundAuthority(context())||!current())return stop("authority_required");
   await advance("request_intent");
   const verifier=createAuthorityQuotaEntitlementVerifier({store:work,quotaStore:quota,appId:env.SHOPIFY_APP_GID,environment:env,fetchFn,now,
    limits:{requestTimeoutMs:10000,finishReserveMs:10000,deadlineAt:deadline}});
   const entitlement=await verifier.verify(context());
   if(entitlement?.status!=="verified")return stop(entitlement?.externalOutcome==="unknown"?"request_outcome_unknown":"entitlement_required");
   const execution={...context(),entitlementReceipt:entitlement.receipt},q=await work.loadQuotaContext({...execution,provider:"meta"});
   if(!q||q.accountId!==p.accountId)return stop("configuration_missing");
   if(!current()||deadline-now()<70000||!bound(await readIdentity())||!current())return stop("authority_required");
   if(dailyDatasetHandoff){
    try{
     products=await openDailyProductsGate({
      environment:env,database:runtime,verified,execution,signal:controller.signal,now,fetchFn,
      sourceClient:createMetaSourcePostgresClient,poolFactory:readerPoolFactory,openProducts:openMetaDailyProducts,
     });
     if(!current()||!bound(await readIdentity())||!current())throw Error("DAILY_AUTHORITY_CHANGED");
    }catch{
     paused=await stopBeforeDailyRead(work,claim);
     return stopped(paused?"authority_required":"closure_unconfirmed");
    }
   }
   const tokenVault=Object.freeze({loadProviderTokenSet:v=>vault.loadProviderTokenSet(v)});
   const batches=[];
   reader=createMetaRawDatasetReader({environment:env,onStoredBatch:batch=>batches.push(batch),verified,tokenVault,execution,configuration:{...configuration,operationId:p.operationId},
    signal:controller.signal,now,fetchFn,collectCatalogUsage,poolFactory:readerPoolFactory});
   captured=await reader.run();await reader.close();
   if(captured.reason==="reauthorization_required"){
    if(!current()||!bound(await readIdentity())||!current())return stop("authority_check_failed_after_request");
    const result=await stop("reauthorization_required");
    if(!paused||result.status!=="stopped")return result;
    if(!current())return stopped("authority_check_failed_after_request");
    await createProviderConnectionLifecycle({database:runtime}).markReauthorizationRequired({
     installationAuthority:verified.installationAuthority,provider:"meta",connectionId:p.connectionId,
     expectedVersion:p.connectionVersion,reason:"meta_token_rejected_before_daily_read",
    });
    return {...result,datasets:captured.datasets};
   }
   if(captured.status!=="stored"){
    const reason=["provider_permission_denied","provider_throttled"].includes(captured.reason)?captured.reason:"request_outcome_unknown";
    return {...await stop(reason,captured.reason,captured.deniedAttempt),datasets:captured.datasets};
   }
   for(const dataset of Object.values(captured.datasets))validateMetaRawEligibility(dataset.eligibility,{window:p.window,source});
   if(!current()||deadline-now()<10000)return stop("authority_check_failed_after_request");
   const currentIdentity=await readIdentity();
   if(!current()||!bound(currentIdentity)||!await work.loadBoundAuthority(context())
    ||await work.isEntitlementCurrent({...context(),receipt:entitlement.receipt})!==true)return stop("authority_check_failed_after_request");
   if(dailyDatasetHandoff){
    const datasets=Object.values(captured.datasets);
    if(captured.contentVerified!==true||datasets.some(dataset=>dataset.status!=="stored"||dataset.eligibility.includesPreConnectionHours)){
     await advance("response_received");
     const reason=datasets.some(dataset=>dataset.eligibility?.includesPreConnectionHours)
      ?"meta_day_contains_preconnection_hours":"meta_source_incomplete";
     return Object.freeze({...captured,operationId:p.operationId,...boundary,status:"awaiting_dataset",
      datasetStatus:"held",datasetReason:reason,jobPaused:false,reservationMayExist:true});
    }
    let ready=false;
    const result=await dailyDatasetHandoff({
     async withProducts(prepare){
      if(!current()||phase!=="request_intent")throw Error("META_PRODUCT_AUTHORITY_REQUIRED");
      return prepare(products.access);
     },
     async markReady(){
      if(ready||!current()||!bound(await readIdentity())||!await work.loadBoundAuthority(context())
       ||await work.isEntitlementCurrent({...context(),receipt:entitlement.receipt})!==true||!current())
       throw Error("META_PRODUCT_AUTHORITY_REQUIRED");
      await advance("response_received");
      await advance("ready_for_dataset");
      ready=true;
     },
     owner:{workspaceId:p.workspaceId,installationId:currentIdentity.installationId,generation:p.installGeneration,
      shopId:p.shopId,shopDomain:p.shopDomain,provider:"meta",connectionId:p.connectionId,
      connectionVersion:String(currentIdentity.connectionVersion),credentialId:currentIdentity.credentialId,
      accountId:p.accountId,selectionEpoch:currentIdentity.selectionEpoch},
     batches,claim,window:p.window,signal:controller.signal,
     limits:{maxPages:300,maxRows:20000,maxBytes:16777216,deadlineAt:deadline},
    });
    if(!ready)await advance("response_received");
    if(!ready&&result.closed)throw Error("META_RAW_CAPTURE_STAGE_UNCONFIRMED");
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
  try{try{result=await execute();}finally{await products?.close();}}catch{result=stopped(claim?"execution_unconfirmed":"admission_unconfirmed");}
  finally{clearTimeout(timer);signal?.removeEventListener("abort",forward);controller.abort();running=false;}
  try{await close();}catch{return Object.freeze({...result,status:"unconfirmed",reason:"close_unconfirmed",recordCount:null,empty:null});}
  return result;
 },close});
}
