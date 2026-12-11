import {sourceDecimal} from "../database/dataset-source-values.server.js";
import {channelIdentity, reportCpc, reportRoas} from "./conversion-metrics.server.js";

export const conversionsEventHandles = Object.freeze({
  product: "adstable-1.product_conversions_usd",
  channel: "adstable-1.channel_conversions_usd",
});

const platformLabels = Object.freeze({google_ads: "Google Ads", meta: "Meta", klaviyo: "Klaviyo"});
const channelIntentFields = Object.freeze({
  addToCart: "add_to_cart_count",
  checkout: "checkout_count",
  purchase: "intent_purchase_count",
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
  if (fraction.length > 2) throw new RangeError("SHOPIFY_CONVERSIONS_SUBCENT_" + field);
  const cents = BigInt(whole + fraction.padEnd(2, "0")) * (negative ? -1n : 1n);
  if (cents < BigInt(Number.MIN_SAFE_INTEGER) || cents > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError("SHOPIFY_CONVERSIONS_MONEY_INVALID_" + field);
  }
  return Number(cents);
}

function reportRow(row, grain, {productNames, channelNames}, channelPurchase) {
  if (row.currency !== "USD" || !Object.hasOwn(platformLabels, row.platform)) {
    throw new TypeError("SHOPIFY_CONVERSIONS_USD_SCOPE_REQUIRED");
  }
  if (typeof row.businessDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(row.businessDate)) {
    throw new TypeError("SHOPIFY_CONVERSIONS_DATE_INVALID");
  }
  const attributes = {
    product: reportLabel(row.product ?? productNames.get(row.productId) ?? row.productId),
    platform: platformLabels[row.platform],
    campaign: reportLabel(row.campaign ?? row.campaignId),
    channel: reportLabel(row.channelLabel ?? channelNames.get(row.channelId) ?? row.channelId),
  };
  const expectedCpc = reportCpc(row.click, row.spend);
  const expectedRoas = reportRoas(row.sales ?? null, row.spend ?? null);
  const values = {
    click_count: reportNumber(row.click, "click"),
    spend_amount: usdCents(row.spend, "spend"),
    quantity_ordered_count: reportNumber(row.quantityOrdered, "quantity"),
    purchase_count: reportNumber(channelPurchase, "purchase"),
    sales_amount: usdCents(row.sales, "sales"),
    sales_after_spend_amount: usdCents(row.salesAfterSpend, "sales_after_spend"),
  };
  for (const [field, value] of Object.entries(values)) {
    if (value !== undefined) attributes[field] = value;
  }
  return {
    eventHandle: conversionsEventHandles[grain],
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

/** Prepare draft event attributes from the existing summarized Conversions output.
 * The caller supplies verified display names keyed in the source scope, when present.
 */
export function projectShopifyConversionsDraft(summary, {productNames = new Map(), channelNames = new Map()} = {}) {
  const labels = {productNames, channelNames};
  const product = summary.product.map(row => reportRow(row, "product", labels));
  const channelIntent = new Map();
  for (const {rows} of Object.values(summary.channelIntent ?? {})) {
    for (const row of rows) {
      const counts = Object.entries(channelIntentFields).flatMap(([metric, attribute]) => {
        const count = reportNumber(row[metric], attribute);
        return count === undefined ? [] : [[metric, count]];
      });
      if (!counts.length) continue;
      const key = JSON.stringify(channelIdentity(row));
      if (channelIntent.has(key)) throw new TypeError("SHOPIFY_CHANNEL_INTENT_DUPLICATE");
      channelIntent.set(key, Object.fromEntries(counts));
    }
  }
  const channel = summary.channel.flatMap(row => {
    if (!Array.isArray(row.products)) throw new TypeError("SHOPIFY_CONVERSIONS_CHANNEL_PRODUCTS_REQUIRED");
    const key = JSON.stringify(channelIdentity(row));
    const counts = channelIntent.get(key);
    channelIntent.delete(key);
    const intentAttributes = Object.fromEntries(Object.entries(counts ?? {})
      .map(([metric, count]) => [channelIntentFields[metric], count]));
    if (row.products.length === 0) {
      const purchase = row.catalogUsage === "non_catalog" ? row.purchase : null;
      const event = reportRow({...row, product: "Unknown", productId: null}, "channel", labels, purchase);
      Object.assign(event.attributes, intentAttributes);
      return [event];
    }
    // Write the Channel-level metrics on one stable existing event so Shopify sums them once.
    const carrier = counts && row.products.reduce((first, child) =>
      String(child.productId) < String(first.productId) ? child : first);
    return row.products.map(child => {
      const event = reportRow({...child, channelLabel: row.channelLabel ?? child.channelLabel}, "channel", labels);
      if (child === carrier) Object.assign(event.attributes, intentAttributes);
      return event;
    });
  });
  const result = {product, channel};
  if (channelIntent.size) result.unmatchedChannelIntent = Array.from(channelIntent, ([key, counts]) => ({
    ...JSON.parse(key), ...counts,
  }));
  return result;
}
