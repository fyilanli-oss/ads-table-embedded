import assert from "node:assert/strict";
import test from "node:test";
import {projectShopifyReportDataset, toShopifyReportRow} from "../app/lib/reporting/shopify-report-row.server.js";

const sale = {
  advertisedProductId: "gid://shopify/Product/11",
  soldProductId: "gid://shopify/Product/22",
  salesQuantity: "2.000",
  salesValue: "55.120000",
  currency: "TRY",
  quantitySupport: "supported",
  quantityObservation: "present",
  valueSupport: "supported",
  valueObservation: "present",
};
const settings = {
  direction: "Contribution From",
  currency: "TRY",
  minorUnitDigits: 2,
  advertisedSku: {productId: sale.advertisedProductId, sku: "SKU-11"},
  soldSku: {productId: sale.soldProductId, sku: "SKU-22"},
};

test("the same sale keeps separate From and To amounts and product SKUs", () => {
  const from = toShopifyReportRow(sale, settings);
  const to = toShopifyReportRow(sale, {...settings, direction: "Contribution To"});

  assert.deepEqual(from, {advertised_sku: "SKU-11", sold_sku: "SKU-22", ordered_quantity: 2,
    contributed_quantity: 0, sales_delta: 5512, contribution_to_sales_amount: 0});
  assert.deepEqual(to, {advertised_sku: "SKU-11", sold_sku: "SKU-22", ordered_quantity: 0,
    contributed_quantity: 2, sales_delta: 0, contribution_to_sales_amount: 5512});
  assert.equal(from.sales_delta + to.sales_delta, 5512);
});

test("missing SKU and amount remain null while an observed zero stays zero", () => {
  const row = toShopifyReportRow({...sale, advertisedProductId: null, salesQuantity: "0.00",
    salesValue: null, valueObservation: "missing"}, {...settings, advertisedSku: null});

  assert.equal(row.advertised_sku, null);
  assert.equal(row.sold_sku, "SKU-22");
  assert.equal(row.ordered_quantity, 0);
  assert.equal(row.sales_delta, null);
  assert.equal(toShopifyReportRow({...sale, salesQuantity: null, quantitySupport: "unsupported",
    quantityObservation: "unsupported"}, settings).ordered_quantity, null);
});

test("precision is exact, with no silent currency conversion or rounding", () => {
  assert.equal(toShopifyReportRow({...sale, salesValue: "-12.345", currency: "KWD"},
    {...settings, currency: "KWD", minorUnitDigits: 3}).sales_delta, -12345);
  assert.equal(toShopifyReportRow({...sale, salesValue: "80.00", currency: "JPY"},
    {...settings, currency: "JPY", minorUnitDigits: 0}).sales_delta, 80);
  assert.throws(() => toShopifyReportRow({...sale, salesValue: "55.123"}, settings), /SALES_PRECISION_UNSUPPORTED/);
  assert.throws(() => toShopifyReportRow({...sale, salesQuantity: "0.25"}, settings), /QUANTITY_PRECISION_UNSUPPORTED/);
  assert.throws(() => toShopifyReportRow({...sale, salesValue: "90071992547409.92"}, settings), /SALES_OUT_OF_RANGE/);
  assert.throws(() => toShopifyReportRow({...sale, currency: "USD"}, settings), /CURRENCY_MISMATCH/);
});

test("a conflicting SKU, metric state, or direction is rejected", () => {
  assert.throws(() => toShopifyReportRow(sale, {...settings, soldSku: settings.advertisedSku}), /SKU_PRODUCT_MISMATCH/);
  assert.throws(() => toShopifyReportRow({...sale, valueObservation: "unknown"}, settings), /SALES_STATE_MISMATCH/);
  assert.throws(() => toShopifyReportRow(sale, {...settings, direction: "Unknown"}), /DIRECTION_INVALID/);
});

const firstFact = {
  ...sale, rowKey: "a".repeat(64), sourceCompleteness: "complete", advertisedMappingMissing: false, soldMappingMissing: false,
  salesRole: "Cross-sell", campaignType: "campaign", campaignId: "campaign-1", campaignName: "Campaign one",
  channelType: "ad_group", channelId: "channel-1", channelResolution: "verified",
};
const samePlacement = {
  productId: sale.soldProductId, campaignType: "campaign", campaignId: "campaign-1", campaignName: "Campaign one",
  channelType: "ad_group", channelId: "channel-1",
};
const products = new Map([
  [sale.advertisedProductId, {productId: sale.advertisedProductId, state: "verified", title: "Bracelet", sku: "SKU-11"}],
  [sale.soldProductId, {productId: sale.soldProductId, state: "verified", title: "Ring", sku: "SKU-22"}],
]);
const project = (sales = [firstFact], placements = [samePlacement]) =>
  projectShopifyReportDataset({provider: "google_ads", sales, placements}, {products});
const amount = (rows, metric) => rows.reduce((sum, row) => sum + row.metrics[metric], 0);

