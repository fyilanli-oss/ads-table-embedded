import assert from "node:assert/strict";
import test from "node:test";
import {randomUUID} from "node:crypto";
import {datasetSourceBindingFixture} from "./fixtures/dataset-source-binding-fixture.js";
import {datasetStorageFixture} from "./fixtures/dataset-storage-fixture.js";
import {sourcePayloadHash} from "../app/lib/database/source-evidence-store.server.js";
import {reconcileStoredDatasetSources, canonicalDatasetEventTime, prepareDailyDatasetPackages, DATASET_RECONCILE_SQL, DATASET_RECONCILE_READ_SQL, SCHEDULED_DATASET_RECONCILE_SQL, SCHEDULED_DATASET_FINISH_SQL} from "../app/lib/database/dataset-reconciliation.server.js";
import {projectMetaChannelIntent, readMetaProductIntent} from "../app/lib/reporting/meta-product-intent.server.js";
import {projectGoogleConversionFacts} from "../app/lib/reporting/google-product-conversions.server.js";
import {summarizeConversions} from "../app/lib/reporting/conversion-metrics.server.js";
import {projectShopifyConversionsDraft} from "../app/lib/reporting/shopify-conversions-draft.server.js";
import {readStoredDatasetSources} from "../app/lib/database/dataset-source-reader.server.js";
import {projectStoredGoogleDataset} from "../app/lib/providers/stored-dataset-projection.server.js";
import {projectStoredKlaviyoDataset} from "../app/lib/providers/stored-klaviyo-dataset.server.js";
import {readDatasetWritePlan} from "../app/lib/refresh/dataset-server.server.js";
import {runScheduledRefreshWithDataset} from "../app/lib/refresh/scheduled-queue-check.server.js";
import {createScheduledDatasetPostgresClient} from "../app/lib/database/dataset-postgres.server.js";
import {GOOGLE_DAILY_STAGE_SQL,GOOGLE_DAILY_PUBLISH_SQL,GOOGLE_DAILY_INSPECT_SQL,GOOGLE_DAILY_FINISH_SQL} from "../app/lib/database/dataset-rpc.server.js";
import {KLAVIYO_DAILY_STAGE_SQL,KLAVIYO_DAILY_PUBLISH_SQL,KLAVIYO_DAILY_INSPECT_SQL,KLAVIYO_DAILY_FINISH_SQL} from "../app/lib/database/dataset-rpc.server.js";
import {verifyShopifyProductCandidate,shopifyProductVerificationEvidence} from "../app/lib/shopify/product-identity-verification.server.js";
import {verifiedMappingFixture} from "./fixtures/verified-mapping-fixture.js";
import {createSyntheticReportMapping,loadSyntheticMappingReconciliation} from "./fixtures/refresh-shopify-mapping-probe.js";

async function fixture(provider = "google_ads", options = {}) {
  const f = await datasetSourceBindingFixture(provider, options); const key = provider === "google_ads" ? "googleDatasetRead" : provider === "meta" ? "metaDatasetRead" : "klaviyoDatasetRead";
  for (const b of f.envelopes.values()) Object.assign(b.receipt.manifest[key], {observedAt: "2026-11-02T00:00:00.000Z", completedAt: "2026-11-02T00:01:00.000Z"});
  let receipt, request;
  f.hooks.query = (sql, args) => {
    if (sql === DATASET_RECONCILE_SQL || sql === SCHEDULED_DATASET_RECONCILE_SQL) {
      const write = JSON.parse(args[1]), context = JSON.parse(args[2]); request = {write, context};
      receipt = {status: "consumed", operationId: write.operationId, requestDigest: sourcePayloadHash(request), revision: context.expectedRevision + 1,
        rowCount: write.rows.length, consumerReceipt: true, checkpointAdvanced: true, comparison: "matched",
        businessDate: context.businessDate, timeZone: context.timeZone, batchIds: context.batchIds};
      if (sql === SCHEDULED_DATASET_RECONCILE_SQL) receipt.digest = sourcePayloadHash(receipt);
      return {rows: [{result: structuredClone(receipt)}]};
    }
    if (sql === DATASET_RECONCILE_READ_SQL) return {rows: [{result: structuredClone(receipt)}]};
    if (sql === SCHEDULED_DATASET_FINISH_SQL) return {rows: [{result: args[3] === receipt.operationId && args[4] === receipt.digest}]};
  };
  return {...f, expectedRevision: 0, request: () => request};
}

test("initial scheduled publication saves the snapshot only after exact readback and before finishing the job", async () => {
  for (const [mode, error] of [["success", null], ["wrong_readback", /READBACK_UNCONFIRMED/],
    ["unknown_snapshot", /SHOPIFY_SNAPSHOT_UNCONFIRMED/], ["unknown_delivery", /SHOPIFY_DELIVERY_UNCONFIRMED/]]) {
    const f = await fixture("meta", {nonempty: false});
    const capture = [...f.envelopes.values()][0].receipt.manifest.metaDatasetRead;
    const original = f.hooks.query;
    const order = [];
    f.hooks.query = (sql, args) => {
      const result = original(sql, args);
      if (sql === DATASET_RECONCILE_READ_SQL) {
        order.push("readback");
        if (mode === "wrong_readback") result.rows[0].result.digest = "0".repeat(64);
      }
      if (sql === SCHEDULED_DATASET_FINISH_SQL) order.push("finished");
      return result;
    };
    const execution = reconcileStoredDatasetSources({...f, scheduled: true,
      admittedScope: {jobId:capture.jobId, fence:capture.fence, ...capture.window},
      saveInitialShopifyReport: async ({owner, receipt, deadlineAt, stop}) => {
        order.push("snapshot");
        stop();
        assert.equal(receipt.revision, 1);
        assert.equal(owner.workspaceId, f.owner.workspaceId);
        assert.equal(owner.credentialId, undefined);
        assert.ok(Object.isFrozen(receipt));
        assert.equal(deadlineAt, f.limits.deadlineAt);
        assert.deepEqual(receipt.batchIds, f.request().context.batchIds);
        if (mode === "unknown_snapshot") throw new Error("storage result lost");
        if (mode === "unknown_delivery") throw new Error("SHOPIFY_INITIAL_REPORT_DELIVERY_UNCONFIRMED");
        return true;
      }});
    if (mode === "success") {
      assert.equal((await execution).jobCompleted, true);
      assert.deepEqual(order, ["readback", "snapshot", "finished"]);
    } else {
      await assert.rejects(execution, error);
      assert.deepEqual(order, mode === "wrong_readback" ? ["readback"] : ["readback", "snapshot"]);
    }
  }
});
test("event-time canonicalization preserves exact microseconds and timezone without changing source bytes", () => {
  assert.equal(canonicalDatasetEventTime("2026-11-01T12:00:00Z"), "2026-11-01T12:00:00.000000Z");
  assert.equal(canonicalDatasetEventTime("2026-11-01T12:00:00.123Z"), "2026-11-01T12:00:00.123000Z");
  assert.equal(canonicalDatasetEventTime("2026-11-01T15:00:00.123456+03:00"), "2026-11-01T12:00:00.123456Z");
  for (const value of ["2026-11-01T12:00:00.1234567Z", "2026-02-30T12:00:00Z", "2026-11-01T24:00:00Z", null, "invalid"]) assert.throws(() => canonicalDatasetEventTime(value));
});

