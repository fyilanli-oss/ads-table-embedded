import {isDeepStrictEqual} from "node:util";
import {createShopifyInstallationOwnerRepository} from "../database/shopify-installation-owner-repository.server.js";
import {createScopeResolvedQuotaClients} from "../providers/quota-managed-clients.server.js";
import {refreshWorkIdentity} from "./work-stop-policy.server.js";
import {createQuotaScopeResolver} from "./quota-scope-resolver.server.js";
import {createSharedQuotaGuard} from "./shared-quota.server.js";
import {createQuotaManagedFetch,createQuotaReadExecution} from "./quota-native-fetch.server.js";
import {collectKlaviyoNativeIdentityEvidence, collectKlaviyoIdentityMessageEvidence,collectKlaviyoVerifiedProductCandidateEvidence,collectKlaviyoInteractionEvidence} from "../providers/klaviyo-identity-collection.server.js";
import {klaviyoBusinessDayTimeframe} from "../providers/klaviyo-reporting.server.js";
import {createKlaviyoOrderIdentityRuleLoader} from "../providers/klaviyo-order-rules.server.js";
import {collectMetaNativeIdentityEvidence,collectMetaVerifiedProductCandidateEvidence,collectMetaReportProductCandidateEvidence} from "../providers/meta-identity-collection.server.js";
import {metaIdentityReportWindow,createMetaReportIdentityRuleLoader} from "../providers/meta-report-candidates.server.js";
import {createMetaCandidateSourceRuleLoader} from "../providers/meta-source-candidates.server.js";
import {collectGoogleMerchantIdentityEvidence,collectGoogleVerifiedProductCandidateEvidence} from "../providers/google-identity-collection.server.js";
import {createGoogleCandidateSourceRuleLoader} from "../providers/google-source-candidates.server.js";
import {isShopifyAdminIdentitySdkBridge,closeShopifyAdminOrderSdkClient,closeShopifyAdminSdkClient} from "./shopify-admin-sdk-quota-bridge.server.js";
import {normalizeShopDomain} from "../shopify/installation-authority.server.js";
import {SHOPIFY_ORDER_READ_API_VERSION} from "../shopify/order-read-protocol.server.js";
import {createShopifyOrderReadExecution} from "../shopify/order-collection.server.js";
import {randomUUID} from "node:crypto";
import {prepareGoogleIdentitySourceWrite} from "../providers/google-source-write.server.js";
import {prepareMetaIdentitySourceWrite} from "../providers/meta-source-write.server.js";
import {prepareKlaviyoIdentitySourceWrite} from "../providers/klaviyo-source-write.server.js";
import {createSourceEvidenceRepository} from "../database/source-evidence-store.server.js";
import {prepareGoogleRefreshCredential} from "./google-refresh-credential.server.js";
import {isGoogleBackgroundOwner} from "./google-background-owner.server.js";
import {isMetaBackgroundOwner} from "./meta-background-owner.server.js";
import {isKlaviyoBackgroundOwner} from "./klaviyo-background-owner.server.js";
import {openShopifyBackgroundProducts} from "./shopify-background-products.server.js";
import {getShopifyAdminRefreshSdkBridge} from "./shopify-admin-sdk-bootstrap.server.js";
const candidateObservations=new WeakMap();
const candidateReferenceInputs=new WeakMap();
const interactionObservations=new WeakMap();
const googleSourceStorageContexts=new WeakMap();
// Private in-process provenance of an actual Google source write/result. This
// getter cannot register a receipt, turn JSON into evidence or grant authority.
export function refreshGoogleSourceStorageContext(value){return googleSourceStorageContexts.get(value)??null;}
export function refreshInteractionObservationContext(value){return interactionObservations.get(value)??null;}
// In-process collection provenance only. No public registrar or permission proof.
export function refreshCandidateObservationContext(value){return candidateObservations.get(value)??null;}
export function refreshCandidateReferenceInputs(value){return candidateReferenceInputs.get(value)??null;}
function recordCandidateObservation(result,provider,kind,owner,shop,claim,window,references=null){
  candidateObservations.set(result,Object.freeze({provider,kind,workspaceId:owner.workspaceId,installGeneration:owner.installGeneration,
    shopId:shop.shopId,shopDomain:shop.myshopifyDomain,accountId:claim.accountId,
    installationId:result.installation_id,reportingSelectionEpoch:result.reporting_selection_epoch,
    job:Object.freeze({id:claim.id,fence:claim.fence,window:Object.freeze({...window})})}));
  if(references)candidateReferenceInputs.set(result,references);
}

