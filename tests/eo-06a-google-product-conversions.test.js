import assert from "node:assert/strict";
import test from "node:test";
import {summarizeConversions} from "../app/lib/reporting/conversion-metrics.server.js";
import {projectOtherConversionFacts} from "../app/lib/reporting/meta-klaviyo-conversions.server.js";
import {projectGoogleConversionFacts} from "../app/lib/reporting/google-product-conversions.server.js";
import {prepareDatasetWrite} from "../app/lib/database/dataset-storage.server.js";
import {projectStoredGoogleDataset} from "../app/lib/providers/stored-dataset-projection.server.js";
import {readStoredDatasetSources} from "../app/lib/database/dataset-source-reader.server.js";
import {projectGoogleProductAndChannelConversionSales, projectGoogleProductConversionSales, rollupGoogleProductConversionSales, rollupGoogleProductConversions} from "../app/lib/reporting/google-product-conversions.server.js";
import {datasetSourceBindingFixture} from "./fixtures/dataset-source-binding-fixture.js";

async function readProductSales(options = {}) {
  const fixture = await datasetSourceBindingFixture("google_ads", options);
  return projectGoogleProductConversionSales(await readStoredDatasetSources(fixture));
}

test("Shopping Product Purchase and Sales use sold units and cart revenue once", async () => {
  const rows = await readProductSales({googlePurchase: "8.5", googleRevenueMicros: "12500001", googleProducts: 2});
  assert.deepEqual(rows.map(row => [
    row.campaignType, row.channelType, row.channelId, row.productId, row.purchase, row.sales, row.currency,
  ]), [
    ["SHOPPING", "ad_group", "20", "product-1", "2", "12.500001", "USD"],
    ["SHOPPING", "ad_group", "20", "product-2", "2", "12.500001", "USD"],
  ]);
});

test("PMax Product sales retain the sold identity and an unresolved Asset Group", async () => {
  const rows = await readProductSales({googleDailyReport: true, shopifyMapping: "split_sale"});
  assert.deepEqual(rows.map(row => [
    row.campaignType, row.channelType, row.channelId, row.productId, row.purchase, row.sales,
  ]), [
    ["PERFORMANCE_MAX", null, null, "shopify_US_124_457", "2", "12.5"],
  ]);
});

test("A product performance row without a cart sale supplies no purchase or sales observation", async () => {
  assert.deepEqual(await readProductSales({googleSalesProducts: 0}), []);
});

test("Two advertised items selling the same product contribute to one Product total", async () => {
  const rows = await readProductSales({googleProducts: 2, googleSharedSoldProduct: true});
  assert.deepEqual(rows.map(row => [row.productId, row.purchase, row.sales]), [["product-1", "4", "25"]]);
});

test("Shopping Channel totals come from Product rows after they consolidate", async () => {
  const fixture = await datasetSourceBindingFixture("google_ads", {
    googlePurchase: "8.5", googleRevenueMicros: "12500001", googleProducts: 2, googleSharedSoldProduct: true,
  });
  const result = projectGoogleProductAndChannelConversionSales(await readStoredDatasetSources(fixture));
  assert.deepEqual(result.product.map(row => [row.productId, row.purchase, row.sales, row.spend]), [
    ["product-1", "4", "25.000002", "1.234567"], ["product-2", null, null, "1.234567"],
  ]);
  assert.deepEqual(result.channel.map(row => [row.channelType, row.channelId, row.purchase, row.sales, row.spend, row.roas]), [
    ["ad_group", "20", "4", "25.000002", "2.469134", "10.125008"],
  ]);
});

test("An unresolved PMax sale stays visible in Product and rolls up to the campaign’s unknown Asset Group", async () => {
  const fixture = await datasetSourceBindingFixture("google_ads", {googleDailyReport: true, shopifyMapping: "split_sale"});
  const result = projectGoogleProductAndChannelConversionSales(await readStoredDatasetSources(fixture));
  assert.equal(result.product.length, 2);
  assert.deepEqual(result.channel.map(row => [row.channelId, row.channelLabel, row.purchase, row.sales, row.spend, row.roas]), [
    [null, "Asset Group belirsiz", "2", "12.5", "1.234567", null],
  ]);
});

