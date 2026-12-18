import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {datasetSourceBindingFixture} from "./fixtures/dataset-source-binding-fixture.js";
import {bindStoredDatasetSources} from "../app/lib/database/dataset-source-binding.server.js";
import {readStoredDatasetSources} from "../app/lib/database/dataset-source-reader.server.js";
import {sourceDecimal, addSourceDecimals} from "../app/lib/database/dataset-source-values.server.js";
import {projectStoredGoogleDataset} from "../app/lib/providers/stored-dataset-projection.server.js";
import {projectStoredKlaviyoDataset} from "../app/lib/providers/stored-klaviyo-dataset.server.js";
import {datasetNativeKey, prepareDatasetWrite} from "../app/lib/database/dataset-storage.server.js";
import {projectStoredMetaDataset} from "../app/lib/providers/stored-meta-dataset.server.js";
import {isReviewedNonOrderRawPage} from "../app/lib/database/customer-source-non-order.server.js";
import {prepareKlaviyoRawDatasetPackages} from "../app/lib/database/klaviyo-dataset-source-store.server.js";
import {sourcePayloadHash} from "../app/lib/database/source-evidence-store.server.js";
import {sourceStoreFixture} from "./fixtures/source-store-fixture.js";
import {randomUUID} from "node:crypto";
import {reconcileStoredDatasetSources} from "../app/lib/database/dataset-reconciliation.server.js";
import {KLAVIYO_DAILY_STAGE_SQL,KLAVIYO_DAILY_PUBLISH_SQL,KLAVIYO_DAILY_INSPECT_SQL,KLAVIYO_DAILY_FINISH_SQL} from "../app/lib/database/dataset-rpc.server.js";

test("lossless native decimal tokens normalize exponent/scale and micros without a floating point conversion", () => {
  assert.equal(sourceDecimal({jsonNumber: "9007199254740993.123456789"}), "9007199254740993.123456789");
  assert.equal(sourceDecimal("1.2500e1"), "12.5");
  assert.equal(sourceDecimal("1234567", {micros: true}), "1.234567");
  assert.equal(addSourceDecimals("9007199254740993.000000001", "0.000000009"), "9007199254740993.00000001");
  assert.equal(sourceDecimal("-0.000"), "0");
  for (const v of [0.1, "-1", "NaN", "Infinity", "1e9999", {jsonNumber: "1", forged: true}]) assert.throws(() => sourceDecimal(v));
});

test("Google encrypted envelopes become PD/performance/sale rows, with exact amounts and no overlapping cart-family duplicate", async () => {
  const f = await datasetSourceBindingFixture("google_ads"), result = await bindStoredDatasetSources(f);
  assert.equal(result.status, "stored"); assert.equal(result.rowsStored, 3); assert.equal(result.consumerReceipt, false); assert.equal(result.publishable, false);
  const rows = f.writes[0].rows, pd = rows.find(r => r.table === "pd_facts").row, sales = rows.find(r => r.table === "cpd_product_sales_facts").row;
  assert.equal(pd.impression, "9007199254740993"); assert.equal(pd.spend_value, "1.234567"); assert.equal(pd.purchase, "2.5"); assert.equal(pd.purchase_value, "12.250000000000000001");
  assert.equal(pd.checkout, null); assert.equal(pd.observation_state.checkout, "missing"); assert.equal(pd.target_currency, null); assert.equal(pd.fx_state, "missing");
  assert.equal(sales.sales_quantity, "2"); assert.equal(sales.sales_value, "12.5"); assert.equal(sales.sales_role, "Advertised");
  assert.ok(result.auxiliary.includes("cart_data_product_sales_daily"));
  assert.equal(pd.provenance.source_context.snapshot.currency, "USD");
  assert.ok(f.queries.every(q => !/handoff_state\s*=|complete.*refresh|token|grant/i.test(q)));
});

