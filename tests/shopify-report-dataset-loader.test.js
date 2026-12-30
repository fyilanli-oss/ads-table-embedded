import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {readFileSync} from "node:fs";
import {registerHooks} from "node:module";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import test from "node:test";
import {createSourceEvidenceCipher, sourcePayloadHash} from "../app/lib/database/source-evidence-store.server.js";
import {createShopifyReportDatasetLoader} from "../app/lib/reporting/shopify-report-dataset-loader.server.js";
import {createInitialShopifyReportSnapshotWriter} from "../app/lib/reporting/shopify-initial-report-snapshot-writer.server.js";
import {createShopifyReportSnapshotRepository} from "../app/lib/reporting/shopify-report-snapshot-repository.server.js";
import {prepareShopifyReportPublicationSnapshot, readShopifyReportPublicationSnapshot} from "../app/lib/reporting/shopify-report-publication-snapshot.server.js";
import {projectShopifyReportDataset} from "../app/lib/reporting/shopify-report-row.server.js";
import {prepareShopifyReportEvent} from "../app/lib/reporting/shopify-report-event.server.js";
import {createInitialShopifyReportPublication} from "../app/lib/reporting/shopify-initial-report-publication.server.js";
import {DATASET_RECONCILE_READ_SQL, SCHEDULED_DATASET_RECONCILE_SQL, SCHEDULED_DATASET_FINISH_SQL} from "../app/lib/database/dataset-reconciliation.server.js";
import {runScheduledRefreshCheck} from "../app/lib/refresh/scheduled-queue-check.server.js";
import {datasetSourceBindingFixture} from "./fixtures/dataset-source-binding-fixture.js";
import {datasetStorageFixture} from "./fixtures/dataset-storage-fixture.js";
import {verifiedMappingFixture} from "./fixtures/verified-mapping-fixture.js";

const migration = readFileSync(new URL("../supabase/migrations/20261130212322_eo06e_shopify_report_dataset_read.sql", import.meta.url), "utf8");
const workspaceId = "00000000-0000-4000-8000-000000000001";
const connectionId = "00000000-0000-4000-8000-000000000002";
const operationId = "00000000-0000-4000-8000-000000000003";
const owner = {workspaceId, installationId: "1", generation: "2", provider: "google_ads", connectionId,
  accountId: "1001", shopId: "gid://shopify/Shop/3"};
const receipt = {operationId, digest: sourcePayloadHash("initial"), status: "consumed", comparison: "matched",
  consumerReceipt: true, checkpointAdvanced: true, revision: 1, batchIds: ["101","102"], businessDate: "2026-11-23",
  timeZone: "America/New_York", rowCount: 2};
const baseTime = Date.parse("2026-11-24T05:00:00.000Z");
const input = {owner, receipt, deadlineAt: baseTime + 10_000};

test("the loader pins the read to the exact Dataset and never projects unavailable data", async () => {
  const queries = [];
  let projectCalls = 0;
  const load = createShopifyReportDatasetLoader({
    database: {query: async (sql, params) => { queries.push({sql, params}); return {rows: [{result: null}]}; }},
    projectReport: () => { projectCalls++; },
    now: () => baseTime,
  });
  assert.equal(await load({...input, receipt: {...receipt, revision: 2}}), null);
  assert.equal(queries.length, 0);
  assert.equal(await load(input), null);
  assert.equal(projectCalls, 0);
  assert.deepEqual(queries[0].params, [workspaceId,"1","2",owner.shopId,owner.provider,connectionId,owner.accountId,
    receipt.businessDate,receipt.timeZone,operationId,receipt.digest,JSON.stringify(receipt.batchIds),1]);
  assert.match(queries[0].sql, /analytics\.read_shopify_report_dataset/);
  assert.match(migration, /security invoker set search_path = ''/i);
  assert.doesNotMatch(migration, /security definer|\bgrant\b/i);
});

for (const missing of [["21"], ["22"], ["21", "22"]]) {
  const scenario = missing.map(id => id === "21" ? "PMax" : "Shopping").join(" and ");
  test("D01 C07.37: preserve unmapped cross-sale and unaffected sales in " + scenario, async () => {
    const necklace = "gid://shopify/Product/123", earring = "gid://shopify/Product/124";
    const pmax = {campaignId: "21", channelId: "521", channelType: "asset_group", advertisedProductId: necklace};
    const shopping = {campaignId: "22", channelId: "422", channelType: "ad_group", advertisedProductId: earring};
    function sale(origin, cross, units) {
      const unmapped = cross && missing.includes(origin.campaignId);
      const target = origin === pmax ? earring : necklace;
      return {...origin, rowKey: sourcePayloadHash([origin.campaignId, cross]), campaignType: "campaign",
        channelResolution: "verified", currency: "TRY", salesRole: cross ? "Cross-sell" : "Advertised",
        sourceCompleteness: "complete", advertisedMappingMissing: false, soldMappingMissing: unmapped,
        soldProductId: unmapped ? null : cross ? target : origin.advertisedProductId,
        salesQuantity: String(units), salesValue: String(units * 50),
        quantitySupport: "supported", quantityObservation: "present", valueSupport: "supported", valueObservation: "present"};
    }
    const publication = {publicationKey: receipt.digest, sourceBatchId: "101", businessDate: receipt.businessDate,
      provider: owner.provider, accountId: owner.accountId, placements: [{...shopping, campaignType: "campaign", productId: earring}],
      sales: [sale(pmax, false, 1), sale(pmax, true, 1), sale(shopping, false, 2), sale(shopping, true, 1)]};
    const load = createShopifyReportDatasetLoader({database: {query: async () => ({rows: [{result: publication}]})},
      projectReport: projectShopifyReportDataset, now: () => baseTime});
    const report = await load(input);
    assert.equal(report?.coverage, "complete");
    assert.equal(report.views.length, 2);
    for (const {eventHandle, rows} of report.views) {
      const product = eventHandle === "adstable-1.product_ad_analysis";
      const fields = rows.map(({rowKey, dimensions, metrics}) => prepareShopifyReportEvent({
        eventHandle, shopId: owner.shopId, publicationKey: report.publicationKey, timestamp: new Date(baseTime).toISOString(),
        rowKey, attributes: {...dimensions, ...metrics}}).payload.attributes);
      const from = fields.filter(f => f.contribution_role === "Contribution From");
      assert.equal(from.length, 4);
      assert.equal(fields.reduce((sum, f) => sum + f.ordered_quantity, 0), 5);
      assert.equal(fields.reduce((sum, f) => sum + f.sales_delta, 0), 25000);
      assert.equal(fields.reduce((sum, f) => sum + f.contributed_quantity, 0), product ? 2 : 2 - missing.length);
      assert.equal(from.filter(f => f.sold_product === "Unknown Product").length, missing.length);
      for (const origin of [pmax, shopping]) {
        const cross = from.find(f => f.channel === origin.channelId && f.sales_role === "Cross Sell");
        const expected = missing.includes(origin.campaignId) ? "Unknown Product" : origin === pmax ? earring : necklace;
        assert.equal(cross.advertised_product, origin.advertisedProductId);
        assert.equal(cross.sold_product, expected);
        assert.equal(cross.ordered_quantity, 1);
        assert.equal(cross.sales_delta, 5000);
        assert.equal(cross.sold_sku, undefined);
        if (product) assert.equal(cross.product_name, expected);
        else if (missing.includes(origin.campaignId)) assert.equal(cross.interacted_channel, "Unknown");
      }
    }
  });
}