test("PMax Channels retain separate currencies and preserve incomplete totals", async () => {
  const [unresolved] = await readProductSales({googleDailyReport: true, shopifyMapping: "split_sale"});
  const product = {...unresolved, channelType: "asset_group", channelId: "20"};
  const channels = rollupGoogleProductConversionSales([
    product, {...product, productId: "second-product", purchase: "3", sales: null},
    {...product, currency: "EUR", sales: "8"}, {...product, channelId: "21", sales: "6"},
    {...product, businessDate: "2026-11-02", sales: "4"}, unresolved,
    {...product, channelType: "ad_group", channelId: "22"},
  ]);
  assert.deepEqual(channels.map(row => [row.channelId, row.businessDate, row.currency, row.purchase, row.sales]), [
    ["20", "2026-11-01", "USD", "5", null],
    ["20", "2026-11-01", "EUR", "2", "8"],
    ["21", "2026-11-01", "USD", "2", "6"],
    ["20", "2026-11-02", "USD", "2", "4"],
    [null, "2026-11-01", "USD", "4", "25"],
  ]);
});

async function reviewedPmaxCrossSale() {
  const fixture = await datasetSourceBindingFixture("google_ads", {
    googleDailyReport: true, googleProductIntent: true, shopifyMapping: "split_sale",
    googleProductCarts: "2", googlePurchase: "1", googleProductPurchase: "1", googleSalesProducts: 0,
    googleExtraRows(family, account, date) {
      const base = {customer: {id: account}, campaign: {id: "10", advertisingChannelType: "PERFORMANCE_MAX"}};
      if (family === "pmax_asset_group_channel_daily") return [{...base, segments: {date},
        assetGroup: {id: "40", name: "Synthetic Asset Group"}, metrics: {costMicros: "1234567", clicks: "2"}}];
      if (family !== "pmax_cart_data_product_sales_daily") return [];
      return [{...base, segments: {date, productMerchantId: "99", productFeedLabel: "US", productLanguage: "en",
        productItemId: "shopify_US_123_456", productSoldItemId: "shopify_US_124_457"},
        metrics: {unitsSold: "2", revenueMicros: "12500000", leadUnitsSold: "0", leadRevenueMicros: "0",
          crossSellUnitsSold: "2", crossSellRevenueMicros: "12500000", allUnitsSold: "2", allRevenueMicros: "12500000"}}];
    },
  });
  const bundle = await readStoredDatasetSources(fixture);
  const businessDate = bundle.scope.window.from;
  const start = businessDate + "T00:00:00Z", end = "2026-11-02T00:00:00Z";
  const {workspaceId, generation, connectionId, accountId} = bundle.owner;
  const scope = {workspace_id: workspaceId, install_generation: Number(generation),
    connection_id: connectionId, reporting_account_id: accountId};
  const snapshot = (group, itemId) => ({
    account_id: accountId, campaign_id: "10", asset_group_id: group, merchant_id: "99",
    feed_label: "US", language: "en", timezone: "UTC", valid_from: start, valid_to: end,
    tree_hash: "synthetic-reviewed-tree-" + group,
    rows: [{customer: {id: accountId}, campaign: {id: "10"}, assetGroup: {id: group},
      assetGroupListingGroupFilter: {type: "UNIT_INCLUDED", listingSource: "SHOPPING",
        path: {dimensions: [{productItemId: {value: itemId}}]}}}],
  });
  const listingEvidence = {scope, complete: true, timezone: "UTC",
    businessWindow: {business_date: businessDate, timezone: "UTC", start, end},
    snapshots: [snapshot("40", "shopify_US_123_456"), snapshot("41", "shopify_US_124_457")]};
  const review = {owner: bundle.owner, listingEvidence};
  return {fixture, bundle, review, snapshot, listingEvidence, businessDate};
}

