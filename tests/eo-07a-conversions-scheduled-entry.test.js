import assert from "node:assert/strict";
import test from "node:test";
import {randomUUID} from "node:crypto";
import {datasetSourceBindingFixture} from "./fixtures/dataset-source-binding-fixture.js";
import {datasetStorageFixture} from "./fixtures/dataset-storage-fixture.js";
import {sourcePayloadHash} from "../app/lib/database/source-evidence-store.server.js";
import {klaviyoClickDestination} from "../app/lib/providers/klaviyo-click-source.server.js";
import {DATASET_RECONCILE_READ_SQL, SCHEDULED_DATASET_RECONCILE_SQL, SCHEDULED_DATASET_FINISH_SQL} from "../app/lib/database/dataset-reconciliation.server.js";
import {handleQueueCronRequest, QUEUE_CRON_PATH} from "../app/lib/refresh/queue-cron-entry.server.js";

test("the authorized HTTP entry rehearses three provider jobs without a shared provider wait", async () => {
  const day = "2026-11-01";
  const previousDay = "2026-10-31";
  const base = {...datasetStorageFixture().owner, installationId: "1"};
  const owners = Object.fromEntries([["meta","act_123"],["google_ads","123"],["klaviyo","account-1"]].map(([provider,accountId]) =>
    [provider,{...base, provider, accountId, connectionId:randomUUID(), credentialId:randomUUID(),
      selectionEpoch:provider==="klaviyo"?null:base.selectionEpoch}]));
  const adPurchase = (value) => ({actions:[{action_type:"offsite_conversion.fb_pixel_purchase",value}],
    action_values:[{action_type:"offsite_conversion.fb_pixel_purchase",value:value==="0"?"0":"125"}]});
  const productPurchase = (value) => ({product_id:"42",impressions:"1",actions:[{action_type:"onsite_web_purchase",value}],
    action_values:[{action_type:"onsite_web_purchase",value:value==="0"?"0":"125"}]});
  const meta = value => ({metaProductQueryVersion:"2.0.0",metaPurchaseReplay:{day,currency:"USD",rows:{
    account_performance:[adPurchase(value)], product_performance:[productPurchase(value)]
  }}});
  const url = "https://dataset-fixture.myshopify.com/products/lotus";
  const clicks = [day,previousDay].map(sendDate=>({sendDate,clickDate:day,messageId:"message-1",
    destinationDigest:klaviyoClickDestination(url).digest,clicks:"1"}));
  const klaviyo = {klaviyoEvents:[{id:"event-1",orderId:"order-1",kind:"campaign",productId:"42",quantity:"2"}],
    klaviyoClickPages:[
      {family:"klaviyo_metrics",selectedFields:["records"],records:[{id:"clicked",type:"metric",attributes:{name:"Clicked Email",integration:{name:"Klaviyo"}}}]},
      {family:"klaviyo_link_clicks",businessDate:day,timeZone:"UTC",dateBasis:"click_and_send_date",coverage:"complete",metricId:"clicked",
        selectedFields:["messageId","sendDate","clickDate","destinationDigest","clicks"],records:clicks}
    ]};


  const time=Date.parse("2026-11-02T00:02:00Z");
  const generation=randomUUID();
  const ordered=["meta","google_ads","klaviyo"];
  const cost={requests:2,dbWrites:5,connections:1,rows:1000,bytes:1000000};
  const total=Object.fromEntries(Object.entries(cost).map(([field,value])=>[field,value*3]));
  const noReserve=Object.fromEntries(Object.keys(cost).map(field=>[field,0]));
  const fixtures=new Map(), sources=new Map(), observed=new Map(), events=[];
  for(const provider of ordered){
    const owner=owners[provider];
    const options=provider==="meta"?meta("1"):provider==="google_ads"?
      {shopifyMapping:true,googlePmaxChannel:true,googlePmaxMerchantId:"99"}:klaviyo;
    const f=await datasetSourceBindingFixture(provider,{owner,...options});
    const readKey={meta:"metaDatasetRead",google_ads:"googleDatasetRead",klaviyo:"klaviyoDatasetRead"}[provider];
    fixtures.set(provider,{f,readKey});
    sources.set(provider,{...f.source,connectionVersion:Number(owner.connectionVersion),
      queuedAt:time-3600000+ordered.indexOf(provider),scheduledHour:time-time%3600000-3600000});
    let receipt;
    f.hooks.query=(sql,args)=>{
      const ok=value=>({rows:[{result:structuredClone(value)}]});
      if(sql===SCHEDULED_DATASET_RECONCILE_SQL){
        const write=JSON.parse(args[1]),context=JSON.parse(args[2]);
        assert.equal(context.businessDate,day); assert.equal(JSON.parse(args[0]).shopId,base.shopId);
        assert.equal(context.sourceContext.job_id,state.claims.find(claim=>claim.provider===provider).id);
        observed.set(provider,write.rows); events.push(provider+":write");
        receipt={status:"consumed",operationId:write.operationId,requestDigest:sourcePayloadHash({write,context}),
          revision:context.expectedRevision+1,rowCount:write.rows.length,consumerReceipt:true,checkpointAdvanced:true,
          comparison:"matched",businessDate:context.businessDate,timeZone:context.timeZone,batchIds:context.batchIds};
        receipt.digest=sourcePayloadHash(receipt);return ok(receipt);
      }
      if(sql===DATASET_RECONCILE_READ_SQL){events.push(provider+":readback");return ok(receipt);}
      if(sql===SCHEDULED_DATASET_FINISH_SQL){
        assert.deepEqual([args[3],args[4]],[receipt.operationId,receipt.digest]);
        events.push(provider+":finish"); finished.add(provider);
        state={...state,revision:state.revision+1,claims:state.claims.filter(c=>c.provider!==provider)};
        return ok(true);
      }
    };
  }
  let state={revision:3,nextFence:1,nextTurn:1,claims:[],lastServed:[]},sequence=0;
  const finished=new Set();
  const snapshot=()=>structuredClone({configured:true,queueRevision:2,state,candidates:[...sources.values()].filter(s=>!finished.has(s.provider)),
    bounds:{maxCandidates:5,maxClaims:5,maxAdmissions:5,maxWorkspaces:5},
    budget:{global:total,interactiveReserve:noReserve,providers:ordered.map(provider=>({provider,limit:cost})),
      workspaces:[{workspaceId:base.workspaceId,limit:total}],
      accounts:ordered.map(provider=>({provider,accountId:owners[provider].accountId,limit:cost}))}});
  const current=({claim})=>state.claims.some(c=>c.id===claim.id&&c.fence===claim.fence);
  const store={
    readPreflightSnapshot:async()=>snapshot(), readAdmissionSnapshot:async()=>snapshot(),
    commitPreflight:async({expectedRevision,nextState})=>{
      if(expectedRevision!==state.revision)return false;
      assert.equal(nextState.claims.length,state.claims.length+1); state=nextState; return true;
    },
    loadBoundAuthority:async({claim})=>({...sources.get(claim.provider),installationVerified:true,connected:true,setupComplete:true,allowedWindow:true}),
    advanceStage:async context=>current(context), isClaimCurrent:async context=>current(context), recordStop:async()=>({recorded:true}),
  };
  let releaseMeta, startedMeta;
  const metaGate=new Promise(resolve=>{releaseMeta=resolve;});
  const metaStarted=new Promise(resolve=>{startedMeta=resolve;});
  const work={now:()=>time,
    buildWorkPlan:async()=>({partitionId:"one-shop-one-day",workClass:"hourly_hot_window",window:{from:day,to:day},cost,
      limits:{deadlineAt:time+60000,requestTimeoutMs:20000,finishReserveMs:100,maxRows:cost.rows,maxBytes:cost.bytes}}),
    entitlementVerifier:{verify:async()=>({status:"verified",receipt:{}}),isCurrent:async()=>true},
    readPage:async({claim})=>{
      events.push(claim.provider+":started");
      if(claim.provider==="meta"){startedMeta();await metaGate;}
      return {kind:"complete",payload:{}};
    },
    validatePage:()=>({complete:true,rows:[]}),
    loadDatasetInputs:async({claim})=>{
      const {f,readKey}=fixtures.get(claim.provider);
      for(const batch of f.envelopes.values()) Object.assign(batch.receipt.manifest[readKey],
        {jobId:claim.id,fence:String(claim.fence),observedAt:"2026-11-02T00:00:00.000Z",completedAt:"2026-11-02T00:01:00.000Z"});
      const owner=f.owner;
      const klaviyoClickIdentity=claim.provider!=="klaviyo"?undefined:{owner,grantedScopes:["read_products"],maxPages:1,
        admin:{async graphql(){
          events.push("klaviyo:shopify_product_fixture");
          return Response.json({data:{shop:{id:owner.shopId,myshopifyDomain:owner.shopDomain},
            products:{nodes:[{id:"gid://shopify/Product/42",legacyResourceId:"42",onlineStoreUrl:url}],
              pageInfo:{hasNextPage:false,endCursor:null}}}});
        }}};
      return {...f,expectedRevision:0,klaviyoClickIdentity};
    }};
  const secret="s".repeat(40);
  const origin="https://embedded.adstable.app";
  const environment={CRON_SECRET:secret,SHOPIFY_APP_URL:origin,VERCEL_ENV:"production",
    ADSTABLE_REFRESH_QUEUE_MODE:"queue_only",ADSTABLE_REFRESH_QUEUE_GENERATION:generation};
  let closed=0;
  const createDatabase=()=>({
    async query(sql) {
      if(sql.includes("check_refresh_queue_on_tick")) return {rows:[{result:{status:"checked",generation,sequence:++sequence,queueRevision:2,checkedAtMs:time}}]};
      assert.match(sql,/review_refresh_interrupted_work/);
      return {rows:[{result:{status:"reviewed",stopped:0,uncertain:0}}]};
    },
    async close() {closed++;}
  });
  const rehearsal={store,work};
  const tick=async()=>{
    const request=new Request(origin+QUEUE_CRON_PATH,{headers:{authorization:`Bearer ${secret}`}});
    const response=await handleQueueCronRequest(request,{environment,createDatabase,rehearsal});
    assert.equal(response.status,200);
    return response.json();
  };
  const refused=await handleQueueCronRequest(new Request(origin+QUEUE_CRON_PATH+"?work=enabled",
    {headers:{authorization:`Bearer ${secret}`}}),{environment,createDatabase,rehearsal});
  assert.equal(refused.status,400);
  assert.equal(sequence,0);
  const first=tick();
  await Promise.race([metaStarted,first.then(value=>{throw Error("Meta did not reach provider callback: "+JSON.stringify(value));})]);
  let google,klaviyoResult;
  try {
    assert.deepEqual(events,["meta:started"]);
    google=await tick(); klaviyoResult=await tick();
    assert.deepEqual(google,{status:"completed",queueCheck:"checked"});
    assert.deepEqual(klaviyoResult,{status:"completed",queueCheck:"checked"});
    assert.deepEqual(state.claims.map(c=>c.provider),["meta"]);
  } finally {releaseMeta();}
  const metaResult=await first;
  assert.deepEqual(metaResult,{status:"awaiting_dataset",queueCheck:"checked"});
  assert.equal(observed.has("meta"),false);
  assert.equal(closed,3);
  assert.equal(observed.get("klaviyo").find(({row})=>row.entity_type==="klaviyo_link_clicks").row.metric_extensions.rows[0].productId,"42");
  assert.equal(observed.get("google_ads").find(({table})=>table==="cpd_product_sales_facts").row.channel_id,null);
  assert.deepEqual(events,["meta:started","google_ads:started","google_ads:write","google_ads:readback","google_ads:finish",
    "klaviyo:started","klaviyo:shopify_product_fixture","klaviyo:write","klaviyo:readback","klaviyo:finish"]);
});