// Explicit background-only composition. SQL supplies current authority and owner scope handles.
// No caller account/context loader override; never a setup OAuth or interactive authority shortcut.
function refreshQuotaOptions({workStore,quotaStore,claim,window,entitlementReceipt,now,fetchFn,...extra} = {},{admin=false}={}) {
  if(Object.keys(extra).length||typeof workStore?.loadQuotaContext!=="function") throw Error("REFRESH_QUOTA_BINDING_INPUT_INVALID");
  refreshWorkIdentity(claim,{claimRequired:true});
  if(![window?.from,window?.to].every(v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v))||window.from>window.to) throw Error("REFRESH_QUOTA_BINDING_INPUT_INVALID");
  const execution=structuredClone({claim,window,entitlementReceipt});
  const pinned=new Map();
  return {store:quotaStore,now,lane:"background",fetchFn,
    loadContext:async({provider})=>{
      if(provider!=="shopify_partner"&&provider!==execution.claim.provider&&!(admin&&provider==="shopify_admin")) return null;
      const context=await workStore.loadQuotaContext({...structuredClone(execution),provider});
      if(!context) return null;
      const identity=JSON.stringify([context.provider,context.clientScopeKey,context.connectionScopeKey,context.connectionEpoch,
        context.accountId,context.organizationId,context.apiVersion,context.merchant
          ?[context.merchant.targetAccountId,context.merchant.quotaAccountId,context.merchant.apiVersion,context.merchant.bindingEpoch]:null]);
      if(pinned.has(provider)&&pinned.get(provider)!==identity) return null;
      pinned.set(provider,identity);
      return context;
    }};
}

export function createRefreshQuotaClients(options) {
  return createScopeResolvedQuotaClients(refreshQuotaOptions(options));
}

// Same fenced, current inventory and per-HTTP guard as other background readers.
// No Merchant target is imposed on ordinary Ads queries.
export function createRefreshGoogleRawTransport(options) {
  const binding=refreshQuotaOptions(options);
  return identityTransport(binding,"google_ads",options.claim,undefined);
}

export function createRefreshMetaRawTransport(options) {
 if(options?.claim?.provider!=="meta")throw Error("META_RAW_CLAIM_REQUIRED");
 return identityTransport(refreshQuotaOptions(options),"meta",options.claim,undefined);
}

export function createRefreshKlaviyoRawTransport(options) {
 if(options?.claim?.provider!=="klaviyo")throw Error("KLAVIYO_RAW_CLAIM_REQUIRED");
 return identityTransport(refreshQuotaOptions(options),"klaviyo",options.claim,undefined);
}

function identityTransport(binding,provider,claim,merchantTarget,readExecution) {
  const resolve=createQuotaScopeResolver({store:binding.store,loadContext:async input=>{
    if(input.provider!==provider) return null;
    const context=await binding.loadContext(input);
    return context?.provider===provider&&context.accountId===claim.accountId
      &&(merchantTarget===undefined||context.merchant?.targetAccountId===merchantTarget)?context:null;
  }});
  return createQuotaManagedFetch({provider,lane:"background",fetchFn:binding.fetchFn,...readExecution?{readExecution}:{},
    guard:createSharedQuotaGuard({store:binding.store,now:binding.now}),resolveOperation:resolve,
    isDispatchCurrent:async(metadata,key)=>await resolve(metadata)===key});
}

// Inactive background constructor. Existing SQL rechecks fenced claim/window/entitlement
// and approved quota inventory at each boundary. No caller resolver/guard/account override.
// The only session-free entry for candidate readers. The installation proof
// must belong to this provider and the SQL quota context must match its job.
async function openCandidateAccess({verified,backgroundProducts,sdkBridge,signal},binding,execution) {
  if(sdkBridge!==getShopifyAdminRefreshSdkBridge())throw Error("REFRESH_BACKGROUND_SDK_REQUIRED");
  const {workspaceId,installGeneration}=verified.installationAuthority;
  const {shopId,myshopifyDomain:shopDomain}=verified.identity.shop;
  const load=async()=>{
    const c=await binding.loadContext({provider:"shopify_admin"});
    return c?.provider==="shopify_admin"&&c.accountId===shopDomain&&c.apiVersion===SHOPIFY_ORDER_READ_API_VERSION?c:null;
  };
  const resolve=createQuotaScopeResolver({store:binding.store,loadContext:load});
  const transport=provider=>createQuotaManagedFetch({provider,lane:"background",fetchFn:binding.fetchFn,
    guard:createSharedQuotaGuard({store:binding.store,now:binding.now}),resolveOperation:resolve,
    isDispatchCurrent:async(d,k)=>await resolve(d)===k,readExecution:execution});
  const access=await openShopifyBackgroundProducts({database:backgroundProducts.database,shopify:backgroundProducts.shopify,
    owner:{workspaceId,installGeneration,shopId,shopDomain},signal,transport:transport("shopify_admin"),
    renewalTransport:transport("shopify_oauth"),isCurrent:async()=>Boolean(await load())});
  return access;
}

// The background owner is created afresh for each capture. Only that capture's
// Google candidate reader may borrow its live, quota-managed Admin client.
const googleDailyAccess = new WeakMap();
export async function openGoogleDailyProducts(options) {
  const {verified,claim,window,entitlementReceipt,signal} = options;
  const scope = structuredClone({claim,window,entitlementReceipt});
  const access = await openDailyProducts(options, "google_ads", isGoogleBackgroundOwner);
  googleDailyAccess.set(verified, {access, scope, signal});
  return {
    close() {
      googleDailyAccess.delete(verified);
      access.close();
    },
  };
}