test("scheduled report transaction pins allowed calls to one connection and rolls back on a caught error", async () => {
  const role="adstable_refresh_dataset_runner";
  const environment={
    ADSTABLE_REFRESH_DATASET_DATABASE_URL:`postgresql://${role}.podpwkrpmjiksskxhwsu:${"x".repeat(32)}@aws-1-eu-central-1.pooler.supabase.com:6543/postgres?sslmode=require`,
    ADSTABLE_REFRESH_DATASET_DB_TIMEOUT_MS:"5000",
  };
  const params=["synthetic-owner",randomUUID()];
  for(const mode of ["success","caught_forbidden","lost_commit"]) {
    let connections=0,releases=[],escaped;
    const calls=[];
    const database=createScheduledDatasetPostgresClient({environment,deadlineAt:Date.now()+60000,
      poolFactory:()=>({on(){},async end(){},async connect(){
        connections++;
        return {release(broken){releases.push(broken);},async query(sql,args){
          calls.push(sql);
          if(sql.startsWith("select current_user as role")) return {rows:[{role,profile_ready:true}]};
          if(sql===DATASET_RECONCILE_READ_SQL) return {rows:[{result:args[1]}]};
          if(sql==="commit"&&mode==="lost_commit") throw Error("lost synthetic commit");
          return {rows:[]};
        }};
      }})});
    const result=database.transaction(async tx=>{
      escaped=tx;
      assert.equal((await tx.query(DATASET_RECONCILE_READ_SQL,params)).rows[0].result,params[1]);
      if(mode==="caught_forbidden") {
        await assert.rejects(tx.query("select * from analytics.pd_facts"),/DATABASE_UNCONFIRMED/);
      } else {
        await tx.query(DATASET_RECONCILE_READ_SQL,params);
      }
      return "verified";
    });
    if(mode==="success") {
      assert.equal(await result,"verified");
      assert.deepEqual(calls.slice(-3),[DATASET_RECONCILE_READ_SQL,DATASET_RECONCILE_READ_SQL,"commit"]);
    } else {
      await assert.rejects(result,/DATABASE_UNCONFIRMED/);
      assert.equal(calls.at(-1),"rollback");
      assert.equal(calls.includes("commit"),mode==="lost_commit");
    }
    assert.equal(connections,1);
    assert.deepEqual(releases,[mode!=="success"]);
    await assert.rejects(escaped.query(DATASET_RECONCILE_READ_SQL,params),/DATABASE_UNCONFIRMED/);
    await database.close();
  }
});
for (const provider of ["google_ads", "meta", "klaviyo"]) test("reconciliation projects actual source pages and confirms receipt: " + provider, async () => {
  const f = await fixture(provider, {nonempty: provider !== "meta"}), r = await reconcileStoredDatasetSources(f);
  assert.equal(r.consumerReceipt, true); assert.equal(r.checkpointAdvanced, true); assert.equal(r.publishable, false);
  assert.equal(f.request().context.sources.length, [...f.envelopes.values()].reduce((n, b) => n + b.pages.length, 0));
  assert.equal(f.request().write.rows.length, provider === "google_ads" ? 3 : provider === "meta" ? 0 : 2);
});

const sharedShopifyInstallation=datasetStorageFixture().owner;
for (const nonempty of [true,false]) test(`scheduled Klaviyo revision uses one report package for ${nonempty?"a smaller result":"a verified empty result"}`, async () => {
  const f=await fixture("klaviyo",{nonempty});
  const rowCount=nonempty?2:0;
  const {jobId,fence,window}=f.envelopes.values().next().value.receipt.manifest.klaviyoDatasetRead;
  const calls=[];
  let part,receipt;
  f.database.transaction=run=>run(f.database);
  const read=f.hooks.query;
  f.hooks.query=(sql,args)=>{
    if(sql===KLAVIYO_DAILY_STAGE_SQL) {
      calls.push("stage");
      const write=JSON.parse(args[1]),context=JSON.parse(args[2]);
      assert.equal(context.expectedRevision,1);
      assert.equal(args[5],1);
      assert.equal(write.rows.length,rowCount);
      part={ordinal:0,rowCount,digest:sourcePayloadHash({write,context})};
      return {rows:[{result:{status:"staged",operationId:write.operationId,packageCount:1,...part}}]};
    }
    if(sql===KLAVIYO_DAILY_PUBLISH_SQL) {
      calls.push("publish");
      const context=JSON.parse(args[1]);
      receipt={version:"klaviyo-daily-receipt-v1",operationId:args[3],status:"consumed",comparison:"matched",
        consumerReceipt:true,checkpointAdvanced:true,rowCount,revision:2,jobId,fence,
        businessDate:context.businessDate,timeZone:context.timeZone,packages:[part],batchIds:context.batchIds};
      receipt.digest=sourcePayloadHash(receipt);
      return {rows:[{result:receipt}]};
    }
    if(sql===KLAVIYO_DAILY_INSPECT_SQL) {
      calls.push("inspect");
      return {rows:[{result:receipt}]};
    }
    if(sql===KLAVIYO_DAILY_FINISH_SQL) {
      calls.push("finish");
      assert.equal(args[4],receipt.digest);
      return {rows:[{result:true}]};
    }
    return read(sql,args);
  };
  const input={...f,scheduled:true,expectedRevision:1,admittedScope:{jobId,fence,...window},
    saveInitialShopifyReport: async () => { assert.fail("historical work cannot save an initial publication"); },
    deliverShopifyReportCorrection: async ({receipt: verified}) => {
      assert.deepEqual(verified, receipt);
      calls.push("deliver");
      return true;
    }};
  if (!nonempty) {
    await assert.rejects(reconcileStoredDatasetSources({...input,batches:f.batches.slice(0,-1)}),/DATASET_PROJECTION_DATASET_MISSING/);
    assert.deepEqual(calls,[]);
  }
  const result=await reconcileStoredDatasetSources(input);
  assert.equal(result.jobCompleted,true);
  assert.equal(f.request(),undefined);
  assert.deepEqual(calls,["stage","publish","inspect","deliver","finish"]);
  calls.length = 0;
  await assert.rejects(reconcileStoredDatasetSources({...input, async deliverShopifyReportCorrection() {
    calls.push("deliver");
    return false;
  }}), /SHOPIFY_DELIVERY_UNCONFIRMED/);
  assert.deepEqual(calls,["stage","publish","inspect","deliver"]);
});