test("Meta preserves exact PD and product performance, while holding the unproved conversion-field sales interpretation", async () => {
  const f = await datasetSourceBindingFixture("meta"), r = await bindStoredDatasetSources(f);
  assert.equal(r.status, "partially_stored"); assert.equal(r.rowsStored, 2); assert.ok(r.holds.some(h => h.reason === "meta_sales_semantics_unproven"));
  assert.equal(f.writes[0].rows.find(x => x.table === "pd_facts").row.ad_click, "4");
  assert.equal(f.writes[0].rows.find(x => x.table === "pd_facts").row.spend_value, "1.234567890123456789");
  assert.equal(f.writes[0].rows.some(x => x.table === "cpd_product_sales_facts"), false);
});

test("Meta and Google store day-bound catalogue proof alongside the existing native key", async () => {
  for (const [provider, options, project, basis, sourceFamily] of [
    ["meta", {}, projectStoredMetaDataset, "meta_product_delivery", "ad_product_breakdown_daily_insights"],
    ["google_ads", {googlePmaxChannel: true, googlePmaxMerchantId: "99"}, projectStoredGoogleDataset,
      "google_campaign_feed", "pmax_asset_group_channel_daily"],
  ]) {
    const fixture = await datasetSourceBindingFixture(provider, options);
    const bundle = await readStoredDatasetSources(fixture);
    const result = project(bundle);
    const fact = result.rows.find(item => item.table === "pd_facts" && item.row.provenance.catalog_evidence);
    assert.ok(fact);
    const {row, table} = fact;
    const source = bundle.datasets.flatMap(dataset => dataset.pages).find(page => page.family === sourceFamily);
    const proof = {basis, businessDate: bundle.scope.window.from, usesProductCatalog: true, sourcePageId: source.ref.page_id};
    assert.deepEqual(row.provenance.catalog_evidence, proof);
    assert.ok(row.provenance.sources.some(ref => ref.page_id === proof.sourcePageId));
    const input = {owner: bundle.owner, rows: [fact], policy: fixture.policy, now: new Date().toISOString()};
    const stored = prepareDatasetWrite(input).body.rows[0].row;
    assert.deepEqual(stored.provenance.catalog_evidence, proof);
    const legacy = structuredClone(row);
    delete legacy.provenance.catalog_evidence;
    assert.equal(stored.native_key_hash, datasetNativeKey({owner: bundle.owner, table, row: legacy}).hash);
    function expectInvalid(catalog_evidence) {
      const forged = {...row, provenance: {...row.provenance, catalog_evidence}};
      assert.throws(() => prepareDatasetWrite({...input, rows: [{table, row: forged}]}), /CATALOG_EVIDENCE_INVALID/);
    }
    expectInvalid({...proof, usesProductCatalog: false});
    expectInvalid({...proof, businessDate: "2026-10-30"});
    expectInvalid({...proof, sourcePageId: "999999"});
  }
});

test("Meta original and revised encrypted product pages stay readable without projecting sales", async () => {
  for (const productQueryVersion of [undefined, "2.0.0"]) {
    const f = await datasetSourceBindingFixture("meta", {metaProductQueryVersion: productQueryVersion});
    const bundle = await readStoredDatasetSources(f);
    const projection = projectStoredMetaDataset(bundle);
    assert.ok(projection.rows.some(row => row.table === "cpd_product_performance_facts"));
    assert.ok(projection.rows.every(row => row.table !== "cpd_product_sales_facts"));
    const {payload, family} = bundle.datasets.find(dataset => dataset.dataset === "product_performance").pages[1];
    assert.equal(payload.request.productQueryVersion, productQueryVersion);
    assert.equal(payload.records[0].fields.some(field => field.field === "actions"), productQueryVersion !== undefined);
    const metadata = {family, origin: "meta", schemaVersion: "meta-raw-datasets-v1", sanitizerVersion: "meta-query-fields-v1",
      captureLayer: "native_response_projection", numericFidelity: "lossless_token"};
    assert.equal(isReviewedNonOrderRawPage(metadata, payload), true);

    for (const version of ["3.0.0", productQueryVersion === undefined ? "2.0.0" : undefined]) {
      const mismatched = structuredClone(bundle);
      const mismatchedPayload = mismatched.datasets.find(dataset => dataset.dataset === "product_performance").pages[1].payload;
      mismatchedPayload.request.productQueryVersion = version;
      assert.equal(isReviewedNonOrderRawPage(metadata, mismatchedPayload), false);
    }
  }
});

