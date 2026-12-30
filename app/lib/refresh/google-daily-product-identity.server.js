import {createGoogleReportLinkPostgresClient} from "../database/dataset-postgres.server.js";
import {registerReviewedGoogleReportProduct,googleMappingReader} from "../database/google-report-product-registration.server.js";
import {readStoredDatasetSources} from "../database/dataset-source-reader.server.js";
import {canonicalSourceJson as key,sourcePayloadHash} from "../database/source-evidence-store.server.js";
import {createConfiguredSourceEvidenceCipher} from "../database/source-evidence-config.server.js";
import {projectStoredGoogleDataset} from "../providers/stored-dataset-projection.server.js";
import {createGoogleSourceServerExecution} from "./google-source-server.server.js";

const fail=code=>{throw Error("GOOGLE_DAILY_PRODUCT_IDENTITY_"+code);};

function dailyTargets(source,merchantId){
  const merchant=source.datasets.find(d=>d.dataset==="merchant_identity");
  if(merchant?.receipt.sourceState!=="complete")fail("MERCHANT_REQUIRED");
  const pages=merchant.pages,first=pages[0],last=pages.at(-1);
  if(first?.family!=="google_merchant_link"||last?.family!=="google_merchant_link"
    ||first.payload.phase!=="before"||last.payload.phase!=="after"
    ||key(first.payload.records)!==key(last.payload.records)
    ||first.payload.records.filter(r=>r.merchantCenter?.merchantCenterId===merchantId).length!==1)fail("LINK_REQUIRED");
  const offers=new Map(),targets=new Map();
  for(const page of pages.slice(1,-1)){
    if(page.family!=="merchant_products")fail("PAGE_INVALID");
    for(const record of page.payload.records){
      const k=key([merchantId,record.feedLabel,record.contentLanguage,record.offerId]);
      if(offers.has(k))fail("AMBIGUOUS_OFFER");
      offers.set(k,record);
    }
  }
  const products=source.datasets.find(d=>d.dataset==="product_performance");
  for(const {row} of projectStoredGoogleDataset(source,{googleDailyPackages:true}).rows){
    if(!["PERFORMANCE_MAX","SHOPPING"].includes(row.campaign_type))continue;
    for(const [role,nativeId] of [["performance",row.native_product_id],["sold",row.native_sold_product_id],["advertised",row.native_advertised_product_id]]){
      if(!nativeId)continue;
      const {merchant_id,feed_label,language}=row.product_context;
      const offer=offers.get(key([merchant_id,feed_label,language,nativeId]));
      // A completed feed may no longer list an offer sold on the report day.
      // Keep the native facts, without inventing a source context or a link.
      if(!offer){
        if(merchant_id!==merchantId||!feed_label||!language)fail("OFFER_REQUIRED");
        continue;
      }
      const context={merchant_id,feed_label,content_language:language,data_source:offer.dataSource,legacy_local:offer.legacyLocal===true};
      const identity={provider:"google_ads",accountId:source.owner.accountId,nativeId,context};
      const family=(row.campaign_type==="SHOPPING"?"shopping":"pmax")+(role==="performance"?"_product_daily":"_cart_data_product_sales_daily");
      const page=products.pages.find(p=>p.family===family&&row.provenance.sources.some(s=>s.page_id===p.ref.page_id));
      if(!page)fail("REPORT_PAGE_REQUIRED");
      targets.set(key([role,identity]),{role,identity,pageId:page.ref.page_id,replacesMappingId:null});
    }
  }
  if(targets.size>200)fail("TARGET_LIMIT");
  return [...targets.values()];
}