for (const provider of ["google_ads", "klaviyo"]) test(`${provider} synthetic report binds a verified Shopify mapping at the Dataset write seam`, async () => {
  const reconcile=await loadSyntheticMappingReconciliation();
  const owner={...sharedShopifyInstallation,provider,connectionId:randomUUID(),credentialId:randomUUID(),
    accountId:provider==="google_ads"?"123":"account-1",selectionEpoch:provider==="google_ads"?"1":null};
  for (const mode of ["matched","wrong_shop","wrong_variant_parent","missing","missing_shopify_evidence",
    ...(provider==="google_ads"?["split_sale","ambiguous_link"]:[])]){
    const f=await fixture(provider,{owner,shopifyMapping:mode==="split_sale"?"split_sale":true});
    const mapping=verifiedMappingFixture(provider,{owner:f.owner,cipher:f.cipher,context:provider==="klaviyo"?{metric_id:"product"}:{}});
    const actualShop=mode==="wrong_shop"?{...f.owner,shopId:"gid://shopify/Shop/900",shopDomain:"foreign-fixture.myshopify.com"}:f.owner;
    const node=(type,id)=>({id:`gid://shopify/${type}/${id}`,legacyResourceId:id});
    let shopifyCalls=0,lookupCalls=0;
    const observed=await verifyShopifyProductCandidate({
      shop:{authority:"shopify_admin_verified",shopId:actualShop.shopId,myshopifyDomain:actualShop.shopDomain},
      installation:{authority:"shopify_installation_verified",status:"active",workspaceId:actualShop.workspaceId,installGeneration:Number(actualShop.generation)},
      productId:"123",variantId:"456",admin:{async graphql(){
        shopifyCalls++;
        return Response.json({data:{shop:{id:actualShop.shopId,myshopifyDomain:actualShop.shopDomain},product:node("Product","123"),
          productVariant:{...node("ProductVariant","456"),product:node("Product",mode==="wrong_variant_parent"?"999":"123")}}});
      }},
    });
    mapping.check.shopifyVerification=shopifyProductVerificationEvidence(observed);
    if(mode==="missing_shopify_evidence")mapping.entries.splice(mapping.entries.findIndex(entry=>entry.role==="candidate_check"),1);
    const snapshot=mapping.snapshot();
    Object.assign(snapshot.mapping,{state:"verified",revision:"2",productId:"gid://shopify/Product/123",variantId:"gid://shopify/ProductVariant/456"});
    const identity=JSON.parse(snapshot.mapping.identityKey);
    const [envelope]=f.envelopes.values();
    const read=envelope.receipt.manifest[provider==="google_ads"?"googleDatasetRead":"klaviyoDatasetRead"];
    const googleLinks=provider==="google_ads"&&mode!=="missing"?[{state:"reviewed_synthetic_report_link",owner:f.owner,
      nativeId:identity.nativeId,window:read.window,reportKey:{merchant_id:"99",feed_label:"US",content_language:"en"},merchantContext:identity.context}]:[];
    if(mode==="ambiguous_link")googleLinks.push({...googleLinks[0],merchantContext:{...identity.context,data_source:"accounts/99/dataSources/8"}});
    const original=f.hooks.query;
    f.hooks.query=(sql,args)=>{
      if(!sql.includes("identity.lookup_verified_mapping("))return original(sql,args);
      lookupCalls++;
      assert.deepEqual(JSON.parse(args[0]),f.owner);
      assert.deepEqual(JSON.parse(args[1]),identity);
      if(mode==="missing")throw Error("MAPPING_NOT_VERIFIED");
      return {rows:[{result:snapshot}]};
    };
    const input={...f,scheduled:true,admittedScope:{jobId:read.jobId,fence:read.fence,...read.window},
      bindSyntheticMappings:createSyntheticReportMapping({googleLinks,now:()=>mapping.now})};
    if(["wrong_shop","wrong_variant_parent","missing_shopify_evidence"].includes(mode)){
      await assert.rejects(reconcile(input),mode==="missing_shopify_evidence"?/MAPPING_STORE_NATIVE_EVIDENCE_REQUIRED/:/MAPPING_STORE_SHOPIFY_PROOF_REQUIRED/);
      assert.equal(f.request(),undefined);
    }else{
      assert.equal((await reconcile(input)).jobCompleted,true);
      const productRows=f.request().write.rows.filter(item=>item.table!=="pd_facts");
      assert.equal(productRows.length,provider==="google_ads"?2:1);
      for(const {table,row} of productRows){
        const keys=table==="cpd_product_performance_facts"?["product_mapping_id"]:provider==="google_ads"
          ?["sold_product_mapping_id","advertised_product_mapping_id"]:["sold_product_mapping_id"];
        for(const key of keys){
          const matched=mode==="matched" || mode==="split_sale"&&key!=="sold_product_mapping_id";
          assert.equal(row[key],matched?snapshot.mapping.id:null);
        }
        if(mode==="matched"||mode==="split_sale")assert.deepEqual(row.product_context,identity.context);
        if(mode==="split_sale"&&table==="cpd_product_sales_facts")assert.equal(row.native_sold_product_id,"shopify_US_124_457");
      }
    }
    assert.equal(shopifyCalls,1,"catalog verification runs during fixture preparation only");
    assert.equal(lookupCalls,provider==="google_ads"&&["missing","ambiguous_link"].includes(mode)?0:1,"one exact lookup per identity in the job");
  }
});

