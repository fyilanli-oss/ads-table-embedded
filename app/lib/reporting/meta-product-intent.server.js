import {sourceDecimal} from "../database/dataset-source-values.server.js";
import {reportRoas as reportRatio} from "./conversion-metrics.server.js";

const readSql = "select analytics.read_meta_product_intent_facts($1::uuid, $2::bigint, $3::bigint, $4::date, $5::date) as intent";

export async function readMetaProductIntent(database, scope) {
  const result = await database.query(readSql, scope);
  if (result?.rows?.length !== 1) throw new Error("CONVERSIONS_RESULT_INVALID");
  const {intent} = result.rows[0];
  if (intent === null) return {status: "unavailable", rows: []};
  if (!Array.isArray(intent?.rows)) throw new Error("CONVERSIONS_RESULT_INVALID");

  return {status: intent.status, rows: intent.rows.map(row => {
    const productViews = sourceDecimal(row.counts.product_views);
    const addToCart = sourceDecimal(row.counts.add_to_cart);
    const checkout = sourceDecimal(row.counts.checkout);
    const purchase = sourceDecimal(row.counts.purchase);
    return {
      platform: "meta", businessDate: row.business_date, sourceTimezone: row.source_timezone,
      campaignId: row.campaign_id, campaign: row.campaign_name, channelId: row.channel_id, channelType: "ad",
      productId: row.product_id, productViews, addToCart, checkout, purchase,
      viewToCartRate: reportRatio(addToCart, productViews),
      cartToCheckoutRate: reportRatio(checkout, addToCart),
      checkoutToPurchaseRate: reportRatio(purchase, checkout),
      viewToPurchaseRate: reportRatio(purchase, productViews),
    };
  })};
}