test("a missing Shopping pair retains the sale beside a verified product in both payloads", async () => {
  const product = "gid://shopify/Product/101";
  const common = {sourceCompleteness: "complete", salesRole: "Advertised",
    campaignId: "1", campaignType: "campaign", campaignName: "Shopping",
    channelId: "2", channelType: "ad_group", channelResolution: "verified",
    currency: "TRY", quantityObservation: "present", quantitySupport: "supported",
    valueObservation: "present", valueSupport: "supported"};
  const publication = {publicationKey: receipt.digest, sourceBatchId: "101", businessDate: receipt.businessDate,
    provider: owner.provider, accountId: owner.accountId, placements: [], sales: [
      {...common, rowKey: sourcePayloadHash("sold-101"), soldProductId: product, advertisedProductId: product,
        soldMappingMissing: false, advertisedMappingMissing: false, salesQuantity: "2", salesValue: "100"},
      {...common, rowKey: sourcePayloadHash("sold-102"), soldProductId: null, advertisedProductId: null,
        soldMappingMissing: true, advertisedMappingMissing: true, salesQuantity: "1", salesValue: "40"},
    ]};
  const load = createShopifyReportDatasetLoader({database: {query: async () => ({rows: [{result: publication}]})},
    projectReport: projectShopifyReportDataset, now: () => baseTime});
  const result = await load(input);
  assert.equal(result.views.length, 2);
  for (const {eventHandle, rows} of result.views) {
    const events = rows.map(({rowKey, dimensions, metrics}) => prepareShopifyReportEvent({
      shopId: owner.shopId, eventHandle, publicationKey: receipt.digest, rowKey,
      timestamp: "2026-11-23T12:00:00.000Z", attributes: {...dimensions, ...metrics},
    }).payload.attributes);
    assert.deepEqual(events.map(r => [r.sold_product, r.sales_role, r.ordered_quantity, r.sales_delta]),
      [[product, "Direct", 2, 10000], ["Unknown Product", "Unknown", 1, 4000]]);
  }
});

test("the loader holds incomplete identity metadata and preserves an explicitly complete empty report", async () => {
  const publication = {publicationKey: receipt.digest, sourceBatchId: "101", businessDate: receipt.businessDate,
    provider: owner.provider, accountId: owner.accountId, sales: [{sourceCompleteness: "complete", soldMappingMissing: true}], placements: []};
  const observed = [];
  const load = createShopifyReportDatasetLoader({database: {query: async () => ({rows: [{result: publication}]})},
    projectReport: data => { observed.push(data.sales); return {coverage: "complete", currency: "TRY", views: []}; },
    now: () => baseTime});
  assert.equal(await load(input), null);
  assert.deepEqual(observed, []);
  publication.sales = [];
  assert.equal((await load(input)).coverage, "complete");
  assert.deepEqual(observed, [[]]);
});

