import {addSourceDecimals, sourceDecimal} from "../database/dataset-source-values.server.js";
import {channelIdentity, reportCpc, reportRoas} from "./conversion-metrics.server.js";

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
    product: reportLabel(row.product ?? row.conversionProductName ?? productNames.get(row.productId) ?? row.productId),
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

// Search has native Ad Group metrics. Never split them by product or multiply them.
function searchChildren(row, control, labels, searchProducts) {
  const known = row.products.filter(child => !Object.hasOwn(child, "merchantId")
    && /^gid:\/\/shopify\/Product\/[1-9][0-9]*$/.test(child.productId));
  const totals = control.attributes;
  if (!known.length || totals.sales_amount == null || known.some(child => child.sales == null)) return [control];
  // Compare exact source sales before rounding. Split a rounding cent only when
  // needed, using stable parent order and the same cents in both event streams.
  known.sort((a, b) => a.productId.localeCompare(b.productId));
  const sum = known.reduce((total, child) => addSourceDecimals(total, child.sales), "0");
  const expected = sourceDecimal(row.sales);
  const balance = totals.sales_amount - usdCents(sum, "sales");
  if (balance < 0) return [control];
  const complete = known.length === row.products.length && sum === expected;
  let running = "0", previous = 0;
  const items = known.map(child => {
    const item = reportRow({...child, channelLabel: totals.channel,
      click: null, spend: null, salesAfterSpend: null}, "channel", labels);
    running = addSourceDecimals(running, child.sales);
    const cents = usdCents(running, "sales");
    item.attributes.sales_amount = cents - previous;
    previous = cents;
    const product = searchProducts.get(JSON.stringify(productIntentIdentity(child)));
    if (product) product.attributes.sales_amount = item.attributes.sales_amount;
    return item;
  });
  if (complete && items.length === 1) {
    // Preserve the existing single Channel event key, including for historical replays.
    totals.product = items[0].attributes.product;
    return [control];
  }
  const verified = new Set(known);
  const remaining = row.products.filter(child => !verified.has(child));
  if (complete) totals.product = "Channel only";
  if (balance || remaining.length) totals.sales_amount = Number(balance);
  else delete totals.sales_amount;
  delete totals.quantity_ordered_count;
  if (remaining.length && remaining.every(child => child.quantityOrdered != null)) {
    totals.quantity_ordered_count = reportNumber(remaining.reduce((sum, child) =>
      addSourceDecimals(sum, child.quantityOrdered), null), "quantity");
  }
  return [control, ...items];
}

function observedIntentCounts(row, fields) {
  return Object.fromEntries(Object.entries(fields).flatMap(([metric, attribute]) => {
    const count = reportNumber(row[metric], attribute);
    return count === undefined ? [] : [[metric, count]];
  }));
}

function takeProductCounts(row, productIntent) {
  const members = (row.googleOffers ?? [row]).map(offer => {
    const key = JSON.stringify(productIntentIdentity({...row, ...offer}));
    const counts = productIntent.get(key);
    productIntent.delete(key);
    return counts;
  });
  if (members.length <= 1) return members[0];
  const totals = {};
  for (const metric of Object.keys(productIntentFields)) {
    if (members.every(counts => counts?.[metric] != null)) {
      totals[metric] = members.reduce((sum, counts) => addSourceDecimals(sum, String(counts[metric])), null);
    }
  }
  return observedIntentCounts(totals, productIntentFields);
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
  const searchProducts = new Map();
  const product = summary.product.map(row => {
    const event = reportRow(row, "product", labels);
    if (row.platform === "google_ads" && row.campaignType === "SEARCH") {
      searchProducts.set(JSON.stringify(productIntentIdentity(row)), event);
    }
    const klaviyoProduct = row.platform === "klaviyo" && row.productId != null;
    const counts = klaviyoProduct
      ? observedIntentCounts({purchase: row.intentPurchase === "0" ? null : row.intentPurchase}, productIntentFields)
      : takeProductCounts(row, productIntent);
    if (klaviyoProduct && counts.purchase !== undefined) event.attributes.conversion_purchase_count = counts.purchase;
    if (includeIntent) Object.assign(event.attributes, intentEventAttributes(counts, productIntentFields));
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
      return googleSearch ? searchChildren(row, event, labels, searchProducts) : [event];
    }
    // Channel Intent stays on one stable event. Google Conversions uses each eligible product.
    const carrier = counts && row.products.reduce((first, child) =>
      String(child.productId) < String(first.productId) ? child : first);
    const klaviyoCarrier = klaviyo && row.products.find(child => child.productId == null);
    return row.products.map(child => {
      const purchase = googleCatalog && row.purchase != null
        ? child.channelProductPurchase ?? null
        : child === klaviyoCarrier ? row.purchase : null;
      const event = reportRow({...child, channelLabel: row.channelLabel ?? child.channelLabel}, "channel", labels, purchase);
      if (child === carrier) Object.assign(event.attributes, intentAttributes);
      return event;
    });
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
