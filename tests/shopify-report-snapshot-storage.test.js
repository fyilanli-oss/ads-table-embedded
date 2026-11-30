import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import test from "node:test";
import {createSourceEvidenceCipher, sourcePayloadHash} from "../app/lib/database/source-evidence-store.server.js";
import {createShopifyReportSnapshotRepository} from "../app/lib/reporting/shopify-report-snapshot-repository.server.js";

const migration = readFileSync(new URL("../supabase/migrations/20261130205325_eo06e_shopify_report_snapshot_storage.sql", import.meta.url), "utf8");
const workspace = "00000000-0000-4000-8000-000000000001";
const secondWorkspace = "00000000-0000-4000-8000-000000000002";
const shop = "gid://shopify/Shop/3";
const day = "2026-11-23";
const expiry = "2029-11-24T05:00:00.000Z";
const pub = sourcePayloadHash("first-verified-dataset-publication");

test("the SQL restricts snapshot access and includes both source erasure paths", () => {
  assert.match(migration, /force row level security;/);
  assert.doesNotMatch(migration, /security definer|\bgrant\b/i);
  assert.match(migration, /before delete on evidence\.source_batches/);
  assert.match(migration, /before update of manifest on evidence\.source_batches/);
  assert.match(migration, /source_ids @> array\[old\.id\]/);
  assert.match(migration, /on conflict do nothing/);
});

test("repository binds values and never retries a failed write", async () => {
  const statements = [];
  const binding = {sourceBatchId: "101"};
  const snapshot = {binding, digest: "a".repeat(64), pages: []};
  const database = {query: async (sql, params) => {
    statements.push({sql, params});
    return {rows: [{result: sql.includes(".store_") ? "already_stored" : snapshot}]};
  }};
  const repository = createShopifyReportSnapshotRepository(database);
  assert.equal(await repository.store(snapshot), "already_stored");
  assert.deepEqual(await repository.load(binding, snapshot.digest), snapshot);
  assert.deepEqual(statements[0].params, [JSON.stringify(snapshot)]);
  assert.deepEqual(statements[1].params, [JSON.stringify(binding), snapshot.digest]);
  let attempts = 0;
  const disconnected = createShopifyReportSnapshotRepository({query: async () => { attempts++; throw new Error("result lost"); }});
  await assert.rejects(disconnected.store(snapshot), /result lost/);
  assert.equal(attempts, 1);
});

