import assert from "node:assert/strict";
import test from "node:test";
import {createSourceEvidenceCipher, sourcePayloadHash} from "../app/lib/database/source-evidence-store.server.js";
import {
  prepareShopifyReportPublicationSnapshot, readShopifyReportPublicationSnapshot,
} from "../app/lib/reporting/shopify-report-publication-snapshot.server.js";

const cipher = createSourceEvidenceCipher({keys: new Map([[1, Buffer.alloc(32, 19)]]), activeVersion: 1, forbiddenKeys: []});
const publication = {
  workspaceId: "00000000-0000-4000-8000-000000000001",
  installationId: "1",
  installationGeneration: "2",
  sourceBatchId: "101",
  shopId: "gid://shopify/Shop/3",
  reportScopeKey: sourcePayloadHash(["google_ads", "account-7"]),
  eventHandle: "adstable-1.ecosystem_product_sku_probe",
  businessDate: "2026-11-23",
  currency: "TRY",
  publicationKey: sourcePayloadHash("first-verified-dataset-publication"),
  coverage: "complete",
  retainUntil: "2029-11-24T05:00:00.000Z",
};
const initialRead = "2026-11-24T05:00:00.000Z";
const correctionRead = "2026-11-30T05:00:00.000Z";

function row(id, sales = 10000) {
  return {
    rowKey: sourcePayloadHash(["campaign-4", id, "from"]),
    dimensions: {sold_product: "Silver ring", sold_sku: null, channel: "Catalog", contribution_role: "Contribution From"},
    metrics: {ordered_quantity: 1, contributed_quantity: 0, sales_delta: sales, contribution_to_sales_amount: null},
  };
}

function prepare(rows = [row("a")], options = {}) {
  return prepareShopifyReportPublicationSnapshot({publication, rows, cipher, now: initialRead, ...options});
}

function read(snapshot, options = {}) {
  return readShopifyReportPublicationSnapshot({
    publication, expectedDigest: snapshot.digest, snapshot, cipher, now: correctionRead, ...options,
  });
}

test("the seven-day read returns the earlier exact report row from a persisted-style round trip", () => {
  const firstRow = row("a");
  const snapshot = prepare([{...firstRow, unrelated: "Raw data outside the report"}]);
  const stored = JSON.parse(JSON.stringify(snapshot));
  assert.doesNotMatch(JSON.stringify(stored), /Silver ring|Raw data outside the report/);
  const result = read(stored);
  assert.deepEqual(result, {...publication, rows: [firstRow]});
  assert.equal(8000 - result.rows[0].metrics.sales_delta, -2000);
  assert.equal(result.reportState, undefined);
});

test("row order is canonical and multipart snapshots bind every page", () => {
  const rows = Array.from({length: 1001}, (_, index) => row(String(index), index));
  const first = prepare(rows);
  const second = prepare(rows.toReversed());
  assert.equal(first.pages.length, 2);
  assert.equal(first.digest, second.digest);
  assert.notDeepEqual(first.pages, second.pages);
  assert.equal(read(first).rows.length, 1001);
  assert.throws(() => read({...first, pages: first.pages.toReversed()}), /READBACK_INVALID/);
  assert.throws(() => read({...first, pages: first.pages.slice(0, 1)}), /READBACK_INVALID/);
});

test("wrong retained digest, modified ciphertext or a changed authority cannot open a snapshot", () => {
  const snapshot = prepare();
  const [page] = snapshot.pages;
  const tampered = {...page, ciphertext: (page.ciphertext[0] === "f" ? "e" : "f") + page.ciphertext.slice(1)};
  assert.throws(() => read({...snapshot, pages: [tampered]}), /ENVELOPE_INVALID/);
  assert.throws(() => read(snapshot, {expectedDigest: "f".repeat(64)}), /READBACK_INVALID/);
  const changedBindings = {
    workspaceId: "00000000-0000-4000-8000-000000000002",
    installationId: "7", installationGeneration: "3", sourceBatchId: "102", shopId: "gid://shopify/Shop/4",
    publicationKey: "a".repeat(64), reportScopeKey: "b".repeat(64), businessDate: "2026-11-24",
    currency: "USD", eventHandle: "adstable-1.ecosystem_channel_sku_probe", retainUntil: "2029-11-25T05:00:00.000Z",
  };
  for (const [field, value] of Object.entries(changedBindings)) {
    assert.throws(() => read(snapshot, {publication: {...publication, [field]: value}}), /READBACK_INVALID/, field);
  }
});

test("empty verified data is usable, partial and expired data cannot be saved or reused", () => {
  const empty = prepare([]);
  assert.equal(empty.pages.length, 1);
  assert.deepEqual(read(empty).rows, []);
  assert.throws(() => prepare([], {publication: {...publication, coverage: "partial"}}), /SNAPSHOT_PARTIAL/);
  assert.throws(() => read(empty, {publication: {...publication, coverage: "partial"}}), /READBACK_INVALID/);
  assert.throws(() => prepare([], {now: publication.retainUntil}), /BINDING_INVALID/);
  assert.throws(() => read(empty, {now: publication.retainUntil}), /BINDING_INVALID/);
});

test("duplicates, undeclared dimensions and lossy metric values are rejected", () => {
  const sale = row("same");
  assert.throws(() => prepare([sale, sale]), /DUPLICATE_ROW/);
  assert.throws(() => prepare([{...sale, dimensions: {randomField: "x"}}]), /ROW_INVALID/);
  assert.throws(() => prepare([row("fractional", 1.1)]), /ROW_INVALID/);
});
