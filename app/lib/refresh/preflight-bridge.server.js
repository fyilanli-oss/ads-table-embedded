import {createHash} from "node:crypto";
import {planRefreshPreflightAdmissions} from "./admission-policy.server.js";
import {runRefreshChunk} from "./chunk-worker.server.js";
import {META_SALE_EVIDENCE_UNRESOLVED, reconcileStoredDatasetSources} from "../database/dataset-reconciliation.server.js";

import {deliverClosedDataset} from "./closed-dataset-delivery.server.js";
import {datasetWriteQueueReason, enqueueDatasetWrite} from "./dataset-write-queue.server.js";

// Internal composition for a trusted work plan. The existing HTTP queue entry is queue-only.
export async function dispatchRefreshPreflight({store, buildWorkPlan, buildHistoricalWorkPlan, entitlementVerifier, readPage, validatePage, now, loadDatasetInputs, saveInitialShopifyReport, deliverShopifyReportCorrection, deliverAfterDatasetClose}) {
  if (!["readPreflightSnapshot","commitPreflight","loadBoundAuthority"].every(key=>typeof store?.[key]==="function")
    || [buildWorkPlan,readPage,validatePage,now,entitlementVerifier?.verify,entitlementVerifier?.isCurrent].some(fn=>typeof fn!=="function")) {
    throw new Error("REFRESH_PREFLIGHT_INPUT_INVALID");
  }
  if (loadDatasetInputs !== undefined && typeof loadDatasetInputs !== "function") throw Error("REFRESH_DATASET_INPUT_INVALID");
  if (saveInitialShopifyReport !== undefined && (typeof saveInitialShopifyReport !== "function" || loadDatasetInputs === undefined)) {
    throw Error("REFRESH_DATASET_INPUT_INVALID");
  }
  if (deliverAfterDatasetClose !== undefined && (typeof deliverAfterDatasetClose !== "function"
    || loadDatasetInputs === undefined || saveInitialShopifyReport !== undefined)) throw Error("REFRESH_DATASET_INPUT_INVALID");
  const historicalEnabled=buildHistoricalWorkPlan!==undefined;
  if (deliverShopifyReportCorrection !== undefined && (!historicalEnabled || typeof deliverShopifyReportCorrection !== "function")) {
    throw Error("REFRESH_HISTORICAL_WORK_POLICY_REQUIRED");
  }
  if(historicalEnabled && [buildHistoricalWorkPlan,loadDatasetInputs,store.readRereadPreflightSnapshot].some(fn=>typeof fn!=="function")) {
    throw Error("REFRESH_HISTORICAL_WORK_POLICY_REQUIRED");
  }
  let claim, releasePublication;
  try {
    const snapshot=await (historicalEnabled?store.readRereadPreflightSnapshot():store.readPreflightSnapshot());
    if(snapshot?.configured!==true) return {status:"not_configured"};
    const candidates=[];
    const plans=new Map();
    for(const {historicalDate,...source} of snapshot.candidates) {
      // This trusted planner must explicitly choose an eligible period, partition and workload.
      // Missing policy is not permission to invent dates or backfill disconnected periods.
      let plan=structuredClone(await buildWorkPlan(structuredClone(source)));
      let historical=false;
      if(plan===null && historicalEnabled && historicalDate!==null) {
        if(typeof historicalDate!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(historicalDate)) return {status:"work_plan_required"};
        const work=await buildHistoricalWorkPlan(structuredClone(source),historicalDate);
        if(work!==null) {
          historical=true;
          plan={cost:structuredClone(work?.cost),limits:structuredClone(work?.limits),
            partitionId:`v1-reread:${historicalDate}`,workClass:"deep_reconciliation",window:{from:historicalDate,to:historicalDate}};
        }
      }
      if(plan===null) continue;
      const current=now(),l=plan?.limits,w=plan?.window;
      if(typeof plan?.partitionId!=="string"||plan.partitionId.length<1||plan.partitionId.length>256
        || !historical && plan.partitionId.startsWith("v1-reread:")
        || !["requestTimeoutMs","finishReserveMs","maxRows","maxBytes","deadlineAt"].every(k=>Number.isSafeInteger(l?.[k])&&l[k]>0)
        || l.requestTimeoutMs>2_147_483_647||!Number.isSafeInteger(current)||current<0||l.deadlineAt-current<l.requestTimeoutMs+l.finishReserveMs
        || !Number.isSafeInteger(plan.cost?.requests)||plan.cost.requests<2
        || !["dbWrites","connections"].every(k=>Number.isSafeInteger(plan.cost?.[k])&&plan.cost[k]>0)
        || !["rows","bytes"].every(k=>Number.isSafeInteger(plan.cost?.[k])&&plan.cost[k]>=0)
        || l.maxRows>plan.cost.rows||l.maxBytes>plan.cost.bytes
        || ![w?.from,w?.to].every(d=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&new Date(`${d}T00:00:00Z`).toISOString().slice(0,10)===d)
        || w.from>w.to || loadDatasetInputs!==undefined && w.from!==w.to) return {status:"work_plan_required"};
      const identity=historical?[source.workspaceId,source.installGeneration,source.provider,source.accountId,plan.partitionId]:[source,plan.partitionId,w];
      const id=createHash("sha256").update(JSON.stringify(identity)).digest("hex");
      const job={id,workspaceId:source.workspaceId,installGeneration:source.installGeneration,provider:source.provider,accountId:source.accountId,
        scheduledHour:source.scheduledHour,queuedAt:source.queuedAt,workClass:plan.workClass,cost:plan.cost,
        authority:{installationVerified:true,connected:true,setupComplete:true,allowedWindow:true}};
      candidates.push(job);plans.set(id,{source,plan,historical});
    }
    const proposal=planRefreshPreflightAdmissions({...snapshot,candidates,now:now()});
    if(proposal.status!=="proposed") return {status:proposal.status,deferred:proposal.deferred};
    const selected=proposal.admitted[0],binding=plans.get(selected.id);
    const accepted=await store.commitPreflight({expectedRevision:snapshot.state.revision,queueRevision:snapshot.queueRevision,
      nextState:proposal.nextState,source:binding.source,window:binding.plan.window,partitionId:binding.plan.partitionId,deadlineAt:binding.plan.limits.deadlineAt});
    if(accepted!==true) return {status:"conflict"};
    claim=selected;
    const result=await runRefreshChunk({claim,window:binding.plan.window,limits:binding.plan.limits,store,
      loadAuthority:context=>store.loadBoundAuthority(context),verifyEntitlement:context=>entitlementVerifier.verify(context),
      isEntitlementCurrent:context=>entitlementVerifier.isCurrent(context),readPage,validatePage,now});
    if (result.status!=="awaiting_dataset" || loadDatasetInputs===undefined) return {claim:structuredClone(claim),...result};

    const {window,limits}=binding.plan;
    let inputs=await loadDatasetInputs({claim:structuredClone(claim),window:structuredClone(window),deadlineAt:limits.deadlineAt,
      ...binding.historical?{historicalReread:true}:{}});
    if(binding.historical) inputs={...inputs,expectedRevision:1,googleDailyPackages:claim.provider==="google_ads"};
    const {owner,database,cipher,batches,expectedRevision,fxResolver,googleDailyPackages=false,metaIntentIdentity,klaviyoClickIdentity,reviewedPmaxMembership}=inputs;
    if (owner?.workspaceId!==claim.workspaceId || owner.generation!==claim.installGeneration || owner.provider!==claim.provider
      || owner.accountId!==claim.accountId || owner.connectionId!==binding.source.connectionId
      || owner.connectionVersion!==String(binding.source.connectionVersion) || owner.selectionEpoch!==(binding.source.selectionId ?? null)) throw Error("REFRESH_DATASET_SCOPE_INVALID");
    const withCurrentClaim = handler => handler && (async input => {
      input.stop();
      if (await store.isClaimCurrent({claim}) !== true) throw Error("REFRESH_DATASET_SCOPE_INVALID");
      input.stop();
      return handler(input);
    });
    if (deliverAfterDatasetClose && !binding.historical) releasePublication = await store.reservePublication(claim);
    const receipt=await enqueueDatasetWrite({claim,deadlineAt:limits.deadlineAt,now,async write(){
      if (await store.isClaimCurrent({claim})!==true) throw Error("REFRESH_DATASET_SCOPE_INVALID");
      return reconcileStoredDatasetSources({owner,database,cipher,batches,expectedRevision,fxResolver,googleDailyPackages,metaIntentIdentity,klaviyoClickIdentity,reviewedPmaxMembership,now,
        limits:{maxPages:300,maxRows:limits.maxRows,maxBytes:limits.maxBytes,deadlineAt:limits.deadlineAt},
        scheduled:true,admittedScope:{jobId:claim.id,fence:String(claim.fence),from:window.from,to:window.to},
        saveInitialShopifyReport:withCurrentClaim(saveInitialShopifyReport),
        deliverShopifyReportCorrection:binding.historical ? withCurrentClaim(deliverShopifyReportCorrection) : undefined});
    }});
    const delivery = deliverAfterDatasetClose && !binding.historical
      ? await deliverClosedDataset({owner, receipt, businessDate:window.from, deliver:deliverAfterDatasetClose}) : undefined;
    const metaSaleHold = receipt.holds?.some(({reason}) => reason === META_SALE_EVIDENCE_UNRESOLVED);
    return {...(delivery ? {delivery} : {}),status:receipt.jobCompleted===true?"completed":"awaiting_dataset",claim:structuredClone(claim),
      dataset:{status:receipt.status,consumerReceipt:receipt.consumerReceipt,checkpointAdvanced:receipt.checkpointAdvanced,
        ...(metaSaleHold ? {reason:META_SALE_EVIDENCE_UNRESOLVED} : {})},reservationRetained:receipt.jobCompleted!==true};
  } catch (error) {
    // An unknown commit outcome cannot authorize execution or automatic reservation release.
    const reason = datasetWriteQueueReason(error) ?? (error?.message === "DATASET_RECONCILIATION_SHOPIFY_DELIVERY_UNCONFIRMED"
      ? "shopify_report_delivery_unconfirmed" : "preflight_unavailable");
    return {status:"needs_attention",reason,reservationMayExist:true,...claim?{claim}: {}};
  } finally {
    if (releasePublication) await releasePublication();
  }
}