async function seed(db, {receipts = true, catalog = false} = {}) {
  await db.exec(`
    create role adstable_owner;
    create role anon;
    create role authenticated;
    create role service_role;
    create role adstable_runtime;
    create role adstable_refresh_coordinator;
    create role adstable_refresh_dataset_runner;
    create schema operations authorization adstable_owner;
    create schema evidence authorization adstable_owner;
    create schema shopify authorization adstable_owner;
    create schema app authorization adstable_owner;
    create schema analytics authorization adstable_owner;
    create schema identity authorization adstable_owner;
    create schema privacy authorization adstable_owner;
    set role adstable_owner;
    create table app.workspaces (id uuid primary key, status text);
    create table shopify.installations (id bigint, workspace_id uuid, install_generation bigint, shop_id text, status text);
    create table privacy.deletion_runs (workspace_id uuid, install_generation bigint, status text);
    create table evidence.source_batches (
      workspace_id uuid, installation_id bigint, installation_generation bigint, id bigint,
      shop_id text, primary_source text, authority jsonb, storage_state text, handoff_state text, handoff_receipt text,
      retain_until timestamptz, manifest jsonb, primary key (workspace_id, installation_id, installation_generation, id)
    );
    create table identity.product_identity_mappings (
      id bigint, workspace_id uuid, installation_id bigint, installation_generation bigint,
      shopify_product_id text, mapping_state text, retain_until timestamptz
    );
    create table analytics.pd_facts (
      workspace_id uuid, installation_id bigint, installation_generation bigint, provider_connection_id uuid,
      platform text, platform_account_id text, business_date date, source_timezone text, source_batch_id bigint, retain_until timestamptz
    );
    create table analytics.cpd_product_performance_facts (
      like analytics.pd_facts, root_entity_type text, root_entity_id text, root_entity_name text,
      channel_type text, channel_id text, channel_resolution text, product_mapping_id bigint, source_completeness text, impression numeric
    );
    create table analytics.cpd_product_sales_facts (
      like analytics.pd_facts, native_key_hash text, root_entity_type text, root_entity_id text, root_entity_name text,
      channel_type text, channel_id text, channel_resolution text, advertised_product_mapping_id bigint,
      sold_product_mapping_id bigint, native_advertised_product_id text, sales_role text, source_completeness text,
      sales_quantity numeric, sales_value numeric, source_currency text, metric_support jsonb, observation_state jsonb,
      native_sales_metrics jsonb
    );
    reset role;
  `);
  await db.exec(migration);
  await db.exec(readFileSync(new URL("../supabase/migrations/20261206115254_eo06e_meta_report_purchase_events.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../supabase/migrations/20261130205325_eo06e_shopify_report_snapshot_storage.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../supabase/migrations/20261130193237_eo06e_shopify_report_delivery_ledger.sql", import.meta.url), "utf8"));
  await db.exec("set role adstable_owner");
  if (catalog) {
    await db.exec(`
      alter table analytics.pd_facts add column canonical_reporting_account_id text;
      alter table analytics.pd_facts add column root_entity_type text;
      alter table analytics.pd_facts add column root_entity_id text;
      alter table analytics.pd_facts add column root_entity_name text;
      alter table analytics.pd_facts add column entity_id text;
      alter table analytics.pd_facts add column entity_type text;
      alter table analytics.pd_facts add column parent_entity_id text;
      alter table analytics.pd_facts add column parent_entity_type text;
      alter table analytics.pd_facts add column campaign_type text;
      alter table analytics.pd_facts add column source_currency text;
      alter table analytics.pd_facts add column purchase_value numeric;
      alter table analytics.pd_facts add column source_completeness text;
      alter table analytics.pd_facts add column reporting_scope jsonb;
      alter table analytics.pd_facts add column metric_support jsonb;
      alter table analytics.pd_facts add column observation_state jsonb;
      alter table analytics.pd_facts add column provenance jsonb;
      alter table analytics.cpd_product_performance_facts add column native_product_id text;
      reset role;
    `);
    await db.exec(readFileSync(new URL("../supabase/migrations/20261208172000_eo06_report_catalog_evidence.sql", import.meta.url), "utf8"));
    await db.exec("set role adstable_owner");
  }
  if (!receipts) return;
  await db.query("insert into app.workspaces values ($1,'active')", [workspaceId]);
  await db.query("insert into shopify.installations values (1,$1,2,$2,'active')", [workspaceId, owner.shopId]);
  await db.query(`insert into evidence.source_batches values
    ($1,1,2,101,$2,'google_ads',$3,'committed','consumed',$4,'2029-11-24T05:00:00Z',$5),
    ($1,1,2,102,$2,'google_ads',$3,'committed','consumed',$4,'2029-11-24T05:00:00Z','{}')`,
  [workspaceId, owner.shopId, JSON.stringify(owner), receipt.digest, JSON.stringify({googleDailyReceipt: receipt})]);
  await db.query(`insert into identity.product_identity_mappings values
    (1,$1,1,2,'gid://shopify/Product/21','verified','2029-11-24'),
    (2,$1,1,2,'gid://shopify/Product/22','verified','2029-11-24')`, [workspaceId]);
  await db.query(`insert into analytics.cpd_product_performance_facts values
    ($1,1,2,$2,'google_ads','1001','2026-11-23','America/New_York',102,'2029-11-24',
    'campaign','campaign-1','Campaign one','ad_group','channel-1','verified',2,'complete',1)`, [workspaceId, connectionId]);
  await db.query(`insert into analytics.cpd_product_sales_facts values
    ($1,1,2,$2,'google_ads','1001','2026-11-23','America/New_York',102,'2029-11-24',
    $3,'campaign','campaign-1','Campaign one','ad_group','channel-1','verified',1,2,'native-a','Cross-sell','complete',
    1,100.00,'TRY','{"sales_quantity":"supported","sales_value":"supported"}','{"sales_quantity":"present","sales_value":"present"}')`,
  [workspaceId, connectionId, sourcePayloadHash("sale")]);
}

