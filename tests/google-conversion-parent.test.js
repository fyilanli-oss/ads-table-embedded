import assert from "node:assert/strict";
import test from "node:test";
import {projectGoogleIntent} from "../app/lib/reporting/channel-intent.server.js";
import {projectGoogleConversionFacts} from "../app/lib/reporting/google-product-conversions.server.js";
import {summarizeConversions} from "../app/lib/reporting/conversion-metrics.server.js";
import {projectShopifyConversionsDraft} from "../app/lib/reporting/shopify-conversions-draft.server.js";

const parent = "gid://shopify/Product/123";
const names = {"20":"Shopping Bracelets","40":"Summer Bracelets","81":"Jewelry Search","82":"Brand Search"};
const day = "2026-12-10";
const variants = [
  ["shopify_US_123_456", "5", "10", "1", "2", "30"],
  ["shopify_US_123_457", "10", "20", "2", "3", "90"],
];

function normalFacts(twoSearchParents = false, pricing = null) {
  const facts = [];
  for (const [campaign, group, type, catalog] of [
    ["10", "20", "SHOPPING", true], ["11", "40", "PERFORMANCE_MAX", true],
    ["12", "81", "SEARCH", true], ["13", "82", "SEARCH", false],
  ]) {
    const base = {
      campaign_type: type, business_date: day, root_entity_id: campaign, root_entity_name: type + " " + campaign,
      channel_id: group, channel_type: type === "PERFORMANCE_MAX" ? "asset_group" : "ad_group",
      channel_resolution: "verified", source_currency: "USD", source_timezone: "UTC", source_completeness: "complete",
    };
    facts.push({...base,table_name:"channel_intent",channel_name:names[group]});
    if (type === "SEARCH") facts.push({...base, table_name: "pd_facts", ad_click: "15", spend_value: "30",
      sales_quantity: "3", sales_value: pricing?.total ?? "120", catalog_evidence: {businessDate: day, usesProductCatalog: catalog,
        basis: catalog ? "google_search_campaign_feed" : "google_ad_product_data"}});
    if (!catalog && !twoSearchParents) continue;
    for (const [id, clicks, spend, purchase, units, sales] of variants) {
      const second = twoSearchParents && type === "SEARCH" && id.endsWith("_457");
      const offer = {...base, verified_shopify_product_id: second ? "gid://shopify/Product/124" : parent,
        verified_shopify_product_title: second ? "Silver Earring" : "Lotus Bracelet",
        product_context: {merchant_id: "99", feed_label: "US", content_language: "en"}};
      if (type !== "SEARCH") facts.push({...offer, table_name: "cpd_product_performance_facts", native_product_id: id,
        ...(type === "PERFORMANCE_MAX" ? {channel_resolution: "unresolved", channel_type: null, channel_id: null,
          pmax_spend_asset_group_id: group, pmax_click_asset_group_id: group, pmax_purchase_asset_group_id: group} : {}),
        catalog_evidence: {basis: "google_product_delivery", businessDate: day, usesProductCatalog: true},
        ad_click: clicks, spend_value: spend, intent_counts: {add_to_cart: "4", checkout: "3", purchase,
          ...(type === "PERFORMANCE_MAX" ? {asset_group_id: group} : {})}, pmax_purchase_report: type === "PERFORMANCE_MAX"});
      facts.push({...offer, table_name: "cpd_product_sales_facts", native_sold_product_id: second ? "shopify_US_124_457" : id,
        sales_quantity: units, sales_value: type === "SEARCH" && pricing ? pricing.amount : sales});
    }
  }
  return facts;
}

