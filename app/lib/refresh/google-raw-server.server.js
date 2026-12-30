import {openDailyProductsGate,stopBeforeDailyRead} from "./daily-products-gate.server.js";
import {openGoogleDailyProducts} from "./quota-authority-binding.server.js";
import {bindGoogleDailyIdentity} from "./google-development-identity.server.js";
import {prepareGoogleDailyProductIdentity} from "./google-daily-product-identity.server.js";
import pg from "pg";
import {saveGoogleReportingAccess} from "../database/provider-account-authority-repository.server.js";
import {createProviderConnectionLifecycle} from "../oauth/provider-connection-lifecycle.server.js";
import {createGoogleAccountSelectionRepository} from "../database/google-account-selection-repository.server.js";
import {createHash} from "node:crypto";
import {readGoogleAcceptancePlan,GOOGLE_ACCEPTANCE_WORK_COST} from "./google-acceptance-server.server.js";
import {readRuntimeDatabaseConfig} from "../database/runtime-postgres.server.js";
import {createGoogleServerRuntime} from "./google-server-runtime.server.js";
import {createGoogleAcceptanceCoordinatorPostgresClient} from "../database/google-acceptance-coordinator-postgres.server.js";
import {createGoogleSourcePostgresClient,readGoogleSourceDatabaseConfig} from "../database/google-source-postgres.server.js";
import {createIdentityAuthorityRepository} from "../database/identity-authority-repository.server.js";
import {createRefreshWorkRepository} from "../database/refresh-work-repository.server.js";
import {createSharedQuotaRepository} from "../database/shared-quota-repository.server.js";
import {createTokenVault} from "../oauth/token-vault.server.js";
import {createConfiguredSourceEvidenceCipher,readSourceStoragePolicy} from "../database/source-evidence-config.server.js";
import {readShopifyPartnerRuntimeConfig} from "../shopify/partner-api.server.js";
import {loadGoogleBackgroundOwner} from "./google-background-owner.server.js";
import {planRefreshPreflightAdmissions} from "./admission-policy.server.js";
import {createAuthorityQuotaEntitlementVerifier} from "./entitlement-check.server.js";
import {createGoogleRawReader} from "./google-raw-reader.server.js";
import {readGoogleRawDatasetPlan,validateMerchantBinding} from "./google-raw-dataset-plan.server.js";
import {createGoogleRawDatasetReader} from "./google-raw-datasets.server.js";

const fail=()=>{throw Error("GOOGLE_RAW_CAPTURE_CONFIGURATION_REQUIRED");};
const exact=(v,keys)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).sort().join()===keys.slice().sort().join();
const boundary=Object.freeze({mappingVerified:false,DatasetWritePerformed:false,authorizesActivation:false,hourlyRefreshActivated:false});
// Configuration is server-owned, finite and default closed. Its target uses the
// existing strict identity/window validator; it never enables the browser route.
export function readGoogleRawCapturePlan(environment,now=Date.now()) {
 if(environment?.ADSTABLE_GOOGLE_RAW_CAPTURE_ENABLED!=="true")return null;
 const raw=environment.ADSTABLE_GOOGLE_RAW_CAPTURE_PLAN;
 if(typeof raw!=="string"||Buffer.byteLength(raw)>16384)fail();
 let p;try{p=JSON.parse(raw);}catch{fail();}
 if(p?.version===2)return readGoogleRawDatasetPlan(p,now);
 if(!exact(p,["target","limits","storageLimits","sourcePolicy"]))fail();
 const target=readGoogleAcceptancePlan({ADSTABLE_GOOGLE_ACCEPTANCE_ENABLED:"true",ADSTABLE_GOOGLE_ACCEPTANCE_PLAN:JSON.stringify(p.target)},now);
 const l=p.limits,s=p.storageLimits;
 if(!exact(l,["maxBytes","maxElapsedMs","maxLinkPages","maxLinks","maxPages","maxRows"])
  ||Object.values(l).some(v=>!Number.isSafeInteger(v)||v<1)||l.maxElapsedMs>60000||l.maxBytes>GOOGLE_ACCEPTANCE_WORK_COST.bytes
  ||l.maxPages!==1||l.maxLinkPages!==1
  ||["maxPages","maxRows","maxLinks","maxLinkPages"].some(k=>l[k]>1000)
  ||!exact(s,["maxRows","maxBytes"])||!Number.isSafeInteger(s.maxRows)||s.maxRows<1||s.maxRows>GOOGLE_ACCEPTANCE_WORK_COST.rows
  ||!Number.isSafeInteger(s.maxBytes)||s.maxBytes<1||s.maxBytes>GOOGLE_ACCEPTANCE_WORK_COST.bytes)fail();
 return {target,limits:l,storageLimits:s,sourcePolicy:readSourceStoragePolicy(p.sourcePolicy,now)};
}