export function openKlaviyoDailyProducts(options) {
  return openDailyProducts(options, "klaviyo", isKlaviyoBackgroundOwner);
}
export function openMetaDailyProducts(options) {
  return openDailyProducts(options, "meta", isMetaBackgroundOwner);
}
function openDailyProducts({verified, database, shopify, signal, ...quotaOptions}, provider, isOwner) {
  const {claim, window, entitlementReceipt} = quotaOptions;
  if (!isOwner(verified) || claim?.provider !== provider
    || claim.workspaceId !== verified.installationAuthority.workspaceId
    || claim.installGeneration !== String(verified.installationAuthority.installGeneration)
    || window?.from !== window?.to || !Number.isFinite(Date.parse(entitlementReceipt?.observedAt))) {
    throw Error("REFRESH_BACKGROUND_JOB_INVALID");
  }
  return openCandidateAccess({verified, backgroundProducts:{database,shopify}, signal,
    sdkBridge:getShopifyAdminRefreshSdkBridge()}, refreshQuotaOptions(quotaOptions,{admin:true}), createQuotaReadExecution());
}

function backgroundCandidate(options,provider,create) {
  if(!options||!Object.hasOwn(options,"backgroundProducts"))return create(options);
  const {backgroundProducts,verified,signal,sdkBridge,...rest}=options;
  const {workStore,quotaStore,now,fetchFn}=rest;
  const {claim,window,entitlementReceipt}=structuredClone({claim:rest.claim,window:rest.window,entitlementReceipt:rest.entitlementReceipt});
  const check={meta:isMetaBackgroundOwner,google_ads:isGoogleBackgroundOwner,klaviyo:isKlaviyoBackgroundOwner}[provider];
  if(!check(verified)||claim?.provider!==provider||claim.workspaceId!==verified.installationAuthority.workspaceId
    ||claim.installGeneration!==String(verified.installationAuthority.installGeneration)||window?.from!==window?.to
    ||typeof entitlementReceipt?.observedAt!=="string"||!Number.isFinite(Date.parse(entitlementReceipt.observedAt))||!backgroundProducts?.shopify
    ||typeof backgroundProducts.database?.query!=="function")throw Error("REFRESH_BACKGROUND_JOB_INVALID");
  const binding=refreshQuotaOptions({workStore,quotaStore,claim,window,entitlementReceipt,now,fetchFn},{admin:true});
  const execution=createQuotaReadExecution();
  const host={verified,backgroundProducts:{...backgroundProducts},signal,sdkBridge};
  for(const key of ["sourceRules","orderIdentityRules","reportIdentityRules","dailyIdentities","config"]) {
    if(rest[key]!==undefined)rest[key]=structuredClone(rest[key]);
  }
  let used=false;
  const reader=Object.freeze({async readEvidence(...args){
    if(used||args.length)throw Error("REFRESH_BACKGROUND_JOB_INVALID");
    used=true;
    const daily = provider === "google_ads" && googleDailyAccess.get(verified);
    if (daily && (daily.signal.aborted || signal?.aborted ||
        !isDeepStrictEqual(daily.scope, {claim,window,entitlementReceipt}))) {
      throw Error("REFRESH_BACKGROUND_JOB_INVALID");
    }
    const access=daily ? daily.access : await openCandidateAccess(host,binding,execution);
    try {
      const caller={...verified,context:{admin:access.admin}};
      const inner=create({...rest,claim,window,entitlementReceipt,signal,sdkBridge,verified:caller},{caller,binding,execution});
      const result=await inner.readEvidence();
      const stored=googleSourceStorageContexts.get(inner);
      if(stored)googleSourceStorageContexts.set(reader,stored);
      return result;
    }finally{if(!daily)access.close();}
  }});
  return reader;
}