const pglitePath = process.env.ADSTABLE_REPORT_REHEARSAL_PGLITE;
test("encrypted database round trip, retained old publication, privacy deletion and tenant isolation", {
  skip: pglitePath ? false : "Opt-in isolated replay uses external PGlite 0.3.14",
}, async () => {
  const {PGlite} = await import(pathToFileURL(resolve(pglitePath)).href);
  const db = new PGlite();
  try {
    const cryptoImport = new URL("../app/lib/database/source-evidence-store.server.js", import.meta.url).href;
    const source = execFileSync("git", ["show",
      "9b6f3157bd89cecd037d868aa0e0334dbfa50215:app/lib/reporting/shopify-report-publication-snapshot.server.js",
    ], {encoding: "utf8"}).replace("../database/source-evidence-store.server.js", cryptoImport);
    const {prepareShopifyReportPublicationSnapshot, readShopifyReportPublicationSnapshot} =
      await import("data:text/javascript;base64," + Buffer.from(source).toString("base64"));
    const {rows: [{version}]} = await db.query("select current_setting('server_version') as version");
    assert.match(version, /^17\.5\b/);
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
      set role adstable_owner;
      create table app.workspaces (id uuid primary key, status text);
      create table shopify.installations (id bigint, workspace_id uuid, install_generation bigint, shop_id text, status text);
      create table evidence.source_batches (
        workspace_id uuid, installation_id bigint, installation_generation bigint, id bigint,
        shop_id text, primary_source text, authority jsonb, storage_state text, handoff_state text, handoff_receipt text,
        retain_until timestamptz, manifest jsonb,
        primary key (workspace_id, installation_id, installation_generation, id)
      );
      reset role;
    `);
    await db.exec(migration);
    await db.exec("set role adstable_owner");
    await db.query("insert into app.workspaces values ($1,'active'), ($2,'active')", [workspace, secondWorkspace]);
    await db.query("insert into shopify.installations values (1,$1,2,$3,'active'), (2,$2,2,$4,'active')",
      [workspace, secondWorkspace, shop, "gid://shopify/Shop/4"]);
    const owners = [
      {workspaceId: workspace, installationId: "1", shopId: shop},
      {workspaceId: secondWorkspace, installationId: "2", shopId: "gid://shopify/Shop/4"},
    ];
    for (const [index, owner] of owners.entries()) {
      const anchor = 101 + index * 10;
      const receipt = {digest: pub, businessDate: day, status: "consumed", consumerReceipt: true,
        checkpointAdvanced: true, comparison: "matched", batchIds: [String(anchor), String(anchor + 1)]};
      const {provider, manifest} = index === 0
        ? {provider: "google_ads", manifest: {googleDailyReceipt: receipt}}
        : {provider: "klaviyo", manifest: {datasetReconciliation: receipt}};
      await db.query(`insert into evidence.source_batches values
        ($1,$2,2,$3,$5,$10,$6,'committed','consumed',$7,$8,$9),
        ($1,$2,2,$4,$5,$10,$6,'committed','consumed',$7,$8,'{}')`,
      [owner.workspaceId, owner.installationId, anchor, anchor + 1, owner.shopId,
        JSON.stringify(owner), pub, expiry, JSON.stringify(manifest), provider]);
    }
    const cipher = createSourceEvidenceCipher({keys: new Map([[1, Buffer.alloc(32, 19)]]), activeVersion: 1, forbiddenKeys: []});
    const rows = [{
      rowKey: sourcePayloadHash("product-a"), dimensions: {sold_product: "Silver ring"},
      metrics: {ordered_quantity: 1, contributed_quantity: 0, sales_delta: 10000, contribution_to_sales_amount: 0},
    }];
    const repository = createShopifyReportSnapshotRepository(db);
    const snapshots = owners.map((owner, index) => prepareShopifyReportPublicationSnapshot({
      publication: {...owner, installationGeneration: "2", sourceBatchId: String(101 + index * 10),
        businessDate: day, currency: "TRY", eventHandle: "adstable-1.ecosystem_product_sku_probe",
        publicationKey: pub, reportScopeKey: sourcePayloadHash("google/account-1"), retainUntil: expiry, coverage: "complete"},
      rows, cipher, now: "2026-11-24T05:00:00.000Z",
    }));
    const [snapshot, other] = snapshots;
    assert.equal(await repository.store({
      ...snapshot, binding: {...snapshot.binding, publicationKey: "1".repeat(64)},
    }), "source_unavailable");
    await db.query("update evidence.source_batches set handoff_receipt = $1 where workspace_id = $2 and id = 102",
      ["2".repeat(64), workspace]);
    assert.equal(await repository.store(snapshot), "source_unavailable");
    await db.query("update evidence.source_batches set handoff_receipt = $1 where workspace_id = $2 and id = 102",
      [pub, workspace]);
    assert.equal(await repository.store(snapshot), "stored");
    assert.equal(await repository.store(other), "stored");
    assert.equal(await repository.store(snapshot), "already_stored");
    assert.equal(await repository.store({...snapshot, digest: "f".repeat(64)}), "conflict");
    assert.equal(await repository.load(other.binding, snapshot.digest), null);
    await assert.rejects(repository.store({...snapshot, pages: [{...snapshot.pages[0], raw: "cleartext"}]}), /PAGES_INVALID/);

    await db.query(`update evidence.source_batches set manifest = manifest || '{"datasetSupersededBy":"second-revision"}'
      where workspace_id = $1`, [workspace]);
    assert.equal(await repository.store(snapshot), "source_unavailable");
    const stored = await repository.load(snapshot.binding, snapshot.digest);
    assert.doesNotMatch(JSON.stringify(stored), /Silver ring/);
    const readback = readShopifyReportPublicationSnapshot({publication: {...snapshot.binding, coverage: "complete"},
      expectedDigest: snapshot.digest, snapshot: stored, cipher, now: "2026-11-30T05:00:00.000Z"});
    assert.deepEqual(readback.rows, rows);
    assert.equal(8000 - readback.rows[0].metrics.sales_delta, -2000);
    assert.equal(readback.reportState, undefined);

    // Both branches erase via a non-anchor dependency.
    await db.query(`update evidence.source_batches set manifest = manifest || '{"privacyRedacted":true}'
      where workspace_id = $1 and id = 102`, [workspace]);
    assert.equal(await repository.load(snapshot.binding, snapshot.digest), null);
    assert.deepEqual(await repository.load(other.binding, other.digest), other);
    await db.query("delete from evidence.source_batches where workspace_id = $1 and id = 112", [secondWorkspace]);
    assert.equal(await repository.load(other.binding, other.digest), null);
    assert.deepEqual((await db.query("select count(*)::int as count from operations.shopify_report_snapshots")).rows, [{count: 0}]);
    await db.exec("reset role");
    const {rows: [grants]} = await db.query(`select
      has_table_privilege('adstable_runtime','operations.shopify_report_snapshots','SELECT') as runtime_read,
      has_function_privilege('authenticated','operations.store_shopify_report_snapshot(jsonb)','EXECUTE') as authenticated_write`);
    assert.deepEqual(grants, {runtime_read: false, authenticated_write: false});
  } finally {
    await db.close();
  }
});