test("Klaviyo composes only matching native message/variation/medium fragments and keeps Ordered Product separate", async () => {
  const f = await datasetSourceBindingFixture("klaviyo"), r = await bindStoredDatasetSources(f);
  assert.equal(r.status, "stored"); assert.equal(r.rowsStored, 2);
  const pd = f.writes[0].rows.find(x => x.table === "pd_facts").row, sale = f.writes[0].rows.find(x => x.table === "cpd_product_sales_facts").row;
  assert.equal(pd.impression, "9007199254740993"); assert.equal(pd.purchase_value, "12.500000000000000001");
  assert.equal(pd.spend_value, null); assert.equal(pd.metric_support.spend_value, "unsupported");
  assert.equal(sale.provider_event_id, "event-1"); assert.equal(sale.sales_quantity, "2.5"); assert.equal(sale.sales_role, "Assisted"); assert.equal(sale.channel_id, "message-1");
  assert.equal(f.writes[0].rows.some(x => x.table === "cpd_product_performance_facts"), false);
});

test("Klaviyo daily purchase reports preserve message metrics and Ordered Product sales", async () => {
  const f = await datasetSourceBindingFixture("klaviyo", {klaviyoDailyPurchaseOnly: true, missingMetric: true});
  const result = await bindStoredDatasetSources(f);
  assert.equal(result.status, "stored");
  assert.equal(result.rowsStored, 2);
  const performance = f.writes[0].rows.find(row => row.table === "pd_facts").row;
  const sale = f.writes[0].rows.find(row => row.table === "cpd_product_sales_facts").row;
  assert.equal(performance.root_entity_id, "campaign-1");
  assert.equal(performance.entity_id, "message-1");
  assert.equal(performance.impression, "9007199254740993");
  assert.equal(performance.ad_click, "4");
  assert.equal(performance.purchase, "2.5");
  assert.equal(performance.purchase_value, "12.500000000000000001");
  for (const field of ["add_to_cart", "add_to_cart_value", "checkout", "checkout_value"]) assert.equal(performance[field], null);
  assert.equal(sale.native_sold_product_id, "product-1");
  assert.equal(sale.sales_quantity, "2.5");
  assert.equal(sale.sales_value, "12.500000000000000001");
  assert.equal(sale.channel_id, "message-1");
});

test("Klaviyo preserves paid mobile message costs from both daily report families in USD", async () => {
  const media = [["email", "0"], ["sms", "8.75"], ["whatsapp", "3.25"], ["push-notification", "0"]];
  const reports = Object.fromEntries(["campaign", "flow"].map(kind => [kind, {"Placed Order": media.map(([medium, spend], index) => ({
    groupings: {
      [kind + "_id"]: kind + "-1",
      [kind + "_name"]: kind === "campaign" ? "Campaign" : "Flow",
      [kind + "_message_id"]: index === 0 ? (kind === "campaign" ? "message-1" : "flow-message-1") : kind + "-" + medium,
      [kind + "_message_name"]: medium,
      send_channel: medium,
    },
    statistics: {delivered: "100", clicks: "8", conversions: index === 0 ? "1" : "0",
      conversion_value: index === 0 ? "12.50" : "0", text_message_spend: spend},
  }))}]));
  const fixture = await datasetSourceBindingFixture("klaviyo", {
    klaviyoDailyPurchaseOnly: true, klaviyoReportRows: reports,
    klaviyoEvents: [
      {id: "event-1", orderId: "order-1", kind: "campaign", productId: "product-1", quantity: "1"},
      {id: "event-2", orderId: "order-2", kind: "flow", productId: "product-2", quantity: "1"},
    ],
  });
  const result = await bindStoredDatasetSources(fixture);
  assert.equal(result.status, "stored");
  const performance = fixture.writes[0].rows.filter(row => row.table === "pd_facts").map(row => row.row);
  assert.equal(performance.length, 8);
  for (const kind of ["campaign", "flow"]) {
    const rows = performance.filter(row => row.root_entity_type === kind);
    for (const [medium, spend] of media) {
      const row = rows.find(row => row.reporting_scope.native_breakdowns.provider_medium === medium);
      assert.equal(row.source_currency, "USD");
      const paid = medium === "sms" || medium === "whatsapp";
      assert.equal(row.spend_value, paid ? spend : null);
      assert.equal(row.metric_support.spend_value, paid ? "supported" : "unsupported");
    }
  }
});