test("the verified Meta event count uses the existing Quantity Ordered column in both reports", () => {
  const sale = {...firstFact, advertisedProductId: null, salesRole: "Unclassified", channelType: "ad",
    salesQuantity: null, quantityObservation: "missing", purchaseEvents: "3"};
  const {coverage, views} = projectShopifyReportDataset({provider: "meta", sales: [sale], placements: []}, {products});
  assert.equal(coverage, "complete");
  for (const {rows} of views) {
    assert.equal(rows.length, 1);
    assert.deepEqual(rows[0].metrics, {
      ordered_quantity: 3, contributed_quantity: 0, sales_delta: 5512, contribution_to_sales_amount: 0,
    });
  }
  assert.deepEqual(project([sale], []), {coverage: "held", reason: "metric_unrepresentable"});
});

test("Product uses both sides of Cross Sell; Channel adds verified contribution without doubling Sales", () => {
  const {coverage, views: [product, channel]} = project();
  assert.equal(coverage, "complete");
  assert.deepEqual(product.rows.map(row => row.dimensions.product_name), ["Ring", "Bracelet"]);
  assert.deepEqual(product.rows.map(row => row.dimensions.contribution_role), ["Contribution From", "Contribution To"]);
  assert.deepEqual(channel.rows.map(row => row.dimensions.interactivity), ["Same Channel", "Same Channel"]);
  assert.deepEqual(channel.rows.map(row => row.dimensions.interacted_channel), ["This Channel", "This Channel"]);
  for (const {rows} of [product, channel]) {
    assert.equal(amount(rows, "sales_delta"), 5512);
    assert.equal(amount(rows, "contribution_to_sales_amount"), 5512);
    assert.equal(amount(rows, "ordered_quantity"), 2);
    assert.equal(amount(rows, "contributed_quantity"), 2);
    assert.deepEqual(rows.map(row => [row.dimensions.advertised_sku, row.dimensions.sold_sku]), [["SKU-11","SKU-22"],["SKU-11","SKU-22"]]);
  }
});

test("the positive Channel target controls its grouping; missing or ambiguous placement preserves only the sale", () => {
  const sibling = {...samePlacement, channelId: "channel-2"};
  const otherCampaign = {...sibling, campaignName: "Campaign two", campaignId: "campaign-2"};
  for (const [placements, relationship, target] of [
    [[sibling], "Other Channels in Campaign", "channel-2"],
    [[otherCampaign], "Other Channels in Other Campaigns", "Campaign two · channel-2"],
  ]) {
    const channel = project([firstFact], placements).views[1];
    assert.deepEqual(channel.rows.map(row => [row.dimensions.interactivity, row.dimensions.interacted_channel]),
      [[relationship,target],[relationship,target]]);
  }
  for (const placements of [[], [samePlacement, sibling]]) {
    const [product, channel] = project([firstFact], placements).views;
    assert.equal(product.rows.length, 2);
    assert.equal(channel.rows.length, 1);
    assert.equal(channel.rows[0].dimensions.interactivity, "Unknown");
    assert.equal(amount(channel.rows, "sales_delta"), 5512);
    assert.equal(amount(channel.rows, "contribution_to_sales_amount"), 0);
  }
});

test("Direct and absent advertised product do not manufacture a contribution", () => {
  const direct = {...firstFact, advertisedProductId: sale.soldProductId, salesRole: "Advertised"};
  const indirect = {...firstFact, rowKey: "b".repeat(64), advertisedProductId: null, salesRole: "Triggered"};
  const {views: [product, channel]} = project([direct, indirect], []);
  for (const {rows} of [product, channel]) {
    assert.deepEqual(rows.map(row => row.dimensions.contribution_role), ["Contribution From", "Contribution From"]);
    assert.deepEqual(rows.map(row => row.dimensions.sales_role), ["Direct", "Indirect"]);
    assert.equal(rows[1].dimensions.advertised_product, "Unknown");
    assert.equal(rows[1].dimensions.advertised_sku, null);
    assert.equal(amount(rows, "sales_delta"), 11024);
  }
});

test("fallback identifiers do not create titles or SKUs and row identity survives labels and placement changes", () => {
  const earlier = project();
  const later = projectShopifyReportDataset({provider: "google_ads",
    sales: [{...firstFact, campaignName: "New name"}], placements: [{...samePlacement, channelId:"channel-2"}]});
  for (const [i, report] of later.views.entries()) {
    assert.deepEqual(report.rows.map(row => row.rowKey), earlier.views[i].rows.map(row => row.rowKey));
  }
  assert.equal(later.views[0].rows[0].dimensions.product_name, sale.soldProductId);
  assert.equal(later.views[0].rows[0].dimensions.sold_sku, null);
});

test("duplicates, contradictory roles, missing measurements and fractional counts hold the report", () => {
  assert.deepEqual(project([firstFact, firstFact]), {coverage: "held", reason: "row_identity_invalid"});
  assert.deepEqual(project([{...firstFact, salesRole: "Advertised"}]), {coverage: "held", reason: "sale_role_conflict"});
  assert.deepEqual(project([{...firstFact, soldMappingMissing: true}]), {coverage: "held", reason: "product_evidence_missing"});
  assert.deepEqual(project([{...firstFact, salesValue: null, valueObservation: "missing"}]), {coverage: "held", reason: "required_metric_unknown"});
  assert.deepEqual(project([{...firstFact, salesQuantity: "2.5"}]), {coverage: "held", reason: "metric_unrepresentable"});
  assert.deepEqual(project([{...firstFact, currency: "USD"}]), {coverage: "held", reason: "currency_mismatch"});
  assert.deepEqual(project([]).views.map(view => view.rows), [[],[]]);
});
