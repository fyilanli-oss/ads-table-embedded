import {sourceDecimal} from "../database/dataset-source-values.server.js";
import {channelIdentity, reportCpc, reportRoas, sumConversionMetrics} from "./conversion-metrics.server.js";

import {sourcePayloadHash} from "../database/source-evidence-store.server.js";
import {conversionsEventHandles} from "./shopify-initial-report-schema.server.js";

export {conversionsEventHandles};

const platformLabels = Object.freeze({google_ads: "Google Ads", meta: "Meta", klaviyo: "Klaviyo"});
const channelIntentFields = Object.freeze({
  productViews: "product_view_count",
  addToCart: "add_to_cart_count",
  checkout: "checkout_count",
  purchase: "intent_purchase_count",
});
const productIntentFields = Object.freeze({
  productViews: "product_view_count",
  addToCart: "add_to_cart_count",
  checkout: "checkout_count",
  purchase: "purchase_count",
});

function reportLabel(value) {
  const label = value ?? "Unknown";
  if (typeof label !== "string" || !label.trim() || Array.from(label).length > 128 || /[\u0000-\u001f]/u.test(label)) {
    throw new TypeError("SHOPIFY_CONVERSIONS_LABEL_INVALID");
  }
  return label;
}

function reportNumber(value, field) {
  const decimal = sourceDecimal(value);
  if (decimal === null) return undefined;
  const number = Number(decimal);
  if (!Number.isFinite(number) || Math.abs(number) > Number.MAX_SAFE_INTEGER || sourceDecimal(String(number)) !== decimal) {
    throw new RangeError("SHOPIFY_CONVERSIONS_NUMBER_INVALID_" + field);
  }
  return number;
}

function usdCents(value, field) {
  const negative = typeof value === "string" && value.startsWith("-");
  const decimal = sourceDecimal(negative ? value.slice(1) : value);
  if (decimal === null) return undefined;
  const [whole, fraction = ""] = decimal.split(".");
  const centDigits = fraction.padEnd(2, "0").slice(0, 2);
  const roundingIncrement = (fraction[2] ?? "0") >= "5" ? 1n : 0n;
  const cents = (BigInt(whole + centDigits) + roundingIncrement) * (negative ? -1n : 1n);
  if (cents < BigInt(Number.MIN_SAFE_INTEGER) || cents > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError("SHOPIFY_CONVERSIONS_MONEY_INVALID_" + field);
  }
  return Number(cents);
}

function reportRow(row, grain, {productNames, channelNames, includeRowKeys}, channelPurchase) {
  if (row.currency !== "USD" || !Object.hasOwn(platformLabels, row.platform)) {
    throw new TypeError("SHOPIFY_CONVERSIONS_USD_SCOPE_REQUIRED");
  }
  if (typeof row.businessDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(row.businessDate)) {
    throw new TypeError("SHOPIFY_CONVERSIONS_DATE_INVALID");
  }
  const attributes = {
    product: reportLabel(row.product ?? row.conversionProductName ?? (row.shopifyProductId ? productNames.get(row.shopifyProductId) : undefined)
      ?? productNames.get(row.productId) ?? row.productId),
    platform: platformLabels[row.platform],
    campaign: reportLabel(row.campaign ?? row.campaignId),
    channel: reportLabel(row.channelLabel ?? row.conversionChannelName ?? channelNames.get(row.channelId) ?? row.channelId),
  };
  const expectedCpc = reportCpc(row.click, row.spend);
  const expectedRoas = reportRoas(row.sales ?? null, row.spend ?? null);
  const productPurchasePlatform = row.platform === "meta" || row.platform === "google_ads"
    && (row.campaignType === "SHOPPING" || row.campaignType === "PERFORMANCE_MAX");
  const values = {
    click_count: reportNumber(row.click, "click"),
    spend_amount: usdCents(row.spend, "spend"),
    quantity_ordered_count: reportNumber(row.quantityOrdered, "quantity"),
    purchase_count: reportNumber(channelPurchase, "purchase"),
    conversion_purchase_count: grain === "product" && productPurchasePlatform && row.catalogUsage === "catalog" && row.productId != null
      ? reportNumber(row.purchase, "conversion_purchase") : undefined,
    sales_amount: usdCents(row.sales, "sales"),
    sales_after_spend_amount: usdCents(row.salesAfterSpend, "sales_after_spend"),
  };
  for (const [field, value] of Object.entries(values)) {
    if (value !== undefined) attributes[field] = value;
  }
  return {
    eventHandle: conversionsEventHandles[grain],
    ...(includeRowKeys ? {rowKey: sourcePayloadHash([channelIdentity(row), row.productId ?? null,
      row.merchantId ?? null, row.feedLabel ?? null, row.language ?? null])} : {}),
    businessDate: row.businessDate,
    attributes,
    // These flags describe the existing Dataset decisions. The draft must be
    // checked in Shopify before a query can infer coverage from sums alone.
    coverage: {
      cpc: expectedCpc !== null && row.cpc != null,
      roas: expectedRoas !== null && row.roas != null,
      salesAfterSpend: row.salesAfterSpend != null,
      estimatedSpend: row.spendBasis === "estimated",
    },
  };
}

