import test from "node:test";
import assert from "node:assert/strict";
import {createGoogleCandidateSourceRuleLoader} from "../app/lib/providers/google-source-candidates.server.js";
import {randomUUID} from "node:crypto";
import {verifiedMappingFixture} from "./fixtures/verified-mapping-fixture.js";
import {sourcePayloadHash} from "../app/lib/database/source-evidence-store.server.js";
import {createSourceRuleRepository} from "../app/lib/database/source-rule-store.server.js";
import {boundedGooglePolicy,dailyOfferRules,googleShopifyDailyPolicy} from "../app/lib/refresh/google-shopify-daily-policy.server.js";
import {sourceRetentionDurationPolicy} from "../app/lib/database/source-retention-policy.server.js";

test("E01.5 Google daily keeps PMax and Shopping offers separate in the same Merchant feed",()=>{
  const f=verifiedMappingFixture("google_ads"),owner=f.owner;
  const first=JSON.parse(f.snapshot().mapping.identityKey);
  const second={...first,nativeId:"shopify_US_124_457"};
  const rules=dailyOfferRules(owner,[first,second]);
  const registry=createGoogleCandidateSourceRuleLoader({rules});
  const policy=googleShopifyDailyPolicy({sourceRules:rules,sourcePolicy:sourceRetentionDurationPolicy(),now:()=>f.now});
  const keys=new Set();
  for(const identity of [first,second]){
    const rule=registry.load({scope:rules[0].scope,shop_id:owner.shopId,product_context:identity.context,nativeId:identity.nativeId});
    assert.equal(rule.nativeId,identity.nativeId);
    keys.add(policy.planFor({owner,identity}).ruleProposal.ruleKey);
  }
  assert.equal(keys.size,2);
});

for(const automatic of [false,true])test("E01.5 Google new Google & YouTube offer registers from verified Shopify pair "+(automatic?"without feed setup":"with configured feed"),async()=>{
  const f=verifiedMappingFixture("google_ads"),snapshot=f.snapshot(),owner=f.owner;
  const identity=JSON.parse(snapshot.mapping.identityKey);
  const sourceRules=automatic?dailyOfferRules(owner,[identity]):[{state:"verified_source_rule",source_reference:"test-reviewed-google-youtube-feed",
    scope:{workspace_id:owner.workspaceId,installation_generation:Number(owner.generation),
      provider_connection_id:owner.connectionId,platform:owner.provider,platform_account_id:owner.accountId},
    product_context:identity.context,shop_id:owner.shopId,format:"shopify_market_product_variant",market:"US"}];
  const start=f.now-2000;
  const policy=googleShopifyDailyPolicy({sourceRules,sourcePolicy:sourceRetentionDurationPolicy(),now:()=>start});
  const {ruleProposal,rulePolicy}=policy.planFor({owner,identity});
  assert.deepEqual(ruleProposal.basis,f.rule.basis);
  assert.equal(ruleProposal.previousRuleId,null);
  // Reproduce the SQL review view using only the two pre-registration observations.
  snapshot.references=snapshot.references.filter(ref=>ref.target==="mapping");
  snapshot.pages=snapshot.pages.filter(page=>snapshot.references.some(ref=>ref.pageId===page.id));
  const {from,until,maxObservationAgeMs,ruleKey}=ruleProposal;
  snapshot.rule={...snapshot.rule,id:"1",ruleKey,applicability:{owner,identity,from,until,maxObservationAgeMs}};
  snapshot.proposal=ruleProposal;
  snapshot.proposalHash=sourcePayloadHash(ruleProposal);
  snapshot.previousRuleId=null;
  let written;
  const database={async query(sql,args){
    if(sql.includes("source_rule_review_state")){
      assert.deepEqual(JSON.parse(args[2]),ruleProposal);
      return {rows:[{result:snapshot}]};
    }
    assert.match(sql,/commit_reviewed_source_rule/);
    written=JSON.parse(args[2]);
    return {rows:[{result:{status:"committed",batchId:"4",commitId:randomUUID(),digest:"e".repeat(64),
      manifest:{kind:"source_rule_review_v1",sourceMappingId:"1",sourceBatchId:"1",decisionId:written.decision.decisionId,
        ruleKey,ruleVersion:"1",ids:{"rule:reviewed":"9"},counts:{rules:1}}}}]};
  }};
  let approvedUntil;
  const repo=createSourceRuleRepository({database,cipher:f.cipher,now:()=>f.now,
    reviewAuthority:request=>{
      const decision=policy.readDecision({kind:"source_rule",request});
      approvedUntil=decision.validUntil;
      return decision;
    }});
  const review=await repo.review({owner,mappingId:"1",expectedSourceBatchId:"1",proposal:ruleProposal});
  const write=repo.prepare(review,{policy:boundedGooglePolicy(rulePolicy,approvedUntil),deadlineAt:f.deadlineAt});
  await repo.commit(write);
  assert.equal(written.decision.snapshotHash,snapshot.snapshotHash);
  assert.equal(written.decision.proposalHash,snapshot.proposalHash);
  assert.equal(written.decision.validUntil,snapshot.mapping.retainUntil);
  assert.ok(Date.parse(written.decision.validUntil)<Date.parse(until));
  const row=f.cipher.open({owner,attemptId:write.operationId,ordinal:0,page:written.page}).records[0];
  assert.deepEqual(row.applicability.identity,identity);
  assert.deepEqual(row.basis,ruleProposal.basis);
});
