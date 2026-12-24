import {channelIdentity} from "./conversion-metrics.server.js";

function label(value) {
  return typeof value === "string" && value.trim() && Array.from(value).length <= 128
    && !/[\u0000-\u001f]/u.test(value) ? value : null;
}

function remember(names, key, value) {
  const name = label(value);
  if (name) names.set(key, names.has(key) && names.get(key) !== name ? null : name);
}

// The reader has already selected one store and reporting account. No display
// field participates in grouping, attribution or the delivery row key.
export function labelConversions(platform, facts, result) {
  const channels = new Map(), products = new Map();
  const productKey = (date, id) => JSON.stringify([date, id]);
  for (const f of facts) {
    if (f.table_name === "channel_intent" && f.channel_id && f.source_completeness === "complete") {
      const key = channelIdentity({platform, businessDate:f.business_date, campaignType:f.campaign_type,
        campaignId:f.root_entity_id, channelType:f.channel_type, channelId:f.channel_id,
        currency:f.source_currency, sourceTimezone:f.source_timezone});
      remember(channels, JSON.stringify(key), f.channel_name);
    }
    if (platform === "google_ads" && f.verified_shopify_product_id && f.source_completeness === "complete") {
      remember(products, productKey(f.business_date, f.verified_shopify_product_id), f.verified_shopify_product_title);
    }
    if (platform === "klaviyo" && f.table_name === "klaviyo_link_clicks" && f.coverage === "complete" && Array.isArray(f.rows)) {
      for (const link of f.rows) {
        const date = (f.klaviyo_medium ?? "email") === "email" ? f.business_date : link.sendDate;
        if (link.productId && date) remember(products, productKey(date, link.productId), link.productTitle);
        if (link.message?.channel) {
          const key = channelIdentity({platform, businessDate: date, currency: f.source_currency,
            sourceTimezone: f.source_timezone, campaignType: link.message.campaignType,
            campaignId: link.message.campaignId, channelType: link.message.campaignType + "_message", channelId: link.messageId});
          remember(channels, JSON.stringify(key), link.message.channel);
        }
      }
    }
  }
  for (const row of result.product) {
    if (row.shopifyProductId) remember(products, productKey(row.businessDate, row.productId), row.shopifyProductTitle);
  }
  for (const row of [...result.product, ...result.channel]) {
    const channel = channels.get(JSON.stringify(channelIdentity(row)));
    const product = row.productId && (platform !== "google_ads" || !Object.hasOwn(row, "merchantId"))
      ? products.get(productKey(row.businessDate, row.productId)) : null;
    if (channel) row.conversionChannelName = channel;
    if (product) row.conversionProductName = product;
  }
  return result;
}
