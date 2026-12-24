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
    clickToCartRate: reportRatio(counts.addToCart, counts.click),
    cartToCheckoutRate: reportRatio(counts.checkout, counts.addToCart),
    checkoutToPurchaseRate: reportRatio(counts.purchase, counts.checkout),
  };
}

const hasCounts = counts => metrics.some(metric => counts[metric] !== null);

function joinKlaviyoProductIntent(products, facts) {
  const productsByKey = new Map(products.filter(row => row.productId != null).map(row =>
    [productKey(row), {...row, click: null, purchase: row.intentPurchase ?? null}]));
  // Dated and undated sales can share a product. Derive action counts independently
  // of whether the native message total can be allocated in Conversions.
  const actionPurchases = new Map();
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
  for (const fact of facts) {
    // Conversions moves to the send day. Intent retains the original action day.
    const counts = fact.intent_counts;
    if (fact.table_name === "cpd_product_sales_facts" && counts?.action_in_range === true
      && counts.purchase != null
      && fact.channel_resolution === "verified" && fact.source_completeness === "complete" && fact.native_sold_product_id) {
      const row = {platform:"klaviyo", businessDate:fact.business_date, currency:fact.source_currency, sourceTimezone:fact.source_timezone,
        campaignType:fact.campaign_type, campaignId:fact.root_entity_id, channelType:fact.channel_type,
        channelId:fact.channel_id, productId:fact.native_sold_product_id, campaign:fact.root_entity_name};
      const key = productKey(row), joined = productsByKey.get(key) ?? row;
      const purchase = addSourceDecimals(actionPurchases.get(key) ?? null, sourceDecimal(counts.purchase));
      actionPurchases.set(key, purchase);
      joined.purchase = purchase;
      productsByKey.set(key,joined);
    }
  }
  for (const fact of facts) {
    if (fact.table_name !== "klaviyo_open_purchase") continue;
    const row = {platform:"klaviyo", businessDate:fact.business_date, currency:fact.source_currency, sourceTimezone:fact.source_timezone,
      campaignType:"campaign", campaignId:fact.campaign_id, channelType:"campaign_message", channelId:fact.channel_id, productId:fact.product_id};
    const key = productKey(row), joined = productsByKey.get(key) ?? row;
    joined.purchase = addSourceDecimals(joined.purchase ?? null,"1");
    productsByKey.set(key,joined);
  }
  const clicks = new Map(), incompleteDays = new Set();
  for (const fact of facts) {
    if (fact.table_name !== "klaviyo_product_intent_clicks") continue;
    const day = JSON.stringify([fact.business_date, fact.source_currency, fact.source_timezone, fact.klaviyo_medium ?? "email"]);
    if (fact.coverage !== "complete") {
      incompleteDays.add(day);
      continue;
    }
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
    if (incompleteDays.has(day) || click === null) continue;
    productsByKey.set(key, {...row, ...productsByKey.get(key), click});
  }
  return [...productsByKey.values()];
}

export function projectShopifyIntentDraft({googleIntent, klaviyoProducts, klaviyoFacts = []}) {
  const googleProducts = googleIntent.product.rows.filter(row => row.productId != null && row.campaignType !== "SEARCH");
  const channelProducts = new Map(), googleProductTotals = new Map();

  for (const row of googleProducts) {
    if (row.channelId == null) continue;
    const identity = channelIdentity(row), key = channelKey(row);
    if (!channelProducts.has(key)) channelProducts.set(key, []);
    channelProducts.get(key).push(row);
    addReportRow(googleProductTotals, identity, row.campaign, countFields(row));
  }

  // Both Klaviyo Intent grains group on the action day and share verified products.
  const klaviyoRows = joinKlaviyoProductIntent(klaviyoProducts, klaviyoFacts).map(row => reportRow(row, countFields(row)));
  const product = [...googleProducts.map(row => reportRow(row, countFields(row))), ...klaviyoRows].filter(hasCounts);

  const channel = [
    ...googleIntent.channel.rows.flatMap(row => {
      if (row.campaignType === "SEARCH") return [];
      const key = channelKey(row), total = googleProductTotals.get(key);
      // If the complete product sum cannot be reconciled, exposing part of that
      // metric on channel child rows would make Shopify show a partial subtotal.
      const supported = metrics.filter(metric => row[metric] != null && total?.[metric] === row[metric]);
      return (channelProducts.get(key) ?? []).map(child => reportRow(
        {...child, channelLabel: row.channelLabel ?? child.channelLabel},
        countFields(Object.fromEntries(supported.map(metric => [metric, child[metric]]))),
      ));
    }),
    ...klaviyoRows,
  ].filter(hasCounts);

  return {product, channel};
}
