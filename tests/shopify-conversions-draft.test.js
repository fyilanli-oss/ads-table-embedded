import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {summarizeConversions} from "../app/lib/reporting/conversion-metrics.server.js";
import {projectGoogleConversionFacts} from "../app/lib/reporting/google-product-conversions.server.js";
import {projectOtherConversionFacts} from "../app/lib/reporting/meta-klaviyo-conversions.server.js";
import {conversionsEventHandles, projectShopifyConversionsDraft} from "../app/lib/reporting/shopify-conversions-draft.server.js";
import {shopifyConversionsDraftTemplates} from "../app/lib/reporting/shopify-conversions-draft-templates.js";

const scope = {
  platform: "meta", businessDate: "2026-12-05", currency: "USD", sourceTimezone: "UTC",
  campaign: "Catalog Sales", campaignId: "c1", campaignType: "SALES",
  channelId: "ad1", channelType: "ad",
};
const row = (extra) => ({...scope, ...extra});

test("USD Product and Channel drafts use Conversion facts once and keep signed results", () => {
  const product = [
    row({productId: "1", click: "80", spend: "100", quantityOrdered: "8", sales: "280", cpc: "1.25", roas: "2.8"}),
    row({productId: "2", click: "40", spend: "60", quantityOrdered: "2.5", sales: "20", cpc: "1.5", roas: "0.333333"}),
  ];
  const channel = [
    row({click: "120", spend: "160", quantityOrdered: "10.5", sales: "300", cpc: "1.333333", roas: "1.875"}),
  ];
  const output = projectShopifyConversionsDraft(summarizeConversions(product, channel), {
    productNames: new Map([["1", "Lotus"], ["2", "Kare Zirkon"]]),
    channelNames: new Map([["ad1", "Bracelets"]]),
  });
  assert.equal(output.product.length, 2);
  assert.equal(output.channel.length, 2, "Shopify generates the subtotal from exactly two children");
  assert.deepEqual(output.channel.map(row => row.eventHandle), Array(2).fill(conversionsEventHandles.channel));
  assert.deepEqual(output.channel.map(row => row.attributes), output.product.map(row => row.attributes));
  assert.deepEqual(output.channel[1].attributes, {
    product: "Kare Zirkon", platform: "Meta", campaign: "Catalog Sales", channel: "Bracelets",
    click_count: 40, spend_amount: 6000, quantity_ordered_count: 2.5,
    sales_amount: 2000, sales_after_spend_amount: -4000,
  });
  assert.equal(output.channel.reduce((sum, row) => sum + row.attributes.sales_amount, 0), 30000);
});

test("non-catalog sales, verified zero and estimated spend retain their distinctions", () => {
  const unknown = row({
    platform: "google_ads", product: "Unknown", productId: null, channelId: "search1",
    click: null, spend: null, quantityOrdered: null, sales: "12",
  });
  const email = row({
    platform: "klaviyo", productId: null, channelId: "email1",
    spend: "0", quantityOrdered: "0", click: "0", sales: "0", spendBasis: "estimated",
  });
  const projected = projectShopifyConversionsDraft(summarizeConversions([unknown, email], [unknown, email]));
  assert.deepEqual(Object.keys(projected.channel[0].attributes), ["product", "platform", "campaign", "channel", "sales_amount"]);
  assert.equal(projected.channel[0].attributes.sales_amount, 1200);
  assert.deepEqual(projected.channel[0].coverage, {cpc: false, roas: false, salesAfterSpend: false, estimatedSpend: false});
  assert.equal(projected.channel[1].attributes.spend_amount, 0);
  assert.equal(projected.channel[1].attributes.sales_after_spend_amount, 0);
  assert.equal(projected.channel[1].coverage.estimatedSpend, true);
});

