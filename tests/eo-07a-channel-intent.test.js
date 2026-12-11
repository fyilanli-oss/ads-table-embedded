import assert from "node:assert/strict";
import test from "node:test";
import {projectChannelIntent} from "../app/lib/reporting/channel-intent.server.js";

const channel = (overrides = {}) => ({
  table_name: "channel_intent", business_date: "2026-12-01",
  campaign_type: "SEARCH", root_entity_id: "100", root_entity_name: "Search",
  channel_id: "10", channel_name: "Bracelets", channel_type: "ad_group",
  source_currency: "TRY", source_timezone: "Europe/Istanbul",
  source_completeness: "complete", ...overrides,
});

test("rolls up native Channel event counts before calculating rates", () => {
  const view = projectChannelIntent("google_ads", [
    channel({add_to_cart: "8", checkout: "2", purchase: "1.5"}),
    channel({add_to_cart: "2", checkout: "2", purchase: "0.5"}),
    channel({table_name: "cpd_product_sales_facts", quantity_ordered: "90"}),
  ]);
  assert.deepEqual(view, {status: "available", rows: [{
    platform: "google_ads", businessDate: "2026-12-01", campaignType: "SEARCH", campaignId: "100",
    channelType: "ad_group", channelId: "10", currency: "TRY", sourceTimezone: "Europe/Istanbul",
    campaign: "Search", channelLabel: "Bracelets",
    addToCart: "10", checkout: "4", purchase: "2", productViews: null,
    viewToCartRate: null, cartToCheckoutRate: "0.4", checkoutToPurchaseRate: "0.5", viewToPurchaseRate: null,
  }]});
});

test("preserves observed zero, partial rows and missing rates", () => {
  const {rows} = projectChannelIntent("meta", [
    channel({channel_type: "ad", add_to_cart: "5", checkout: "2", purchase: "1"}),
    channel({channel_type: "ad", add_to_cart: "6", checkout: "4", purchase: "3", source_completeness: "partial"}),
    channel({channel_type: "ad", channel_id: "11", add_to_cart: "0", checkout: "0", purchase: "0"}),
    channel({channel_type: "ad", channel_id: "12", add_to_cart: "2", checkout: null, purchase: null}),
  ]);
  assert.deepEqual(rows.map(row => [row.addToCart, row.checkout, row.purchase, row.cartToCheckoutRate, row.checkoutToPurchaseRate]), [
    [null, null, null, null, null], ["0", "0", "0", null, null], ["2", null, null, null, null],
  ]);
  assert.deepEqual(projectChannelIntent("meta", null), {status: "unavailable", rows: []});
  assert.deepEqual(projectChannelIntent("meta", []), {status: "no_data", rows: []});
  assert.deepEqual(projectChannelIntent("meta", [{table_name: "channel_intent_range_too_wide"}]),
    {status: "range_too_wide", rows: []});
});