function observedIntentCounts(row, fields) {
  return Object.fromEntries(Object.entries(fields).flatMap(([metric, attribute]) => {
    const count = reportNumber(row[metric], attribute);
    return count === undefined ? [] : [[metric, count]];
  }));
}

function intentEventAttributes(counts, fields) {
  return Object.fromEntries(Object.entries(counts ?? {}).map(([metric, count]) => [fields[metric], count]));
}

function channelIntentIdentity(row) {
  const identity = channelIdentity(row);
  // Meta uses CATALOG for some Conversions rows. It is a report label, not a native ID.
  if (identity.platform === "meta") delete identity.campaignType;
  return identity;
}

function productIntentIdentity(row) {
  const identity = channelIntentIdentity(row);
  if (row.platform === "google_ads") {
    const {merchantId, feedLabel, language} = row;
    return {...identity, productId: row.productId, merchantId, feedLabel, language: language ?? null};
  }
  // Meta Product Intent supplies counts without a currency. The draft itself is USD-only.
  delete identity.currency;
  return {...identity, productId: row.productId};
}

// Shopify sums a single Purchase field. Only emit per-product counts when
// the complete product breakdown reconciles with the native Placed Order total.
function canSendKlaviyoProductCounts(row) {
  if (row.purchase == null || !row.products.every(child =>
    (child.quantityOrdered == null && child.sales == null) ||
    (child.productId != null && child.purchase != null))) return false;
  const totals = sumConversionMetrics(row.products);
  return totals.purchase === row.purchase;
}

/** Prepare draft event attributes from the existing summarized Conversions output.
 * The caller supplies verified display names keyed in the source scope, when present.
 */
