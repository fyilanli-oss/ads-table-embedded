import {addReportRow, channelIdentity, reportRatio} from "./conversion-metrics.server.js";

const metrics = ["productViews", "addToCart", "checkout", "purchase"];
const platformLabels = {google_ads: "Google Ads", klaviyo: "Klaviyo"};
const countFields = row => Object.fromEntries(metrics.map(metric => [metric, row[metric] ?? null]));
const channelKey = row => JSON.stringify(channelIdentity(row));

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
    viewToCartRate: reportRatio(counts.addToCart, counts.productViews),
    cartToCheckoutRate: reportRatio(counts.checkout, counts.addToCart),
    checkoutToPurchaseRate: reportRatio(counts.purchase, counts.checkout),
    viewToPurchaseRate: reportRatio(counts.purchase, counts.productViews),
  };
}

const hasCounts = counts => metrics.some(metric => counts[metric] !== null);

// This draft uses the existing Dataset decisions. Product and channel rows
// serve independent report grains and never borrow Conversions event rows.
export function projectShopifyIntentDraft({googleIntent, klaviyoChannelIntent, klaviyoProducts}) {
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
    ...klaviyoProducts.filter(row => row.productId != null)
      .map(row => reportRow(row, countFields({purchase: row.intentPurchase}))),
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
