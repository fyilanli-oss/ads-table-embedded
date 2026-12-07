import {addSourceDecimals} from "../database/dataset-source-values.server.js";
import {projectStoredGoogleDataset} from "../providers/stored-dataset-projection.server.js";

const channelTypes = new Map([["PERFORMANCE_MAX", "asset_group"], ["SHOPPING", "ad_group"]]);
const sumObserved = (total, amount) => total === null || amount === null ? null : addSourceDecimals(total, amount);

/**
 * Returns the Purchase and Sales fields at the sold-product report grain.
 * A verified Channel, when available, is carried on the row for later rollups.
 */
export function projectGoogleProductConversionSales(bundle, options) {
  const {rows} = projectStoredGoogleDataset(bundle, options);
  const products = new Map();
  for (const {table, row} of rows) {
    if (table !== "cpd_product_sales_facts" || !channelTypes.has(row.campaign_type)) continue;

    const channelType = row.channel_resolution === "verified" ? row.channel_type : null;
    const channelId = row.channel_resolution === "verified" ? row.channel_id : null;
    const {merchant_id: merchantId, feed_label: feedLabel, language} = row.product_context;
    const identity = {
      platform: "google_ads",
      businessDate: row.business_date,
      campaignType: row.campaign_type,
      campaignId: row.root_entity_id,
      channelType,
      channelId,
      productId: row.native_sold_product_id,
      merchantId,
      feedLabel,
      language,
      currency: row.source_currency,
      sourceTimezone: row.source_timezone,
    };
    const key = JSON.stringify(identity);
    const product = products.get(key);
    const complete = row.source_completeness === "complete";
    const purchase = complete ? row.sales_quantity : null;
    const sales = complete ? row.sales_value : null;
    if (product) {
      product.purchase = sumObserved(product.purchase, purchase);
      product.sales = sumObserved(product.sales, sales);
    } else {
      products.set(key, {...identity, campaign: row.root_entity_name, purchase, sales});
    }
  }
  return [...products.values()];
}

/** Aggregates verified Product rows without mixing currencies, days or Channels. */
export function rollupGoogleProductConversionSales(products) {
  const channels = new Map();
  for (const product of products) {
    const {platform, businessDate, campaignType, campaignId, campaign, channelType, channelId,
      currency, sourceTimezone, purchase, sales} = product;
    if (!channelId || channelTypes.get(campaignType) !== channelType) continue;

    const identity = {platform, businessDate, campaignType, campaignId, channelType, channelId, currency, sourceTimezone};
    const key = JSON.stringify(identity);
    const channel = channels.get(key);
    if (channel) {
      channel.purchase = sumObserved(channel.purchase, purchase);
      channel.sales = sumObserved(channel.sales, sales);
    } else {
      channels.set(key, {...identity, campaign, purchase, sales});
    }
  }
  return [...channels.values()];
}

export function projectGoogleProductAndChannelConversionSales(bundle, options) {
  const product = projectGoogleProductConversionSales(bundle, options);
  return {product, channel: rollupGoogleProductConversionSales(product)};
}