export function createRefreshKlaviyoIdentityReader(options) {return createKlaviyoIdentityReader(options);}
// Candidate composition is explicit; native/Message callers cannot opt into Admin work.
export function createRefreshKlaviyoCandidateReader(options) {
  return backgroundCandidate(options,"klaviyo",(input,offline)=>createKlaviyoIdentityReader(input,true,false,offline));
}
export function createRefreshKlaviyoInteractionReader(options) {return createKlaviyoIdentityReader(options,false,true);}
function createKlaviyoIdentityReader({verified,database,tokenVault,mode,signal,sdkBridge,orderIdentityRules,
  readNow=()=>new Date(),maxElapsedMs,maxPages,maxEvents,maxMetrics,maxIncluded,maxMessageRows,maxInteractions,maxInteractionBytes,sourceStorage=null,...quotaOptions} = {},candidates=false,interactions=false,offline=null) {
  const claim=structuredClone(quotaOptions.claim),window=structuredClone(quotaOptions.window);
  const owner=structuredClone(verified?.installationAuthority),shop=structuredClone(verified?.identity?.shop);
  if((candidates?mode!==undefined||!isShopifyAdminIdentitySdkBridge(sdkBridge):interactions?mode!==undefined||sdkBridge!==undefined||orderIdentityRules!==undefined:!["native","message"].includes(mode)||sdkBridge!==undefined||orderIdentityRules!==undefined)
    ||!interactions&&(maxInteractions!==undefined||maxInteractionBytes!==undefined)
    ||claim?.provider!=="klaviyo"||typeof window?.from!=="string"||window.from!==window.to
    ||owner?.authority!=="shopify_installation_verified"||owner.status!=="active"||owner.workspaceId!==claim.workspaceId
    ||String(owner.installGeneration)!==claim.installGeneration||typeof verified?.context?.admin?.graphql!=="function"
    ||typeof readNow!=="function"||typeof quotaOptions.entitlementReceipt?.observedAt!=="string"
    ||!Number.isFinite(Date.parse(quotaOptions.entitlementReceipt.observedAt))) throw Error("REFRESH_KLAVIYO_IDENTITY_INPUT_INVALID");
  klaviyoBusinessDayTimeframe({businessDate:window.from,timeZone:"UTC"});
  const referenceInputs=candidates?Object.freeze({orderRules:createKlaviyoOrderIdentityRuleLoader({rules:orderIdentityRules})}):null;
  const caller=offline?.caller??{installationAuthority:owner,identity:{shop,session:{authority:verified.identity?.session?.authority,
    shopDomain:verified.identity?.session?.shopDomain}},context:{admin:{graphql:verified.context.admin.graphql.bind(verified.context.admin)}}};
  const binding=offline?.binding??refreshQuotaOptions(quotaOptions,{admin:candidates});
  if(sourceStorage!==null&&(!sourceStorage||Object.keys(sourceStorage).sort().join(",")!=="cipher,limits,policy"
    ||typeof sourceStorage.cipher?.seal!=="function"||!Number.isSafeInteger(sourceStorage.limits?.maxBytes)
    ||sourceStorage.limits.maxBytes<1||sourceStorage.limits.maxBytes>16777216||!Number.isSafeInteger(sourceStorage.limits.maxRows)
    ||sourceStorage.limits.maxRows<1||sourceStorage.limits.maxRows>1000))throw Error("KLAVIYO_SOURCE_STORAGE_INPUT_INVALID");
  const storage=sourceStorage===null?null:{cipher:sourceStorage.cipher,policy:structuredClone(sourceStorage.policy),limits:structuredClone(sourceStorage.limits)};
  const sourceRead=storage?structuredClone({jobId:claim.id,fence:String(claim.fence),window,observedAt:quotaOptions.entitlementReceipt.observedAt}):null;
  const execution=offline?.execution??(candidates||interactions?createQuotaReadExecution():undefined);
  const transport=identityTransport(binding,"klaviyo",claim,undefined,execution);
  const admin=candidates&&!offline?createFencedAdminClient({verified:caller,sdkBridge,signal,...quotaOptions},false,null,{binding,readExecution:execution}):null;
  if(admin)caller.context.admin=admin;
  const collect=interactions?collectKlaviyoInteractionEvidence:candidates?collectKlaviyoVerifiedProductCandidateEvidence:mode==="native"?collectKlaviyoNativeIdentityEvidence:collectKlaviyoIdentityMessageEvidence;
  const options={verified:caller,database,tokenVault,businessDate:window.from,fetchFn:transport,signal,now:readNow,
    maxElapsedMs,maxPages,maxEvents,maxMetrics,maxIncluded,maxMessageRows,...interactions?{maxInteractions,maxInteractionBytes}:{},
    captureSource:storage!==null,...storage?{maxCaptureBytes:storage.limits.maxBytes}:{}};
  let used=false;
  return Object.freeze({async readEvidence(...args){
    if(args.length) throw Error("REFRESH_KLAVIYO_IDENTITY_OVERRIDE_FORBIDDEN");
    if(used) throw Error("REFRESH_KLAVIYO_IDENTITY_EXECUTION_USED");
    used=true;
    try{
      const attemptId=storage?randomUUID():null,deadlineAt=storage?new Date(readNow().valueOf()+(maxElapsedMs??120000)).toISOString():null;
      const initial=storage?structuredClone(await binding.loadContext({provider:"klaviyo"})):null;
      if(storage&&!initial)throw Error("KLAVIYO_SOURCE_CONTEXT_REQUIRED");
      const result=await collect(options);let outcome=result;
      if(storage){
        if(signal?.aborted||JSON.stringify(await binding.loadContext({provider:"klaviyo"}))!==JSON.stringify(initial))throw Error("KLAVIYO_SOURCE_CONTEXT_CHANGED");
        const prepared=prepareKlaviyoIdentitySourceWrite({observation:result,attemptId,...storage,now:readNow().toISOString()});
        const sourceReceipt=await createSourceEvidenceRepository(database).commitKlaviyoIdentity(prepared.write,
          {...sourceRead,sourceContext:prepared.sourceContext,quotaContext:initial,completedAt:prepared.completedAt,permissionExpiresAt:prepared.permissionExpiresAt,deadlineAt});
        outcome=Object.freeze({...result,sourceStored:true,sourceReceipt,sourceAttemptId:attemptId});
      }
      if(candidates)recordCandidateObservation(outcome,"klaviyo","candidate",owner,shop,claim,window,referenceInputs);
      if(interactions)interactionObservations.set(outcome,Object.freeze({provider:"klaviyo",workspaceId:owner.workspaceId,
        installGeneration:owner.installGeneration,installationId:result.installation_id,shopId:shop.shopId,shopDomain:shop.myshopifyDomain,
        accountId:claim.accountId,connectionId:result.connection_id,connectionVersion:result.connection_version,
        reportingSelectionEpoch:result.reporting_selection_epoch,job:Object.freeze({id:claim.id,fence:claim.fence,window:Object.freeze({...window})})}));
      return outcome;}
    finally{if(admin)closeShopifyAdminSdkClient(admin);}
  }});
}