const pglitePath = process.env.ADSTABLE_REPORT_REHEARSAL_PGLITE;
test("actual Dataset facts feed the first report snapshots in isolated PostgreSQL", {
  skip: pglitePath ? false : "Opt-in isolated replay uses external PGlite 0.3.14",
}, async () => {
  const {PGlite} = await import(pathToFileURL(resolve(pglitePath)).href);
  const db = new PGlite();
  try {
    await seed(db);
    let projections = 0;
    const loadReport = createShopifyReportDatasetLoader({database: db, now: () => baseTime, projectReport(publication) {
      projections++;
      assert.equal(publication.sales.length, 1);
      assert.equal(publication.placements.length, 1);
      const [sale] = publication.sales;
      assert.equal(sale.salesValue, "100.00");
      assert.equal(sale.soldProductId, publication.placements[0].productId);
      assert.equal(sale.channelId, publication.placements[0].channelId);
      return projectShopifyReportDataset(publication);
    }});
    const cipher = createSourceEvidenceCipher({keys: new Map([[1, Buffer.alloc(32, 19)]]), activeVersion: 1, forbiddenKeys: []});
    const repository = createShopifyReportSnapshotRepository(db);
    const save = createInitialShopifyReportSnapshotWriter({loadReport, repository, prepareSnapshot: prepareShopifyReportPublicationSnapshot,
      readSnapshot: readShopifyReportPublicationSnapshot, cipher, now: () => baseTime});
    assert.equal(await loadReport({...input, owner: {...owner, accountId: "1002"}}), null);
    assert.equal(await loadReport({...input, receipt: {...receipt, batchIds: ["101"]}}), null);
    await db.query("update identity.product_identity_mappings set mapping_state = 'withdrawn' where id = 2");
    assert.equal(await loadReport(input), null);
    assert.equal(projections, 0);
    await db.query("update identity.product_identity_mappings set mapping_state = 'verified' where id = 2");
    await db.query(`update evidence.source_batches
      set manifest = jsonb_build_object('datasetReconciliation',manifest->'googleDailyReceipt') where id = 101`);
    assert.equal(await save({...input, stop() {}}), true);
    assert.equal(projections, 1);
    const {rows: stored} = await db.query("select binding, digest from operations.shopify_report_snapshots order by event_handle");
    assert.equal(stored.length, 2);
    for (const {binding, digest} of stored) {
      const snapshot = await repository.load(binding, digest);
      const version = readShopifyReportPublicationSnapshot({publication: {...binding, coverage: "complete"},
        expectedDigest: digest, snapshot, cipher, now: "2026-11-30T05:00:00.000Z"});
      assert.equal(version.rows.length, 2);
      const byDirection = new Map(version.rows.map(row => [row.dimensions.contribution_role, row]));
      assert.equal(byDirection.get("Contribution From").metrics.sales_delta, 10000);
      assert.equal(byDirection.get("Contribution From").metrics.ordered_quantity, 1);
      assert.equal(byDirection.get("Contribution To").metrics.sales_delta, 0);
      assert.equal(byDirection.get("Contribution To").metrics.contribution_to_sales_amount, 10000);
      for (const row of version.rows) {
        const {payload} = prepareShopifyReportEvent({
          shopId: binding.shopId, eventHandle: binding.eventHandle, publicationKey: binding.publicationKey,
          timestamp: `${binding.businessDate}T12:00:00.000Z`, rowKey: row.rowKey, attributes: {...row.dimensions, ...row.metrics},
        });
        assert.equal(payload.attributes.sold_sku, undefined);
      }
    }
    await db.query(`update evidence.source_batches set manifest = manifest || '{"datasetSupersededBy":"revised"}'`);
    assert.equal(await loadReport(input), null);
    assert.equal(projections, 1);
    const revision = {...receipt, revision: 2, operationId: "00000000-0000-4000-8000-000000000004",
      digest: sourcePayloadHash("corrected"), batchIds: ["201", "202"]};
    await db.query(`insert into evidence.source_batches values
      ($1,1,2,201,$2,'google_ads',$3,'committed','consumed',$4,'2029-11-24T05:00:00Z',$5),
      ($1,1,2,202,$2,'google_ads',$3,'committed','consumed',$4,'2029-11-24T05:00:00Z','{}')`,
    [workspaceId, owner.shopId, JSON.stringify(owner), revision.digest, JSON.stringify({googleDailyReceipt: revision})]);
    await db.query("update analytics.cpd_product_performance_facts set source_batch_id=202");
    await db.query("update analytics.cpd_product_sales_facts set source_batch_id=202,sales_value=80");
    const loadCorrection = createShopifyReportDatasetLoader({database: db, now: () => baseTime, revision: 2,
      projectReport(publication) {
        assert.equal(publication.sales[0].salesValue, "80");
        return projectShopifyReportDataset(publication);
      }});
    assert.equal(await loadCorrection(input), null);
    assert.equal(await loadReport({...input, receipt: {...revision, revision: 1}}), null);
    const corrected = await loadCorrection({...input, receipt: revision});
    assert.equal(corrected.publicationKey, revision.digest);
    assert.equal(corrected.sourceBatchId, "201");
    for (const view of corrected.views) {
      assert.equal(view.rows.find(row => row.dimensions.contribution_role === "Contribution From").metrics.sales_delta, 8000);
    }
  } finally { await db.close(); }
});

async function loadMetaPurchaseRehearsal() {
  const suffix = "?isolatedMetaPurchaseEvidence";
  const paths = ["../app/lib/database/dataset-reconciliation.server.js",
    "../app/lib/refresh/preflight-bridge.server.js", "../app/lib/refresh/scheduled-queue-check.server.js"];
  const urls = paths.map(path => new URL(path, import.meta.url));
  const sources = new Map(urls.map((url, index) => {
    const source = readFileSync(url, "utf8");
    const target = ["{observeProductPurchases: true}", '"../database/dataset-reconciliation.server.js"', '"./preflight-bridge.server.js"'][index];
    const replacement = index === 0
      ? "{observeProductPurchases: true, saleEvidence: database.syntheticMetaSaleEvidence}"
      : JSON.stringify(urls[index - 1].href + suffix);
    assert.equal(source.split(target).length, 2);
    return [url.href + suffix, source.replace(target, replacement)];
  }));
  const hooks = registerHooks({load(url, context, next) {
    return sources.has(url) ? {format: "module", source: sources.get(url), shortCircuit: true} : next(url, context);
  }});
  try {
    return (await import(urls.at(-1).href + suffix)).runScheduledRefreshCheck;
  } finally { hooks.deregister(); }
}

