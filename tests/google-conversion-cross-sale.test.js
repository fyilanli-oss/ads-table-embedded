import test from "node:test";
import assert from "node:assert/strict";
import {projectGoogleConversionFacts} from "../app/lib/reporting/google-product-conversions.server.js";
import {summarizeConversions} from "../app/lib/reporting/conversion-metrics.server.js";
import {projectShopifyConversionsDraft} from "../app/lib/reporting/shopify-conversions-draft.server.js";

const measures = r => [r.click, r.spend, r.cpc, r.quantityOrdered, r.sales, r.salesAfterSpend, r.roas];
for (const type of ["PERFORMANCE_MAX", "SHOPPING"]) {
  test("C3 " + type + " direct and cross-sales follow the sold parent, advertising cost stays on its own offer", () => {
    const pmax = type === "PERFORMANCE_MAX";
    const products = [
      ["1001", "Silver Necklace", "11", "Silver Collection", "21", "Necklaces & Bracelets", "10", "20"],
      ["1003", "Silver Earring", "11", "Silver Collection", "22", "Earrings", "6", "12"],
      ["1004", "Silver Ring", "12", "Jewelry Collection", "23", "Rings", "4", "8"],
    ];
    const expected = [
      ["10", "20", "2", "2", "120", "100", "6"],
      ["6", "12", "2", "3", "120", "108", "10"],
      ["4", "8", "2", "1", "40", "32", "5"],
    ];
    const offer = index => "shopify_US_" + products[index][0] + "_" + (2001 + index);
    const base = (source, sold = source) => ({
      campaign_type: type, business_date: "2026-12-14", root_entity_id: products[source][2],
      root_entity_name: products[source][3], channel_id: products[source][4],
      channel_type: pmax ? "asset_group" : "ad_group", channel_resolution: "verified",
      source_currency: "USD", source_timezone: "UTC", source_completeness: "complete",
      verified_shopify_product_id: "gid://shopify/Product/" + products[sold][0],
      verified_shopify_product_title: products[sold][1],
      product_context: {merchant_id: "99", feed_label: "US", content_language: "en"},
    });
    const facts = [];
    for (const [source, sold, units, value] of [[0,0,"2","120"], [0,1,"1","40"], [1,1,"2","80"], [0,2,"1","40"]]) {
      facts.push({...base(source, sold), table_name: "cpd_product_sales_facts",
        native_advertised_product_id: offer(source), native_sold_product_id: offer(sold),
        sales_quantity: units, sales_value: value});
    }
    for (const [i, product] of products.entries()) {
      facts.push({...base(i), table_name: "channel_intent", channel_name: product[5]});
      facts.push({...base(i), table_name: "cpd_product_performance_facts", native_product_id: offer(i),
        ad_click: product[6], spend_value: product[7], ...(pmax ? {channel_resolution: "unresolved",
          channel_id: null, channel_type: null, pmax_click_asset_group_id: product[4], pmax_spend_asset_group_id: product[4]} : {})});
    }
    const original = structuredClone(facts);
    const {product, channel} = projectGoogleConversionFacts(facts);
    assert.deepEqual(facts, original);
    const report = summarizeConversions(product, channel);
    const draft = projectShopifyConversionsDraft(report, {includeIntent: false});
    for (const level of ["product", "channel"]) {
      assert.equal(report[level].length, 3);
      assert.equal(draft[level].length, 3);
      for (const [i, [id, title, campaignId, campaign, group, name]] of products.entries()) {
        const row = report[level].find(r => r.channelId === group);
        assert.equal(row.campaignId, campaignId);
        assert.deepEqual(measures(row), expected[i]);
        const children = level === "product" ? [row] : row.products;
        assert.equal(children.length, 1);
        assert.equal(children[0].productId, "gid://shopify/Product/" + id);
        assert.deepEqual(measures(children[0]), expected[i]);
        const a = draft[level].find(e => e.attributes.product === title).attributes;
        assert.deepEqual([a.platform, a.campaign, a.channel], ["Google Ads", campaign, name]);
        const [click, spend, , units, sales, net] = expected[i].map(Number);
        assert.deepEqual([a.click_count, a.spend_amount, a.quantity_ordered_count, a.sales_amount, a.sales_after_spend_amount],
          [click, spend * 100, units, sales * 100, net * 100]);
      }
      assert.deepEqual(report.totals[level].map(measures), [["20", "40", "2", "6", "280", "240", "7"]]);
    }
  });
}
