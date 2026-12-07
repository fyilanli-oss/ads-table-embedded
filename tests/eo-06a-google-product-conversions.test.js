import assert from "node:assert/strict";
import test from "node:test";
import {readStoredDatasetSources} from "../app/lib/database/dataset-source-reader.server.js";
import {projectGoogleProductAndChannelConversionSales, projectGoogleProductConversionSales, rollupGoogleProductConversionSales} from "../app/lib/reporting/google-product-conversions.server.js";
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
  assert.deepEqual(result.product.map(row => [row.productId, row.purchase, row.sales]), [["product-1", "4", "25.000002"]]);
  assert.deepEqual(result.channel.map(row => [row.channelType, row.channelId, row.purchase, row.sales]), [
    ["ad_group", "20", "4", "25.000002"],
  ]);
});

test("An unresolved PMax sale stays visible in Product and is not assigned to a Channel", async () => {
  const fixture = await datasetSourceBindingFixture("google_ads", {googleDailyReport: true, shopifyMapping: "split_sale"});
  const result = projectGoogleProductAndChannelConversionSales(await readStoredDatasetSources(fixture));
  assert.equal(result.product.length, 1);
  assert.deepEqual(result.channel, []);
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
  ]);
});