// Separate entries lock native, candidate and report capabilities at construction.
// Target IDs/config are captured inputs, not account authority or product namespace proof.
export function createRefreshMetaIdentityReader(options) {return createMetaIdentityReader(options);}
export function createRefreshMetaCandidateReader(options) {
  return backgroundCandidate(options,"meta",(input,offline)=>createMetaIdentityReader(input,"candidate",offline));
}
export function createRefreshMetaReportCandidateReader(options) {
  return backgroundCandidate(options,"meta",(input,offline)=>createMetaIdentityReader(input,"report",offline));
}
function createMetaIdentityReader({verified,database,tokenVault,adId,adSetId,campaignId,catalogId,config,signal,sdkBridge,
  sourceRules,reportIdentityRules,maxReportPages,maxReportRows,readNow=()=>new Date(),maxElapsedMs,maxPages,maxRows,sourceStorage=null,...quotaOptions} = {},kind="native",offline=null) {
  const claim=structuredClone(quotaOptions.claim),window=structuredClone(quotaOptions.window);
  const owner=structuredClone(verified?.installationAuthority),shop=structuredClone(verified?.identity?.shop);
  if(kind==="native"&&(sdkBridge!==undefined||sourceRules!==undefined||reportIdentityRules!==undefined||maxReportPages!==undefined||maxReportRows!==undefined)
    ||kind!=="native"&&!isShopifyAdminIdentitySdkBridge(sdkBridge)
    ||kind==="candidate"&&(reportIdentityRules!==undefined||maxReportPages!==undefined||maxReportRows!==undefined)
    ||claim?.provider!=="meta"||typeof window?.from!=="string"||window.from!==window.to
    ||owner?.authority!=="shopify_installation_verified"||owner.status!=="active"||owner.workspaceId!==claim.workspaceId
    ||String(owner.installGeneration)!==claim.installGeneration||typeof verified?.context?.admin?.graphql!=="function"
    ||typeof readNow!=="function"||typeof quotaOptions.entitlementReceipt?.observedAt!=="string"
    ||!Number.isFinite(Date.parse(quotaOptions.entitlementReceipt.observedAt))) throw Error("REFRESH_META_IDENTITY_INPUT_INVALID");
  metaIdentityReportWindow({start:window.from,end:window.to});
  const caller=offline?.caller??{installationAuthority:owner,identity:{shop,session:{authority:verified.identity?.session?.authority,
    shopDomain:verified.identity?.session?.shopDomain}},context:{admin:{graphql:verified.context.admin.graphql.bind(verified.context.admin)}}};
  const nativeConfig=structuredClone(config);
  const rules=kind!=="native"&&sourceRules!==undefined?structuredClone(sourceRules):undefined;
  const reportRules=kind==="report"&&reportIdentityRules!==undefined?structuredClone(reportIdentityRules):undefined;
  if(kind!=="native")createMetaCandidateSourceRuleLoader({rules});
  const reportRuleLoader=kind==="report"?createMetaReportIdentityRuleLoader({rules:reportRules}):null;
  const referenceInputs=kind==="report"?Object.freeze({reportRules:reportRuleLoader,
    target:Object.freeze({ad_id:adId,adset_id:adSetId,campaign_id:campaignId,catalog_id:catalogId})}):null;
  const binding=offline?.binding??refreshQuotaOptions(quotaOptions,{admin:kind!=="native"}),execution=offline?.execution??(kind!=="native"?createQuotaReadExecution():undefined);
  if(sourceStorage!==null&&(!sourceStorage||Object.keys(sourceStorage).sort().join(",")!=="cipher,limits,policy"
    ||typeof sourceStorage.cipher?.seal!=="function"))throw Error("META_SOURCE_STORAGE_INPUT_INVALID");
  const storage=sourceStorage===null?null:{cipher:sourceStorage.cipher,policy:structuredClone(sourceStorage.policy),limits:structuredClone(sourceStorage.limits)};
  const sourceRead=storage?structuredClone({jobId:claim.id,fence:String(claim.fence),window,observedAt:quotaOptions.entitlementReceipt.observedAt,
    target:{adId,adSetId,campaignId,catalogId}}):null;
  const transport=identityTransport(binding,"meta",claim,undefined,execution);
  const admin=kind!=="native"&&!offline?createFencedAdminClient({verified:caller,sdkBridge,signal,...quotaOptions},false,null,{binding,readExecution:execution}):null;
  if(admin)caller.context.admin=admin;
  const options={verified:caller,database,tokenVault,adId,adSetId,campaignId,catalogId,config:nativeConfig,
    fetchFn:transport,signal,now:readNow,maxElapsedMs,maxPages,maxRows,...kind!=="native"?{sourceRules:rules}:{},
    ...kind==="report"?{reportIdentityRules:reportRules,dateWindow:{start:window.from,end:window.to},maxReportPages,maxReportRows}:{},captureSource:storage!==null};
  const collect=kind==="native"?collectMetaNativeIdentityEvidence:kind==="candidate"?collectMetaVerifiedProductCandidateEvidence:collectMetaReportProductCandidateEvidence;
  let used=false;
  return Object.freeze({async readEvidence(...args){
    if(args.length) throw Error("REFRESH_META_IDENTITY_OVERRIDE_FORBIDDEN");
    if(used) throw Error("REFRESH_META_IDENTITY_EXECUTION_USED");
    used=true;try{
      const attemptId=storage?randomUUID():null,deadlineAt=storage?new Date(readNow().valueOf()+(maxElapsedMs??120000)).toISOString():null;
      const initial=storage?structuredClone(await binding.loadContext({provider:"meta"})):null;
      if(storage&&!initial)throw Error("META_SOURCE_CONTEXT_REQUIRED");
      const result=await collect(options);let outcome=result;
      if(storage){
        if(signal?.aborted||JSON.stringify(await binding.loadContext({provider:"meta"}))!==JSON.stringify(initial))throw Error("META_SOURCE_CONTEXT_CHANGED");
        const prepared=prepareMetaIdentitySourceWrite({observation:result,attemptId,...storage,now:readNow().toISOString()});
        const sourceReceipt=await createSourceEvidenceRepository(database).commitMetaIdentity(prepared.write,
          {...sourceRead,quotaContext:initial,completedAt:prepared.completedAt,permissionExpiresAt:prepared.permissionExpiresAt,deadlineAt});
        outcome=Object.freeze({...result,sourceStored:true,sourceReceipt,sourceAttemptId:attemptId});
      }
      if(kind!=="native")recordCandidateObservation(outcome,"meta",kind,owner,shop,claim,window,referenceInputs);return outcome;
    }
    finally{if(admin)closeShopifyAdminSdkClient(admin);}
  }});
}