// Native requests require request_intent. Only the returned registration step
// may run at ready_for_dataset, under the same stored evidence and fence.
export async function prepareGoogleDailyProductIdentity({
  owner,batches,claim,window,limits,signal,now,environment,options,merchant,merchantId,
  execution,tokenVault,fetchFn,sourcePolicy,
}){
  const stop=()=>{if(signal?.aborted||now()>=limits.deadlineAt)fail("STOPPED");};
  const cipher=createConfiguredSourceEvidenceCipher(environment);
  const connect=()=>createGoogleReportLinkPostgresClient({environment,deadlineAt:limits.deadlineAt,signal,now,poolFactory:options?.poolFactory});
  stop();
  const database=connect();
  let source,targets;
  const missing=new Map();
  try{
    source=await readStoredDatasetSources({owner,batches:[...batches,{attemptId:merchant.attemptId,ordinal:merchant.ordinal}],database,cipher,limits,signal,now});
    if(source.scope.jobId!==claim.id||source.scope.fence!==String(claim.fence)||key(execution.claim)!==key(claim)
      ||source.scope.window.from!==window.from||source.scope.window.to!==window.to||key(execution.window)!==key(window))fail("CLAIM_MISMATCH");
    targets=dailyTargets(source,merchantId);
    if(!targets.length)return;
    const repository=googleMappingReader({refreshClaim:true,database,cipher,now});
    for(const [k,identity] of new Map(targets.map(t=>[key(t.identity),t.identity]))){
      stop();
      try{await repository.readCurrent({owner,identity});}
      catch(error){
        if(error.message!=="MAPPING_NOT_VERIFIED")throw error;
        missing.set(k,identity);
      }
    }
  }finally{await database.close();}
  if(missing.size){
    stop();
    if(!options)fail("SOURCE_REVIEW_REQUIRED");
    const services=options.prepareNew ? await options.prepareNew({owner,identities:[...missing.values()]}) : options;
    const {verified,sdkBridge,sourceRules,reviewAuthority,sourcePoolFactory,planFor}=services;
    const authority=verified?.installationAuthority,shop=verified?.identity?.shop;
    if(authority?.workspaceId!==owner.workspaceId||String(authority.installGeneration)!==owner.generation
      ||shop?.shopId!==owner.shopId||shop.myshopifyDomain!==owner.shopDomain||typeof planFor!=="function")fail("WORK_SCOPE_INVALID");
    const plans=[];
    for(const identity of missing.values()){
      stop();
      const {ruleProposal,rulePolicy,mappingPolicy}=await planFor(structuredClone({owner,identity}));
      plans.push({identity,ruleProposal,rulePolicy,mappingPolicy,deadlineAt:new Date(limits.deadlineAt).toISOString()});
    }
    stop();
    const [plan,...additionalPlans]=plans;
    const run=createGoogleSourceServerExecution({environment,verified,sdkBridge,backgroundProducts:services.backgroundProducts,execution,tokenVault,
      configuration:{merchantId,plan,sourceRules,sourcePolicy,limits:services.limits},additionalPlans,
      reviewAuthority,signal,now,poolFactory:sourcePoolFactory,fetchFn});
    try{
      const result=await run.run();
      if(result.status==="unmapped"){
        const absent=new Set(result.unmappedIndexes.map(index=>key(plans[index].identity)));
        targets=targets.filter(target=>!absent.has(key(target.identity)));
      }else if(result.status!=="verified")fail("VERIFICATION_"+result.stage+"_"+result.reason);
    }finally{await run.close();}
  }
  if(!targets.length)return;
  let used=false;
  return async()=>{
    if(used)fail("REGISTRATION_USED");
    used=true;stop();
    const database=connect();
    try{
      for(const target of targets){
        stop();
        await registerReviewedGoogleReportProduct({source,database,cipher,target,now,deadlineAt:limits.deadlineAt,signal,
          refreshClaim:true,prepareVerifiedMapping:()=>fail("MAPPING_CHANGED"),
          // Only the daily, evidence-derived target can be registered automatically.
          // The repository has re-read the current verified mapping and report page.
          reviewAuthority({claim:link,proposalHash,expiresAt}){
            stop();
            if(key(link.owner)!==key(owner)||link.businessDate!==window.from||window.from!==window.to
              ||link.identity.context.merchant_id!==merchantId||key(link.identity)!==key(target.identity)
              ||link.page.page_id!==target.pageId||link.role!==target.role||link.replacesMappingId!==null
              ||proposalHash!==sourcePayloadHash(link))fail("REPORT_SCOPE_INVALID");
            options?.checkReportScope?.(link);
            // Stable UUIDv8 for SQL receipt replay of the exact same daily decision.
            const h=sourcePayloadHash({policy:"google-daily-link-v1",proposalHash,expiresAt});
            const decisionId=[h.slice(0,8),h.slice(8,12),"8"+h.slice(13,16),
              ((parseInt(h[16],16)&3)|8).toString(16)+h.slice(17,20),h.slice(20,32)].join("-");
            return {status:"approved",decisionId,proposalHash,validUntil:expiresAt};
          }});
      }
    }finally{await database.close();}
  };
}
