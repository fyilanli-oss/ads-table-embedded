import test from "node:test";
import assert from "node:assert/strict";
import {EventEmitter, once} from "node:events";
import {executeProductsResume, startProductsResumeWorker} from "../app/lib/refresh/products-resume-worker.server.js";
import {metaRawDatasetsFixture} from "./fixtures/meta-raw-datasets-fixture.js";
import {googleRawDatasetsFixture} from "./fixtures/google-raw-datasets-fixture.js";
import {klaviyoRawDatasetsFixture} from "./fixtures/klaviyo-raw-datasets-fixture.js";

const fixtures = {
  meta: metaRawDatasetsFixture,
  google_ads: () => googleRawDatasetsFixture({merchant:true,googleProducts:1}),
  klaviyo: klaviyoRawDatasetsFixture,
};

function job(provider, t) {
  const owner = {
    workspaceId:t.workspaceId, installationId:"1", generation:t.installGeneration, shopId:t.shopId,
    shopDomain:t.shopDomain, provider, accountId:t.accountId, credentialId:t.credentialId,
    selectionEpoch:t.selectionId, connectionId:t.connectionId, connectionVersion:String(t.connectionVersion),
  };
  return {id:t.operationId,day:t.window.from,owner,progress:{state:"not_started"}};
}

for (const [provider,fixture] of Object.entries(fixtures)) {
  test("Products regrant starts scoped " + provider + " source execution", async () => {
    const x=fixture();
    const ticket=job(provider,x.plan.target);
    assert.equal(await executeProductsResume(ticket,x.options),"source_stored");
    assert.ok(x.writes.length>=2);
  });
}

test("regrant notification drains all three scoped source jobs once", {timeout:30000}, async () => {
  const sources = Object.fromEntries(Object.entries(fixtures).map(([p,make])=>[p,make()]));
  const providers = {}, pending = [], finished = [], requests = {};
  const client = new EventEmitter();
  for (const [provider,x] of Object.entries(sources)) {
    const {fetchFn} = x.options;
    requests[provider]=0;
    providers[provider]={...x.options,fetchFn:(input,...args)=>{
      const host=new URL(input).hostname;
      if (host === {meta:"graph.facebook.com",google_ads:"googleads.googleapis.com",klaviyo:"a.klaviyo.com"}[provider])
        requests[provider]++;
      return fetchFn(input,...args);
    }};
  }
  client.query=async (sql,params)=>{
    if (/^(listen|unlisten) /.test(sql)) return;
    if (sql.includes("claim_products_resume")) return {rows:[{job:pending.shift()??null}]};
    if (sql.includes("read_refresh_queue_check")) return {rows:[{result:{configured:true,revision:1}}]};
    if (sql.includes("check_refresh_queue_from_authority")) return {rows:[{result:{committed:true}}]};
    if (sql.includes("finish_products_resume")) {
      finished.push(params);
      return {rows:[{ok:true}]};
    }
    throw Error("Unexpected query");
  };
  const done=once(client,"drained");
  const results=[];
  const worker=await startProductsResumeWorker({client,providers,
    onError:code=>client.emit("drained",code),
    onResult:result=>{results.push(result);if(results.length===3)client.emit("drained","ok");}});
  try {
    for(const [provider,x] of Object.entries(sources))pending.push({...job(provider,x.plan.target),id:crypto.randomUUID()});
    const ids=pending.map(x=>x.id);
    client.emit("notification",{channel:"adstable_products_resume"});
    assert.deepEqual(await done,["ok"]);
    assert.deepEqual(finished,ids.map(id=>[id,"source_stored"]));
    for (const p of Object.keys(sources)) {
      assert.ok(requests[p]>0,p);
      assert.ok(sources[p].writes.length>=2);
    }
  } finally {await worker.stop();}
});
