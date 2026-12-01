import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import test from "node:test";
import {toShopifyReportRow} from "../app/lib/reporting/shopify-report-row.server.js";
import {prepareShopifyReportEvent, sendShopifyReportEvent} from "../app/lib/reporting/shopify-report-event.server.js";
import {diffShopifyReportRevisions} from "../app/lib/reporting/shopify-report-correction.server.js";
const digest = value => createHash("sha256").update(value).digest("hex");
const scope = {
  workspaceId: "00000000-0000-4000-8000-000000000001",
  installationId: "1",
  installationGeneration: "1",
  reportScopeKey: "google-account-1/product",
  businessDate: "2026-11-23",
  currency: "TRY",
};
const shopId = "gid://shopify/Shop/1";
const timestamp = "2026-11-23T12:00:00.000Z";
const logicalRow = digest("google-account-1/product-a/product-b/from");
const initialDigest = digest("first-complete-publication");
const correctedDigest = digest("seventh-day-complete-publication");
const metricFields = new Set(["ordered_quantity", "contributed_quantity", "sales_delta", "contribution_to_sales_amount"]);

// Read the required dimensions from the recorded declarations. The probe checks
// presence separately from the mocked transport and does not send anything.
function missingRequiredFields(schema, eventHandle, attributes) {
  const section = schema.split("[[extensions.events]]")
    .find(block => block.includes(`name = "${eventHandle}"`));
  assert.ok(section, eventHandle);
  const fields = [...section.matchAll(/\[extensions\.events\.dimensions\.(\w+)\][^[]*?optional = false/g)]
    .map(([, field]) => field);
  assert.ok(fields.length > 0, eventHandle);
  return fields.filter(field => !Object.hasOwn(attributes, field)).sort();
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
    set role adstable_owner;
    create table app.workspaces (id uuid primary key, status text);
    create table shopify.installations (id bigint, workspace_id uuid, install_generation bigint, shop_id text, status text);
    create table evidence.source_batches (
      workspace_id uuid, installation_id bigint, installation_generation bigint, id bigint,
      shop_id text, primary_source text, storage_state text, handoff_state text, handoff_receipt text,
      retain_until timestamptz, manifest jsonb,
      primary key (workspace_id, installation_id, installation_generation, id)
    );
    create table analytics.fixture_sales (source_batch_id bigint primary key, sales numeric, quantity numeric);
    reset role;
  `);
  await db.exec(readFileSync(new URL("../supabase/migrations/20261130193237_eo06e_shopify_report_delivery_ledger.sql", import.meta.url), "utf8"));
  await db.exec("set role adstable_owner");
  await db.query("insert into app.workspaces values ($1, 'active')", [scope.workspaceId]);
  await db.query("insert into shopify.installations values (1, $1, 1, $2, 'active')", [scope.workspaceId, shopId]);
}

async function publishFixture(db, batchId, publicationKey, sales) {
  const manifest = {googleDailyReceipt: {digest: publicationKey, businessDate: scope.businessDate}};
  await db.query(`insert into evidence.source_batches
    values ($1, 1, 1, $2, $3, 'google_ads', 'committed', 'consumed', $4, now() + interval '1 day', $5)`,
  [scope.workspaceId, batchId, shopId, publicationKey, JSON.stringify(manifest)]);
  await db.query("insert into analytics.fixture_sales values ($1, $2, 1)", [batchId, sales]);
}

async function loadRow(db, toShopifyReportRow, batchId, dimensions) {
  const {rows: [sale]} = await db.query(
    'select sales::text as "salesValue", quantity::text as "salesQuantity" from analytics.fixture_sales where source_batch_id = $1',
    [batchId],
  );
  const values = toShopifyReportRow({
    ...sale, currency: scope.currency, valueSupport: "supported", valueObservation: "present",
    quantitySupport: "supported", quantityObservation: "present",
  }, {direction: "Contribution From", currency: scope.currency, minorUnitDigits: 2});
  const metrics = Object.fromEntries(Object.entries(values).filter(([field]) => metricFields.has(field)));
  return {rowKey: logicalRow, dimensions: {...dimensions, advertised_sku: values.advertised_sku, sold_sku: values.sold_sku}, metrics};
}

async function run(db) {
  const schema = readFileSync(new URL("../docs/evidence/eo06-shopify-analytics-probe/shopify.extension.toml.example", import.meta.url), "utf8");
  const {rows: [{version}]} = await db.query("select current_setting('server_version') as version");
  assert.match(version, /^17\.5\b/);
  await seed(db);
  await publishFixture(db, 100, initialDigest, "100.00");
  const deliveries = [];
  const results = [];

  async function deliver(event, batchId) {
    const {payload, payloadHash} = prepareShopifyReportEvent(event);
    const owner = [scope.workspaceId, scope.installationId, scope.installationGeneration];
    const {rows: [claim]} = await db.query(
      "select * from operations.claim_shopify_report_delivery($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)",
      [...owner, shopId, batchId, scope.businessDate, event.publicationKey, event.eventHandle,
        event.rowKey, payload.idempotency_key, payloadHash],
    );
    if (claim.decision !== "claimed") return claim.decision;
    const receipt = await sendShopifyReportEvent(event, async candidate => {
      deliveries.push(candidate);
      return Response.json({success: true}, {status: 202});
    });
    assert.equal(receipt.state, "received");
    const {rows: [{recorded}]} = await db.query(
      "select operations.record_shopify_report_delivery($1,$2,$3,$4,$5,$6,$7) as recorded",
      [...owner, receipt.idempotencyKey, claim.new_claim_id, receipt.state, receipt.status],
    );
    assert.equal(recorded, true);
    const {rows: [{visible_at}]} = await db.query(
      "select visible_at from operations.shopify_report_deliveries where idempotency_key = $1", [receipt.idempotencyKey],
    );
    assert.equal(visible_at, null);
    return "received";
  }

  const reportDimensions = {
    product: {product_name: "Product B", platform: "Google", channel: "Keywords"},
    channel: {platform: "Google", channel: "Keywords", interactivity: "Same Channel", interacted_channel: "This Channel"},
  };
  const initialReports = [];
  for (const [report, dimensions] of Object.entries(reportDimensions)) {
    const eventHandle = `adstable-1.ecosystem_${report}_sku_probe`;
    const row = await loadRow(db, toShopifyReportRow, 100, {
      ...dimensions, campaign: "Campaign", contribution_role: "Contribution From",
      sales_role: "Cross Sell", advertised_product: "Product A", sold_product: "Product B",
    });
    const initial = {shopId, eventHandle, timestamp, publicationKey: initialDigest,
      rowKey: logicalRow, attributes: {...row.dimensions, ...row.metrics}};
    assert.deepEqual(missingRequiredFields(schema, eventHandle, prepareShopifyReportEvent(initial).payload.attributes), []);
    assert.equal(await deliver(initial, 100), "received");
    const initialPayload = deliveries.at(-1);
    const {rows: [{recorded}]} = await db.query(
      "select operations.record_shopify_report_visibility($1,$2,$3,$4,$5) as recorded",
      [scope.workspaceId, scope.installationId, scope.installationGeneration, initialPayload.idempotency_key, digest(`fixture-${report}-readback`)],
    );
    assert.equal(recorded, true);
    const before = {...scope, eventHandle, coverage: "complete", reportState: "confirmed",
      publicationKey: initialDigest, rows: [row]};
    const next = {...scope, eventHandle, publicationKey: correctedDigest, previousPublicationKey: initialDigest};
    assert.deepEqual(diffShopifyReportRevisions(before, {...next, coverage: "partial", rows: []}),
      {state: "held", reason: "unconfirmed_or_incomplete", events: []});
    assert.deepEqual(diffShopifyReportRevisions(before, {...next, coverage: "complete", rows: [row]}).events, []);
    initialReports.push({report, before, next, initial, initialPayload});
  }

  await publishFixture(db, 101, correctedDigest, "80.00");
  await db.query("update evidence.source_batches set manifest = manifest || $1::jsonb where id = 100",
    [JSON.stringify({datasetSupersededBy: correctedDigest})]);
  for (const {report, before, next, initial, initialPayload} of initialReports) {
    const row = await loadRow(db, toShopifyReportRow, 101, before.rows[0].dimensions);
    const correction = diffShopifyReportRevisions(before, {...next, coverage: "complete", rows: [row]});
    assert.equal(correction.state, "ready");
    assert.equal(correction.businessDate, scope.businessDate);
    assert.equal(correction.events.length, 1);
    const [change] = correction.events;
    assert.equal(change.attributes.sales_delta, -2000);
    const event = {...initial, ...change, publicationKey: correction.publicationKey};
    const checkedEvent = prepareShopifyReportEvent(event);
    assert.deepEqual(missingRequiredFields(schema, event.eventHandle, checkedEvent.payload.attributes), []);
    const unchanged = report === "product" ? ["contributed_quantity", "ordered_quantity"] : ["contribution_to_sales_amount"];
    for (const field of unchanged) assert.equal(checkedEvent.payload.attributes[field], 0);
    assert.equal(checkedEvent.payload.attributes.sales_delta, -2000);
    assert.equal(await deliver(event, 101), "received");
    const correctionPayload = deliveries.at(-1);
    assert.equal(await deliver(event, 101), "already_recorded");
    assert.equal(await deliver(initial, 100), "source_unavailable");
    assert.equal(correctionPayload.timestamp, initialPayload.timestamp);
    const reportPayloads = deliveries.filter(payload => payload.event_handle === event.eventHandle);
    assert.equal(reportPayloads.length, 2);
    assert.equal(reportPayloads.reduce((sum, payload) => sum + payload.attributes.sales_delta, 0), 8000);
    assert.equal(reportPayloads.reduce((sum, payload) => sum + (payload.attributes.ordered_quantity ?? 0), 0), 1);
    results.push({report, transportCalls: reportPayloads.length, salesMinor: 8000, orderedQuantity: 1,
      missingRequiredFields: [], unchangedFieldsAtZeroFitDeclaration: true});
  }

  const {rows: [{count}]} = await db.query("select count(*)::int as count from operations.shopify_report_deliveries");
  assert.equal(count, 4);
  console.log(JSON.stringify({version, sourceDay: scope.businessDate, correctionMinor: -2000,
    partialAndUnchangedProduceNoEvents: true, repeatBlockedByLedger: true, results}, null, 2));
}

const pglitePath = process.env.ADSTABLE_REPORT_REHEARSAL_PGLITE;
test("Shopify report delivery rehearsal in isolated PostgreSQL 17.5", {
  skip: pglitePath ? false : "Opt-in rehearsal requires an external PGlite 0.3.14 installation",
}, async () => {
  const {PGlite} = await import(pathToFileURL(resolve(pglitePath)).href);
  const db = new PGlite();
  try {
    await run(db);
  } finally {
    await db.close();
  }
});
