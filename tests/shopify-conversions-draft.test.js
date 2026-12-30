import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {summarizeConversions} from "../app/lib/reporting/conversion-metrics.server.js";
import {projectGoogleConversionFacts} from "../app/lib/reporting/google-product-conversions.server.js";
import {projectOtherConversionFacts} from "../app/lib/reporting/meta-klaviyo-conversions.server.js";
import {conversionsEventHandles, projectShopifyConversionsDraft} from "../app/lib/reporting/shopify-conversions-draft.server.js";
import {validateConversionsReportFields} from "../app/lib/reporting/shopify-initial-report-schema.server.js";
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

test("Channel Conversions omits Purchase for catalog and non-catalog ads", () => {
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
      ...(platform === "google_ads" ? [] : [["non-catalog", undefined, undefined], ["verified-zero", undefined, undefined], ["missing-purchase", undefined, undefined]]),
    ]);
    assert.ok(output.product.every(event => !Object.hasOwn(event.attributes, "purchase_count")));
  }
});

test("Meta Product retains Purchase only for Intent", () => {
  const product = [
    row({catalogUsage: "catalog", productId: "1", purchase: "2", quantityOrdered: "7"}),
    row({catalogUsage: "catalog", productId: "2", purchase: "0"}),
    row({catalogUsage: "catalog", productId: "3", purchase: null}),
    row({catalogUsage: "unknown", productId: "4", purchase: "9"}),
    row({catalogUsage: "catalog", platform: "google_ads", productId: "5", purchase: "6"}),
    row({catalogUsage: "catalog", platform: "klaviyo", productId: "6", purchase: "8"}),
  ];
  const summary = summarizeConversions(product, []);
  summary.metaProductIntent = {rows: [row({productId: "1", purchase: "1"})]};
  const result = projectShopifyConversionsDraft(summary);
  assert.deepEqual(result.product.map(({attributes}) => attributes.conversion_purchase_count), Array(6).fill(undefined));
  assert.equal(result.product[0].attributes.quantity_ordered_count, 7);
  assert.equal(result.product[0].attributes.purchase_count, 1);
  assert.ok(result.channel.every(({attributes}) => !Object.hasOwn(attributes, "conversion_purchase_count")));
});

test("Google Shopping and PMax retain Purchase upstream and omit it in Conversions", () => {
  const base = {platform: "google_ads", business_date: scope.businessDate, root_entity_name: "Retail",
    channel_resolution: "verified", source_currency: "USD", source_timezone: "UTC", source_completeness: "complete"};
  const performance = (campaignType, product, count, completeness = "complete") => ({
    ...base, table_name: "cpd_product_performance_facts", campaign_type: campaignType, root_entity_id: campaignType,
    channel_type: campaignType === "SHOPPING" ? "ad_group" : "asset_group", channel_id: campaignType + "-1",
    product_context: {merchant_id: "99", feed_label: "US", language: "en"}, native_product_id: product,
    source_completeness: completeness, intent_counts: count === undefined ? null : {purchase: count}, ad_click: "2", spend_value: "10",
  });
  const sale = (fact, sold = fact.native_product_id) => ({...fact, table_name: "cpd_product_sales_facts",
    native_product_id: null, native_sold_product_id: sold, sales_quantity: "7", quantity_ordered: "7",
    sales_value: "60", spend_value: null, ad_click: null, intent_counts: null});
  const shopping = performance("SHOPPING", "shopping-product", "2");
  const pmax = performance("PERFORMANCE_MAX", "pmax-advertised", "1.5");
  const report = projectGoogleConversionFacts([
    shopping, sale(shopping), pmax, sale(pmax, "pmax-sold"), performance("PERFORMANCE_MAX", "zero", "0"),
    performance("SHOPPING", "missing", undefined), performance("SHOPPING", "partial", "9", "partial"),
    performance("SHOPPING", "duplicated", "1"), performance("SHOPPING", "duplicated", "1"),
  ]);
  const summary = summarizeConversions(report.product, report.channel);
  const output = projectShopifyConversionsDraft(summary);
  const product = id => output.product.find(({attributes}) => attributes.product === id).attributes;
  assert.deepEqual([product("shopping-product").conversion_purchase_count, product("shopping-product").quantity_ordered_count,
    product("shopping-product").sales_amount], [undefined, 7, 6000]);
  assert.deepEqual([product("pmax-advertised").conversion_purchase_count, product("pmax-advertised").quantity_ordered_count,
    product("pmax-sold").conversion_purchase_count, product("pmax-sold").quantity_ordered_count], [undefined, undefined, undefined, 7]);
  assert.equal(product("zero").conversion_purchase_count, undefined);
  for (const id of ["missing", "partial", "duplicated"]) assert.equal(Object.hasOwn(product(id), "conversion_purchase_count"), false);
  assert.equal(summary.totals.product[0].purchase, "3.5");
  assert.deepEqual(summary.channel.map(row => [row.campaignType, row.purchase]), [["SHOPPING", "2"], ["PERFORMANCE_MAX", null]]);
  assert.deepEqual(output.channel.filter(({attributes}) => Object.hasOwn(attributes, "purchase_count"))
    .map(({attributes}) => [attributes.channel, attributes.purchase_count]), []);
});