test("daily Klaviyo packages keep report rows ordered, bounded and unique across the day", async () => {
  const f=await fixture("klaviyo");
  const projection=projectStoredKlaviyoDataset(await readStoredDatasetSources(f));
  const sample=projection.rows.find(item=>item.table==="cpd_product_sales_facts");
  const pd=projection.rows.find(item=>item.table==="pd_facts");
  const rows=[pd,...Array.from({length:1000},(_,i)=>{
    const item=structuredClone(sample),eventId="synthetic-event-"+i;
    item.row.provider_event_id=eventId;
    item.row.source_identity.native.event_id=eventId;
    return item;
  })];
  const options={owner:f.owner,rows,policy:f.policy,operationId:randomUUID(),
    now:new Date().toISOString(),context:{businessDate:"2026-11-01",timeZone:"UTC"},maxPackages:20};
  const packages=prepareDailyDatasetPackages(options);
  assert.deepEqual(packages.map(write=>write.rows.length),[200,200,200,200,200,1]);
  assert.ok(packages.every(write=>write.operationId===options.operationId
    && Buffer.byteLength(JSON.stringify({write,context:options.context}))<=1048576));
  assert.deepEqual(packages.flatMap(write=>write.rows.map(item=>item.row.provider_event_id)),rows.map(item=>item.row.provider_event_id));
  const oversizedContext={proof:Array.from({length:17},()=>"x".repeat(64000))};
  assert.throws(()=>prepareDailyDatasetPackages({...options,rows:rows.slice(0,2),context:oversizedContext}),/BYTE_LIMIT/);
  const acrossBoundary=[...rows.slice(0,201),rows[1]];
  assert.throws(()=>prepareDailyDatasetPackages({...options,rows:acrossBoundary}),/DUPLICATE_NATIVE_KEY/);
});
test("Meta's existing nonempty sales evidence hold is preserved, never consumed", async () => {
  const f = await fixture("meta"); const r = await reconcileStoredDatasetSources(f);
  assert.equal(r.status, "held");assert.equal(r.consumerReceipt, false);assert.equal(f.request(), undefined);
});
test("reviewed Meta product and variant IDs reach Dataset and both Intent views through the same Shopify parent", async () => {
  const day = "2026-11-02";
  const actions = (views) => Object.entries({onsite_web_view_content: views, onsite_web_add_to_cart: "1",
    onsite_web_initiate_checkout: "0", onsite_web_purchase: "0"}).map(([action_type, value]) => ({action_type, value}));
  const f = await fixture("meta", {metaProductQueryVersion: "2.0.0", metaPurchaseReplay: {day, currency: "USD", rows: {
    account_performance: [{actions: [{action_type: "offsite_conversion.fb_pixel_purchase", value: "0"}]}],
    product_performance: [{product_id: "101, Lotus Bileklik", actions: actions("3")}, {product_id: "102", actions: actions("4")},
      {product_id: "901", actions: actions("2")}, {product_id: "902", actions: actions("1")}],
  }}});
  const capture = [...f.envelopes.values()][0].receipt.manifest.metaDatasetRead;
  const calls = [];
  const parent = (id, hasOnlyDefaultVariant, sku) => ({id: "gid://shopify/Product/" + id, legacyResourceId: id,
    hasOnlyDefaultVariant, variants: {nodes: [{sku}]}});
  const input = {
    ...f, scheduled: true, admittedScope: {jobId: capture.jobId, fence: capture.fence, ...capture.window},
    metaIntentIdentity: {owner: f.owner, maxLookups: 3,
      reviews: ["101, Lotus Bileklik", "102", "901"].map(nativeId => ({nativeId, adId: "30", campaignId: "10",
        businessDate: day, type: nativeId === "901" ? "product" : "variant", sourceReference: "synthetic-reviewed-meta-feed"})),
      admin: {graphql: async (_query, {variables}) => {
        calls.push(variables);
        return new Response(JSON.stringify({data: {shop: {id: f.owner.shopId, myshopifyDomain: f.owner.shopDomain},
          ...(variables.variantId ? {productVariant: {id: variables.variantId, legacyResourceId: variables.variantId.split("/").at(-1),
            product: parent("900", false, "OPTION-SKU")}} : {product: parent("901", true, "DEFAULT-SKU")})}}));
      }},
    },
  };
  await assert.rejects(reconcileStoredDatasetSources({...input, metaIntentIdentity: {...input.metaIntentIdentity,
    reviews: [{...input.metaIntentIdentity.reviews[0], adId: "99"}]}}), /ROW_UNVERIFIED/);
  assert.equal(calls.length, 0);
  assert.equal(f.request(), undefined);

  const receipt = await reconcileStoredDatasetSources(input);
  assert.equal(receipt.jobCompleted, true);
  assert.equal(calls.length, 3);
  assert.deepEqual(calls, [{variantId: "gid://shopify/ProductVariant/101"},
    {variantId: "gid://shopify/ProductVariant/102"}, {productId: "gid://shopify/Product/901"}]);
  const stored = f.request().write.rows;
  const products = stored.filter(({table}) => table === "cpd_product_performance_facts").map(({row}) => row);
  assert.deepEqual(products.map(row => [row.native_product_id, row.product_context.shopify_intent_product?.product_id,
    row.product_context.shopify_intent_product?.sku]), [
    ["101, Lotus Bileklik", "900", null], ["102", "900", null], ["901", "901", "DEFAULT-SKU"], ["902", undefined, undefined],
  ]);

  const facts = stored.map(({table, row}) => ({...row, table_name: table,
    channel_id: row.channel_id ?? row.entity_id, channel_type: row.channel_type ?? row.entity_type,
    catalog_evidence: row.provenance.catalog_evidence}));
  const db = {query: async () => ({rows: [{intent: {status: "available", rows: products.map(row => ({
    business_date: row.business_date, source_timezone: row.source_timezone, campaign_id: row.root_entity_id,
    campaign_name: row.root_entity_name, channel_id: row.channel_id, product_id: row.native_product_id, counts: row.metric_extensions,
  }))}}]})};
  const intent = await readMetaProductIntent(db, [], facts);
  const channels = [{platform: "meta", businessDate: day, campaignId: "10", channelId: "30", channelType: "ad",
    sourceTimezone: "UTC", currency: "USD", catalogUsage: "catalog", products: products.map(row => ({productId: row.native_product_id}))}];
  const channel = projectMetaChannelIntent(channels, intent, facts).rows[0];
  const view = rows => rows.map(({productId, sku, productViews}) => [productId, sku, productViews]);
  assert.deepEqual(view(intent.rows), [["900", null, "7"], ["901", "DEFAULT-SKU", "2"], ["902", undefined, "1"]]);
  assert.deepEqual(view(channel.products), view(intent.rows));
  assert.equal(channel.productViews, "10");
  assert.equal(channel.purchase, "0");
});
test("Meta native ad settings reach the scheduled Dataset with verified non-catalog Sales", async () => {
  const adTime = "2026-10-30T12:00:00+0000";
  const native = {id: "30", account_id: "123", campaign_id: "10", adset_id: "20", updated_time: adTime,
    campaign: {id: "10", account_id: "123", updated_time: adTime}, adset: {id: "20", account_id: "123", campaign_id: "10", updated_time: adTime},
    creative: {id: "40", object_story_spec: {video_data: {video_id: "50"}}, degrees_of_freedom_spec: {creative_features_spec: {product_extensions: {enroll_status: "OPT_OUT"}}}}};
  const day = "2026-11-01";
  for (const mode of ["confirmed", "missing_opt_out", "changed_later", "catalog_reference", "product_delivery", "missing_purchase_value"]) {
    const configuration = structuredClone(native);
    if (mode === "missing_opt_out") delete configuration.creative.degrees_of_freedom_spec;
    if (mode === "changed_later") configuration.updated_time = "2026-11-01T12:00:00Z";
    if (mode === "catalog_reference") configuration.creative.creative_sourcing_spec = {associated_product_set_id: "55"};
    const productRows = mode === "product_delivery" ? [{product_id:"synthetic-product", impressions:"1"}] : [];
    const purchase = {actions: [{action_type: "offsite_conversion.fb_pixel_purchase", value: "1"}],
      ...mode === "missing_purchase_value" ? {} : {action_values: [{action_type: "offsite_conversion.fb_pixel_purchase", value: "12.5"}]}};
    const f = await fixture("meta", {metaAdConfiguration: configuration, metaPurchaseReplay: {day, currency: "USD",
      rows: {account_performance: [purchase], product_performance: productRows}}});
    const result = await reconcileStoredDatasetSources({...f, scheduled: true, admittedScope: {jobId: "synthetic-binding-job", fence: "1", from: day, to: day}});
    if (mode !== "confirmed") {
      assert.equal(result.status, "held", mode);
      assert.equal(f.request(), undefined, mode);
      continue;
    }
    const [{table, row}] = f.request().write.rows;
    assert.equal(result.consumerReceipt, true);
    assert.equal(table, "pd_facts");
    assert.equal(row.purchase_value, "12.5");
    assert.equal(row.provenance.catalog_evidence.basis, "meta_ad_configuration");
    assert.equal(row.provenance.catalog_evidence.usesProductCatalog, false);
    assert.ok(row.provenance.sources.some(ref => ref.page_id === row.provenance.catalog_evidence.sourcePageId));
  }
});

