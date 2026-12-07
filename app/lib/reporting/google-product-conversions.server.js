import {addSourceDecimals} from "../database/dataset-source-values.server.js";
import {projectStoredGoogleDataset} from "../providers/stored-dataset-projection.server.js";

const campaignTypes = new Set(["PERFORMANCE_MAX", "SHOPPING"]);
const sumObserved = (total, amount) => total === null || amount === null ? null : addSourceDecimals(total, amount);

/**
 * Returns the Purchase and Sales fields at the sold-product report grain.
 * A verified Channel, when available, is carried on the row for later rollups.
 */
export function projectGoogleProductConversionSales(bundle) {
  const {rows} = projectStoredGoogleDataset(bundle);
  const products = new Map();
  for (const {table, row} of rows) {
    if (table !== "cpd_product_sales_facts" || !campaignTypes.has(row.campaign_type)) continue;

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
