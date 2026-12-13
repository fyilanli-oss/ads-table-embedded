import {addSourceDecimals, sourceDecimal} from "../database/dataset-source-values.server.js";
import {channelIdentity, reportRoas as reportRatio} from "./conversion-metrics.server.js";
import {readMetaIntentShopifyProduct} from "../database/meta-intent-product-binding.server.js";
import {reportCatalogUsage} from "./report-catalog-evidence.server.js";

const readSql = "select analytics.read_meta_product_intent_facts($1::uuid, $2::bigint, $3::bigint, $4::date, $5::date) as intent";

export async function readMetaProductIntent(database, scope, facts = []) {
  const result = await database.query(readSql, scope);
  if (result?.rows?.length !== 1) throw new Error("CONVERSIONS_RESULT_INVALID");
  const {intent} = result.rows[0];
  if (intent === null) return {status: "unavailable", rows: []};
  if (!Array.isArray(intent?.rows)) throw new Error("CONVERSIONS_RESULT_INVALID");

  const catalogByAd = new Map(), identities = new Map();
  for (const fact of facts) {
    if (fact.channel_type !== "ad") continue;
    const key = productChannelKey({businessDate: fact.business_date, campaignId: fact.root_entity_id,
      channelId: fact.channel_id, sourceTimezone: fact.source_timezone});
    if (fact.table_name === "cpd_product_performance_facts") {
      const productKey = JSON.stringify([key, fact.native_product_id]);
      identities.set(productKey, identities.has(productKey) || fact.source_completeness !== "complete"
        ? null : readMetaIntentShopifyProduct(fact));
      continue;
    }
    if (fact.table_name !== "pd_facts") continue;
    const proof = fact.source_completeness === "complete" ? fact.catalog_evidence : null;
    const catalog = reportCatalogUsage("meta", proof, fact.business_date) === "catalog";
    catalogByAd.set(key, catalog && (catalogByAd.get(key) ?? true));
  }

  const sourceRows = intent.rows.filter(row => catalogByAd.get(productChannelKey({businessDate: row.business_date,
    campaignId: row.campaign_id, channelId: row.channel_id, sourceTimezone: row.source_timezone})) === true).map(row => {
    const productViews = sourceDecimal(row.counts.product_views);
    const addToCart = sourceDecimal(row.counts.add_to_cart);
    const checkout = sourceDecimal(row.counts.checkout);
    const purchase = sourceDecimal(row.counts.purchase);
    const identity = identities.get(JSON.stringify([productChannelKey({businessDate: row.business_date,
      campaignId: row.campaign_id, channelId: row.channel_id, sourceTimezone: row.source_timezone}), row.product_id]));
    return {
      platform: "meta", businessDate: row.business_date, sourceTimezone: row.source_timezone,
      campaignId: row.campaign_id, campaign: row.campaign_name, channelId: row.channel_id, channelType: "ad",
      productId: row.product_id, productViews, addToCart, checkout, purchase,
      ...(identity && {shopifyProductId: identity.product_id, sku: identity.sku}),
      viewToCartRate: reportRatio(addToCart, productViews),
      cartToCheckoutRate: reportRatio(checkout, addToCart),
      checkoutToPurchaseRate: reportRatio(purchase, checkout),
      viewToPurchaseRate: reportRatio(purchase, productViews),
    };
  });
  const status = !sourceRows.length && intent.status === "available" ? "no_data" : intent.status;
  return sourceRows.some(row => row.shopifyProductId)
    ? {status, rows: groupMetaIntentProducts(sourceRows), sourceRows} : {status, rows: sourceRows};
}

const intentMetrics = ["productViews", "addToCart", "checkout", "purchase"];
const productChannelKey = row => JSON.stringify([row.businessDate, row.campaignId, row.channelId, row.sourceTimezone]);
const nativeChannelKey = row => JSON.stringify([productChannelKey(row), row.currency]);

function channelIntentRates({productViews, addToCart, checkout, purchase}) {
  return {
    viewToCartRate: reportRatio(addToCart, productViews),
    cartToCheckoutRate: reportRatio(checkout, addToCart),
    checkoutToPurchaseRate: reportRatio(purchase, checkout),
    viewToPurchaseRate: reportRatio(purchase, productViews),
  };
}

function completeSum(rows, metric) {
  if (!rows.length || rows.some(row => row?.[metric] == null)) return null;
  return rows.reduce((total, row) => addSourceDecimals(total, row[metric]), "0");
}

function groupMetaIntentProducts(rows) {
  const groups = new Map();
  for (const [index, row] of rows.entries()) {
    const key = row.shopifyProductId ? JSON.stringify([productChannelKey(row), row.shopifyProductId]) : index;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return [...groups.values()].map(group => {
    const first = group[0];
    if (!first.shopifyProductId) return first;
    const counts = Object.fromEntries(intentMetrics.map(metric => [metric, completeSum(group, metric)]));
    const sku = group.every(row => row.sku === first.sku) ? first.sku : null;
    return {...first, productId: first.shopifyProductId, sku, ...counts, ...channelIntentRates(counts)};
  });
}

export function projectMetaChannelIntent(channels, productIntent, facts) {
  if (facts === null) return {status: "unavailable", rows: []};

  const products = new Map(), native = new Map();
  for (const product of productIntent.sourceRows ?? productIntent.rows) {
    const key = productChannelKey(product);
    if (!products.has(key)) products.set(key, new Map());
    const byId = products.get(key);
    // Duplicate observations have no safe contribution without a unique source row.
    byId.set(product.productId, byId.has(product.productId) ? null : product);
  }
  for (const fact of facts) {
    if (fact.table_name !== "channel_intent" || fact.channel_type !== "ad") continue;
    const key = nativeChannelKey({
      businessDate: fact.business_date, campaignId: fact.root_entity_id, channelId: fact.channel_id,
      sourceTimezone: fact.source_timezone, currency: fact.source_currency,
    });
    if (!native.has(key)) native.set(key, []);
    native.get(key).push(fact.source_completeness === "complete" ? {
      addToCart: sourceDecimal(fact.add_to_cart),
      checkout: sourceDecimal(fact.checkout),
      purchase: sourceDecimal(fact.purchase),
    } : null);
  }

  const rows = channels.filter(row => row.platform === "meta" && row.channelType === "ad" && row.channelId != null)
    .map(row => {
      const byId = products.get(productChannelKey(row));
      const productIds = new Set(row.products.map(product => product.productId));
      const inputs = row.catalogUsage === "catalog" && productIds.size === byId?.size
        ? [...productIds].map(id => byId.get(id))
        : row.catalogUsage === "non_catalog" ? native.get(nativeChannelKey(row)) ?? [] : [];
      const counts = Object.fromEntries(intentMetrics.map(metric => [metric, completeSum(inputs, metric)]));
      const applicable = row.catalogUsage === "non_catalog" ? intentMetrics.slice(1) : intentMetrics;
      const coverage = applicable.every(metric => counts[metric] !== null) ? "complete" : "partial";
      return {
        ...channelIdentity(row), campaign: row.campaign, channelLabel: row.channelLabel,
        catalogUsage: row.catalogUsage, coverage, ...counts, ...channelIntentRates(counts),
        ...(inputs.some(product => product?.shopifyProductId) && {products: groupMetaIntentProducts(inputs.filter(Boolean))}),
      };
    });
  const status = rows.length === 0 ? "no_data" : rows.some(row => row.coverage === "partial") ? "partial" : "available";
  return {status, rows};
}