test("Google Search classifies only explicit false covering the campaign day's complete ad impressions", async () => {
  for (const [observations, confirmed] of [
    [[[false, "20"]], true],
    [[[false, "19"]], false],
    [[[undefined, "20"]], false],
    [[[true, "20"]], false],
    [[[false, "20"], [true, "1"]], false],
    [[], false],
  ]) {
    const f = await fixture("google_ads", {googleSearchCatalogUsage: observations, googlePageSize: 1});
    await reconcileStoredDatasetSources(f);
    const {row} = f.request().write.rows.find(({row}) => row.entity_id === "82");
    assert.equal(row.purchase_value, "30");
    const proof = row.provenance.catalog_evidence;
    assert.equal(proof?.basis, confirmed ? "google_ad_product_data" : undefined);
    assert.equal(proof?.usesProductCatalog, confirmed ? false : undefined);
    if (confirmed) assert.ok(row.provenance.sources.some(ref => ref.page_id === proof.sourcePageId));
  }
});

test("Search routes verified sold products independently of catalog evidence and preserves native Channel totals", async () => {
  const direct = [["MERCHANT_CENTER_FEED"]];
  for (const [label, feeds, state, sold, options] of [
    ["same-day attachment and product", direct, "catalog", true, {}],
    ["same-day attachment without product", direct, "catalog", false, {googleSearchCartSale: false}],
    ["no campaign feed and verified sale", undefined, "non_catalog", true, {googleSearchCatalogUsage: [[false, "20"]]}],
    ["no campaign feed and no sale", undefined, "non_catalog", false, {googleSearchCatalogUsage: [[false, "20"]], googleSearchCartSale: false}],
    ["missing feed list", [], "unknown", true, {}],
    ["only a page feed", [["PAGE_FEED"]], "unknown", true, {}],
    ["stale configuration", direct, "unknown", true, {stale: true}],
    ["contradictory snapshots", [["MERCHANT_CENTER_FEED"], []], "unknown", true, {}],
    ["conflicting negative source", direct, "unknown", true, {googleSearchCatalogUsage: [[false, "20"]]}],
    ["documented negative evidence contract", [], "non_catalog", true, {googleSearchCatalogUsage: [[false, "20"]]}],
  ]) {
    const {stale, ...sourceOptions} = options;
    const f = await fixture("google_ads", {nonempty: false, googleSearchFeeds: feeds, googleSearchCartSale: true, ...sourceOptions});
    if (!stale) for (const {receipt} of f.envelopes.values()) Object.assign(receipt.manifest.googleDatasetRead,
      {observedAt: "2026-11-01T22:00:00.000Z", completedAt: "2026-11-01T22:01:00.000Z"});
    await reconcileStoredDatasetSources(f);
    const rows = f.request().write.rows;
    const reportFacts = rows.map(({table, row}) => ({
      ...row, table_name: table, catalog_evidence: row.provenance.catalog_evidence,
      ...(table === "pd_facts" ? {channel_id: row.parent_entity_id, channel_type: row.parent_entity_type,
        sales_quantity: row.purchase, sales_value: row.purchase_value} : {}),
    }));
    const grouped = projectGoogleConversionFacts(reportFacts);
    const summary = summarizeConversions(grouped.product, grouped.channel);
    const expectedPurchase = sourceOptions.googleSearchCartSale === false ? "1" : "3";
    assert.deepEqual(summary.channel.map(row => [row.channelId,row.catalogUsage,row.purchase,row.sales,row.spend]),
      [["81",state,expectedPurchase,"30","2"]], label);
    assert.equal(summary.channel[0].quantityOrdered, sold ? "2" : null, label);
    assert.deepEqual(summary.product.map(row => [row.productId,row.quantityOrdered,row.sales]),
      sold ? [["search-sold","2","20"]] : [], label);
    assert.equal(summary.channel[0].catalogLabel, state === "unknown" ? "Katalog belirsiz" : undefined, label);
    const draft = projectShopifyConversionsDraft(summary);
    assert.deepEqual(draft.channel.map(({attributes}) => [attributes.channel,attributes.purchase_count,attributes.sales_amount,attributes.quantity_ordered_count]),
      [["81",Number(expectedPurchase),3000,sold ? 2 : undefined]], label);
    assert.equal(draft.product.length, sold ? 1 : 0, label);
  }
});

