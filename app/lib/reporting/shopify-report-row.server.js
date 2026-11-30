function observedDecimal(value, support, observation, field) {
  if (support === "supported" && observation === "present") {
    if (typeof value !== "string") throw new TypeError(`${field}_INVALID`);
    return value;
  }
  if (value !== null) throw new TypeError(`${field}_STATE_MISMATCH`);
  return null;
}

function exactInteger(value, decimalPlaces, field) {
  if (value === null) return null;
  const parts = /^(-?)([0-9]{1,32})(?:\.([0-9]{1,32}))?$/.exec(value);
  if (!parts) throw new TypeError(`${field}_INVALID`);

  const [, sign, whole, fraction = ""] = parts;
  if (/[1-9]/.test(fraction.slice(decimalPlaces))) {
    throw new RangeError(`${field}_PRECISION_UNSUPPORTED`);
  }
  const result = Number(`${sign}${whole}${fraction.slice(0, decimalPlaces).padEnd(decimalPlaces, "0")}`);
  if (!Number.isSafeInteger(result)) throw new RangeError(`${field}_OUT_OF_RANGE`);
  return result === 0 ? 0 : result;
}

function skuForProduct(productId, verifiedSku) {
  if (verifiedSku == null) return null;
  if (!productId || verifiedSku.productId !== productId) {
    throw new TypeError("SHOPIFY_REPORT_SKU_PRODUCT_MISMATCH");
  }
  if (typeof verifiedSku.sku !== "string" || verifiedSku.sku.trim() === "") {
    throw new TypeError("SHOPIFY_REPORT_SKU_INVALID");
  }
  return verifiedSku.sku;
}

// The published report supplies the sale fields. The caller supplies the
// already-resolved report direction and any verified product-level SKUs.
export function toShopifyReportRow(sale, {direction, currency, minorUnitDigits, advertisedSku, soldSku}) {
  const from = direction === "Contribution From";
  if (!from && direction !== "Contribution To") throw new TypeError("SHOPIFY_REPORT_DIRECTION_INVALID");
  if (typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency)
      || !Number.isInteger(minorUnitDigits) || minorUnitDigits < 0 || minorUnitDigits > 4) {
    throw new TypeError("SHOPIFY_REPORT_CURRENCY_INVALID");
  }

  const quantity = exactInteger(observedDecimal(sale.salesQuantity, sale.quantitySupport,
    sale.quantityObservation, "SHOPIFY_REPORT_QUANTITY"), 0, "SHOPIFY_REPORT_QUANTITY");
  const value = observedDecimal(sale.salesValue, sale.valueSupport, sale.valueObservation, "SHOPIFY_REPORT_SALES");
  if (value !== null && sale.currency !== currency) throw new TypeError("SHOPIFY_REPORT_CURRENCY_MISMATCH");
  const amount = exactInteger(value, minorUnitDigits, "SHOPIFY_REPORT_SALES");

  return {
    advertised_sku: skuForProduct(sale.advertisedProductId, advertisedSku),
    sold_sku: skuForProduct(sale.soldProductId, soldSku),
    ordered_quantity: from ? quantity : 0,
    contributed_quantity: from ? 0 : quantity,
    sales_delta: from ? amount : 0,
    contribution_to_sales_amount: from ? 0 : amount,
  };
}
