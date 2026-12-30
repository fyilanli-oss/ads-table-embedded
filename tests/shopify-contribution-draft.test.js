import assert from "node:assert/strict";
import test from "node:test";
import {contributionTemplates} from "../app/lib/reporting/contribution-draft.js";
import {projectContributionDraft} from "../app/lib/reporting/shopify-report-row.server.js";

test("Contribution 2.5 preserves the agreed order at both grains", () => {
  const product = ["Product ID", "Product"];
  const channel = ["Platform", "Campaign ID", "Campaign", "Channel ID", "Channel"];
  const tail = ["Contribution Roles", "Related Product ID", "Related Product",
    "Quantity Ordered (From)", "Quantity Ordered (To)"];
  assert.deepEqual(contributionTemplates.product.columns, [...product, ...channel, ...tail]);
  assert.deepEqual(contributionTemplates.channel.columns, [...channel, "Interactivity",
    "Interacted Channel ID", "Interacted Channel", ...product, ...tail]);
});

test("From and To reverse verified product IDs even with identical titles", () => {
  const advertisedProductId = "gid://shopify/Product/11";
  const soldProductId = "gid://shopify/Product/22";
  const products = new Map([advertisedProductId, soldProductId].map(productId =>
    [productId, {productId, state: "verified", title: "Silver Earring"}]));
  const source = {campaignType: "SHOPPING", campaignId: "10", campaignName: "Jewelry",
    channelType: "ad_group", channelId: "20", channelName: "Earrings"};
  const sale = {...source, rowKey: "a".repeat(64), sourceCompleteness: "complete",
    advertisedProductId, soldProductId, advertisedMappingMissing: false, soldMappingMissing: false,
    channelResolution: "verified", salesRole: "Cross-sell", salesQuantity: "2", salesValue: "100",
    currency: "USD", quantitySupport: "supported", quantityObservation: "present",
    valueSupport: "supported", valueObservation: "present"};
  const report = projectContributionDraft({provider: "google_ads", sales: [sale],
    placements: [{...source, productId: soldProductId}]}, {products});
  assert.equal(report.coverage, "complete");
  assert.equal(report.currency, "USD");
  for (const {level, rows} of report.views) {
    assert.equal(rows.length, 2);
    const keys = new Set();
    for (const {dimensions: d, metrics} of rows) {
      assert.equal(d.product, "Silver Earring");
      assert.equal(d.related_product, "Silver Earring");
      keys.add(d.product_id);
      const from = d.contribution_roles === "Contribution From";
      assert.equal(d.product_id, from ? soldProductId : advertisedProductId);
      assert.equal(d.related_product_id, from ? advertisedProductId : soldProductId);
      assert.deepEqual(metrics, {quantity_ordered_from: from ? 2 : 0, quantity_ordered_to: from ? 0 : 2});
      assert.equal(Object.keys(d).length + Object.keys(metrics).length, level === "product" ? 12 : 15);
    }
    assert.equal(keys.size, 2);
  }
});

test("Search stays outside both Contribution drafts when SQL identifies the campaign separately", () => {
  const search = {campaignType: "campaign", campaignId: "30", campaignName: "Search Jewelry",
    channelType: "ad_group", channelId: "31", channelResolution: "verified",
    currency: "USD", salesValue: "100", sourceCompleteness: "complete"};
  const report = projectContributionDraft({
    provider: "google_ads", placements: [], searchChannelSales: [search],
    sales: [{...search, rowKey: "b".repeat(64), advertisedProductId: null,
      soldProductId: "gid://shopify/Product/22", advertisedMappingMissing: false, soldMappingMissing: false,
      salesRole: "Unclassified", salesQuantity: "1", quantitySupport: "supported",
      quantityObservation: "present", valueSupport: "supported", valueObservation: "present"}],
  });
  assert.equal(report.coverage, "complete");
  assert.equal(report.currency, "USD");
  assert.deepEqual(report.views, [{level: "product", rows: []}, {level: "channel", rows: []}]);
});