async function rehearseQueuedPublication(db, status, metaPurchase) {
  const owner = {...datasetStorageFixture().owner, installationId: "1",
    ...(metaPurchase ? {provider: "meta", accountId: "act_123"} : {})};
  const day = metaPurchase?.day ?? "2026-11-01";
  const nextDay = new Date(Date.parse(day) + 86_400_000).toISOString().slice(0, 10);
  const fixture = await datasetSourceBindingFixture(owner.provider, metaPurchase
    ? {owner, metaProductQueryVersion: "2.0.0", metaPurchaseReplay: metaPurchase}
    : {owner, googleCurrency: "TRY", googleRevenueMicros: "100000000"});
  const generation = randomUUID();
  const clock = Date.parse(nextDay + "T00:02:00.000Z");
  const metaMapping = metaPurchase?.withMapping === true;
  if (metaMapping) {
    const evidence = verifiedMappingFixture("meta", {owner, cipher: fixture.cipher, now: clock});
    const snapshot = evidence.snapshot();
    Object.assign(snapshot.mapping, {state: "verified", revision: "2",
      productId: "gid://shopify/Product/123", variantId: "gid://shopify/ProductVariant/456"});
    fixture.database.syntheticMetaSaleEvidence = {
      now: clock, cipher: fixture.cipher, mappings: new Map([[JSON.stringify(["30", "900"]), snapshot]]),
    };
  }
  const now = () => clock;
  const window = {from: day, to: day};
  const source = {...fixture.source, connectionVersion: Number(owner.connectionVersion), queuedAt: clock,
    scheduledHour: clock - clock % 3600000 - 3600000};
  const cost = {requests: 2, dbWrites: 20, connections: 2, rows: 1000, bytes: 1000000};
  const snapshot = {configured: true, queueRevision: 2, candidates: [source],
    state: {revision: 3, nextFence: 1, nextTurn: 1, claims: [], lastServed: []},
    bounds: {maxCandidates: 5, maxClaims: 5, maxAdmissions: 5, maxWorkspaces: 5},
    budget: {global: cost, interactiveReserve: {requests: 0, dbWrites: 0, connections: 0, rows: 0, bytes: 0},
      providers: [{provider: owner.provider, limit: cost}], workspaces: [{workspaceId: owner.workspaceId, limit: cost}],
      accounts: [{provider: owner.provider, accountId: owner.accountId, limit: cost}]}};
  const order = [];
  const store = {
    async checkScheduledQueue() {
      order.push("queue");
      return {status: "checked", generation, sequence: 1, queueRevision: 2, checkedAtMs: clock};
    },
    reviewInterruptedWork: async () => ({status: "reviewed", stopped: 0, uncertain: 0}),
    readPreflightSnapshot: async () => snapshot,
    async commitPreflight() {order.push("reserved"); return true;},
    loadBoundAuthority: async () => ({...source, installationVerified: true, connected: true, setupComplete: true, allowedWindow: true}),
    advanceStage: async () => true,
    isClaimCurrent: async () => true,
    readAdmissionSnapshot: async () => snapshot,
    recordStop: async () => ({recorded: true}),
  };
  await seed(db, {receipts: false});
  await db.query("insert into app.workspaces values ($1,'active')", [owner.workspaceId]);
  await db.query("insert into shopify.installations values (1,$1,1,$2,'active')", [owner.workspaceId, owner.shopId]);
  if (!metaPurchase || metaMapping) {
    const productId = metaMapping ? "gid://shopify/Product/123" : "gid://shopify/Product/21";
    await db.query("insert into identity.product_identity_mappings values (1,$1,1,1,$2,'verified','2029-12-01')",
      [owner.workspaceId, productId]);
  }

  const factTables = new Set(["pd_facts", "cpd_product_performance_facts", "cpd_product_sales_facts"]);
  let published;
  fixture.hooks.query = async (sql, args) => {
    if (sql === SCHEDULED_DATASET_RECONCILE_SQL) {
      const authority = JSON.parse(args[0]);
      const write = JSON.parse(args[1]);
      const context = JSON.parse(args[2]);
      if (metaPurchase) {
        assert.deepEqual(write.rows.map(({table}) => table).sort(), ["cpd_product_performance_facts",
          ...(metaMapping ? ["cpd_product_sales_facts"] : []), "pd_facts"]);
        const ad = write.rows.find(({table}) => table === "pd_facts").row;
        assert.equal(ad.purchase, metaMapping ? "1" : "0");
        assert.equal(ad.purchase_value, metaPurchase.rows.account_performance[0].action_values[0].value);
        if (metaMapping) {
          const sale = write.rows.find(({table}) => table === "cpd_product_sales_facts").row;
          assert.equal(sale.sales_quantity, null);
          assert.equal(sale.sales_value, ad.purchase_value);
          assert.deepEqual(sale.native_sales_metrics, {meta_purchase_event_count: "1"});
          assert.equal(sale.sold_product_mapping_id, "1");
          assert.equal(sale.native_advertised_product_id, null);
        }
      }
      published = {status: "consumed", operationId: write.operationId, requestDigest: sourcePayloadHash({write, context}),
        revision: 1, consumerReceipt: true, checkpointAdvanced: true, comparison: "matched",
        businessDate: context.businessDate, timeZone: context.timeZone, batchIds: context.batchIds, rowCount: write.rows.length};
      published.digest = sourcePayloadHash(published);
      for (const [index, batchId] of context.batchIds.entries()) {
        await db.query(`insert into evidence.source_batches values
          ($1,1,1,$2,$3,$7,$4,'committed','consumed',$5,'2030-01-01',$6)`, [
          owner.workspaceId, batchId, owner.shopId, JSON.stringify(authority), published.digest,
          JSON.stringify(index === 0 ? {datasetReconciliation: published} : {}), owner.provider,
        ]);
      }
      // Mirror the verified Dataset write into the minimal report-side SQL fixture.
      for (const {table, row} of write.rows) {
        assert.ok(factTables.has(table));
        const fact = {...row, workspace_id: owner.workspaceId, installation_id: "1", installation_generation: "1",
          provider_connection_id: owner.connectionId, platform: owner.provider, platform_account_id: owner.accountId,
          retain_until: "2030-01-01", product_mapping_id: metaPurchase ? null : 1,
          advertised_product_mapping_id: metaPurchase ? null : 1, sold_product_mapping_id: metaPurchase ? row.sold_product_mapping_id : 1};
        await db.query(`insert into analytics.${table}
          select * from jsonb_populate_record(null::analytics.${table},$1::jsonb)`, [JSON.stringify(fact)]);
      }
      order.push("dataset");
      return {rows: [{result: structuredClone(published)}]};
    }
    if (sql === DATASET_RECONCILE_READ_SQL) {
      order.push("dataset-readback");
      return {rows: [{result: structuredClone(published)}]};
    }
    if (sql === SCHEDULED_DATASET_FINISH_SQL) {
      assert.equal(args[4], published.digest);
      assert.equal(order.filter(step => step === "send").length, metaPurchase && !metaMapping ? 0 : 2);
      order.push("finish");
      return {rows: [{result: true}]};
    }
  };

  const payloads = [];
  const saveInitialShopifyReport = createInitialShopifyReportPublication({database: db, cipher: fixture.cipher, now,
    resolveShopTimeZone: async () => "UTC",
    async submit(payload) {
      const {rows: [entry]} = await db.query("select state,visible_at from operations.shopify_report_deliveries where idempotency_key=$1",
        [payload.idempotency_key]);
      assert.deepEqual(entry, {state: "dispatching", visible_at: null});
      const {rows: [{count}]} = await db.query("select count(*)::int from operations.shopify_report_snapshots");
      assert.equal(count, 2);
      payloads.push(payload);
      order.push("send");
      return Response.json({success: status === 202}, {status});
    }});
  const run = metaMapping ? await loadMetaPurchaseRehearsal() : runScheduledRefreshCheck;
  const result = await run({store, generation, work: {now, saveInitialShopifyReport,
    buildWorkPlan: async () => ({partitionId: "synthetic-first-shopify-publication", workClass: "hourly_hot_window", window, cost,
      limits: {deadlineAt: clock + 60000, requestTimeoutMs: 1000, finishReserveMs: 100, maxRows: cost.rows, maxBytes: cost.bytes}}),
    entitlementVerifier: {async verify() {order.push("entitlement"); return {status: "verified", receipt: {}};}, isCurrent: async () => true},
    readPage: async () => {order.push("source"); return {kind: "complete", payload: {}};},
    validatePage: () => ({complete: true, rows: []}),
    async loadDatasetInputs({claim}) {
      const readKey = metaPurchase ? "metaDatasetRead" : "googleDatasetRead";
      for (const envelope of fixture.envelopes.values()) Object.assign(envelope.receipt.manifest[readKey], {
        jobId: claim.id, fence: String(claim.fence), observedAt: nextDay + "T00:00:00.000Z", completedAt: nextDay + "T00:01:00.000Z",
      });
      return {...fixture, expectedRevision: 0};
    },
  }});
  assert.equal(result.status, "queue_checked");
  const {rows: deliveryRows} = await db.query("select state, response_status, visible_at from operations.shopify_report_deliveries");
  if (metaPurchase && !metaMapping) {
    assert.deepEqual(payloads, []);
    assert.deepEqual(deliveryRows, []);
    const {rows: snapshots} = await db.query("select event_handle, row_count from operations.shopify_report_snapshots order by event_handle");
    if (metaPurchase.close) {
      assert.equal(result.work.status, "completed");
      assert.equal(result.work.reservationRetained, false);
      assert.deepEqual(order, ["queue", "reserved", "entitlement", "source", "dataset", "dataset-readback", "finish"]);
      assert.deepEqual(snapshots, [
        {event_handle: "adstable-1.channel_ad_analysis", row_count: 0},
        {event_handle: "adstable-1.product_ad_analysis", row_count: 0},
      ]);
    } else {
      assert.equal(result.work.status, "awaiting_dataset");
      assert.equal(result.work.reservationRetained, true);
      assert.deepEqual(result.work.dataset, {status: "held", consumerReceipt: false, checkpointAdvanced: false,
        reason: "meta_sale_evidence_unresolved"});
      assert.deepEqual(order, ["queue", "reserved", "entitlement", "source"]);
      assert.deepEqual(snapshots, []);
    }
    return;
  }
  assert.deepEqual(order.slice(0, 6), ["queue", "reserved", "entitlement", "source", "dataset", "dataset-readback"]);
  if (status === 202) {
    assert.equal(result.work.status, "completed");
    assert.equal(result.work.reservationRetained, false);
    assert.deepEqual(order.slice(6), ["send", "send", "finish"]);
    assert.deepEqual(payloads.map(payload => payload.event_handle), [
      "adstable-1.product_ad_analysis", "adstable-1.channel_ad_analysis",
    ]);
    for (const payload of payloads) {
      if (metaMapping) {
        assert.equal(payload.attributes.sales_delta, metaPurchase.minorAmount);
        assert.equal(payload.attributes.ordered_quantity, 1);
        assert.equal(payload.attributes.sold_product, "gid://shopify/Product/123");
        assert.equal(Object.hasOwn(payload.attributes, "purchases"), false);
      } else {
        assert.equal(payload.attributes.sales_delta, 10000);
        assert.equal(payload.attributes.ordered_quantity, 2);
      }
      assert.equal(payload.timestamp, day + "T00:00:00.000Z");
    }
    assert.equal(await saveInitialShopifyReport({owner, receipt: published, stop() {}, deadlineAt: clock + 60000}), true);
    assert.equal(payloads.length, 2);
    assert.deepEqual(deliveryRows, Array.from({length: 2}, () => ({state: "received", response_status: 202, visible_at: null})));
  } else {
    assert.equal(result.work.status, "needs_attention");
    assert.equal(result.work.reason, "shopify_report_delivery_unconfirmed");
    assert.equal(result.work.reservationMayExist, true);
    assert.deepEqual(order.slice(6), ["send"]);
    assert.deepEqual(deliveryRows, [{state: "refused", response_status: 429, visible_at: null}]);
    await assert.rejects(saveInitialShopifyReport({owner, receipt: published, stop() {}, deadlineAt: clock + 60000}), /DELIVERY_UNCONFIRMED/);
    assert.deepEqual(payloads.map(payload => payload.event_handle), ["adstable-1.product_ad_analysis"]);
  }
}