test("Klaviyo keeps unrelated native metrics as evidence without using them as Shopify sales", async () => {
  const f = await datasetSourceBindingFixture("klaviyo", {mixedMetrics: true}), r = await bindStoredDatasetSources(f);
  assert.equal(r.status, "stored"); assert.equal(r.rowsStored, 2);
  const sale = f.writes[0].rows.find(x => x.table === "cpd_product_sales_facts").row;
  assert.equal(sale.product_context.metric_id, "product");
});

test("Klaviyo reads only complete ordered package groups and blocks legacy report writes", async () => {
  const f=await datasetSourceBindingFixture("klaviyo");
  const input=f.batches.at(-1),original=f.envelopes.get(input.attemptId);
  const clocks={observedAt:"2026-11-02T00:00:00.000Z",completedAt:"2026-11-02T00:01:00.000Z"};
  for(const envelope of f.envelopes.values()) Object.assign(envelope.receipt.manifest.klaviyoDatasetRead,clocks);
  const read={...original.receipt.manifest.klaviyoDatasetRead,packageCount:2};
  const seed=sourceStoreFixture().input;
  const writes=prepareKlaviyoRawDatasetPackages({owner:f.owner,attemptId:input.attemptId,complete:false,
    pages:f.native.find(d=>d.dataset==="product_performance").pages,cipher:f.cipher,
    policy:seed.policy,now:seed.now,limits:{maxRows:7,maxBytes:1048576},maxPackages:2});
  assert.equal(writes.length,2);
  const parts=writes.map((write,ordinal)=>{
    const digest=sourcePayloadHash(write.body);
    return {receipt:{status:"committed",sourceState:"partial",batchId:String(300+ordinal),commitId:randomUUID(),digest,
      manifest:{counts:{pages:write.body.pages.length},klaviyoDatasetRead:read,klaviyoDatasetInputDigest:digest,
        klaviyoPackageCoverage:{pages:ordinal,events:ordinal}}},
      pages:write.body.pages.map((page,i)=>({...page,id:String(400+ordinal*10+i),available:true,expired:false,retentionPruned:false}))};
  });
  const stageParts=[];
  let published, loseCommit=false, inspected=0, finished=0;
  f.hooks.query=(sql,args)=>{
    if(sql===KLAVIYO_DAILY_STAGE_SQL) {
      const write=JSON.parse(args[1]),context=JSON.parse(args[2]),ordinal=args[4],packageCount=args[5];
      const result={status:"staged",operationId:write.operationId,ordinal,rowCount:write.rows.length,packageCount,
        digest:sourcePayloadHash({write,context})};
      stageParts[ordinal]={ordinal,rowCount:result.rowCount,digest:result.digest};
      return {rows:[{result}]};
    }
    if(sql===KLAVIYO_DAILY_PUBLISH_SQL) {
      const context=JSON.parse(args[1]);
      published={version:"klaviyo-daily-receipt-v1",operationId:args[3],status:"consumed",consumerReceipt:true,
        checkpointAdvanced:true,comparison:"matched",rowCount:2,revision:1,digest:"f".repeat(64),packages:stageParts,
        jobId:read.jobId,fence:read.fence,businessDate:context.businessDate,timeZone:context.timeZone,batchIds:context.batchIds};
      return {rows:[{result:structuredClone(published)}]};
    }
    if(sql===KLAVIYO_DAILY_INSPECT_SQL) {inspected++;return {rows:[{result:structuredClone(published)}]};}
    if(sql===KLAVIYO_DAILY_FINISH_SQL) {finished++;return {rows:[{result:args[4]===published.digest}]};}
    if(args[1]!==input.attemptId)return;
    const part=parts[args[2]];
    if(sql.includes("read_source_receipt"))return {rows:[{result:structuredClone(part.receipt)}]};
    if(sql.includes("read_source_pages"))return {rows:[{result:part.pages.filter(p=>BigInt(p.id)>BigInt(args[3])).slice(0,args[4])}]};
  };
  const batches=[...f.batches,{...input,ordinal:1}];
  const bundle=await readStoredDatasetSources({...f,batches});
  assert.equal(bundle.datasets.at(-1).receipt.sourceState,"partial");
  assert.deepEqual(bundle.datasets.at(-1).packageReceipts,parts.map(part=>part.receipt));
  const sale=projectStoredKlaviyoDataset(bundle).rows.find(x=>x.table==="cpd_product_sales_facts");
  assert.equal(sale.row.provider_event_id,"event-1");
  assert.ok(sale.row.provenance.sources.some(ref=>ref.batch_id===parts[1].receipt.batchId));
  assert.equal((await bindStoredDatasetSources({...f,batches})).status,"held");
  assert.deepEqual(f.writes,[]);
  const database={query:f.database.query,async transaction(run){
    const result=await run(f.database);if(loseCommit)throw Error("lost commit");return result;
  }};
  const scheduled={...f,batches,database,scheduled:true,expectedRevision:0,
    admittedScope:{jobId:read.jobId,fence:read.fence,from:read.window.from,to:read.window.to}};
  const completed=await reconcileStoredDatasetSources(scheduled);
  assert.equal(completed.jobCompleted,true);
  assert.deepEqual(completed.batchIds.slice(-2),parts.map(part=>part.receipt.batchId));
  assert.equal(inspected,1);assert.equal(finished,1);
  loseCommit=true;
  await assert.rejects(reconcileStoredDatasetSources(scheduled),/WRITE_UNCONFIRMED/);
  assert.equal(inspected,1);assert.equal(finished,1);
  await assert.rejects(readStoredDatasetSources(f),/PACKAGE_INCOMPLETE/);
  await assert.rejects(readStoredDatasetSources({...f,batches:[...f.batches,{...input,ordinal:2}]}),/BATCH_INPUT_INVALID/);
  parts[1].receipt.manifest.klaviyoPackageCoverage.events=2;
  await assert.rejects(readStoredDatasetSources({...f,batches}),/PACKAGE_COVERAGE_INVALID/);
});

