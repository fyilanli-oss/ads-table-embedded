import {klaviyoProductIntentFamily, validKlaviyoProductIntentRow} from "../providers/klaviyo-intent-events.server.js";
import {addSourceDecimals, sourceDecimal} from "../database/dataset-source-values.server.js";
import {addReportRow, channelIdentity, reportRatio} from "./conversion-metrics.server.js";

const metrics = ["click", "addToCart", "checkout", "purchase"];
const platformLabels = {google_ads: "Google Ads", klaviyo: "Klaviyo"};
const countFields = row => Object.fromEntries(metrics.map(metric => [metric, row[metric] ?? null]));
const channelKey = row => JSON.stringify(channelIdentity(row));
const productKey = row => JSON.stringify([channelIdentity(row), row.productId]);

function reportRow(row, counts) {
  return {
    ...channelIdentity(row),
    sku: row.sku ?? null,
    productId: row.productId ?? null,
    ...(row.merchantId != null ? {merchantId: row.merchantId, feedLabel: row.feedLabel, language: row.language ?? null} : {}),
    product: row.product ?? row.productId ?? "Unknown",
    platformLabel: platformLabels[row.platform],
    campaign: row.campaign ?? row.campaignId ?? "Unknown",
    channel: row.channelLabel ?? row.channelId ?? "Unknown",
    ...counts,
    // The existing Google counters do not isolate purchases or carts attributed to a click.
    clickToCartRate: row.platform === "google_ads" ? null : reportRatio(counts.addToCart, counts.click),
    cartToCheckoutRate: reportRatio(counts.checkout, counts.addToCart),
    checkoutToPurchaseRate: reportRatio(counts.purchase, counts.checkout),
  };
}

const hasCounts = counts => metrics.some(metric => counts[metric] !== null);

function joinKlaviyoProductIntent(products, facts) {
  const productsByKey = new Map(products.filter(row => row.productId != null).map(row =>
    [productKey(row), {...row, click: null, purchase: row.intentPurchase ?? null}]));
  const fieldNames = {add_to_cart: "addToCart", checkout: "checkout"};
  for (const fact of facts) {
    if (fact.table_name !== klaviyoProductIntentFamily
      || !Object.hasOwn(fieldNames, fact.metric) || !Array.isArray(fact.rows)) continue;
    const field = fieldNames[fact.metric];
    for (const aggregate of fact.rows) {
      if (!validKlaviyoProductIntentRow(aggregate)) throw Error("KLAVIYO_PRODUCT_INTENT_RESULT_INVALID");
      const row = {
        platform: "klaviyo", businessDate: fact.business_date, currency: fact.source_currency, sourceTimezone: fact.source_timezone,
        campaignType: aggregate.campaignType, campaignId: aggregate.campaignId,
        channelType: aggregate.campaignType + "_message", channelId: aggregate.channelId, productId: aggregate.productId,
      };
      const key = productKey(row), existing = productsByKey.get(key) ?? row;
      if (Object.hasOwn(existing, field)) throw Error("KLAVIYO_PRODUCT_INTENT_RESULT_DUPLICATE");
      existing[field] = aggregate.count;
      productsByKey.set(key, existing);
    }
  }
  const clicks = new Map(), batchesByDay = new Map();
  for (const fact of facts) {
    if (fact.table_name !== "klaviyo_product_intent_clicks") continue;
    const day = JSON.stringify([fact.business_date, fact.source_currency, fact.source_timezone]);
    const prior = batchesByDay.get(day);
    batchesByDay.set(day, prior || fact.coverage !== "complete" ? "partial" : "complete");
    if (fact.coverage !== "complete") continue;
    for (const aggregate of fact.rows) {
      const row = {
        platform: "klaviyo", businessDate: fact.business_date, currency: fact.source_currency, sourceTimezone: fact.source_timezone,
        campaignType: aggregate.campaignType, campaignId: aggregate.campaignId,
        channelType: aggregate.campaignType + "_message", channelId: aggregate.messageId, productId: aggregate.productId,
        campaign: aggregate.campaign, channelLabel: aggregate.channel,
      };
      const key = productKey(row), click = sourceDecimal(aggregate.clicks);
      const existing = clicks.get(key);
      clicks.set(key, {day, row, click: addSourceDecimals(existing?.click ?? null, click)});
    }
  }
  for (const [key, {day, row, click}] of clicks) {
    if (batchesByDay.get(day) !== "complete" || click === null) continue;
    productsByKey.set(key, {...row, ...productsByKey.get(key), click});
  }
  return [...productsByKey.values()];
}

// This draft uses the existing Dataset decisions. Product and channel rows
// serve independent report grains and never borrow Conversions event rows.
export function projectShopifyIntentDraft({googleIntent, klaviyoChannelIntent, klaviyoProducts, klaviyoFacts = []}) {
  const googleProducts = googleIntent.product.rows.filter(row => row.productId != null);
  const channelProducts = new Map(), googleProductTotals = new Map();

  for (const row of googleProducts) {
    if (row.channelId == null) continue;
    const identity = channelIdentity(row), key = channelKey(row);
    if (!channelProducts.has(key)) channelProducts.set(key, []);
    channelProducts.get(key).push(row);
    addReportRow(googleProductTotals, identity, row.campaign, countFields(row));
  }

  const product = [
    ...googleProducts.map(row => reportRow(row, countFields(row))),
    ...joinKlaviyoProductIntent(klaviyoProducts, klaviyoFacts).map(row => reportRow(row, countFields(row))),
  ].filter(hasCounts);

  const channel = [
    ...googleIntent.channel.rows.flatMap(row => {
      if (row.campaignType === "SEARCH") return [reportRow(row, countFields(row))];
      const key = channelKey(row), total = googleProductTotals.get(key);
      // If the complete product sum cannot be reconciled, exposing part of that
      // metric on channel child rows would make Shopify show a partial subtotal.
      const supported = metrics.filter(metric => row[metric] != null && total?.[metric] === row[metric]);
      return (channelProducts.get(key) ?? []).map(child => reportRow(
        {...child, channelLabel: row.channelLabel ?? child.channelLabel},
        countFields(Object.fromEntries(supported.map(metric => [metric, child[metric]]))),
      ));
    }),
    ...klaviyoChannelIntent.rows.map(row => reportRow(row, countFields(row))),
  ].filter(hasCounts);

  return {product, channel};
}