test("Channel Purchase uses native ad occurrences and does not copy catalog child counts", () => {
  const children = [
    row({productId: "1", quantityOrdered: "2", purchase: "1", sales: "60", click: "5", spend: "20"}),
    row({productId: "2", quantityOrdered: "1", purchase: "1", sales: "40", click: "5", spend: "20"}),
  ];
  const catalogChannel = row({catalogUsage: "catalog", purchase: "1", sales: "100", click: "10", spend: "40"});
  const ad = {
    table_name: "pd_facts", business_date: scope.businessDate, root_entity_id: "c2", root_entity_name: "Video",
    channel_id: "non-catalog", source_currency: "USD", source_timezone: "UTC", source_completeness: "complete",
    sales_quantity: "1", sales_value: "80", ad_click: "20", spend_value: "20",
  };
  for (const [platform, basis, campaignType, channelType, project] of [
    ["meta", "meta_ad_configuration", "SALES", "ad", facts => projectOtherConversionFacts("meta", facts)],
    ["google_ads", "google_ad_product_data", "SEARCH", "ad_group", projectGoogleConversionFacts],
  ]) {
    const native = {...ad, platform, campaign_type: campaignType, channel_type: channelType,
      catalog_evidence: {basis, businessDate: scope.businessDate, usesProductCatalog: false}};
    const nonCatalog = project([native, {...native, channel_id: "verified-zero", sales_quantity: "0"},
      {...native, channel_id: "missing-purchase", sales_quantity: null}]);
    assert.deepEqual(nonCatalog.product, []);
    const output = projectShopifyConversionsDraft(summarizeConversions(children, [catalogChannel, ...nonCatalog.channel]));
    const attrs = output.channel.map(event => event.attributes);
    assert.deepEqual(attrs.map(event => [event.channel, event.quantity_ordered_count, event.purchase_count]), [
      ["ad1", 2, undefined], ["ad1", 1, undefined],
      ["non-catalog", undefined, 1], ["verified-zero", undefined, 0], ["missing-purchase", undefined, undefined],
    ]);
    assert.ok(output.product.every(event => !Object.hasOwn(event.attributes, "purchase_count")));
  }
});

test("draft refuses unsafe precision or mismatched currency", () => {
  assert.throws(() => projectShopifyConversionsDraft({product: [row({currency: "TRY"})], channel: []}), /USD_SCOPE_REQUIRED/);
  assert.throws(() => projectShopifyConversionsDraft({product: [row({spend: "0.001"})], channel: []}), /SUBCENT_spend/);
  assert.throws(() => projectShopifyConversionsDraft({product: [row({quantityOrdered: "9007199254740992"})], channel: []}), /NUMBER_INVALID_quantity/);
});

test("draft queries use the declared USD events, explicit aliases and Sales ordering", () => {
  const schema = readFileSync(new URL("../docs/evidence/eo07a-shopify-conversions-draft/shopify.extension.toml", import.meta.url), "utf8");
  assert.equal((schema.match(/^currency = "USD"$/gm) ?? []).length, 2);
  for (const [index, template] of shopifyConversionsDraftTemplates.entries()) {
    const handle = index === 0 ? conversionsEventHandles.product : conversionsEventHandles.channel;
    assert.ok(schema.includes('name = "' + handle + '"'));
    assert.equal((schema.match(new RegExp('source = \\{ event = "' + handle + '"', "g")) ?? []).length, index === 0 ? 5 : 6);
    assert.match(template.query, /spend \/ click AS cpc,/);
    assert.match(template.query, /sales \/ spend AS roas\n/);
    assert.match(template.query, /WITH GROUP_TOTALS, TOTALS\nDURING yesterday\nORDER BY sales DESC/);
    assert.doesNotMatch(template.query, /sales_per_item/);
  }
  assert.match(shopifyConversionsDraftTemplates[0].query, /^FROM app_events\nSHOW .*\.product,/);
  assert.doesNotMatch(shopifyConversionsDraftTemplates[0].query, /\.purchase,/);
  assert.match(shopifyConversionsDraftTemplates[1].query, /^FROM app_events\nSHOW .*\.platform,/);
  assert.match(shopifyConversionsDraftTemplates[1].query, /\.quantity_ordered,\n  .*\.purchase,/);
});
