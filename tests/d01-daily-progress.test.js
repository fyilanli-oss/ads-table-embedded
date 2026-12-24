import test from "node:test";
import assert from "node:assert/strict";
import {createRefreshWorkRepository} from "../app/lib/database/refresh-work-repository.server.js";
import {classifyDailyProgress} from "../app/lib/refresh/daily-progress.server.js";
import {conversionsEventHandles as handles} from "../app/lib/reporting/shopify-initial-report-schema.server.js";

// Metadata only. No provider, Dataset payload, live acceptance or report values are simulated here.
const date = "2026-12-23";
const digest = "d".repeat(64);
const uuid = n => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const inputs = ["account_performance","product_performance"];
const families = {
  meta: inputs,
  google_ads: [...inputs,"merchant_identity"],
  klaviyo: ["configuration",...inputs],
};
function sample(provider, consumed = false) {
  const parts = families[provider].map((dataset,i) => {
    const used = consumed && dataset !== "merchant_identity";
    return {dataset, id:String(i+1), operation:uuid(10), attempt:uuid(i+1), ordinal:0, count:1, valid:true,
      source:"complete", handoff:used ? "consumed" : "pending", digest:used ? digest : null};
  });
  return {state:consumed ? "completed" : "paused", jobId:"day", fence:"2", parts,
    ...(consumed && {batchIds:parts.filter(x => x.handoff === "consumed").map(x => x.id), digest})};
}
function view(handle,expected,received) {
  return {handle,anchor:"1",expected,received,unresolved:false};
}
for (const provider of Object.keys(families)) {
  const phase = input => classifyDailyProgress(provider,input);
  test(provider+" daily read uses verified owner and requested business date",async () => {
    const owner = {workspaceId:uuid(1),installationId:"1",generation:"1",shopId:"gid://shopify/Shop/123",
      shopDomain:"test.myshopify.com",provider,connectionId:uuid(2),connectionVersion:"1",credentialId:uuid(3),
      accountId:provider==="meta"?"act_123":provider==="google_ads"?"1234567890":"AbC123",
      selectionEpoch:provider==="klaviyo"?null:"1"};
    const result = await createRefreshWorkRepository({async query(sql,[o,d,scope]) {
      assert.match(sql,/operations\.inspect_daily_progress/);
      assert.deepEqual(JSON.parse(o),owner);
      assert.equal(d,date);
      assert.match(scope,/^[a-f0-9]{64}$/);
      return {rows:[{result:{state:"not_started"}}]};
    }}).readDailyProgress(owner,date);
    assert.deepEqual(result,{stage:"source"});
  });
  test(provider+" Products pause and active run prevent a second claim",()=>{
    for (const state of ["blocked","active"]) assert.equal(phase({state}).stage,state);
  });
  test(provider+" paused with a complete raw set resumes at Dataset",()=>{
    const raw = sample(provider);
    assert.deepEqual(phase(raw),{stage:"dataset", jobId:"day", fence:"2",
      batches:raw.parts.filter(x=>x.dataset!=="merchant_identity").map(x=>({attemptId:x.attempt,ordinal:0}))});
  });
  test(provider+" consumed does not repeat acquisition",()=>{
    const done = sample(provider,true);
    assert.equal(phase({...done,state:"paused"}).stage,"closure");
    if (provider === "meta") {
      assert.equal(phase(done).stage,"delivery_unavailable");
      return;
    }
    assert.deepEqual(phase(done),{stage:"delivery",handles:[handles.product,handles.channel]});
    const product = view(handles.product,2,2);
    assert.deepEqual(phase({...done,reports:[product,view(handles.channel,2,1)]}),
      {stage:"delivery",handles:[handles.channel]});
    assert.equal(phase({...done,reports:[product,view(handles.channel,2,2)]}).stage,"complete");
    assert.equal(phase({...done,reports:[view(handles.product,0,0),view(handles.channel,0,0)]}).stage,"complete");
  });
}