test("verified empty submits no fake zero rows; missing metric never consumes", async () => {
  const e = await fixture("google_ads", {nonempty: false});
  assert.equal((await reconcileStoredDatasetSources(e)).rowCount, 0); assert.deepEqual(e.request().write.rows, []);
  const p = await fixture("klaviyo", {missingMetric: true});
  const r = await reconcileStoredDatasetSources(p); assert.equal(r.status, "held"); assert.equal(r.checkpointAdvanced, false); assert.equal(p.request(), undefined);
});
test("missing clocks, cancellation, limits and tampered ciphertext stop before writes", async () => {
  for (const mode of ["clock", "abort", "bytes", "cipher"]) {
    const f = await fixture();
    if (mode === "clock") delete f.envelopes.values().next().value.receipt.manifest.googleDatasetRead.observedAt;
    if (mode === "cipher") f.envelopes.values().next().value.pages[0].authTag = "0".repeat(32);
    await assert.rejects(reconcileStoredDatasetSources({...f, ...mode === "abort" ? {signal: AbortSignal.abort()} : {}, ...mode === "bytes" ? {limits: {...f.limits, maxBytes: 1}} : {}}));
    assert.equal(f.request(), undefined);
  }
});
test("unknown writes stop without any following readback or retry", async () => {
  const f = await fixture(); let lost = false, after = 0; const hook = f.hooks.query;
  f.hooks.query = (sql, args) => {if (lost) after++; if (sql === DATASET_RECONCILE_SQL) {lost = true; throw Error("lost");}return hook(sql, args);};
  await assert.rejects(reconcileStoredDatasetSources(f), /WRITE_UNCONFIRMED/); assert.equal(after, 0);
});
test("scheduled handoff consumes only its own admitted source and verifies readback", async () => {
  const pmaxModes = new Map([["pmax_unique", "40"], ["pmax_missing", null], ["pmax_ambiguous", null]]);
  for (const mode of ["verified", "wrong_fence", "lost_write", "lost_finish", "wrong_role", "google_daily", ...pmaxModes.keys()]) {
    const pmax = pmaxModes.has(mode);
    const input = await fixture("google_ads", pmax ? {shopifyMapping: "split_sale", googlePmaxChannel: true, googlePmaxMerchantId: "99"}
      : mode === "google_daily" ? {googleProducts: 101} : {});
    const {owner} = input;
    const generation = randomUUID();
    const time = Date.parse("2026-11-02T00:02:00.000Z");
    const window = {from: "2026-11-01", to: "2026-11-01"};
    const {workspaceId, accountId, connectionId} = owner;
    const start = "2026-11-01T00:00:00Z", end = "2026-11-02T00:00:00Z";
    const snapshotForGroup = (assetGroupId, itemId) => ({
      account_id: accountId, campaign_id: "10", asset_group_id: assetGroupId, merchant_id: "99",
      feed_label: "US", language: "en", timezone: "UTC", valid_from: start, valid_to: end,
      tree_hash: "synthetic-reviewed-tree-" + assetGroupId,
      rows: [{customer: {id: accountId}, campaign: {id: "10"}, assetGroup: {id: assetGroupId},
        assetGroupListingGroupFilter: {type: "UNIT_INCLUDED", listingSource: "SHOPPING",
          path: {dimensions: [{productItemId: {value: itemId}}]}}}],
    });
    const reviewedPmaxMembership = pmax && mode !== "pmax_missing" ? {owner, listingEvidence: {
      scope: {workspace_id: workspaceId, install_generation: Number(owner.generation),
        connection_id: connectionId, reporting_account_id: accountId},
      complete: true, timezone: "UTC", businessWindow: {business_date: window.from, timezone: "UTC", start, end},
      snapshots: [snapshotForGroup("40", "shopify_US_123_456"), snapshotForGroup("41",
        mode === "pmax_ambiguous" ? "shopify_US_123_456" : "shopify_US_124_457")],
    }} : undefined;
    const source = {...input.source, connectionVersion: Number(owner.connectionVersion), queuedAt: time, scheduledHour: time - time % 3600000 - 3600000};
    const cost = {requests: 2, dbWrites: 5, connections: 1, rows: 1000, bytes: 1000000};
    const snapshot = {configured: true, queueRevision: 2, candidates: [source],
      state: {revision: 3, nextFence: 1, nextTurn: 1, claims: [], lastServed: []},
      bounds: {maxCandidates: 5, maxClaims: 5, maxAdmissions: 5, maxWorkspaces: 5},
      budget: {global: cost, interactiveReserve: {requests: 0, dbWrites: 0, connections: 0, rows: 0, bytes: 0},
        providers: [{provider: owner.provider, limit: cost}], workspaces: [{workspaceId: owner.workspaceId, limit: cost}],
        accounts: [{provider: owner.provider, accountId: owner.accountId, limit: cost}]}};
    const store = {checkScheduledQueue: async () => ({status: "checked", generation, sequence: 1, queueRevision: 2, checkedAtMs: time}),
      reviewInterruptedWork: async () => ({status: "reviewed", stopped: 0, uncertain: 0}), readPreflightSnapshot: async () => snapshot,
      commitPreflight: async () => true, loadBoundAuthority: async () => ({...source, installationVerified: true, connected: true, setupComplete: true, allowedWindow: true}),
      advanceStage: async () => true, isClaimCurrent: async () => true, readAdmissionSnapshot: async () => snapshot,
      recordStop: async () => ({recorded: true})};
    const hook = input.hooks.query;
    let dailyReceipt;
    const dailyPackages=[];
    input.hooks.query = (sql, args) => {
      if(mode==="google_daily"){
        if(sql===GOOGLE_DAILY_STAGE_SQL){const write=JSON.parse(args[1]),context=JSON.parse(args[2]);
          const part={ordinal:args[4],rowCount:write.rows.length,digest:sourcePayloadHash({write,context})};dailyPackages.push(part);
          return {rows:[{result:{status:"staged",operationId:write.operationId,packageCount:args[5],...part}}]};}
        if(sql===GOOGLE_DAILY_PUBLISH_SQL){const c=JSON.parse(args[1]);dailyReceipt={version:"google-daily-receipt-v1",status:"consumed",comparison:"matched",
          operationId:args[3],rowCount:dailyPackages.reduce((n,p)=>n+p.rowCount,0),packages:dailyPackages,batchIds:c.batchIds,
          consumerReceipt:true,checkpointAdvanced:true,revision:1,businessDate:c.businessDate,timeZone:c.timeZone,
          jobId:c.sourceContext.job_id,fence:c.sourceContext.fence,digest:"a".repeat(64)};return {rows:[{result:dailyReceipt}]};}
        if(sql===GOOGLE_DAILY_INSPECT_SQL)return {rows:[{result:structuredClone(dailyReceipt)}]};
        if(sql===GOOGLE_DAILY_FINISH_SQL)return {rows:[{result:args[3]===dailyReceipt.operationId&&args[4]===dailyReceipt.digest}]};
      }
      if (mode === "lost_write" && sql === SCHEDULED_DATASET_RECONCILE_SQL) throw Error("lost commit acknowledgement");
      if (mode === "lost_finish" && sql === SCHEDULED_DATASET_FINISH_SQL) throw Error("lost completion acknowledgement");
      return hook(sql, args);
    };
    const work = {buildWorkPlan: async () => ({partitionId: "synthetic-one-day", workClass: "hourly_hot_window", window, cost,
      limits: {deadlineAt: time + 60000, requestTimeoutMs: 1000, finishReserveMs: 100, maxRows: cost.rows, maxBytes: cost.bytes}}),
      now: () => time, entitlementVerifier: {verify: async () => ({status: "verified", receipt: {}}), isCurrent: async () => true},
      readPage: async () => ({kind: "complete", payload: {}}), validatePage: () => ({complete: true, rows: []}),
      loadDatasetInputs: async ({claim}) => {
        for (const envelope of input.envelopes.values()) {
          Object.assign(envelope.receipt.manifest.googleDatasetRead, {jobId: claim.id, fence: String(claim.fence + (mode === "wrong_fence" ? 1 : 0))});
        }
        return {...input, reviewedPmaxMembership, ...(mode === "google_daily" ? {googleDailyPackages: true} : {})};
      }};
    let opens = 0, closes = 0;
    const environment = {ADSTABLE_REFRESH_DATASET_DATABASE_URL: "postgresql://adstable_refresh_dataset_runner.podpwkrpmjiksskxhwsu:" + "x".repeat(32) + "@aws-1-eu-central-1.pooler.supabase.com:6543/postgres?sslmode=require",
      ADSTABLE_REFRESH_DATASET_DB_TIMEOUT_MS: "1000"};
    const result = await runScheduledRefreshWithDataset({store, generation, work, environment, poolFactory: config => {
      opens++;
      assert.equal(config.ssl.rejectUnauthorized,true);
      return {on() {}, async end() {closes++;}, async connect() {return {release() {}, async query(sql, args) {
        if (sql.includes("as profile_ready")) return {rows: [{role: mode === "wrong_role" ? "adstable_owner" : "adstable_refresh_dataset_runner", profile_ready: true}]};
        if (["begin","commit","rollback"].includes(sql) || sql.startsWith("select pg_catalog.set_config")) return {rows: []};
        return input.database.query(sql, args);
      }};}};
    }});
    assert.deepEqual([opens,closes],[1,1]);
    assert.equal(result.status, "queue_checked");
    if(mode==="google_daily"){
      assert.equal(result.work.status,"completed");assert.equal(result.work.reservationRetained,false);
      assert.equal(input.queries.filter(sql=>sql===SCHEDULED_DATASET_RECONCILE_SQL).length,0);
      assert.deepEqual(dailyPackages.map(p=>p.rowCount),[200,3]);
      assert.equal(input.queries.filter(q=>q===GOOGLE_DAILY_STAGE_SQL).length,2);
      for(const sql of [GOOGLE_DAILY_PUBLISH_SQL,GOOGLE_DAILY_INSPECT_SQL,GOOGLE_DAILY_FINISH_SQL])
        assert.equal(input.queries.filter(q=>q===sql).length,1);
      continue;
    }
    const completed = mode === "verified" || pmax;
    assert.equal(result.work.status, completed ? "completed" : "needs_attention", mode);
    if (pmax) {
      const {write, context} = input.request();
      const sales = write.rows.filter(({table}) => table === "cpd_product_sales_facts").map(({row}) => row);
      const channelId = pmaxModes.get(mode);
      assert.equal(context.businessDate, window.from);
      assert.deepEqual(sales.map(row => [row.native_sold_product_id, row.channel_id, row.channel_resolution,
        row.sales_quantity, row.sales_value]), [[
        "shopify_US_124_457", channelId, channelId ? "verified" : "unresolved", "2", "12.5",
      ]], mode);
    }
    assert.equal(input.queries.filter(sql => sql === DATASET_RECONCILE_SQL).length, 0);
    assert.equal(input.queries.filter(sql => sql === SCHEDULED_DATASET_RECONCILE_SQL).length, ["wrong_fence","wrong_role"].includes(mode) ? 0 : 1);
    const reachesFinish = completed || mode === "lost_finish";
    assert.equal(input.queries.filter(sql => sql === DATASET_RECONCILE_READ_SQL).length, reachesFinish ? 1 : 0);
    assert.equal(input.queries.filter(sql => sql === SCHEDULED_DATASET_FINISH_SQL).length, reachesFinish ? 1 : 0);
    if (completed) assert.equal(result.work.reservationRetained, false);
    if (mode === "lost_finish") assert.equal(result.work.reservationMayExist, true);
  }
});
test("dated Google product group rows reach the scheduled Dataset write without supplied membership", async () => {
  const item = "shopify_US_123_456";
  const exact = {group: "40", item};
  const cases = [
    ["one matching group", [exact], "40"],
    ["missing data", [], null],
    ["two groups", [exact, {group: "41", item}], null],
    ["broad filter", [exact, {group: "41"}], null],
    ["mismatched value", [{...exact, value: "3000000"}], null],
    ["mismatched units", [{...exact, units: "3"}], null],
    ["cross-sold product", [exact], null, "split_sale"],
  ];
  for (const [label, rows, groupId, shopifyMapping = true] of cases) {
    const f = await fixture("google_ads", {shopifyMapping, googlePmaxChannel: true, googlePmaxDatedGroups: rows});
    const {window, jobId, fence} = [...f.envelopes.values()][0].receipt.manifest.googleDatasetRead;
    const result = await reconcileStoredDatasetSources({...f, scheduled: true,
      admittedScope: {jobId, fence, ...window}});
    const {write, context} = f.request();
    assert.equal(result.jobCompleted, true, label);
    assert.equal(context.businessDate, "2026-11-01", label);
    const saleRows = write.rows.filter(({table}) => table === "cpd_product_sales_facts").map(({row}) => row);
    assert.deepEqual(saleRows.map(row => [row.native_sold_product_id, row.channel_id, row.channel_resolution,
      row.sales_quantity, row.sales_value]),
    [[shopifyMapping === true ? item : "shopify_US_124_457", groupId, groupId ? "verified" : "unresolved", "2", "12.5"]], label);
    if (groupId) {
      const bundle = await readStoredDatasetSources(f);
      const ref = bundle.datasets.find(dataset => dataset.dataset === "product_performance").pages
        .find(page => page.family === "pmax_product_group_aggregate_daily").ref;
      assert.deepEqual(saleRows[0].provenance.sources.find(source => source.page_id === ref.page_id), ref);
    }
  }
});