test("scheduled Meta holds a missing ad purchase count and a product purchase value despite a zero ad count", async () => {
  const day = "2026-11-23";
  for (const [ad, product] of [
    [{}, {}],
    [
      {actions: [{action_type: "offsite_conversion.fb_pixel_purchase", value: "0"}]},
      {action_values: [{action_type: "onsite_web_purchase", value: "1199.9"}]},
    ],
  ]) {
    const fixture = await datasetSourceBindingFixture("meta", {
      metaProductQueryVersion: "2.0.0",
      metaPurchaseReplay: {day, currency: "TRY", rows: {
        account_performance: [ad],
        product_performance: [{product_id: "fixture-square", ...product}],
      }},
    });
    const result = await reconcileStoredDatasetSources({...fixture, scheduled: true, expectedRevision: 0,
      admittedScope: {jobId: "synthetic-binding-job", fence: "1", from: day, to: day},
      saveInitialShopifyReport: async () => assert.fail("held Meta evidence cannot reach report delivery"),
    });
    assert.equal(result.status, "held");
    assert.deepEqual(result.holds, [{reason: "meta_sale_evidence_unresolved"}]);
    assert.equal(result.sourceVerified, true);
    assert.equal(result.consumerReceipt, false);
    assert.equal(result.checkpointAdvanced, false);
    assert.equal(result.jobCompleted, undefined);
    assert.equal(fixture.queries.some(sql => sql.includes("reconciliation") || sql.includes("finish_scheduled")), false);
  }
});

test("Klaviyo missing metric remains unknown/partial rather than zero", async () => {
  const f = await datasetSourceBindingFixture("klaviyo", {missingMetric: true}), r = await bindStoredDatasetSources(f);
  assert.equal(r.status, "partially_stored");
  const pd = f.writes[0].rows.find(x => x.table === "pd_facts").row;
  assert.equal(pd.checkout, null); assert.equal(pd.metric_support.checkout, "unknown"); assert.equal(pd.observation_state.checkout, "unknown");
  assert.equal(pd.source_completeness, "partial");
});