// Native-only. Merchant inventory comes only from fenced workStore context, never caller
// quotaAccountId/default Ads ID. Existing SQL needs its separately reviewed inventory read.
export function createRefreshGoogleIdentityReader(options) {return createGoogleIdentityReader(options);}
export function createRefreshGoogleCandidateReader(options) {
  return backgroundCandidate(options,"google_ads",(input,offline)=>createGoogleIdentityReader(input,true,offline));
}
function createGoogleIdentityReader({verified,database,tokenVault,merchantId,developerToken,signal,sdkBridge,sourceRules,environment,dailyIdentities,
  readNow=()=>new Date(),maxElapsedMs,maxPages,maxRows,maxLinkPages,maxLinks,sourceStorage=null,executionDeadlineAt=null,...quotaOptions} = {},candidates=false,offline=null) {
  const background=!offline&&isGoogleBackgroundOwner(verified);
  const claim=structuredClone(quotaOptions.claim),window=structuredClone(quotaOptions.window);
  const owner=structuredClone(verified?.installationAuthority),shop=structuredClone(verified?.identity?.shop);
  const day=window?.from;
  if((candidates?background||!isShopifyAdminIdentitySdkBridge(sdkBridge):sdkBridge!==undefined||sourceRules!==undefined)
    ||claim?.provider!=="google_ads"||typeof day!=="string"||day!==window.to||!/^\d{4}-\d{2}-\d{2}$/.test(day)
    ||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day
    ||typeof merchantId!=="string"||!/^\d{1,19}$/.test(merchantId)||merchantId.startsWith("0")||BigInt(merchantId)>9223372036854775807n
    ||owner?.authority!=="shopify_installation_verified"||owner.status!=="active"||owner.workspaceId!==claim.workspaceId
    ||String(owner.installGeneration)!==claim.installGeneration||!background&&typeof verified?.context?.admin?.graphql!=="function"
    ||(executionDeadlineAt!==null&&(typeof executionDeadlineAt!=="string"||!Number.isFinite(Date.parse(executionDeadlineAt))))
    ||typeof readNow!=="function"||typeof quotaOptions.entitlementReceipt?.observedAt!=="string"
    ||!Number.isFinite(Date.parse(quotaOptions.entitlementReceipt.observedAt))) throw Error("REFRESH_GOOGLE_IDENTITY_INPUT_INVALID");
  const caller=offline?.caller??{installationAuthority:owner,identity:{shop,session:{authority:verified.identity?.session?.authority,
    shopDomain:verified.identity?.session?.shopDomain}},...background?{backgroundAuthority:verified.backgroundAuthority}:
    {context:{admin:{graphql:verified.context.admin.graphql.bind(verified.context.admin)}}}};
  const rules=candidates&&sourceRules!==undefined?structuredClone(sourceRules):undefined;
  if(candidates)createGoogleCandidateSourceRuleLoader({rules});
  const binding=offline?.binding??refreshQuotaOptions(quotaOptions,{admin:candidates}),execution=offline?.execution??(candidates?createQuotaReadExecution():undefined);
  if((executionDeadlineAt!==null&&sourceStorage===null)||sourceStorage!==null&&(!sourceStorage||Object.keys(sourceStorage).sort().join(",")!=="cipher,limits,policy"
    ||typeof sourceStorage.cipher?.seal!=="function"))throw Error("GOOGLE_SOURCE_STORAGE_INPUT_INVALID");
  const storage=sourceStorage===null?null:{cipher:sourceStorage.cipher,policy:structuredClone(sourceStorage.policy),limits:structuredClone(sourceStorage.limits)};
  const sourceRead=storage?structuredClone({jobId:claim.id,fence:String(claim.fence),window,observedAt:quotaOptions.entitlementReceipt.observedAt,merchantId}):null;
  const transport=identityTransport(binding,"google_ads",claim,merchantId,execution);
  const admin=candidates&&!offline?createFencedAdminClient({verified:caller,sdkBridge,signal,...quotaOptions},false,null,{binding,readExecution:execution}):null;
  if(admin)caller.context.admin=admin;
  const options={verified:caller,database,tokenVault,merchantId,developerToken,fetchFn:transport,signal,now:readNow,
    maxElapsedMs,maxPages,maxRows,maxLinkPages,maxLinks,...candidates?{sourceRules:rules,dailyIdentities:structuredClone(dailyIdentities)}:{},captureSource:storage!==null};
  const collect=candidates?collectGoogleVerifiedProductCandidateEvidence:collectGoogleMerchantIdentityEvidence;
  let used=false;
  const reader=Object.freeze({async readEvidence(...args){
    if(args.length) throw Error("REFRESH_GOOGLE_IDENTITY_OVERRIDE_FORBIDDEN");
    if(used) throw Error("REFRESH_GOOGLE_IDENTITY_EXECUTION_USED");
    used=true;try{
      const attemptId=storage?randomUUID():null,deadlineAt=storage?new Date(Math.min(readNow().valueOf()+(maxElapsedMs??120000),executionDeadlineAt===null?Infinity:Date.parse(executionDeadlineAt))).toISOString():null;
      if(storage&&readNow().valueOf()>=Date.parse(deadlineAt))throw Error("GOOGLE_SOURCE_DEADLINE_EXCEEDED");
      const initial=storage?structuredClone(await binding.loadContext({provider:"google_ads"})):null;
      if(storage&&(!initial||initial.merchant?.targetAccountId!==merchantId))throw Error("GOOGLE_SOURCE_CONTEXT_REQUIRED");
      if(environment!==undefined)await prepareGoogleRefreshCredential({verified:caller,database,tokenVault,
        workStore:quotaOptions.workStore,execution:{claim,window,entitlementReceipt:quotaOptions.entitlementReceipt},
        environment,fetchFn:transport,signal,now:()=>readNow().valueOf(),minimumValidityMs:Math.max(60000,(maxElapsedMs??120000)+20000)});
      const result=await collect(options);let outcome=result;
      if(storage){
        if(signal?.aborted||JSON.stringify(await binding.loadContext({provider:"google_ads"}))!==JSON.stringify(initial))throw Error("GOOGLE_SOURCE_CONTEXT_CHANGED");
        const prepared=prepareGoogleIdentitySourceWrite({observation:result,attemptId,...storage,now:readNow().toISOString()});
        if(signal?.aborted||readNow().valueOf()>=Date.parse(deadlineAt))throw Error("GOOGLE_SOURCE_DEADLINE_EXCEEDED");
        const context=Object.freeze({owner:prepared.write.owner,attemptId,targets:Object.freeze(prepared.write.body.mappings.map(m=>Object.freeze({key:m.key,identity:m.identity,state:m.state})))});
        googleSourceStorageContexts.set(reader,Object.freeze({...context,status:"unconfirmed"}));
        let sourceReceipt;
        try{sourceReceipt=await createSourceEvidenceRepository(database).commitGoogleIdentity(prepared.write,
          {...sourceRead,quotaContext:initial,completedAt:prepared.completedAt,deadlineAt});}
        catch(error){googleSourceStorageContexts.set(error,Object.freeze({...context,status:"unconfirmed"}));throw error;}
        outcome=Object.freeze({...result,sourceStored:true,sourceReceipt,sourceAttemptId:attemptId});
        googleSourceStorageContexts.set(outcome,Object.freeze({...context,status:"committed",receipt:sourceReceipt}));
        googleSourceStorageContexts.set(reader,googleSourceStorageContexts.get(outcome));
      }
      if(candidates)recordCandidateObservation(outcome,"google_ads","candidate",owner,shop,claim,window);return outcome;
    }
    finally{if(admin)closeShopifyAdminSdkClient(admin);}
  }});
  return reader;
}