test("Reviewed PMax membership keeps the source group in Dataset without assigning it to the cross-sold product", async () => {
  const {fixture, bundle, review} = await reviewedPmaxCrossSale();
  const options = {reviewedPmaxMembership: review};
  const projection = projectStoredGoogleDataset(bundle, options);
  const request = prepareDatasetWrite({owner: bundle.owner, rows: projection.rows, policy: fixture.policy, now: new Date().toISOString()});
  const storedSale = request.body.rows.find(({table}) => table === "cpd_product_sales_facts").row;
  const pdPage = bundle.datasets.find(dataset => dataset.dataset === "account_performance").pages
    .find(page => page.family === "pmax_asset_group_channel_daily");
  const performancePage = bundle.datasets.find(dataset => dataset.dataset === "product_performance").pages
    .find(page => page.family === "pmax_product_daily");
  for (const page of [pdPage, performancePage]) {
    assert.ok(storedSale.provenance.sources.some(source => source.page_id === page.ref.page_id));
  }
  assert.deepEqual([storedSale.native_sold_product_id, storedSale.channel_type, storedSale.channel_id,
    storedSale.channel_resolution, storedSale.sales_quantity, storedSale.sales_value],
  ["shopify_US_124_457", "asset_group", "40", "verified", "2", "12.5"]);
  const storedPerformance = request.body.rows.find(({table}) => table === "cpd_product_performance_facts").row;
  assert.deepEqual([storedPerformance.native_product_id, storedPerformance.channel_id, storedPerformance.spend_value],
    ["shopify_US_123_456", "40", "1.234567"]);
  assert.equal(storedSale.sales_role, "Cross-sell");
  assert.deepEqual(storedPerformance.metric_extensions, {add_to_cart: "2", checkout: "1", purchase: "1"});
  const report = projectGoogleProductAndChannelConversionSales(bundle, options);
  assert.deepEqual(report.product.map(row => [row.productId, row.channelId, row.purchase, row.sales, row.spend]), [
    ["shopify_US_124_457", null, "2", "12.5", null], ["shopify_US_123_456", "40", null, null, "1.234567"],
  ]);
  // Listing membership alone does not establish a performance placement for the sold item.
  assert.deepEqual(report.channel.map(row => [row.channelId, row.purchase, row.sales, row.click, row.spend, row.cpc, row.roas]), [
    [null, "2", "12.5", null, null, null, null],
    ["40", null, null, "2", "1.234567", null, null],
  ]);
  assert.equal(fixture.writes.length, 0);
});

test("Incomplete or conflicting PMax reviews cannot assign the source group", async () => {
  const {fixture, bundle, review, snapshot, listingEvidence, businessDate} = await reviewedPmaxCrossSale();
  for (const candidate of [
    undefined,
    {...review, owner: {...review.owner, selectionEpoch: "99"}},
    {...review, listingEvidence: {...listingEvidence, complete: false}},
    {...review, listingEvidence: {...listingEvidence, snapshots: [
      snapshot("40", "shopify_US_123_456"), snapshot("41", "shopify_US_123_456"),
    ]}},
    {...review, listingEvidence: {...listingEvidence, snapshots: [
      {...listingEvidence.snapshots[0], valid_to: businessDate + "T12:00:00Z"},
    ]}},
  ]) {
    const unresolved = projectGoogleProductAndChannelConversionSales(bundle, {reviewedPmaxMembership: candidate});
    assert.deepEqual(unresolved.channel.map(row => [row.channelId, row.channelLabel, row.purchase, row.sales, row.spend, row.roas]), [
      [null, "Asset Group belirsiz", "2", "12.5", "1.234567", null],
    ]);
    assert.deepEqual(unresolved.product.map(row => [row.productId, row.channelId, row.purchase, row.sales, row.spend]), [
      ["shopify_US_124_457", null, "2", "12.5", null], ["shopify_US_123_456", null, null, null, "1.234567"],
    ]);
  }
  assert.equal(fixture.writes.length, 0);
});

test("Known and unknown PMax groups preserve the campaign totals without mixing scope", async () => {
  const [unresolved] = await readProductSales({googleDailyReport: true, shopifyMapping: "split_sale"});
  const known = {...unresolved, channelType: "asset_group", channelId: "40"};
  const report = rollupGoogleProductConversions({
    sales: [
      {...known, purchase: "3", sales: "90"}, {...unresolved, purchase: "1", sales: "12"},
      {...unresolved, productId: "another-product", purchase: "1", sales: "18"},
      {...known, currency: "EUR", purchase: "2", sales: "30"},
    ],
    spend: [
      {...known, spend: "30"}, {...unresolved, spend: "10"}, {...known, currency: "EUR", spend: "10"},
    ],
  });
  assert.deepEqual(report.map(row => [row.channelId, row.channelLabel, row.currency, row.purchase, row.sales, row.spend, row.roas]), [
    ["40", null, "USD", "3", "90", "30", null],
    [null, "Asset Group belirsiz", "USD", "2", "30", "10", null],
    ["40", null, "EUR", "2", "30", "10", "3"],
  ]);
});

