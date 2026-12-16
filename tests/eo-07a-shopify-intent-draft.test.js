import assert from "node:assert/strict";
import test from "node:test";
import {projectGoogleIntent, projectChannelIntent} from "../app/lib/reporting/channel-intent.server.js";
import {projectOtherConversionFacts} from "../app/lib/reporting/meta-klaviyo-conversions.server.js";
import {projectShopifyIntentDraft} from "../app/lib/reporting/shopify-intent-draft.server.js";

const day = "2026-12-15";
const proof = {basis: "google_product_delivery", businessDate: day, usesProductCatalog: true};
const base = {business_date: day, source_currency: "USD", source_timezone: "UTC", source_completeness: "complete"};
const nativeFields = row => [row.productViews, row.addToCart, row.checkout, row.purchase];
const ratios = row => [row.viewToCartRate, row.cartToCheckoutRate, row.checkoutToPurchaseRate, row.viewToPurchaseRate];

function googleProduct(campaignType, id, counts, overrides = {}) {
  const shopping = campaignType === "SHOPPING";
  return {...base, platform: "google_ads", campaign_type: campaignType,
    root_entity_id: shopping ? "1" : "2", root_entity_name: shopping ? "Shopping" : "PMax",
    channel_id: shopping ? "11" : "22", channel_name: shopping ? "Ad Group" : "Asset Group",
    channel_type: shopping ? "ad_group" : "asset_group", channel_resolution: "verified",
    table_name: "cpd_product_performance_facts", native_product_id: id,
    catalog_evidence: proof, product_context: {merchant_id: "10", feed_label: "US", language: "en"},
    intent_counts: counts, ...overrides};
}

function draft(google, klaviyo = []) {
  return projectShopifyIntentDraft({
    googleIntent: projectGoogleIntent(google),
    klaviyoChannelIntent: projectChannelIntent("klaviyo", klaviyo),
    klaviyoProducts: projectOtherConversionFacts("klaviyo", klaviyo).product,
  });
}

test("Google Shopping and PMax Intent keep products with no sales or spend and sum product counts by channel", () => {
  const rows = [
    googleProduct("SHOPPING", "101", {add_to_cart: "5", checkout: "2", purchase: "0"}),
    googleProduct("SHOPPING", "102", {add_to_cart: "7", checkout: "4", purchase: "2"}),
    googleProduct("PERFORMANCE_MAX", "201", {add_to_cart: "3.5", checkout: "1", purchase: "1"}),
    googleProduct("PERFORMANCE_MAX", "202", {add_to_cart: "1.5", checkout: "1", purchase: "0"}),
    {...base, table_name: "channel_intent", campaign_type: "SEARCH", root_entity_id: "3", root_entity_name: "Search",
      channel_id: "33", channel_name: "Search Group", channel_type: "ad_group", add_to_cart: "9", checkout: "3", purchase: "1"},
  ];
  const result = draft(rows);
  assert.deepEqual(result.product.map(row => [row.productId, nativeFields(row), ratios(row)]), [
    ["101", [null, "5", "2", "0"], [null, "0.4", "0", null]],
    ["102", [null, "7", "4", "2"], [null, "0.571429", "0.5", null]],
    ["201", [null, "3.5", "1", "1"], [null, "0.285714", "1", null]],
    ["202", [null, "1.5", "1", "0"], [null, "0.666667", "0", null]],
  ]);
  assert.deepEqual(result.channel.map(row => [row.channelId, row.productId, nativeFields(row)]), [
    ["11", "101", [null, "5", "2", "0"]], ["11", "102", [null, "7", "4", "2"]],
    ["22", "201", [null, "3.5", "1", "1"]], ["22", "202", [null, "1.5", "1", "0"]],
    ["33", null, [null, "9", "3", "1"]],
  ]);
  assert.equal(result.channel.filter(row => row.channelId === "11").reduce((n, row) => n + Number(row.addToCart), 0), 12);
  assert.ok(result.product.every(row => row.sku === null && !Object.hasOwn(row, "sales")));
  assert.equal(result.channel.at(-1).product, "Unknown");
  assert.deepEqual(result.channel.map(row => row.channel), ["Ad Group", "Ad Group", "Asset Group", "Asset Group", "Search Group"]);
});

test("incomplete or conflicting Google evidence cannot create misleading Channel totals", () => {
  const good = googleProduct("SHOPPING", "101", {add_to_cart: "5", checkout: "2", purchase: "1"});
  const missingPurchase = googleProduct("SHOPPING", "102", {add_to_cart: "3", checkout: "1"});
  const result = draft([good, missingPurchase]);
  assert.equal(result.product[0].purchase, "1");
  assert.deepEqual(result.channel.map(row => nativeFields(row)), [[null, "5", "2", null], [null, "3", "1", null]]);
  const unproven = googleProduct("SHOPPING", "103", {add_to_cart: "5", checkout: "2", purchase: "1"}, {catalog_evidence: null});
  assert.deepEqual(draft([good, missingPurchase, unproven]).channel, []);
  const conflict = {...good, table_name: "pd_facts", catalog_evidence: {
    basis: "google_ad_product_data", businessDate: day, usesProductCatalog: false,
  }};
  const contradictory = draft([good, missingPurchase, conflict]);
  assert.deepEqual(contradictory, {product: [], channel: []});
});

test("Klaviyo Campaign and Flow keep native channel totals and show only verified product purchases", () => {
  const campaign = {...base, platform: "klaviyo", campaign_type: "campaign", channel_type: "campaign_message",
    root_entity_id: "10", root_entity_name: "Campaign", channel_id: "100"};
  const flow = {...campaign, campaign_type: "flow", channel_type: "flow_message", root_entity_id: "20", root_entity_name: "Flow", channel_id: "200"};
  const sale = (context, id, count) => ({...context, table_name: "cpd_product_sales_facts", channel_resolution: "verified",
    native_sold_product_id: id, quantity_ordered: "3", intent_counts: {purchase: count}});
  const facts = [
    {...campaign, table_name: "channel_intent", add_to_cart: "4", checkout: "2", purchase: "1"},
    {...flow, table_name: "channel_intent", add_to_cart: "0", checkout: "0", purchase: "0"},
    sale(campaign, "201", "1"), sale(campaign, "202", "1"), sale(flow, "203", "0"), sale(flow, "204", undefined),
  ];
  const result = draft([], facts);
  assert.deepEqual(result.product.map(row => [row.productId, nativeFields(row)]), [
    ["201", [null, null, null, "1"]], ["202", [null, null, null, "1"]], ["203", [null, null, null, "0"]],
  ]);
  assert.deepEqual(result.channel.map(row => [row.campaign, row.product, nativeFields(row), ratios(row)]), [
    ["Campaign", "Unknown", [null, "4", "2", "1"], [null, "0.5", "0.5", null]],
    ["Flow", "Unknown", [null, "0", "0", "0"], [null, null, null, null]],
  ]);
});