// Inactive Admin-only client for an existing fenced provider job. SQL requires an
// enabled installation-owned context; native profiles and activation remain separate gates.
export function createRefreshShopifyAdminIdentityClient(options) {return createFencedAdminClient(options);}

// Inactive order-only entry. Configured SQL scope, native order permissions,
// reviewed point profiles and hook installation remain mandatory activation gates.
// The original provider job is retained; no fourth provider or order scheduler added.
export function createRefreshShopifyAdminOrderClient(options) {return createFencedAdminClient(options,true);}

// One-shot prepared native collection. Explicit extraction instants remain separate
// from the job's business dates; permission/history/timezone proof is not inferred.
export function createRefreshShopifyOrderReader({range,limits,includeOrderHistory=false,captureSource=false,...options}={}) {
  return createFencedAdminClient(options,true,{range,limits,includeOrderHistory,captureSource});
}

function createFencedAdminClient({verified,database,sdkBridge,signal,timeoutMs,...quotaOptions}={},orders=false,collection=null,internal=null) {
  const invalid=orders?"REFRESH_SHOPIFY_ADMIN_ORDER_INPUT_INVALID":"REFRESH_SHOPIFY_ADMIN_IDENTITY_INPUT_INVALID";
  const claim=structuredClone(quotaOptions.claim),window=structuredClone(quotaOptions.window);
  const owner=structuredClone(verified?.installationAuthority),shop=structuredClone(verified?.identity?.shop);
  const session=structuredClone(verified?.identity?.session),day=window?.from;
  if(!isShopifyAdminIdentitySdkBridge(sdkBridge)||typeof day!=="string"||day!==window.to||!/^\d{4}-\d{2}-\d{2}$/.test(day)
    ||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day
    ||owner?.authority!=="shopify_installation_verified"||owner.status!=="active"||owner.workspaceId!==claim?.workspaceId
    ||!Number.isSafeInteger(owner.installGeneration)||owner.installGeneration<1||String(owner.installGeneration)!==claim?.installGeneration
    ||shop?.authority!=="shopify_admin_verified"||!/^gid:\/\/shopify\/Shop\/[1-9][0-9]*$/.test(shop.shopId??"")
    ||session?.authority!=="shopify_id_token_verified"||session.shopDomain!==shop.myshopifyDomain
    ||typeof verified?.context?.admin?.graphql!=="function"||typeof quotaOptions.entitlementReceipt?.observedAt!=="string"
    ||!Number.isFinite(Date.parse(quotaOptions.entitlementReceipt.observedAt)))throw Error(invalid);
  if(normalizeShopDomain(shop.myshopifyDomain)!==shop.myshopifyDomain)throw Error(invalid);
  const admin={graphql:verified.context.admin.graphql.bind(verified.context.admin)};
  const binding=internal?.binding??refreshQuotaOptions(quotaOptions,{admin:true});
  const resolve=createQuotaScopeResolver({store:binding.store,loadContext:async input=>{
    if(input.provider!=="shopify_admin")return null;
    const context=await binding.loadContext(input);
    return context?.provider==="shopify_admin"&&context.accountId===shop.myshopifyDomain
      &&(!orders||context.apiVersion===SHOPIFY_ORDER_READ_API_VERSION)?context:null;
  }});
  const transport=createQuotaManagedFetch({provider:"shopify_admin",lane:"background",fetchFn:binding.fetchFn,
    guard:createSharedQuotaGuard({store:binding.store,now:binding.now}),resolveOperation:resolve,
    isDispatchCurrent:async(metadata,key)=>await resolve(metadata)===key,
    ...internal?.readExecution?{readExecution:internal.readExecution}:orders?{readExecution:createQuotaReadExecution()}:{}});
  const client=(orders?sdkBridge.wrapOrders:sdkBridge.wrap)({admin,transport,signal,timeoutMs});
  if(!collection)return client;
  try {
    const installationOwner=createShopifyInstallationOwnerRepository(database);
    return createShopifyOrderReadExecution({client,shop:{id:shop.shopId,myshopifyDomain:shop.myshopifyDomain},
      scope:{workspace_id:owner.workspaceId,installation_generation:owner.installGeneration,installation_id:null,
        job:{provider:claim.provider,account_id:claim.accountId,id:claim.id,fence:claim.fence,window}},
      range:collection.range,limits:collection.limits,includeOrderHistory:collection.includeOrderHistory,captureSource:collection.captureSource,signal,
      loadInstallationOwner:()=>installationOwner.load({workspaceId:owner.workspaceId,installGeneration:owner.installGeneration,
        shopId:shop.shopId,shopDomain:shop.myshopifyDomain}),
      checkCurrent:async()=>{
        try {return typeof await resolve({provider:"shopify_admin",family:"order_headers",accountId:shop.myshopifyDomain,
          organizationId:null,version:SHOPIFY_ORDER_READ_API_VERSION,includes:[]})==="string";}catch{return false;}
      }});
  } catch(error){closeShopifyAdminOrderSdkClient(client);throw error;}
}
