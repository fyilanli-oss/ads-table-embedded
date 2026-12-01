import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {readFileSync} from "node:fs";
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
import {createShopifyProductCampaignProjector} from "../app/lib/reporting/shopify-product-campaign-labels.server.js";
import {DATASET_RECONCILE_READ_SQL, SCHEDULED_DATASET_RECONCILE_SQL, SCHEDULED_DATASET_FINISH_SQL} from "../app/lib/database/dataset-reconciliation.server.js";
import {runScheduledRefreshCheck} from "../app/lib/refresh/scheduled-queue-check.server.js";
import {datasetSourceBindingFixture} from "./fixtures/dataset-source-binding-fixture.js";
import {datasetStorageFixture} from "./fixtures/dataset-storage-fixture.js";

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

test("the loader holds missing identity and preserves an explicitly complete empty report", async () => {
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

async function seed(db, {receipts = true} = {}) {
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
    create table shopify.installations (id bigint primary key, workspace_id uuid, install_generation bigint, shop_id text, status text);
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
      sales_quantity numeric, sales_value numeric, source_currency text, metric_support jsonb, observation_state jsonb
    );
    reset role;
  `);
  await db.exec(migration);
  await db.exec(readFileSync(new URL("../supabase/migrations/20261130205325_eo06e_shopify_report_snapshot_storage.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../supabase/migrations/20261130193237_eo06e_shopify_report_delivery_ledger.sql", import.meta.url), "utf8"));
  await db.exec("set role adstable_owner");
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
test("Product labels persist through a rename in PostgreSQL and are removed with the installation", {
  skip: pglitePath ? false : "Opt-in isolated replay uses external PGlite 0.3.14",
}, async () => {
  const {PGlite} = await import(pathToFileURL(resolve(pglitePath)).href);
  const db = new PGlite();
  try {
    await seed(db);
    await db.exec(readFileSync(new URL("../supabase/migrations/20261201213226_eo06e_shopify_product_campaign_labels.sql",
      import.meta.url), "utf8"));
    const makeLoader = () => createShopifyReportDatasetLoader({database: db, now: () => baseTime,
      projectReport: createShopifyProductCampaignProjector({database: db})});
    const first = await makeLoader()(input);
    const firstLabel = first.views[0].rows[0].dimensions.campaign_group;
    assert.match(firstLabel, /^Google · Campaign one · [0-9a-f]{16}$/);
    assert.ok(first.views[0].rows.every(row => row.dimensions.campaign_group === firstLabel));
    assert.ok(first.views[1].rows.every(row => !Object.hasOwn(row.dimensions, "campaign_group")));

    await db.query("update analytics.cpd_product_sales_facts set root_entity_name='New name'");
    const next = await makeLoader()(input);
    assert.ok(next.views[0].rows.every(row => row.dimensions.campaign_group === firstLabel));
    assert.ok(next.views[0].rows.every(row => row.dimensions.campaign === "New name"));
    const row = next.views[0].rows[0];
    const {payload} = prepareShopifyReportEvent({shopId: owner.shopId, eventHandle: next.views[0].eventHandle,
      timestamp: "2026-11-23T12:00:00.000Z", publicationKey: receipt.digest, rowKey: row.rowKey,
      attributes: {...row.dimensions, ...row.metrics}});
    assert.equal(payload.attributes.campaign_group, firstLabel);
    assert.throws(() => prepareShopifyReportEvent({shopId: owner.shopId, eventHandle: next.views[1].eventHandle,
      timestamp: payload.timestamp, publicationKey: receipt.digest, rowKey: row.rowKey,
      attributes: payload.attributes}), /FIELD_NOT_ALLOWED/);

    const sent = [];
    const publish = createInitialShopifyReportPublication({
      database: db, now: () => baseTime, productCampaignGrouping: true,
      cipher: createSourceEvidenceCipher({keys: new Map([[1, Buffer.alloc(32, 19)]]), activeVersion: 1, forbiddenKeys: []}),
      resolveShopTimeZone: async () => "America/New_York",
      async submit(event) { sent.push(event); return Response.json({success: true}, {status: 202}); },
    });
    const publishInput = {...input, stop() {}};
    assert.equal(await publish(publishInput), true);
    assert.equal(await publish(publishInput), true);
    assert.equal(sent.length, 4);
    assert.deepEqual(sent.map(event => event.attributes.campaign_group), [firstLabel, firstLabel, undefined, undefined]);

    const sql = "select count(*)::int as count from analytics.shopify_product_campaign_labels";
    assert.equal((await db.query(sql)).rows[0].count, 1);
    const resolveSql = "select analytics.resolve_shopify_product_campaign_labels($1,$2,$3,$4,$5,$6) as result";
    assert.equal((await db.query(resolveSql, [
      owner.workspaceId, owner.installationId, "3", owner.shopId, "2029-11-24T05:00:00Z", "{}",
    ])).rows[0].result, null);
    const prune = "select analytics.prune_shopify_product_campaign_labels(10) as count";
    assert.equal((await db.query(prune)).rows[0].count, 0);
    await db.query("update analytics.shopify_product_campaign_labels set retain_until=statement_timestamp()-interval '1 second'");
    assert.equal((await db.query(prune)).rows[0].count, 1);
    await makeLoader()(input);
    await db.query("delete from shopify.installations where id=1");
    assert.equal((await db.query(sql)).rows[0].count, 0);
  } finally { await db.close(); }
});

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

async function rehearseQueuedPublication(db, status) {
  const owner = {...datasetStorageFixture().owner, installationId: "1"};
  const fixture = await datasetSourceBindingFixture("google_ads", {owner, googleCurrency: "TRY", googleRevenueMicros: "100000000"});
  const generation = randomUUID();
  const clock = Date.parse("2026-11-02T00:02:00.000Z");
  const now = () => clock;
  const window = {from: "2026-11-01", to: "2026-11-01"};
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
  await db.query("insert into identity.product_identity_mappings values (1,$1,1,1,'gid://shopify/Product/21','verified','2029-12-01')",
    [owner.workspaceId]);

  const factTables = new Set(["pd_facts", "cpd_product_performance_facts", "cpd_product_sales_facts"]);
  let published;
  fixture.hooks.query = async (sql, args) => {
    if (sql === SCHEDULED_DATASET_RECONCILE_SQL) {
      const authority = JSON.parse(args[0]);
      const write = JSON.parse(args[1]);
      const context = JSON.parse(args[2]);
      published = {status: "consumed", operationId: write.operationId, requestDigest: sourcePayloadHash({write, context}),
        revision: 1, consumerReceipt: true, checkpointAdvanced: true, comparison: "matched",
        businessDate: context.businessDate, timeZone: context.timeZone, batchIds: context.batchIds, rowCount: write.rows.length};
      published.digest = sourcePayloadHash(published);
      for (const [index, batchId] of context.batchIds.entries()) {
        await db.query(`insert into evidence.source_batches values
          ($1,1,1,$2,$3,'google_ads',$4,'committed','consumed',$5,'2030-01-01',$6)`, [
          owner.workspaceId, batchId, owner.shopId, JSON.stringify(authority), published.digest,
          JSON.stringify(index === 0 ? {datasetReconciliation: published} : {}),
        ]);
      }
      // Mirror the verified Dataset write into the minimal report-side SQL fixture.
      // One synthetic product identity was proved above for this native product.
      for (const {table, row} of write.rows) {
        assert.ok(factTables.has(table));
        const fact = {...row, workspace_id: owner.workspaceId, installation_id: "1", installation_generation: "1",
          provider_connection_id: owner.connectionId, platform: owner.provider, platform_account_id: owner.accountId,
          retain_until: "2030-01-01", product_mapping_id: 1, advertised_product_mapping_id: 1, sold_product_mapping_id: 1};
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
      assert.equal(order.filter(step => step === "send").length, 2);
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
  const result = await runScheduledRefreshCheck({store, generation, work: {now, saveInitialShopifyReport,
    buildWorkPlan: async () => ({partitionId: "synthetic-first-shopify-publication", workClass: "hourly_hot_window", window, cost,
      limits: {deadlineAt: clock + 60000, requestTimeoutMs: 1000, finishReserveMs: 100, maxRows: cost.rows, maxBytes: cost.bytes}}),
    entitlementVerifier: {async verify() {order.push("entitlement"); return {status: "verified", receipt: {}};}, isCurrent: async () => true},
    readPage: async () => {order.push("source"); return {kind: "complete", payload: {}};},
    validatePage: () => ({complete: true, rows: []}),
    async loadDatasetInputs({claim}) {
      for (const envelope of fixture.envelopes.values()) Object.assign(envelope.receipt.manifest.googleDatasetRead, {
        jobId: claim.id, fence: String(claim.fence), observedAt: "2026-11-02T00:00:00.000Z", completedAt: "2026-11-02T00:01:00.000Z",
      });
      return {...fixture, expectedRevision: 0};
    },
  }});
  assert.equal(result.status, "queue_checked");
  assert.deepEqual(order.slice(0, 6), ["queue", "reserved", "entitlement", "source", "dataset", "dataset-readback"]);
  const {rows: deliveryRows} = await db.query("select state, response_status, visible_at from operations.shopify_report_deliveries");
  if (status === 202) {
    assert.equal(result.work.status, "completed");
    assert.equal(result.work.reservationRetained, false);
    assert.deepEqual(order.slice(6), ["send", "send", "finish"]);
    assert.deepEqual(payloads.map(payload => payload.event_handle.split("_")[1]), ["product", "channel"]);
    for (const payload of payloads) {
      assert.equal(payload.attributes.sales_delta, 10000);
      assert.equal(payload.attributes.ordered_quantity, 2);
      assert.equal(payload.timestamp, "2026-11-01T00:00:00.000Z");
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
    assert.equal(payloads.length, 1);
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