test("Meta uses verified native Channel spend and Google Search stays out of both levels", () => {
  const fact = {table_name: "pd_facts", business_date: "2026-12-01", root_entity_id: "campaign",
    root_entity_name: "Video", channel_type: "ad_group", channel_id: "channel", source_currency: "USD",
    source_timezone: "UTC", source_completeness: "complete", sales_quantity: "2", sales_value: "90",
    ad_click: "12", spend_value: "40"};
  const results = [
    ["google_ads", "google_ad_product_data", input => projectGoogleConversionFacts(input)],
    ["meta", "meta_ad_configuration", input => projectOtherConversionFacts("meta", input)],
  ];
  for (const [platform, basis, project] of results) {
    const base = {...fact, platform, campaign_type: platform === "google_ads" ? "SEARCH" : "campaign",
      channel_type: platform === "google_ads" ? "ad_group" : "ad"};
    const missing = project([base]);
    if (platform === "google_ads") {
      for (const usesProductCatalog of [true,false]) {
        assert.deepEqual(project([{...base, catalog_evidence:{basis,businessDate:fact.business_date,usesProductCatalog}}]), {product:[],channel:[]});
      }
      assert.deepEqual(missing, {product:[],channel:[]});
      continue;
    }
    const reported = "product";
    assert.equal(missing[reported][0].catalogUsage, "unknown");
    const configured = project([{...base, catalog_evidence: {basis, businessDate: fact.business_date, usesProductCatalog: true}}]);
    assert.equal(configured[reported][0].catalogUsage, "catalog");
    const nonCatalog = {...base, catalog_evidence: {basis, businessDate: fact.business_date, usesProductCatalog: false}};
    const report = project([nonCatalog]);
    assert.deepEqual(report.product, []);
    const result = summarizeConversions(report.product, report.channel);
    assert.deepEqual(result.totals.product, []);
    assert.equal(result.channel[0].catalogUsage, "non_catalog");
    assert.deepEqual(result.channel[0].products, []);
    assert.deepEqual(result.totals.channel[0],
      {currency: "USD", sales: "90", click: "12", spend: "40", purchase: "2", quantityOrdered: null,
        salesAfterSpend: "50", cpc: "3.333333", roas: "2.25"});

    const zero = project([{...nonCatalog, ad_click: "0", spend_value: "0.00", sales_quantity: "0"}]).channel[0];
    assert.deepEqual([zero.click, zero.spend, zero.cpc, zero.roas, zero.purchase], ["0", "0", null, null, "0"]);
    assert.equal(project([{...nonCatalog, sales_quantity: null}]).channel[0].purchase, null);
    const missingSpend = project([{...nonCatalog, spend_value: null}]).channel[0];
    assert.deepEqual([missingSpend.sales, missingSpend.spend, missingSpend.roas], ["90", null, null]);
  }
});

test("A mixed report keeps Product totals on the catalog scope without losing Channel sales", () => {
  const identity = {platform: "meta", campaignType: "CATALOG", campaignId: "a", channelType: "ad",
    sourceTimezone: "UTC", currency: "USD", businessDate: "2026-12-01"};
  const catalog = {...identity, channelId: "catalog", catalogUsage: "catalog",
    click: "10", spend: "40", quantityOrdered: "2", sales: "100", cpc: "4", roas: "2.5"};
  const nonCatalog = {...identity, channelId: "video", catalogUsage: "non_catalog",
    click: "20", spend: "20", quantityOrdered: null, sales: "80", cpc: "1", roas: "4"};
  const result = summarizeConversions([{...catalog, productId: "lotus"}], [catalog, nonCatalog]);
  const [product] = result.totals.product;
  const [channel] = result.totals.channel;
  assert.deepEqual([product.click, product.spend, product.sales, product.cpc, product.roas, product.salesAfterSpend],
    ["10", "40", "100", "4", "2.5", "60"]);
  assert.deepEqual([channel.click, channel.spend, channel.sales, channel.cpc, channel.roas, channel.salesAfterSpend],
    ["30", "60", "180", "2", "3", "120"]);
  assert.equal(result.channel[0].roas, "2.5");
});