// Dedicated server process only. No route/request/session/verified-caller input,
// OAuth execution, SDK global hook, role provisioning or owner-table SQL.
export function createGoogleRawCaptureExecution({environment,operationId,signal,now=Date.now,fetchFn=globalThis.fetch,
 runtimePoolFactory=options=>new pg.Pool(options),coordinatorPoolFactory,readerPoolFactory,collectCatalogUsage=false,productIdentity,googleIdentity,dailyDatasetHandoff}={}) {
 const env={...environment},configuration=readGoogleRawCapturePlan(env,now()),p=configuration?.target;
 if(dailyDatasetHandoff!==undefined&&(configuration?.version!==2||typeof dailyDatasetHandoff!=="function"))fail();
 if(!p||p.operationId!==operationId||typeof collectCatalogUsage!=="boolean"||typeof now!=="function"||typeof fetchFn!=="function"
  ||typeof runtimePoolFactory!=="function"||signal!==undefined&&!(signal instanceof AbortSignal))fail();
 readRuntimeDatabaseConfig(env);readGoogleSourceDatabaseConfig(env);readShopifyPartnerRuntimeConfig(env);
 createConfiguredSourceEvidenceCipher(env);
 if(Number(env.ADSTABLE_GOOGLE_SOURCE_DB_TIMEOUT_MS)>5000||Number(env.ADSTABLE_GOOGLE_ACCEPTANCE_COORDINATOR_DB_TIMEOUT_MS)>5000)fail();
 let runtime,coordinator;
 try{
  runtime=createGoogleServerRuntime({environment:env,poolFactory:runtimePoolFactory});
  coordinator=createGoogleAcceptanceCoordinatorPostgresClient({environment:env,poolFactory:coordinatorPoolFactory});
 }catch{void runtime?.close().catch(()=>{});fail();}
 const work=createRefreshWorkRepository(coordinator),quota=createSharedQuotaRepository(coordinator),identity=createIdentityAuthorityRepository(runtime);
 const vault=createTokenVault({database:runtime,environment:env,now:()=>new Date(now())});
 let used=false,running=false,closed=false,reader=null;
 async function close(){if(running)throw Error("GOOGLE_RAW_CAPTURE_BUSY");if(closed)return;closed=true;
  const results=await Promise.allSettled([reader?.close(),coordinator.close(),runtime.close()]);
  if(results.some(r=>r.status==="rejected"))throw Error("GOOGLE_RAW_CAPTURE_CLOSE_UNCONFIRMED");}
 return Object.freeze({async run(...args){
  if(args.length||used||closed)throw Error("GOOGLE_RAW_CAPTURE_EXECUTION_USED");used=true;running=true;
  const controller=new AbortController(),forward=()=>controller.abort();signal?.addEventListener("abort",forward,{once:true});if(signal?.aborted)forward();
  const start=now(),deadline=Math.min(start+90000,Date.parse(p.expiresAt)),timer=setTimeout(forward,Math.max(1,deadline-start));
  // Reserve both native observations and the bounded encrypted write. These are
  // derived worst-case costs of this single plan, never provider quota defaults.
  const datasetMode=configuration.version===2;
  const cost={...GOOGLE_ACCEPTANCE_WORK_COST,
   requests:datasetMode?configuration.limits.maxRequests+2:GOOGLE_ACCEPTANCE_WORK_COST.requests,
   rows:configuration.limits.maxRows+2*configuration.limits.maxLinks+(datasetMode?3:1)*configuration.storageLimits.maxRows,
   bytes:configuration.limits.maxBytes+(datasetMode?3:1)*configuration.storageLimits.maxBytes,
   dbWrites:GOOGLE_ACCEPTANCE_WORK_COST.dbWrites+(datasetMode?6:2)*configuration.storageLimits.maxRows+(datasetMode?6:2)};
  let products;
  let claim,phase=null,admissionSent=false,paused=false,captured=null,renewal=null;
  const current=()=>{const t=now();return !controller.signal.aborted&&Number.isSafeInteger(t)&&t>=start&&t<deadline;};
  const stopped=(reason)=>Object.freeze({status:captured?.status==="unconfirmed"||captured?.sourceStored===true?"unconfirmed":"stopped",reason,sourceStored:captured?captured.sourceStored:false,
   receiptVerified:captured?.receiptVerified??false,recordCount:null,empty:null,reservationMayExist:admissionSent&&!paused,...boundary});
  const owner={workspaceId:p.workspaceId,installGeneration:Number(p.installGeneration),shopId:p.shopId,shopDomain:p.shopDomain};
  const selections=createGoogleAccountSelectionRepository(runtime);
  let targetMerchant=datasetMode ? configuration.merchant?.targetAccountId : p.merchantId;
  let merchantSelection,merchantWarning,accessDenied;
  async function readIdentity(){
   const active=await identity.load({...owner,provider:"google_ads",googleAccess:datasetMode&&accessDenied===undefined});
   accessDenied??=active?.googleAccessDenied;
   if(!bound(active))return null;
   // A sealed job and its quota belong to one pair. Never retarget an old job.
   const selected=await selections.currentMerchant(owner,
    {connectionId:active.connectionId,version:active.connectionVersion},active.reportingAccountId);
   if(datasetMode&&configuration.merchant==="active"){
    if(!selected||!current())return null;
    const route=await selections.prepareMerchant(owner,{connectionId:active.connectionId,version:active.connectionVersion},
     active.reportingAccountId,selected.selectionId);
    if(!route||route.targetAccountId!==selected.id)return null;
    configuration.merchant=validateMerchantBinding(route);
    targetMerchant=route.targetAccountId;
   }
   merchantWarning=selected?.warning;
   if(selected?.id!==targetMerchant)return null;
   if(merchantSelection===undefined)merchantSelection=selected?.selectionId??null;
   return (selected?.selectionId??null)===merchantSelection ? active : null;
  }
  const bound=a=>a?.workspaceId===p.workspaceId&&String(a.installGeneration)===p.installGeneration&&a.status==="connected"
   &&a.connectionId===p.connectionId&&a.selectionEpoch===p.selectionId&&a.reportingAccountId===p.accountId
   &&a.connectionVersion===(renewal?.version??p.connectionVersion)&&a.credentialId===(renewal?.credentialId??p.credentialId);
  const sourceMatches=s=>s?.workspaceId===p.workspaceId&&s.installGeneration===p.installGeneration&&s.provider==="google_ads"
   &&s.accountId===p.accountId&&s.connectionId===p.connectionId&&s.connectionVersion===p.connectionVersion&&s.selectionId===p.selectionId;
  const context=()=>({claim,window:p.window});
  async function stop(reason){
   if(claim){try{const snapshot=await work.readAdmissionSnapshot();await work.recordStop({job:claim,reason,expectedRevision:snapshot.state.revision});}catch{}}
   return stopped(reason);
  }
  async function advance(stage){if(!current()||await work.advanceStage({...context(),expectedStage:phase,stage})!==true)throw Error("GOOGLE_RAW_CAPTURE_STAGE_UNCONFIRMED");phase=stage;}
  async function execute(){
   if(!current())return stopped("stopped_before_call");
   const verified=await loadGoogleBackgroundOwner({database:runtime,owner});
   if(!current()||!bound(await readIdentity())||!current())return stopped("authority_required");
   const snapshot=await work.readPreflightSnapshot();if(!current())return stopped("stopped_before_call");
   if(snapshot?.configured!==true)return stopped("configuration_missing");
   const candidates=snapshot.candidates?.filter(sourceMatches);if(candidates?.length!==1)return stopped("authority_required");
   const source=candidates[0],jobId=createHash("sha256").update(JSON.stringify(["google_raw_capture_v1",p.operationId,p.workspaceId,p.installGeneration,p.accountId])).digest("hex");
   const proposal=planRefreshPreflightAdmissions({...snapshot,now:now(),candidates:[{id:jobId,workspaceId:p.workspaceId,installGeneration:p.installGeneration,
    provider:"google_ads",accountId:p.accountId,scheduledHour:source.scheduledHour,queuedAt:source.queuedAt,workClass:"bootstrap",
    cost,authority:{installationVerified:true,connected:true,setupComplete:true,allowedWindow:true}}]});
   if(proposal.status!=="proposed")return stopped("admission_waiting");
   if(!current()||deadline-now()<80000)return stopped("stopped_before_call");
   admissionSent=true;
   if(await work.commitPreflight({expectedRevision:snapshot.state.revision,queueRevision:snapshot.queueRevision,nextState:proposal.nextState,
    source,window:p.window,partitionId:"google-raw-capture:"+p.operationId,deadlineAt:deadline})!==true)return stopped("admission_not_accepted");
   claim=proposal.admitted[0];await advance("checking_authority");
   if(!current()||!bound(await readIdentity())||!current()||!await work.loadBoundAuthority(context())||!current())return stop("authority_required");
   await advance("request_intent");
   const verifier=createAuthorityQuotaEntitlementVerifier({store:work,quotaStore:quota,appId:env.SHOPIFY_APP_GID,environment:env,fetchFn,now,
    limits:{requestTimeoutMs:10000,finishReserveMs:10000,deadlineAt:deadline}});
   const entitlement=await verifier.verify(context());
   if(entitlement?.status!=="verified")return stop(entitlement?.externalOutcome==="unknown"?"request_outcome_unknown":"entitlement_required");
   const execution={...context(),entitlementReceipt:entitlement.receipt},q=await work.loadQuotaContext({...execution,provider:"google_ads"});
   if(datasetMode){if(!q||configuration.merchant!==null&&Object.keys(configuration.merchant).some(k=>q.merchant?.[k]!==configuration.merchant[k]))return stop("configuration_missing");}
   else if(q?.merchant?.targetAccountId!==p.merchantId||q.merchant.quotaAccountId!==p.merchantQuotaAccountId
    ||q.merchant.bindingEpoch!==p.merchantBindingEpoch||q.merchant.apiVersion!=="products/v1")return stop("configuration_missing");
   if(!current()||deadline-now()<70000||!bound(await readIdentity())||!current())return stop("authority_required");
   if(dailyDatasetHandoff){
    try{
     products=await openDailyProductsGate({
      environment:env,database:runtime,verified,execution,signal:controller.signal,now,fetchFn,
      sourceClient:createGoogleSourcePostgresClient,poolFactory:readerPoolFactory,openProducts:openGoogleDailyProducts,
     });
     if(!current()||!bound(await readIdentity())||!current())throw Error("DAILY_AUTHORITY_CHANGED");
    }catch{
     paused=await stopBeforeDailyRead(work,claim);
     return stopped(paused?"authority_required":"closure_unconfirmed");
    }
   }
   const tokenVault=Object.freeze({loadProviderTokenSet:v=>vault.loadProviderTokenSet(v),async renewGoogleIdentityCredential(v){
    if(renewal||!current()||v.connectionId!==p.connectionId||v.expectedVersion!==p.connectionVersion||v.expectedCredentialId!==p.credentialId)
     throw Error("GOOGLE_RAW_CAPTURE_RENEWAL_UNCONFIRMED");
    const result=await vault.renewGoogleIdentityCredential(v);renewal=result;return result;
   }});
   reader=datasetMode?createGoogleRawDatasetReader({environment:env,verified,tokenVault,execution,configuration:{...configuration,operationId:p.operationId},
    dailyReport:dailyDatasetHandoff!==undefined,includeProductIntent:true,signal:controller.signal,now,fetchFn,collectCatalogUsage,poolFactory:readerPoolFactory}):createGoogleRawReader({environment:env,verified,tokenVault,execution,configuration:{merchantId:p.merchantId,
    limits:configuration.limits,storageLimits:configuration.storageLimits,sourcePolicy:configuration.sourcePolicy},
    signal:controller.signal,now,fetchFn,poolFactory:readerPoolFactory});
   captured=await reader.run();await reader.close();
   if(datasetMode&&captured.reason==="reauthorization_required"){
    if(!current()||!bound(await readIdentity())||!current())return stop("authority_check_failed_after_request");
    const snapshot=await work.readAdmissionSnapshot();
    const receipt=await work.recordStop({job:claim,reason:"reauthorization_required",expectedRevision:snapshot.state.revision});
    if(receipt?.recorded!==true||receipt.state!=="blocked")return stopped("closure_unconfirmed");
    paused=true;
    if(!current())return stopped("authority_check_failed_after_request");
    const lifecycle=createProviderConnectionLifecycle({database:runtime});
    await lifecycle.markReauthorizationRequired({installationAuthority:verified.installationAuthority,
     provider:"google_ads",connectionId:p.connectionId,expectedVersion:p.connectionVersion,
     reason:captured.missingRefreshScope?"google_refresh_scope_missing":"google_refresh_grant_rejected"});
    return stopped("reauthorization_required");
   }
   if(datasetMode&&(captured.googleAccessDenied===true||(accessDenied && captured.status==="stored"))){
    const denied=captured.googleAccessDenied===true;
    if(denied){
     const snapshot=await work.readAdmissionSnapshot();
     const receipt=await work.recordStop({job:claim,reason:"provider_permission_denied",deniedAttempt:captured.deniedAttempt,expectedRevision:snapshot.state.revision});
     if(receipt?.recorded!==true||receipt.state!=="paused")return stopped("closure_unconfirmed");
     paused=true;
    }
    if(!current()||!await saveGoogleReportingAccess(runtime,owner,{
     connectionId:p.connectionId,credentialId:renewal?.credentialId??p.credentialId,
     reportingAccountId:p.accountId,googleBindingId:p.selectionId},denied)){
      return denied?stopped("authority_required"):stop("authority_required");
    }
    if(denied)return {...stopped("provider_permission_denied"),datasets:captured.datasets};
   }
   // Only a settled link or product-read failure can pause for Merchant correction.
   const productsDenied=captured.merchantProductsDenied===true&&captured.reason==="provider_permission_denied";
   if(datasetMode&&(productsDenied||captured.reason==="merchant_target_not_linked")){
    const warning=captured.reason;
    const snapshot=await work.readAdmissionSnapshot();
    const receipt=productsDenied
     ? (await coordinator.query("select operations.pause_google_merchant_products($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) as result",
        [p.workspaceId,p.installGeneration,p.connectionId,renewal?.version??p.connectionVersion,
         p.accountId,merchantSelection,claim.id,claim.fence,snapshot.state.revision,captured.stoppedOperation])).rows[0]?.result
     : await work.recordStop({job:claim,reason:"authority_check_failed_after_request",expectedRevision:snapshot.state.revision});
    if(receipt?.recorded!==true||receipt.state!=="paused")return stopped("closure_unconfirmed");
    paused=true;
    if(!current()||!merchantSelection)return stopped("authority_required");
    if(!productsDenied&&merchantWarning!==warning
     &&!await selections.saveMerchantWarning(owner,{connectionId:p.connectionId,version:renewal?.version??p.connectionVersion},
       p.accountId,merchantSelection,warning))return stopped("authority_required");
    return {...stopped(captured.reason),datasets:captured.datasets,jobPaused:true};
   }
   if(datasetMode&&merchantSelection&&current()){
    const warning=captured.datasets?.merchant_identity?.status==="stored" ? null : undefined;
    if(warning!==undefined&&warning!==(merchantWarning??null)
     &&!await selections.saveMerchantWarning(owner,{connectionId:p.connectionId,version:renewal?.version??p.connectionVersion},
       p.accountId,merchantSelection,warning))return stop("authority_required");
   }
   if(captured.status!=="stored"&&!(datasetMode&&captured.status==="partial"))return {...await stop(["provider_permission_denied","provider_throttled"].includes(captured.reason)?captured.reason:"request_outcome_unknown"),...datasetMode?{datasets:captured.datasets,reason:captured.reason}: {}};
   if(!current()||deadline-now()<10000)return stop("authority_check_failed_after_request");
   const currentIdentity=await readIdentity();
   if(!current()||deadline-now()<10000||!bound(currentIdentity)||!await work.loadBoundAuthority(context())
    ||await work.isEntitlementCurrent({...context(),receipt:entitlement.receipt})!==true)return stop("authority_check_failed_after_request");
   if(dailyDatasetHandoff){
    const reports=["account_performance","product_performance"].map(name=>captured.datasets[name]);
    const merchant=captured.datasets.merchant_identity;
    if(captured.contentVerified!==true||reports.some(report=>report?.status!=="stored")
     ||merchant?.status!=="stored"&&merchant?.reason!=="merchant_link_absent")return stop("validation_failed_after_request");
    const batches=reports.flatMap(report=>(report.packageReceipts??[report]).map(({attemptId,ordinal})=>({attemptId,ordinal})));
    const input={
     owner:{workspaceId:p.workspaceId,installationId:currentIdentity.installationId,generation:p.installGeneration,shopId:p.shopId,
      shopDomain:p.shopDomain,provider:"google_ads",connectionId:p.connectionId,connectionVersion:String(currentIdentity.connectionVersion),
      credentialId:currentIdentity.credentialId,accountId:p.accountId,selectionEpoch:p.selectionId},
     batches,claim,window:p.window,signal:controller.signal,
     limits:{maxPages:300,maxRows:20000,maxBytes:16777216,deadlineAt:deadline},
    };
    let register;
    if(merchant.status==="stored"){
     try{
      register=await prepareGoogleDailyProductIdentity({...input,merchant,merchantId:configuration.merchant.targetAccountId,
       execution,tokenVault,environment:env,now,fetchFn,options:productIdentity?.backgroundProducts
         ?{...productIdentity,verified,backgroundProducts:{shopify:productIdentity.backgroundProducts.shopify,database:runtime}}
         :productIdentity??bindGoogleDailyIdentity(configuration,googleIdentity,{environment:env,database:runtime,verified,now}),
       sourcePolicy:configuration.sourcePolicy});
     }catch{return stop("validation_failed_after_request");}
    }
    await advance("response_received");
    await advance("ready_for_dataset");
    if(register){
     try{await register();}catch{return stop("validation_failed_after_request");}
    }
    const result=await dailyDatasetHandoff(input);
    return Object.freeze({...captured,operationId:p.operationId,...boundary,
     status:result.closed?"completed":"awaiting_dataset",datasetStatus:result.status,
     ...(result.reason?{datasetReason:result.reason}:{}),DatasetWritePerformed:result.closed,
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