test("first publication runs from queue to Product and Channel delivery and closes only on complete receipts", {
  skip: pglitePath ? false : "Opt-in isolated replay uses external PGlite 0.3.14",
}, async () => {
  const {PGlite} = await import(pathToFileURL(resolve(pglitePath)).href);
  for (const status of [202, 429]) {
    const db = new PGlite();
    try { await rehearseQueuedPublication(db, status); }
    finally { await db.close(); }
  }
});

test("the queue holds the November Meta purchases and closes an explicitly sales-free Meta day", {
  skip: pglitePath ? false : "Opt-in isolated replay uses external PGlite 0.3.14",
}, async () => {
  const {PGlite} = await import(pathToFileURL(resolve(pglitePath)).href);
  const purchase = (action_type, count, amount) => ({
    actions: [{action_type, value: count}],
    action_values: [{action_type, value: amount}],
  });
  for (const [day, product_id, count, amount] of [
    ["2026-11-23", "fixture-square", "1", "1199.9"], ["2026-11-30", "fixture-lotus", "1", "1299.9"],
    ["2026-11-24", "fixture-zero", "0", "0"],
  ]) {
    const db = new PGlite();
    try {
      await rehearseQueuedPublication(db, 202, {day, currency: "TRY", close: count === "0", rows: {
        account_performance: [purchase("offsite_conversion.fb_pixel_purchase", count, amount)],
        product_performance: [{product_id, ...purchase("onsite_web_purchase", count, amount)}],
      }});
    } finally { await db.close(); }
  }
});

test("the queue closes the two Meta purchase jobs with verified synthetic mappings and local report receipts", {
  skip: pglitePath ? false : "Opt-in isolated replay uses external PGlite 0.3.14",
}, async () => {
  const {PGlite} = await import(pathToFileURL(resolve(pglitePath)).href);
  const actions = (action_type, amount) => ({actions: [{action_type, value: "1"}], action_values: [{action_type, value: amount}]});
  for (const [day, amount, minorAmount] of [["2026-11-23", "1199.9", 119990], ["2026-11-30", "1299.9", 129990]]) {
    const db = new PGlite();
    try {
      await rehearseQueuedPublication(db, 202, {day, currency: "TRY", withMapping: true, minorAmount, rows: {
        account_performance: [actions("offsite_conversion.fb_pixel_purchase", amount)],
        product_performance: [{product_id: "900", ...actions("onsite_web_purchase", amount)}],
      }});
    } finally { await db.close(); }
  }
});

