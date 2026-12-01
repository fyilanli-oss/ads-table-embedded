import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import test from "node:test";
import {createSourceEvidenceCipher, sourcePayloadHash} from "../app/lib/database/source-evidence-store.server.js";
import {createShopifyReportDatasetLoader} from "../app/lib/reporting/shopify-report-dataset-loader.server.js";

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

const gitFile = (revision, file) => execFileSync("git", ["show", revision + ":" + file], {encoding: "utf8"});
function draftModule(commit, file) {
  const source = gitFile(commit, "app/lib/reporting/" + file).replace(/from "(\.\.\/database\/[^"]+)"/g,
    (_, path) => "from " + JSON.stringify(new URL(path.replace("../database/", "../app/lib/database/"), import.meta.url).href));
  return import("data:text/javascript;base64," + Buffer.from(source).toString("base64"));
}

async function seed(db) {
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
      sales_quantity numeric, sales_value numeric, source_currency text, metric_support jsonb, observation_state jsonb
    );
    reset role;
  `);
  await db.exec(migration);
  await db.exec(gitFile("1ac13c96885e304f61725af2b693d743a67b6f3b", "supabase/migrations/20261130205325_eo06e_shopify_report_snapshot_storage.sql"));
  await db.exec("set role adstable_owner");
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
    const [{createInitialShopifyReportSnapshotWriter}, {createShopifyReportSnapshotRepository},
      {prepareShopifyReportPublicationSnapshot, readShopifyReportPublicationSnapshot}, {projectShopifyReportDataset},
      {prepareShopifyReportEvent}] = await Promise.all([
      draftModule("01c0061", "shopify-initial-report-snapshot-writer.server.js"),
      draftModule("f253636", "shopify-report-snapshot-repository.server.js"),
      draftModule("9b6f315", "shopify-report-publication-snapshot.server.js"),
      draftModule("ad2df810c574a049437e3db84f5bfcc070742b5a", "shopify-report-row.server.js"),
      draftModule("5bce4fc62d2f675545450a070a1e11e6c1ad4a4b", "shopify-report-event.server.js"),
    ]);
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