test("Klaviyo Conversions exports units without reintroducing purchase counts", () => {
  const campaign = {
    platform: "klaviyo", business_date: scope.businessDate, root_entity_id: "campaign-1", root_entity_name: "Launch",
    campaign_type: "campaign", channel_type: "campaign_message", channel_id: "launch", channel_resolution: "verified",
    source_currency: "USD", source_timezone: "UTC", source_completeness: "complete",
  };
  const flow = {...campaign, root_entity_id: "flow-1", root_entity_name: "Flow", campaign_type: "flow", channel_type: "flow_message"};
  const facts = [
    {...campaign, table_name: "pd_facts", sales_quantity: "2", sales_value: "100"},
    {...campaign, table_name: "cpd_product_sales_facts", native_sold_product_id: "silver", quantity_ordered: "3", sales_value: "60", intent_counts: {purchase: "2"}},
    {...campaign, table_name: "cpd_product_sales_facts", native_sold_product_id: "gold", quantity_ordered: "1", sales_value: "40", intent_counts: {purchase: "1"}},
    {...flow, channel_id: "zero", table_name: "pd_facts", sales_quantity: "0", sales_value: "0"},
    {...flow, channel_id: "missing", table_name: "pd_facts", sales_quantity: null, sales_value: "10"},
  ];
  const projected = projectOtherConversionFacts("klaviyo", facts);
  const summary = summarizeConversions(projected.product, projected.channel);
  const result = projectShopifyConversionsDraft(summary);
  assert.deepEqual(result.channel.map(({attributes: a}) => [a.channel, a.product, a.quantity_ordered_count, a.purchase_count]), [
    ["launch", "silver", 3, undefined], ["launch", "gold", 1, undefined],
    ["zero", "Unknown", undefined, undefined], ["missing", "Unknown", undefined, undefined],
  ]);
  assert.ok([...result.product, ...result.channel].every(({attributes}) =>
    !Object.hasOwn(attributes, "conversion_purchase_count")));
  assert.deepEqual(result.product.map(({attributes: a}) => [a.product, a.quantity_ordered_count]), [
    ["silver", 3], ["gold", 1], ["Unknown", undefined], ["Unknown", undefined],
  ]);
});

test("Klaviyo Campaign and Flow Conversions rows share names and pass the event validator", () => {
  const cases = [
    {kind: "campaign", id: "campaign-1", name: "Launch", message: "campaign-message", product: "101", spend: 60, sales: 75, quantity: 3},
    {kind: "flow", id: "flow-1", name: "Welcome", message: "flow-message", product: "102", spend: 40, sales: 50, quantity: 2},
  ];
  const facts = cases.flatMap(({kind, id, name, message, product, spend, sales, quantity}) => {
    const identity = {
      platform: "klaviyo", business_date: scope.businessDate, root_entity_id: id,
      campaign_type: kind, channel_type: kind + "_message", channel_id: message, channel_resolution: "verified",
      source_currency: "USD", source_timezone: "UTC", source_completeness: "complete",
    };
    return [
      {...identity, table_name: "pd_facts", root_entity_name: name, sales_quantity: "1", sales_value: String(sales),
        klaviyo_email_delivered: String(spend), klaviyo_monthly_estimate: "3000"},
      {...identity, table_name: "cpd_product_sales_facts", root_entity_name: null, native_sold_product_id: product,
        quantity_ordered: String(quantity), sales_value: String(sales), intent_counts: {purchase: "1"}},
    ];
  });
  facts.push({table_name: "klaviyo_link_clicks", business_date: scope.businessDate, source_currency: "USD", source_timezone: "UTC",
    coverage: "complete", rows: cases.map(({message, product}) => ({sendDate: scope.businessDate, messageId: message, productId: product, clicks: "4"}))});
  const projected = projectOtherConversionFacts("klaviyo", facts);
  const summary = summarizeConversions(projected.product, projected.channel);
  const result = projectShopifyConversionsDraft(summary, {includeIntent: false});
  assert.deepEqual(summary.metricColumns.map(c => c.label), ["Click","Spend","CPC","Quantity Ordered","Sales","Sales After Spend","ROAS"]);
  assert.equal(result.product.length, 2);
  assert.equal(result.channel.length, 2);
  for (const {name, message, product, sales, quantity} of cases) {
    const spend = 50; // Equal daily clicks despite unequal deliveries.
    const productRow = result.product.find(event => event.attributes.product === product);
    assert.deepEqual(productRow.attributes, {
      product, platform: "Klaviyo", campaign: name, channel: message, click_count: 4, spend_amount: spend * 100,
      quantity_ordered_count: quantity, sales_amount: sales * 100, sales_after_spend_amount: (sales - spend) * 100,
    });
    const channelRows = result.channel.filter(event => event.attributes.channel === message);
    assert.deepEqual(channelRows.map(({attributes}) => [attributes.campaign, attributes.product, attributes.purchase_count]),
      [[name, product, undefined]]);
    assert.equal(channelRows[0].attributes.spend_amount, spend * 100);
  }
  for (const event of [...result.product, ...result.channel]) assert.doesNotThrow(() => validateConversionsReportFields(event.eventHandle, event.attributes));
  const sharedDraft = projectShopifyConversionsDraft(summary);
  assert.deepEqual(sharedDraft.product.filter(event => event.attributes.product !== "Unknown").map(event => event.attributes.purchase_count), [1, 1]);
});