for (const provider of ["google_ads", "meta", "klaviyo"]) test(`${provider}: successful empty physical families write no placeholder fact or consumer receipt`, async () => {
  const f = await datasetSourceBindingFixture(provider, {nonempty: false}), r = await bindStoredDatasetSources(f);
  assert.equal(r.status, "empty"); assert.equal(r.empty, true); assert.equal(f.writes.length, 0); assert.equal(r.consumerReceipt, false);
});

test("caller JSON cannot manufacture a verified projection observation", async () => {
  const f = await datasetSourceBindingFixture("google_ads"), proof = await readStoredDatasetSources(f);
  assert.throws(() => projectStoredGoogleDataset(structuredClone(proof)), /VERIFIED_SOURCE_REQUIRED/);
});

for (const mode of ["cipher", "hash", "expired", "extra_page", "missing_page", "wrong_schema", "context", "read_scope", "receipt_changed", "stale_owner", "cancel", "deadline"]) {
  test(`source ${mode} fails before any Dataset write`, async () => {
    const f = await datasetSourceBindingFixture("google_ads"), first = f.envelopes.get(f.batches[0].attemptId);
    if (mode === "cipher") first.pages[0].ciphertext = "00".repeat(first.pages[0].ciphertext.length / 2);
    if (mode === "hash") first.pages[0].payloadHash = "f".repeat(64);
    if (mode === "expired") first.pages[0].expired = true;
    if (mode === "wrong_schema") first.pages[0].schemaVersion = "forged";
    if (mode === "extra_page") first.pages.push({...first.pages.at(-1), id: "999999"});
    if (mode === "missing_page") first.pages.pop();
    if (mode === "context") f.source.currency = "FORGED";
    if (mode === "read_scope") f.envelopes.get(f.batches[1].attemptId).receipt.manifest.googleDatasetRead.operationId = "different";
    if (mode === "receipt_changed") {let n = 0; f.hooks.query = (sql, args) => {
      if (sql.includes("read_source_receipt") && args[1] === f.batches[0].attemptId && ++n === 2) return {rows: [{result: {...first.receipt, digest: "f".repeat(64)}}]};
    };}
    if (mode === "stale_owner") f.hooks.query = sql => {if (sql.includes("assert_source_owner")) throw Error("SYNTHETIC_OWNER_CHANGED");};
    if (mode === "cancel") f.signal = AbortSignal.abort();
    if (mode === "deadline") f.limits.deadlineAt = Date.now() - 1;
    await assert.rejects(bindStoredDatasetSources(f)); assert.equal(f.writes.length, 0);
  });
}

test("a raw first-day envelope containing pre-connection hours cannot authorize a Dataset day", async () => {
  const f = await datasetSourceBindingFixture("meta"); f.source.eligibleFromMs = Date.parse("2026-11-01T12:00:00Z");
  await assert.rejects(bindStoredDatasetSources(f), /PRE_CONNECTION_HOURS/); assert.equal(f.writes.length, 0);
});

test("lost Dataset write acknowledgement never triggers readback or a retry", async () => {
  const f = await datasetSourceBindingFixture("google_ads"); let sent = 0;
  f.hooks.query = sql => {if (sql.includes("commit_dataset_storage")) {sent++; throw Error("synthetic lost acknowledgement");}};
  await assert.rejects(bindStoredDatasetSources(f), /WRITE_UNCONFIRMED/);
  assert.equal(sent, 1); assert.equal(f.queries.some(q => q.includes("inspect_dataset_storage")), false);
});