function checkParents(facts) {
  const {product, channel} = projectGoogleConversionFacts(facts);
  const summary = summarizeConversions(product, channel);
  const measures = r => [r.click, r.spend, r.cpc, r.quantityOrdered, r.purchase, r.sales, r.salesAfterSpend, r.roas];
  const totals = ["15", "30", "2", "5", "3", "120", "90", "4"];
  assert.equal(product.length, 3);
  assert.equal(channel.length, 4);
  for (const id of ["20", "40", "81", "82"]) {
    const group = summary.channel.find(r => r.channelId === id);
    assert.deepEqual(measures(group), id === "82" ? ["15","30","2",null,"3","120","90","4"] : totals);
    assert.equal(group.products.length, id === "82" ? 0 : 1);
    if (id === "82") continue;
    const [item] = group.products;
    assert.equal(item.productId, parent);
    assert.deepEqual(measures(item), id === "81" ? [null,null,null,"5",null,"120",null,null] : totals);
  }
  const googleProductIntent = projectGoogleIntent(facts, {resolvePmaxIntentGroup: true}).product;
  const draft = projectShopifyConversionsDraft({...summary, googleProductIntent}, {includeRowKeys: true});
  assert.equal(draft.unmatchedProductIntent, undefined);
  assert.equal(draft.product.length, 3);
  assert.equal(draft.channel.length, 4);
  assert.deepEqual(draft.product.map(r => r.attributes.channel).sort(), [names["20"],names["40"],names["81"]].sort());
  assert.deepEqual(draft.channel.map(r => r.attributes.channel).sort(), Object.values(names).sort());
  for (const {attributes:a} of draft.channel) {
    assert.equal(a.product, a.channel === names["82"] ? "Unknown" : "Lotus Bracelet");
    assert.equal(a.quantity_ordered_count, a.channel === names["82"] ? undefined : 5);
  }
  assert.equal(new Set(draft.product.map(r => r.rowKey)).size, 3);
  for (const {attributes: a} of draft.product) {
    assert.deepEqual([a.product, a.quantity_ordered_count, a.sales_amount], ["Lotus Bracelet", 5, 12000]);
    if (a.channel !== names["81"]) assert.deepEqual([a.click_count, a.spend_amount, a.conversion_purchase_count,
      a.sales_after_spend_amount, a.purchase_count, a.add_to_cart_count, a.checkout_count], [15, 3000, 3, 9000, 3, 8, 6]);
  }
  for (const {attributes: a} of draft.channel) {
    assert.deepEqual([a.click_count, a.spend_amount, a.purchase_count, a.sales_amount, a.sales_after_spend_amount],
      [15, 3000, 3, 12000, 9000]);
  }
}

test("Google verified variants roll up once per parent and Channel in Shopping, PMax and Search", () => {
  checkParents(normalFacts());
});

test("Google verified Search parents keep distinct sales and one set of Channel metrics", () => {
  const facts = normalFacts(true);
  const {product, channel} = projectGoogleConversionFacts(facts);
  const summary = summarizeConversions(product, channel);
  const draft = projectShopifyConversionsDraft(summary, {includeRowKeys:true});
  assert.equal(new Set(draft.channel.map(event => event.rowKey)).size, 8);
  for (const name of [names["81"], names["82"]]) {
    const rows = grain => draft[grain].map(event => event.attributes).filter(row => row.channel === name);
    const [control, ...children] = rows("channel");
    assert.equal(control.product, "Channel only");
    assert.deepEqual([control.click_count, control.spend_amount, control.purchase_count,
      control.sales_after_spend_amount, control.sales_amount, control.quantity_ordered_count],
      [15, 3000, 3, 9000, undefined, undefined]);
    assert.deepEqual(children, rows("product"));
    assert.deepEqual(children.map(a => [a.product, a.quantity_ordered_count, a.sales_amount]).sort(),
      [["Lotus Bracelet", 2, 3000], ["Silver Earring", 3, 9000]]);
    const group = summary.channel.find(r => names[r.channelId] === name);
    assert.deepEqual([group.quantityOrdered, group.sales, group.cpc, group.roas], ["5", "120", "2", "4"]);
  }
});

test("Google verified Search parents reconcile decimal USD sales on both levels", () => {
  for (const [amount, total, cents] of [["1.005", "2.01", 201], ["1.004", "2.008", 201]]) {
    const facts = normalFacts(true, {amount, total});
    const {product, channel} = projectGoogleConversionFacts(facts);
    const draft = projectShopifyConversionsDraft(summarizeConversions(product, channel));
    for (const name of [names["81"], names["82"]]) {
      const byProduct = grain => draft[grain].map(event => event.attributes)
        .filter(row => row.channel === name && row.sales_amount != null)
        .map(row => [row.product, row.sales_amount]).sort();
      const items = byProduct("channel");
      assert.deepEqual(items.map(([name]) => name), ["Lotus Bracelet", "Silver Earring"]);
      assert.deepEqual(items, byProduct("product"));
      assert.equal(items[0][1] + items[1][1], cents);
    }
  }
});