test("Shopify rounds USD at the existing Product and Channel event grain", () => {
  const google = {platform: "google_ads", channelType: "ad_group", catalogUsage: "catalog"};
  for (const campaignType of ["SHOPPING", "SEARCH"]) {
    const channelScope = {...google, campaignType};
    const product = ["1", "2"].map(productId => row({
      ...channelScope, productId, spend: "1.234567", sales: "1.229567",
    }));
    const summary = summarizeConversions(product, [row({
      ...channelScope, spend: "2.469134", sales: "2.459134",
    })]);
    const output = projectShopifyConversionsDraft(summary);
    if (campaignType === "SEARCH") {
      for (const level of ["product","channel"]) {
        assert.deepEqual(summary[level], []);
        assert.deepEqual(output[level], []);
      }
      continue;
    }
    const money = ({attributes: a}) => [a.spend_amount, a.sales_amount, a.sales_after_spend_amount];
    assert.deepEqual(summary.product.map(p => p.spend), ["1.234567", "1.234567"]);
    assert.equal(summary.channel[0].spend, "2.469134");
    assert.deepEqual(output.product.map(money), [[123, 123, -1], [123, 123, -1]]);
    assert.deepEqual(output.channel.map(money), [[123, 123, -1], [123, 123, -1]]);
  }
});

test("Shopify rounds signed half cents and preserves zero and missing money", () => {
  const product = [
    row({spend: "0.005"}),
    row({spend: "0.004", salesAfterSpend: "-0.004"}),
    row({spend: null}),
  ];
  const output = projectShopifyConversionsDraft({product, channel: []});
  assert.deepEqual(output.product.map(({attributes}) => attributes.spend_amount), [1, 0, undefined]);
  assert.equal(output.product[1].attributes.sales_after_spend_amount, 0);
});

test("draft refuses unsafe precision or mismatched currency", () => {
  assert.throws(() => projectShopifyConversionsDraft({product: [row({currency: "TRY"})], channel: []}), /USD_SCOPE_REQUIRED/);
  assert.throws(() => projectShopifyConversionsDraft({product: [row({spend: "90071992547409.915"})], channel: []}), /MONEY_INVALID_spend/);
  assert.throws(() => projectShopifyConversionsDraft({product: [row({quantityOrdered: "9007199254740992"})], channel: []}), /NUMBER_INVALID_quantity/);
});