export function projectShopifyConversionsDraft(summary, {productNames = new Map(), channelNames = new Map(), includeRowKeys = false, includeIntent = true} = {}) {
  const labels = {productNames, channelNames, includeRowKeys};
  const productIntent = new Map();
  const productIntentRows = includeIntent ? [
    ...(summary.metaProductIntent?.sourceRows ?? summary.metaProductIntent?.rows ?? []), ...(summary.googleProductIntent?.rows ?? []),
  ] : [];
  for (const row of productIntentRows) {
    const counts = observedIntentCounts(row, productIntentFields);
    if (!Object.keys(counts).length) continue;
    const key = JSON.stringify(productIntentIdentity(row));
    if (productIntent.has(key)) throw new TypeError("SHOPIFY_PRODUCT_INTENT_DUPLICATE");
    productIntent.set(key, counts);
  }
  const product = summary.product.map(row => {
    const key = JSON.stringify(productIntentIdentity(row));
    const event = reportRow(row, "product", labels);
    const klaviyoProduct = row.platform === "klaviyo" && row.productId != null;
    const conversionPurchase = row.conversionPurchase ?? row.intentPurchase;
    const counts = klaviyoProduct
      ? observedIntentCounts({purchase: row.intentPurchase === "0" ? null : row.intentPurchase}, productIntentFields)
      : productIntent.get(key);
    if (klaviyoProduct && conversionPurchase != null && conversionPurchase !== "0")
      event.attributes.conversion_purchase_count = observedIntentCounts({purchase: conversionPurchase}, productIntentFields).purchase;
    if (includeIntent) Object.assign(event.attributes, intentEventAttributes(counts, productIntentFields));
    productIntent.delete(key);
    return event;
  });

  const channelIntent = new Map();
  for (const {rows} of Object.values(includeIntent ? summary.channelIntent ?? {} : {})) {
    for (const row of rows) {
      const counts = observedIntentCounts(row, channelIntentFields);
      if (!Object.keys(counts).length) continue;
      const key = JSON.stringify(channelIntentIdentity(row));
      if (channelIntent.has(key)) throw new TypeError("SHOPIFY_CHANNEL_INTENT_DUPLICATE");
      channelIntent.set(key, {scope: channelIdentity(row), counts});
    }
  }
  const channel = summary.channel.flatMap(row => {
    if (!Array.isArray(row.products)) throw new TypeError("SHOPIFY_CONVERSIONS_CHANNEL_PRODUCTS_REQUIRED");
    const key = JSON.stringify(channelIntentIdentity(row));
    const counts = channelIntent.get(key)?.counts;
    channelIntent.delete(key);
    const intentAttributes = intentEventAttributes(counts, channelIntentFields);
    const klaviyo = row.platform === "klaviyo";
    const googleSearch = row.platform === "google_ads" && row.campaignType === "SEARCH";
    const googleCatalog = row.platform === "google_ads" && ["SHOPPING", "PERFORMANCE_MAX"].includes(row.campaignType);
    if (row.products.length === 0 || googleSearch) {
      const purchase = row.catalogUsage === "non_catalog" || klaviyo || googleSearch || googleCatalog ? row.purchase : null;
      const event = reportRow({...row, product: "Unknown", productId: null}, "channel", labels, purchase);
      Object.assign(event.attributes, intentAttributes);
      return [event];
    }
    // Write the Channel-level metrics on one stable existing event so Shopify sums them once.
    const carrier = (counts || googleCatalog && row.purchase != null) && row.products.reduce((first, child) =>
      String(child.productId) < String(first.productId) ? child : first);
    const sendProductCounts = klaviyo && canSendKlaviyoProductCounts(row);
    const purchaseCarrier = klaviyo && !sendProductCounts ? row.products.find(child => child.productId == null)
      : googleCatalog ? carrier : null;
    const events = row.products.map(child => {
      const purchase = sendProductCounts ? child.purchase : child === purchaseCarrier ? row.purchase : null;
      const event = reportRow({...child, channelLabel: row.channelLabel ?? child.channelLabel}, "channel", labels, purchase);
      if (child === carrier) Object.assign(event.attributes, intentAttributes);
      return event;
    });
    if (klaviyo && row.purchase != null && !sendProductCounts && !purchaseCarrier) {
      // Multi-product orders cannot be summed as unique orders on this schema.
      events.push(reportRow({...channelIdentity(row), campaign: row.campaign,
        channelLabel: row.channelLabel, conversionChannelName: row.conversionChannelName,
        product: "Unknown", productId: null}, "channel", labels, row.purchase));
    }
    return events;
  });
  const result = {product, channel};
  if (productIntent.size) result.unmatchedProductIntent = Array.from(productIntent, ([key, counts]) => ({
    ...JSON.parse(key), ...counts,
  }));
  if (channelIntent.size) result.unmatchedChannelIntent = Array.from(channelIntent.values(), ({scope, counts}) => ({
    ...scope, ...counts,
  }));
  return result;
}