test("PMax dated listing group proves only Spend for the scheduled Dataset row", async () => {
  const item = "shopify_US_123_456";
  const exact = {group: "40", item, costMicros: "1234567"};
  for (const [label, rows, expectedGroup] of [
    ["exact positive micros", [exact], "40"],
    ["zero is not evidence", [{...exact, costMicros: "0"}], null],
    ["different amount", [{...exact, costMicros: "1234568"}], null],
    ["two groups", [exact, {...exact, group: "41"}], null],
    ["broader positive row", [exact, {group: "41", costMicros: "10"}], null],
    ["absent amount", [{group: "40", item}], null],
  ]) {
    const f = await fixture("google_ads", {shopifyMapping: true, googleProductIntent: true,
      googlePmaxChannel: true, googlePmaxDatedGroups: rows});
    const {window, jobId, fence} = [...f.envelopes.values()][0].receipt.manifest.googleDatasetRead;
    const result = await reconcileStoredDatasetSources({...f, scheduled: true, admittedScope: {jobId, fence, ...window}});
    assert.equal(result.jobCompleted, true, label);
    const projected = f.request().write.rows;
    const {row: performance} = projected.find(({table}) => table === "cpd_product_performance_facts");
    const proof = performance.provenance.pmax_spend_asset_group;
    assert.equal(proof?.channelId ?? null, expectedGroup, label);
    assert.equal(performance.channel_id, null, label);
    if (proof) {
      const bundle = await readStoredDatasetSources(f);
      const ref = bundle.datasets.find(dataset => dataset.dataset === "product_performance").pages
        .find(page => page.family === "pmax_product_group_aggregate_daily").ref;
      assert.deepEqual(performance.provenance.sources.find(source => source.page_id === proof.sourcePageId), ref, label);
    }
    const report = projectGoogleConversionFacts(projected.filter(({table}) => table.startsWith("cpd_")).map(({table, row}) => ({
      ...row, table_name: table, intent_counts: row.metric_extensions,
      pmax_spend_asset_group_id: row.provenance.pmax_spend_asset_group?.channelId,
    })));
    assert.deepEqual(report.product.filter(row => row.spend !== null).map(row => [row.channelId, row.spend]),
      [[expectedGroup, "1.234567"]], label);
    assert.deepEqual(report.channel.filter(row => row.spend !== null).map(row => [row.channelId, row.spend]),
      [[expectedGroup, "1.234567"]], label);
    assert.deepEqual(report.product.filter(row => row.purchase !== null).map(row => [row.channelId, row.purchase]),
      [[null, "0"]], label);
  }
});