test("isolated PostgreSQL rejects evidence that points at the wrong native page", {
  skip: process.env.ADSTABLE_REPORT_REHEARSAL_PGLITE ? false : "Opt-in isolated PostgreSQL rehearsal",
}, async () => {
  const {PGlite} = await import(pathToFileURL(resolve(process.env.ADSTABLE_REPORT_REHEARSAL_PGLITE)).href);
  const db = new PGlite();
  try {
    await db.exec(`
      create role adstable_owner;
      create schema evidence authorization adstable_owner;
      create schema analytics authorization adstable_owner;
      create schema identity authorization adstable_owner;
      create schema operations authorization adstable_owner;
      set role adstable_owner;
      create table operations.refresh_work_bindings (job_id text);
      create table evidence.source_batches (
        workspace_id uuid, installation_id bigint, installation_generation bigint, id bigint,
        authority jsonb, retain_until timestamptz
      );
      create table evidence.source_pages (
        workspace_id uuid, installation_id bigint, installation_generation bigint, id bigint,
        origin text, family text
      );
      create table identity.product_identity_mappings (id bigint);
      create table analytics.fx_rates (id bigint);
      create function evidence.assert_source_owner(jsonb) returns void language sql as 'select null::void';
      create function analytics.dataset_json(jsonb) returns text language sql as 'select $1::text';
      create table analytics.pd_facts (
        workspace_id uuid, installation_id bigint, installation_generation bigint, source_batch_id bigint,
        platform text, platform_account_id text, provider_connection_id uuid, canonical_reporting_account_id text,
        retain_until timestamptz, provenance jsonb, source_identity jsonb, source_completeness text, business_date date
      );
      insert into evidence.source_batches values ('00000000-0000-4000-8000-000000000001',1,1,1,
        '{"provider":"meta","accountId":"act_123","connectionId":"00000000-0000-4000-8000-000000000002"}','2099-01-01');
      insert into evidence.source_pages values
        ('00000000-0000-4000-8000-000000000001',1,1,1,'meta','ad_channel_daily_insights'),
        ('00000000-0000-4000-8000-000000000001',1,1,2,'meta','ad_product_breakdown_daily_insights'),
        ('00000000-0000-4000-8000-000000000001',1,1,3,'meta','meta_ad_catalog_configuration_daily');
      reset role;
    `);
    const migration = new URL("../supabase/migrations/20261208174500_eo06_dataset_catalog_provenance.sql", import.meta.url);
    await db.exec(readFileSync(migration, "utf8"));
    await db.exec(readFileSync(new URL("../supabase/migrations/20261208180000_eo06_catalog_source_families.sql", import.meta.url), "utf8"));
    await db.exec("set role adstable_owner; create trigger catalogue_check before insert on analytics.pd_facts for each row execute function analytics.validate_dataset_fact()");
    const insert = proof => db.query(`
      insert into analytics.pd_facts values ('00000000-0000-4000-8000-000000000001',1,1,1,
        'meta','act_123','00000000-0000-4000-8000-000000000002','act_123','2098-01-01',
        $1,'{"kind":"daily"}','complete','2026-11-01')
    `, [JSON.stringify({projection_version: "test", sources: [{page_id: "1"}, {page_id: "2"}, {page_id: "3"}],
      catalog_evidence: proof, source_context: {}})]);
    const proof = {basis: "meta_product_delivery", businessDate: "2026-11-01", usesProductCatalog: true, sourcePageId: "2"};
    await assert.rejects(insert({...proof, sourcePageId: "1"}), /DATASET_CATALOG_EVIDENCE_INVALID/);
    await assert.rejects(insert({...proof, businessDate: "2026-11-02"}), /DATASET_CATALOG_EVIDENCE_INVALID/);
    // A valid catalogue proof reaches the unchanged source-context check.
    await assert.rejects(insert(proof), /DATASET_CONTEXT_INVALID/);
    const nonCatalog = {...proof, basis: "meta_ad_configuration", usesProductCatalog: false, sourcePageId: "3"};
    await assert.rejects(insert(nonCatalog), /DATASET_CONTEXT_INVALID/);
    await assert.rejects(insert({...nonCatalog, sourcePageId: "2"}), /DATASET_CATALOG_EVIDENCE_INVALID/);
    await assert.rejects(insert({...nonCatalog, usesProductCatalog: true}), /DATASET_CATALOG_EVIDENCE_INVALID/);
  } finally {
    await db.close();
  }
});