test("draft queries use the declared USD events, explicit aliases and Sales ordering", () => {
  const schema = readFileSync(new URL("../docs/evidence/eo07a-shopify-conversions-draft/shopify.extension.toml", import.meta.url), "utf8");
  assert.equal((schema.match(/^currency = "USD"$/gm) ?? []).length, 2);
  for (const [index, template] of shopifyConversionsDraftTemplates.entries()) {
    const handle = index === 0 ? conversionsEventHandles.product : conversionsEventHandles.channel;
    assert.ok(schema.includes('name = "' + handle + '"'));
    assert.equal((schema.match(new RegExp('source = \\{ event = "' + handle + '"', "g")) ?? []).length, 6);
    assert.match(template.query, /spend \/ click AS cpc,/);
    assert.match(template.query, /sales \/ spend AS roas\n/);
    assert.match(template.query, /WITH GROUP_TOTALS, TOTALS\nDURING yesterday\nORDER BY sales DESC/);
    assert.doesNotMatch(template.query, /sales_per_item|purchase/i);
    assert.match(template.query, /\.quantity_ordered,\n  .*\.sales AS sales,/);
  }
  assert.match(shopifyConversionsDraftTemplates[0].query, /^FROM app_events\nSHOW .*\.product,/);
  assert.doesNotMatch(shopifyConversionsDraftTemplates[0].query, /\.purchase,/);
  assert.match(shopifyConversionsDraftTemplates[1].query, /^FROM app_events\nSHOW .*\.platform,/);
});

test("Channel Intent writes Add to Cart, Checkout and Purchases once and preserves the Conversions fields", () => {
  const product = [
    row({productId: "2", quantityOrdered: "1", sales: "40", click: "5", spend: "20"}),
    row({productId: "1", quantityOrdered: "2", sales: "60", click: "5", spend: "20"}),
  ];
  const catalog = row({catalogUsage: "catalog", sales: "100", click: "10", spend: "40"});
  const nonCatalog = row({channelId: "ad-non-catalog", catalogUsage: "non_catalog", purchase: "3"});
  const missing = row({channelId: "ad-missing", catalogUsage: "non_catalog"});
  const absentDay = row({channelId: "ad1", businessDate: "2026-12-06", checkout: "4", purchase: "2"});
  const summary = summarizeConversions(product, [catalog, nonCatalog, missing]);
  const output = projectShopifyConversionsDraft({...summary, channelIntent: {
    meta: {status: "available", rows: [
      row({campaignType: "campaign", addToCart: "4", checkout: "2", purchase: "1"}),
      {...nonCatalog, addToCart: "0", purchase: "0"}, {...missing, checkout: "2", purchase: null}, absentDay,
    ]},
  }});
  const baseline = projectShopifyConversionsDraft(summary);
  assert.deepEqual(output.product, baseline.product);
  assert.deepEqual(output.channel.map(row => {
    const {add_to_cart_count, checkout_count, intent_purchase_count, ...attributes} = row.attributes;
    return {...row, attributes};
  }), baseline.channel);
  assert.deepEqual(output.channel.map(({attributes}) =>
    [attributes.quantity_ordered_count, attributes.purchase_count, attributes.intent_purchase_count]), [
    [1, undefined, undefined], [2, undefined, 1], [undefined, undefined, 0], [undefined, undefined, undefined],
  ]);
  assert.equal(output.unmatchedChannelIntent.length, 1);
  assert.equal(output.unmatchedChannelIntent[0].businessDate, "2026-12-06");
  assert.equal(output.unmatchedChannelIntent[0].purchase, 2);
  assert.equal(output.unmatchedChannelIntent[0].checkout, 4);
  assert.throws(() => projectShopifyConversionsDraft({...summary, channelIntent: {
    meta: {status: "available", rows: [row({purchase: "1"}), row({purchase: "1"})]},
  }}), /SHOPIFY_CHANNEL_INTENT_DUPLICATE/);
});

test("Channel Intent's Purchases alias reads the new field on the existing Shopify event", () => {
  const base = "../docs/evidence/eo07a-shopify-intent-drafts/";
  const schema = readFileSync(new URL(base + "shopify.extension.toml", import.meta.url), "utf8");
  const query = readFileSync(new URL(base + "channel-intent.shopifyql", import.meta.url), "utf8");
  assert.match(schema, /handle = "purchase"\r?\nlabel = "Purchase"\r?\naggregation = "sum"\r?\nsource = \{ event = "adstable-1\.channel_conversions_usd", field = "purchase_count" \}/);
  assert.match(schema, /handle = "intent_purchases"\r?\nlabel = "Intent Purchases"\r?\naggregation = "sum"\r?\nsource = \{ event = "adstable-1\.channel_conversions_usd", field = "intent_purchase_count" \}/);
  assert.match(query, /\.channel_conversions_usd\.intent_purchases AS purchases,/);
  assert.match(query, /purchases \/ checkout \* 100 AS "Checkout-to-Purchase Rate"/);
  assert.match(query, /purchases \/ product_views \* 100 AS "View-to-Purchase Rate"/);
  assert.doesNotMatch(query, /quantity_ordered|\.channel_conversions_usd\.purchase AS purchases/);
});

