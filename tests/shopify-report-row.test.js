import assert from "node:assert/strict";
import test from "node:test";
import {toShopifyReportRow} from "../app/lib/reporting/shopify-report-row.server.js";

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
