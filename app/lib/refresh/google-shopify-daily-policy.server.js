import {randomUUID} from "node:crypto";
import {createGoogleCandidateSourceRuleLoader} from "../providers/google-source-candidates.server.js";
import {extractShopifyCandidate} from "../providers/catalog-shopify-candidate.server.js";
import {canonicalSourceJson,sourcePayloadHash} from "../database/source-evidence-store.server.js";
import {readSourceStoragePolicy} from "../database/source-evidence-config.server.js";
import {resolveSourceRetentionDurationPolicy} from "../database/source-retention-policy.server.js";

const fail=()=>{throw Error("GOOGLE_DAILY_SOURCE_NOT_VERIFIED");};
const maxObservationAgeMs=86400000; // existing mapping-store ceiling

export function boundedGooglePolicy(policy,validUntil) {
  return {...policy,until:Date.parse(policy.until)>Date.parse(validUntil)?validUntil:policy.until};
}

// Google & YouTube is a usage prerequisite. These are per-offer lookup
// candidates from the daily Ads/Merchant join, never an attestation of the app.
export function dailyOfferRules(owner,identities) {
  return identities.map(({nativeId,context})=>{
    const rule={state:"daily_google_youtube_candidate",nativeId,
      scope:{workspace_id:owner.workspaceId,installation_generation:Number(owner.generation),
        provider_connection_id:owner.connectionId,platform:owner.provider,platform_account_id:owner.accountId},
      product_context:context,shop_id:owner.shopId,format:"shopify_market_product_variant",
      market:nativeId.split("_")[1]};
    if(context.legacy_local!==false || !extractShopifyCandidate(nativeId,rule))fail();
    return rule;
  });
}

export function googleShopifyDailyPolicy({sourceRules,sourcePolicy,now}) {
  const registry=createGoogleCandidateSourceRuleLoader({rules:sourceRules});
  const planned=new Map();
  function ruleFor(owner,identity) {
    if(owner.provider!=="google_ads" || identity.provider!==owner.provider
      || identity.accountId!==owner.accountId || identity.context.legacy_local!==false)fail();
    const rule=registry.load({scope:{workspace_id:owner.workspaceId,installation_generation:Number(owner.generation),
      provider_connection_id:owner.connectionId,platform:owner.provider,platform_account_id:owner.accountId},
      product_context:identity.context,shop_id:owner.shopId,nativeId:identity.nativeId});
    if(rule?.format!=="shopify_market_product_variant" || !extractShopifyCandidate(identity.nativeId,rule))fail();
    return rule;
  }
  function planFor({owner,identity}) {
    const rule=ruleFor(owner,identity);
    const start=now(),from=new Date(start).toISOString();
    const stored=readSourceStoragePolicy(sourcePolicy,start);
    const p=stored.version?resolveSourceRetentionDurationPolicy(stored,from):stored;
    const until=new Date(Math.min(start+maxObservationAgeMs,...[p.raw,p.identity,p.metadata].map(x=>Date.parse(x.until)))).toISOString();
    const policy={version:p.identity.version,until};
    const ruleProposal={ruleKey:"google-shopify-"+sourcePayloadHash({owner,identity}),previousRuleId:null,
      basis:{version:"product-source-rule-v1",provider:owner.provider,format:rule.format,market:rule.market},
      from,until,maxObservationAgeMs};
    planned.set(ruleProposal.ruleKey,structuredClone(ruleProposal));
    return {ruleProposal,rulePolicy:policy,mappingPolicy:{...policy}};
  }
  // Called only by the source store after it has authenticated the exact
  // Merchant record and Shopify parent/variant observation in this batch.
  function readDecision({kind,request}) {
    if(kind!=="source_rule")fail();
    const {owner,identity,proposedRule:r,evidence,snapshotHash,proposalHash,expiresAt}=request;
    const rule=ruleFor(owner,identity);
    const key="google-shopify-"+sourcePayloadHash({owner,identity});
    const p=planned.get(key);
    if(!p||r.ruleKey!==key||r.kind!=="product_identity"||r.version!=="1"
      ||r.basis.market!==rule.market||canonicalSourceJson(r.basis)!==canonicalSourceJson(p.basis)
      ||canonicalSourceJson(r.context)!==canonicalSourceJson(identity.context)
      ||canonicalSourceJson(r.applicability)!==canonicalSourceJson({owner,identity,from:p.from,until:p.until,maxObservationAgeMs})
      ||!["native_product","candidate_check"].every(role=>evidence.some(x=>x.role===role))
      ||!Number.isFinite(Date.parse(expiresAt))||Date.parse(expiresAt)<=now())fail();
    planned.delete(key);
    return {status:"approved",decisionId:randomUUID(),snapshotHash,proposalHash,validUntil:expiresAt};
  }
  return {planFor,readDecision};
}