test("contradictory Meta catalogue evidence preserves the ad Sales once without assigning a product", () => {
  const ad = {table_name: "pd_facts", business_date: "2026-12-01", root_entity_id: "campaign",
    platform: "meta", root_entity_name: "Meta", channel_type: "ad", channel_id: "ad-1",
    source_currency: "USD", source_timezone: "UTC", source_completeness: "complete", sales_value: "90",
    catalog_evidence: {basis: "meta_ad_configuration", businessDate: "2026-12-01", usesProductCatalog: false}};
  const product = {...ad, table_name: "cpd_product_performance_facts", native_product_id: "lotus",
    channel_resolution: "verified", spend_value: "10", ad_click: "3"};
  const report = projectOtherConversionFacts("meta", [ad, product]);
  assert.deepEqual(report.product.map(row => [row.product, row.catalogUsage, row.sales]), [["Unknown", "unknown", "90"]]);
  assert.deepEqual(report.channel.map(row => [row.catalogUsage, row.sales]), [["unknown", "90"]]);
});

test("incomplete product source preserves known subtotals without inventing a complete ROAS", () => {
  const resolved = {platform: "meta", businessDate: "2026-12-01", campaignType: "CATALOG", campaignId: "a",
    channelType: "ad", channelId: "x", currency: "USD", sourceTimezone: "UTC"};
  const product = [
    {...resolved, productId: "A", click: "10", spend: "100", purchase: "1", sales: "300"},
    {...resolved, productId: "B", click: null, spend: null, purchase: null, sales: "200"},
  ];
  const channel = [{...resolved, click: null, spend: null, purchase: null, sales: "500", cpc: null, roas: null}];
  const result = summarizeConversions(product, channel);
  assert.deepEqual(result.totals.product, result.totals.channel);
  assert.equal(result.channel[0].spend, "100");
  assert.equal(result.channel[0].sales, "500");
  assert.equal(result.channel[0].salesAfterSpend, null);
  assert.equal(result.totals.channel[0].salesAfterSpend, null);
  assert.equal(result.totals.channel[0].roas, null);
});

test("Sales After Spend appears between Sales and ROAS and shares exact values with both charts", () => {
  const identity = {platform: "meta", campaignType: "CATALOG", campaignId: "a", channelType: "ad",
    sourceTimezone: "UTC", currency: "USD", businessDate: "2026-12-01"};
  const channel = [
    {...identity, channelId: "positive", sales: "9007199254740993.0001", spend: "9007199254740993"},
    {...identity, channelId: "negative", sales: "0", spend: "1.5"},
    {...identity, platform: "klaviyo", channelId: "zero-spend", sales: "3.5", spend: "0", spendBasis: "estimated"},
    {...identity, channelId: "same-amounts", sales: "1.25", spend: "1.25"},
    {...identity, channelId: "missing-spend", businessDate: "2026-12-02", sales: "90", spend: null},
    {...identity, channelId: "missing-sales", currency: "EUR", sales: null, spend: "9"},
    {...identity, channelId: "other-currency", currency: "TRY", sales: "2", spend: "3"},
  ];
  const product = channel.map(row => ({...row, productId: "product-" + row.channelId}));
  const result = summarizeConversions(product, channel);
  assert.deepEqual(result.metricColumns.slice(-3).map(({label}) => label), ["Sales", "Sales After Spend", "ROAS"]);
  assert.equal(result.metricColumns.at(-2).emptyDisplay, "—");
  const expected = ["0.0001", "-1.5", "3.5", "0", null, null, "-1"];
  assert.deepEqual(result.product.map(row => row.salesAfterSpend), expected);
  assert.deepEqual(result.channel.map(row => row.salesAfterSpend), expected);
  assert.deepEqual(result.channel.map(row => row.products[0].salesAfterSpend), expected);
  for (const scope of ["product", "channel"]) {
    assert.equal(result.charts[scope].metric, "salesAfterSpend");
    assert.deepEqual(result.charts[scope].points, [
      {businessDate: "2026-12-01", currency: "EUR", salesAfterSpend: null},
      {businessDate: "2026-12-01", currency: "TRY", salesAfterSpend: "-1"},
      {businessDate: "2026-12-01", currency: "USD", salesAfterSpend: "2.0001", salesAfterSpendEstimated: true},
      {businessDate: "2026-12-02", currency: "USD", salesAfterSpend: null},
    ]);
    assert.equal(result.totals[scope].find(row => row.currency === "USD").salesAfterSpend, null);
  }
});