test("receipt-bound catalogue-free Channel Sales replace product allocations in both Contribution payloads", {
  skip: pglitePath ? false : "Opt-in isolated replay uses external PGlite 0.3.14",
}, async () => {
  const {PGlite} = await import(pathToFileURL(resolve(pglitePath)).href);
  const db = new PGlite();
  try {
    await seed(db, {catalog: true});
    await db.exec(`update analytics.cpd_product_performance_facts set channel_id = 'other-channel', native_product_id = 'another-item'`);
    const scope = {conversion_scope: "normal", time_basis: "native_query_business_date"};
    const provenance = {catalog_evidence: {basis: "google_ad_product_data", businessDate: receipt.businessDate,
      usesProductCatalog: false, sourcePageId: "1"}};
    await db.query(`
      insert into analytics.pd_facts
      values ($1,1,2,$2,'google_ads','1001','2026-11-23','America/New_York',102,'2029-11-24',
        '1001','campaign','campaign-1','Campaign one','ad-1','ad','channel-1','ad_group','SEARCH',
        'TRY',125.00,'complete',$3,'{"purchase_value":"supported"}','{"purchase_value":"present"}',$4)
    `, [workspaceId, connectionId, JSON.stringify(scope), JSON.stringify(provenance)]);
    const extendedReceipt = {...receipt, rowCount: 3};
    await db.query("update evidence.source_batches set manifest = $1 where id = 101",
      [JSON.stringify({googleDailyReceipt: extendedReceipt})]);
    const load = createShopifyReportDatasetLoader({database: db, projectReport: projectShopifyReportDataset, now: () => baseTime});
    const result = await load({...input, receipt: extendedReceipt});
    for (const {eventHandle, rows} of result.views) {
      assert.equal(rows.length, 1);
      const [row] = rows;
      assert.deepEqual(row.metrics, {ordered_quantity: null, contributed_quantity: null, sales_delta: 12500,
        contribution_to_sales_amount: null});
      const {payload} = prepareShopifyReportEvent({
        shopId: owner.shopId, eventHandle, publicationKey: extendedReceipt.digest, rowKey: row.rowKey,
        timestamp: "2026-11-23T12:00:00.000Z", attributes: {...row.dimensions, ...row.metrics},
      });
      assert.equal(payload.attributes.advertised_product, "Unknown");
      assert.equal(payload.attributes.sold_product, "Unknown");
      assert.equal(payload.attributes.channel, "channel-1");
      assert.equal(payload.attributes.sales_delta, 12500);
      for (const absent of ["ordered_quantity", "contributed_quantity", "contribution_to_sales_amount",
        "sales_role", "contribution_role"]) assert.equal(Object.hasOwn(payload.attributes, absent), false);
    }
    await db.query("update analytics.pd_facts set provenance = '{}'::jsonb");
    const unresolved = await load({...input, receipt: extendedReceipt});
    assert.equal(unresolved.views[0].rows[0].dimensions.sold_product, "gid://shopify/Product/22");
    await db.query("update analytics.pd_facts set provenance = $1", [JSON.stringify(provenance)]);
    await db.query("update analytics.cpd_product_performance_facts set channel_id = 'channel-1'");
    const conflicting = await load({...input, receipt: extendedReceipt});
    assert.equal(conflicting.views[0].rows.length, 2);
    assert.ok(conflicting.views[0].rows.every(row => row.dimensions.sold_product !== "Unknown"));
  } finally {
    await db.close();
  }
});


test("Search remains in the verified Dataset but produces no Contribution report rows", {
  skip: pglitePath ? false : "Opt-in isolated replay uses external PGlite 0.3.14",
}, async () => {
  const {PGlite} = await import(pathToFileURL(resolve(pglitePath)).href);
  const db = new PGlite();
  try {
    await seed(db, {catalog: true});
    await db.exec("reset role");
    await db.exec(readFileSync(new URL("../supabase/migrations/20261218120000_eo07a_google_search_contribution.sql", import.meta.url), "utf8"));
    await db.exec("set role adstable_owner");
    await db.exec(`
      alter table analytics.cpd_product_sales_facts add column campaign_type text, add column product_context jsonb;
      alter table analytics.cpd_product_performance_facts add column campaign_type text;
      alter table analytics.pd_facts add column entity_name text;
      update analytics.cpd_product_sales_facts set campaign_type='SEARCH',
        advertised_product_mapping_id = null, native_advertised_product_id = null, sales_role='Assisted';
      update analytics.cpd_product_performance_facts set campaign_type='SEARCH';
      reset role;
    `);
    await db.exec(readFileSync(new URL("../supabase/migrations/20261220090000_eo07a_google_search_report_scope.sql", import.meta.url), "utf8"));
    await db.exec("set role adstable_owner");
    await db.query(`insert into analytics.pd_facts values
      ($1,1,2,$2,'google_ads','1001','2026-11-23','America/New_York',102,'2029-11-24',
      '1001','campaign','campaign-1','Campaign one','ad-1','ad','channel-1','ad_group','SEARCH',
      'TRY',125.00,'complete',$3,'{"purchase_value":"supported"}','{"purchase_value":"present"}',$4)`,
      [workspaceId, connectionId, JSON.stringify({conversion_scope:"normal",time_basis:"native_query_business_date"}),
        JSON.stringify({catalog_evidence:{basis:"google_ad_product_data",businessDate:receipt.businessDate,usesProductCatalog:false}})]);
    const extendedReceipt = {...receipt, rowCount: 3};
    await db.query("update evidence.source_batches set manifest = $1 where id = 101", [JSON.stringify({googleDailyReceipt:extendedReceipt})]);
    const load = createShopifyReportDatasetLoader({database: db, projectReport: projectShopifyReportDataset, now: () => baseTime});
    const result = await load({...input, receipt: extendedReceipt});
    assert.deepEqual(result.views.map(view=>view.rows),[[],[]]);
    assert.equal((await db.query("select count(*)::int as n from analytics.cpd_product_sales_facts where campaign_type='SEARCH'")).rows[0].n,1);
  } finally { await db.close(); }
});