test("Meta Product Intent joins by product, ad and day and preserves the Channel subtotal", () => {
  const fact = {
    platform: "meta", business_date: scope.businessDate, campaign_type: "campaign",
    root_entity_id: scope.campaignId, root_entity_name: scope.campaign, channel_type: scope.channelType,
    channel_id: scope.channelId, source_currency: scope.currency, source_timezone: scope.sourceTimezone,
    source_completeness: "complete", channel_resolution: "verified",
  };
  const deliveries = ["1", "2"].map(native_product_id => ({
    ...fact, table_name: "cpd_product_performance_facts", native_product_id, ad_click: "2", spend_value: "10",
  }));
  const projection = projectOtherConversionFacts("meta", [
    {...fact, table_name: "pd_facts", sales_quantity: "1", sales_value: "80", ad_click: "4", spend_value: "20"},
    {...fact, table_name: "cpd_product_sales_facts", native_sold_product_id: "1", sales_quantity: "1", sales_value: "80"},
    ...deliveries,
  ]);
  assert.equal(projection.channel[0].campaignType, "CATALOG");
  const conversionSummary = summarizeConversions(projection.product, projection.channel);
  const baseline = projectShopifyConversionsDraft(conversionSummary);
  const productIntentScope = {
    platform: "meta", businessDate: scope.businessDate, sourceTimezone: scope.sourceTimezone,
    campaignId: scope.campaignId, channelType: scope.channelType, channelId: scope.channelId,
  };
  const output = projectShopifyConversionsDraft({
    ...conversionSummary,
    metaProductIntent: {status: "available", rows: [
      {...productIntentScope, productId: "1", productViews: "7", addToCart: "2", checkout: "1", purchase: "1"},
      {...productIntentScope, productId: "2", addToCart: "0", checkout: null},
      {...productIntentScope, productId: "1", channelId: "another-ad", productViews: "17"},
      {...productIntentScope, productId: "1", businessDate: "2026-12-06", productViews: "20"},
    ]},
    channelIntent: {meta: {status: "available", rows: [
      row({campaignType: "campaign", productViews: "7", addToCart: "4", checkout: "2", purchase: "1"}),
    ]}},
  });
  assert.deepEqual(output.product.map(event => event.attributes), [
    {...baseline.product[0].attributes, product_view_count: 7, add_to_cart_count: 2, checkout_count: 1, purchase_count: 1},
    {...baseline.product[1].attributes, add_to_cart_count: 0},
  ]);
  assert.deepEqual(output.channel.map(event => event.attributes), [
    {...baseline.channel[0].attributes, product_view_count: 7, add_to_cart_count: 4, checkout_count: 2, intent_purchase_count: 1},
    baseline.channel[1].attributes,
  ]);
  assert.equal(output.unmatchedChannelIntent, undefined);
  assert.deepEqual(output.unmatchedProductIntent.map(row => [row.channelId, row.businessDate, row.productId, row.productViews]), [
    ["another-ad", scope.businessDate, "1", 17],
    [scope.channelId, "2026-12-06", "1", 20],
  ]);
});

test("Google Product Intent joins by Merchant context and keeps Channel Intent separate", () => {
  const product = [
    row({platform: "google_ads", campaignType: "SHOPPING", channelType: "ad_group",
      productId: "one", merchantId: "10", feedLabel: "US", quantityOrdered: "2"}),
    row({platform: "google_ads", campaignType: "SHOPPING", channelType: "ad_group",
      productId: "one", merchantId: "20", feedLabel: "US", quantityOrdered: "4"}),
  ];
  const summary = summarizeConversions(product, [product[0]]);
  const output = projectShopifyConversionsDraft({...summary, googleProductIntent: {rows: [
    {...product[0], addToCart: "2.5", checkout: "1", purchase: "0"},
  ]}, channelIntent: {google_ads: {rows: [
    {...product[0], addToCart: "5", checkout: "2", purchase: "1"},
  ]}}});
  assert.deepEqual(output.product.map(({attributes}) =>
    [attributes.add_to_cart_count, attributes.checkout_count, attributes.purchase_count, attributes.quantity_ordered_count]),
  [[2.5, 1, 0, 2], [undefined, undefined, undefined, 4]]);
  assert.deepEqual(output.channel.map(({attributes}) =>
    [attributes.add_to_cart_count, attributes.checkout_count, attributes.intent_purchase_count]),
  [[5, 2, 1], [undefined, undefined, undefined]]);
});