test("PMax listing-group Purchase and Spend retain independent evidence and exact counts", async () => {
  const item = "shopify_US_123_456";
  const exact = {group: "41", item};
  for (const [label, rows, goal, multipart] of [
    ["exact fractional count", [exact], "41"],
    ["mismatch", [{...exact, conversions: "1.6"}], null],
    ["two groups", [exact, {...exact, group: "42"}], null],
    ["broader positive row", [exact, {group: "42"}], null],
    ["no row", [], null],
    ["complete multipart", [exact], "41", true],
  ]) {
    const f = await fixture("google_ads", {shopifyMapping: true, googleProductPurchase: "1.5",
      googlePmaxChannel: true, googlePmaxDatedGroups: [{group: "40", item, costMicros: "1234567"}], googlePmaxPurchaseGroups: rows,
      ...(multipart ? {googleStorageMaxBytes: 12000} : {})});
    if (multipart) assert.ok([...f.envelopes.values()].some(entry => entry.receipt.manifest.googleDatasetRead.packageCount > 1));
    let rowsForReport;
    if (multipart) {
      rowsForReport = projectStoredGoogleDataset(await readStoredDatasetSources(f)).rows;
    } else {
      const {window, jobId, fence} = [...f.envelopes.values()][0].receipt.manifest.googleDatasetRead;
      const result = await reconcileStoredDatasetSources({...f, scheduled: true, admittedScope: {jobId, fence, ...window}});
      assert.equal(result.jobCompleted, true, label);
      rowsForReport = f.request().write.rows;
    }
    const facts = rowsForReport.filter(({table}) => table.startsWith("cpd_")).map(({table,row}) => ({
      ...row, table_name: table, intent_counts: row.metric_extensions,
      pmax_spend_asset_group_id: row.provenance.pmax_spend_asset_group?.channelId,
      pmax_purchase_asset_group_id: row.provenance.pmax_purchase_asset_group?.channelId,
      pmax_purchase_report: row.campaign_type === "PERFORMANCE_MAX",
    }));
    const report = projectGoogleConversionFacts(facts);
    for (const grain of ["product","channel"]) {
      assert.deepEqual(report[grain].filter(row => row.purchase !== null).map(row => [row.channelId,row.purchase]), [[goal,"1.5"]], label);
      assert.deepEqual(report[grain].filter(row => row.spend !== null).map(row => [row.channelId,row.spend]), multipart ? [] : [["40","1.234567"]], label);
      assert.deepEqual(report[grain].filter(row => row.quantityOrdered !== null).map(row => [row.channelId,row.quantityOrdered]), multipart ? [] : [["40","2"]], label);
    }
  }
});

test("PMax verified Click completes the normal Product and Channel rollup", async () => {
  const item = "shopify_US_123_456";
  const f = await fixture("google_ads", {shopifyMapping: true, googleProductPurchase: "1",
    googlePmaxDatedGroups: [{group: "40", item, costMicros: "1234567", clicks: "2"}],
    googlePmaxPurchaseGroups: [{group: "40", item, conversions: "1"}]});
  const rows = projectStoredGoogleDataset(await readStoredDatasetSources(f)).rows;
  const facts = rows.map(({table,row}) => ({
    ...row, table_name: table, intent_counts: row.metric_extensions,
    pmax_spend_asset_group_id: row.provenance.pmax_spend_asset_group?.channelId,
    pmax_click_asset_group_id: row.provenance.pmax_click_asset_group?.channelId,
    pmax_purchase_asset_group_id: row.provenance.pmax_purchase_asset_group?.channelId,
    pmax_purchase_report: row.campaign_type === "PERFORMANCE_MAX",
  }));
  const {product, channel} = projectGoogleConversionFacts(facts);
  assert.equal(product.length, 1);
  assert.equal(channel.length, 1);
  for (const [row] of [product, channel]) {
    assert.equal(row.channelId, "40");
    assert.equal(row.click, "2");
    assert.equal(row.spend, "1.234567");
    assert.equal(row.quantityOrdered, "2");
    assert.equal(row.purchase, "1");
    assert.equal(row.sales, "12.5");
    assert.ok(row.cpc !== null && row.roas !== null);
  }
});

test("physical mismatch result is held and cannot claim consumption or checkpoint", async () => {
  const f = await fixture(), hook = f.hooks.query;
  f.hooks.query = (sql, args) => {const r = hook(sql, args);if (sql === DATASET_RECONCILE_SQL) Object.assign(r.rows[0].result, {status: "mismatch", comparison: "mismatch", consumerReceipt: false, checkpointAdvanced: false});return r;};
  const r = await reconcileStoredDatasetSources(f);assert.equal(r.status, "mismatch");assert.equal(r.checkpointAdvanced, false);
  assert.equal(f.queries.filter(q => q === DATASET_RECONCILE_READ_SQL).length, 0);
});
test("plan v1 remains storage-only; v2 explicitly requires expected revision", async () => {
  const f = await fixture();const p = {version: 2, operationId: randomUUID(), expiresAt: new Date(Date.now() + 60000).toISOString(), owner: f.owner, batches: f.batches,
    limits: {maxPages: 100, maxRows: 1000, maxBytes: 1000000, maxElapsedMs: 60000}, useFx: false, expectedRevision: 0};
  const env = {ADSTABLE_DATASET_WRITE_ENABLED: "true", ADSTABLE_DATASET_WRITE_PLAN: JSON.stringify(p)};
  assert.equal(readDatasetWritePlan(env).version, 2);
  for (const expectedRevision of [undefined, -1, 1.2, 1000000000]) assert.throws(() => readDatasetWritePlan({...env, ADSTABLE_DATASET_WRITE_PLAN: JSON.stringify({...p, expectedRevision})}));
  delete p.expectedRevision;p.version = 1;assert.equal(readDatasetWritePlan({...env, ADSTABLE_DATASET_WRITE_PLAN: JSON.stringify(p)}).version, 1);
});
