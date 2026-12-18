import assert from "node:assert/strict";
import test from "node:test";
import {sourceStoreFixture} from "./fixtures/source-store-fixture.js";
import {createGoogleConversionsReportDelivery} from "../app/lib/reporting/shopify-google-conversions-delivery.server.js";

test("closed Google Shopping Dataset sends Product and Channel Conversions and records four receipts", async () => {
  const owner = {
    workspaceId: "00000000-0000-4000-8000-000000000001", installationId: "11", generation: "1",
    shopId: "gid://shopify/Shop/42", provider: "google_ads", connectionId: "00000000-0000-4000-8000-000000000002",
    accountId: "123",
  };
  const businessDate = "2026-11-01";
  const receipt = {
    revision: 1, status: "consumed", comparison: "matched", consumerReceipt: true, checkpointAdvanced: true,
    jobCompleted: true, digest: "a".repeat(64), operationId: "00000000-0000-4000-8000-000000000003",
    batchIds: ["30", "31"], businessDate, timeZone: "UTC",
  };
  const base = {
    campaign_type: "SHOPPING", root_entity_id: "10", root_entity_name: "Shopping", business_date: businessDate,
    channel_id: "20", channel_type: "ad_group", channel_resolution: "verified",
    product_context: {merchant_id: "99", feed_label: "US", language: null}, source_currency: "USD",
    source_timezone: "UTC", source_completeness: "complete",
  };
  const facts = [["A", "2", "2", "1"], ["B", "4", "6", "3"]].flatMap(([id, clicks, spend, purchase]) => [
    {...base, table_name: "cpd_product_performance_facts", native_product_id: id,
      spend_value: spend, ad_click: clicks, intent_counts: {purchase}},
    {...base, table_name: "cpd_product_sales_facts", native_sold_product_id: id, sales_quantity: "2", sales_value: "12.5"},
  ]);
  const snapshots = new Map(), claims = new Map(), sent = [];
  const database = {async query(sql, params) {
    if (sql.includes("analytics.read_closed_shopify_conversions")) {
      assert.deepEqual(params, [owner.workspaceId, "11", "1", owner.shopId, owner.connectionId, "123",
        businessDate, "UTC", receipt.operationId, receipt.digest, '["30","31"]', "google_ads"]);
      return {rows: [{sourceBatchId: "30", facts}]};
    }
    if (sql.includes("store_shopify_report_snapshot")) {
      const snapshot = JSON.parse(params[0]);
      snapshots.set(snapshot.digest, snapshot);
      return {rows: [{result: "stored"}]};
    }
    if (sql.includes("read_shopify_report_snapshot")) return {rows: [{result: snapshots.get(params[1])}]};
    if (sql.includes("claim_shopify_report_delivery")) {
      const claimId = "00000000-0000-4000-8000-000000000004";
      claims.set(params[9], "dispatching");
      return {rows: [{decision: "claimed", state: "dispatching", claimId}]};
    }
    assert.match(sql, /record_shopify_report_delivery/);
    assert.equal(params[6], 202);
    claims.set(params[3], params[5]);
    return {rows: [{recorded: true}]};
  }};
  const now = () => Date.parse("2026-12-16T00:00:00Z");
  const deliver = createGoogleConversionsReportDelivery({
    database, cipher: sourceStoreFixture().input.cipher, now, resolveShopTimeZone: async () => "UTC",
    async fetchFn(url, init) {
      assert.equal(url, "https://api.shopify.com/app/2026-10/events");
      assert.equal(init.method, "POST");
      assert.equal(init.headers.Authorization, "Bearer SYNTHETIC");
      const payload = JSON.parse(init.body);
      assert.equal(claims.get(payload.idempotency_key), "dispatching");
      assert.equal(payload.shop_id, owner.shopId);
      assert.equal(payload.timestamp, businessDate + "T00:00:00.000Z");
      sent.push(payload);
      return Response.json({success: true}, {status: 202});
    },
  });
  assert.equal(await deliver({owner, receipt, deadlineAt: now() + 10_000, accessToken: "SYNTHETIC", stop() {}}), true);
  assert.equal(snapshots.size, 2);
  assert.equal(claims.size, 4);
  assert.ok([...claims.values()].every(state => state === "received"));
  const rows = grain => sent.filter(event => event.event_handle === "adstable-1." + grain + "_conversions_usd")
    .map(event => event.attributes).sort((a, b) => a.product.localeCompare(b.product));
  assert.deepEqual(rows("product").map(row => [row.product, row.conversion_purchase_count]), [["A", undefined], ["B", undefined]]);
  assert.deepEqual(rows("channel").map(row => [row.product, row.purchase_count]), [["A", undefined], ["B", undefined]]);
  for (const grain of ["product", "channel"]) {
    assert.deepEqual(["click_count", "spend_amount", "quantity_ordered_count", "sales_amount", "sales_after_spend_amount"]
      .map(field => rows(grain).reduce((sum, row) => sum + row[field], 0)), [6, 800, 4, 2500, 1700]);
  }
});