// Isolated SQL boundary. Minimal tables and synthetic authority, actual reader and LIMIT.
test("Search remains in Dataset without consuming the 20000-row report budget", {
  skip: pglitePath ? false : "Opt-in isolated replay uses external PGlite 0.3.14",
}, async () => {
  const {PGlite} = await import(pathToFileURL(resolve(pglitePath)).href);
  const db = new PGlite();
  const migrationSource = name => readFileSync(new URL("../supabase/migrations/"+name,import.meta.url),"utf8");
  try {
    const id="11111111-1111-1111-1111-111111111111";
    const sql=migrationSource("20261218150000_eo07a_klaviyo_conversion_attribution.sql");
    const types = {
      uuid: ["workspace_id","provider_connection_id"],
      bigint: ["installation_id","installation_generation","source_batch_id"],
      jsonb: ["native_sales_metrics","sales_role_evidence","provenance","source_identity","product_context","reporting_scope","metric_extensions"],
      date: ["business_date"], timestamptz: ["retain_until"],
    };
    const columns = new Set(Array.from(sql.matchAll(/\bf\.(\w+)/g), m=>m[1]));
    const fields = [...columns].map(name=>{
      const type = Object.keys(types).find(key=>types[key].includes(name)) ?? "text";
      return name+" "+type;
    }).join(",");

    const q=stmt=>db.exec(stmt);
    await q("create role adstable_owner");
    await q("begin");
    try{
      await q(`create schema analytics authorization adstable_owner;
    create schema shopify authorization adstable_owner;
    create schema app authorization adstable_owner;
    create schema privacy authorization adstable_owner;
    create schema integrations authorization adstable_owner;
    create schema evidence authorization adstable_owner;
    set local role adstable_owner;create table analytics.cpd_product_sales_facts(${fields});
    create table analytics.cpd_product_performance_facts(like analytics.cpd_product_sales_facts);
    create table analytics.pd_facts(like analytics.cpd_product_sales_facts);
    create table shopify.installations as select '${id}'::uuid workspace_id,1 id,1 install_generation,'active'::text status;
    create table app.workspaces as select '${id}'::uuid id,'active'::text status;
    create table privacy.deletion_runs(workspace_id uuid, install_generation bigint,status text);
    create function integrations.load_provider_account_authority(uuid,bigint,text) returns table(connection_id uuid,accounts jsonb,reporting_account_id text) language sql as $$ select '${id}'::uuid,'[{"id":"acct","kind":"advertiser","status":"active","reporting_eligible":true}]'::jsonb,'acct'::text $$;
    create table evidence.source_batches as select 1 id,'{}'::jsonb manifest,'${id}'::uuid workspace_id,1 installation_id,1 installation_generation,'google_ads'::text primary_source,'{"accountId":"acct","connectionId":"${id}"}'::jsonb authority,'committed'::text storage_state,'consumed'::text handoff_state,'infinity'::timestamptz retain_until;
    create table evidence.source_pages(id bigint,batch_id bigint,workspace_id uuid,installation_id bigint,installation_generation bigint,origin text,family text);
    create table integrations.klaviyo_email_spend_periods(connection_id uuid,provider_account_id text,workspace_id uuid,install_generation bigint,source_currency text,effective_from date,estimated_30_day_email_spend numeric);
    `);
    const apply=async body=>q(body.trim().replace(/^begin;/,"").replace(/commit;$/,""));
    await apply(sql);
    await q(`insert into analytics.pd_facts (workspace_id,installation_id,installation_generation,source_batch_id,provider_connection_id,platform,platform_account_id,canonical_reporting_account_id,retain_until,business_date,reporting_scope,campaign_type,entity_type,entity_id,root_entity_id,parent_entity_id,parent_entity_type,ad_click,spend_value,source_completeness)
    select '${id}',1,1,1,'${id}','google_ads','acct','acct','infinity','2026-12-12','{"conversion_scope":"normal","time_basis":"native_query_business_date"}','SEARCH','ad',i::text,((i-1)/100+1)::text,((i-1)/10+1)::text,'ad_group','10','2','complete' from generate_series(1,20000)i;
    insert into analytics.pd_facts (workspace_id,installation_id,installation_generation,source_batch_id,provider_connection_id,platform,platform_account_id,canonical_reporting_account_id,retain_until,business_date,reporting_scope,campaign_type,root_entity_id,entity_id,entity_type,ad_click,spend_value,source_completeness)
    select '${id}',1,1,1,'${id}','google_ads','acct','acct','infinity','2026-12-12','{"conversion_scope":"normal","time_basis":"native_query_business_date"}','SHOPPING','201','3000','ad_group','15','5','complete';
    insert into analytics.cpd_product_performance_facts (workspace_id,installation_id,installation_generation,source_batch_id,provider_connection_id,platform,platform_account_id,canonical_reporting_account_id,retain_until,business_date,reporting_scope,campaign_type,root_entity_id,channel_id,channel_type,native_product_id,click,spend_value,source_completeness)
    select '${id}',1,1,1,'${id}','google_ads','acct','acct','infinity','2026-12-12','{"conversion_scope":"normal","time_basis":"native_query_business_date"}','SHOPPING','201','3000','ad_group','product1','15','5','complete';`);
    const query="select analytics.read_conversions_facts('"+id+"',1,1,'2026-12-12','2026-12-12','google_ads') as facts";
    await q("savepoint before_search_filter");
    await assert.rejects(db.query(query), {code:"54000",message:"GOOGLE_CONVERSIONS_TOO_MANY_FACTS"});
    await q("rollback to savepoint before_search_filter");
    await apply(migrationSource("20261220110000_eo07a_google_search_before_report_limit.sql"));
    const result=(await db.query(query)).rows[0].facts;
    assert.deepEqual(result.map(r=>[r.table_name,r.campaign_type,r.channel_id,r.ad_click??r.click,r.spend_value??null]),[
      ["cpd_product_performance_facts","SHOPPING","3000","15","5"],
      ["channel_intent","SHOPPING","3000","15",null],
    ]);
    assert.equal((await db.query("select count(*)::int as n from analytics.pd_facts where campaign_type='SEARCH'")).rows[0].n,20000);
    }finally{await q("rollback")}
  } finally { await db.close(); }
});
