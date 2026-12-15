import {reportCatalogUsage} from "./report-catalog-evidence.server.js";
import {sourceDecimal} from "../database/dataset-source-values.server.js";
import {addReportRow, channelIdentity, mergeSalesAndSpend, nonCatalogChannel, reportCpc, reportRoas, unknownProduct} from "./conversion-metrics.server.js";
import {projectStoredGoogleDataset} from "../providers/stored-dataset-projection.server.js";

const channelTypes = new Map([["PERFORMANCE_MAX", "asset_group"], ["SHOPPING", "ad_group"]]);
const salesMetrics = ["purchase", "sales"];
const unknownPmaxChannel = "Asset Group belirsiz";
const spendMetrics = ["spend", "click"];

function productMetrics(rows, sales, includeProductPurchase = false) {
  const products = new Map();
  const sourceTable = sales ? "cpd_product_sales_facts" : "cpd_product_performance_facts";
  for (const {table, row} of rows) {
    if (table !== sourceTable || !channelTypes.has(row.campaign_type)) continue;

    const channelType = row.channel_resolution === "verified" ? row.channel_type : null;
    const channelId = row.channel_resolution === "verified" ? row.channel_id : null;
    const {merchant_id: merchantId, feed_label: feedLabel, language} = row.product_context;
    const identity = {
      platform: "google_ads",
      businessDate: row.business_date,
      campaignType: row.campaign_type,
      campaignId: row.root_entity_id,
      channelType, channelId,
      currency: row.source_currency,
      sourceTimezone: row.source_timezone,
      productId: sales ? row.native_sold_product_id : row.native_product_id,
      merchantId, feedLabel, language,
    };
    const complete = row.source_completeness === "complete";
    const values = sales
      ? {purchase: complete ? row.sales_quantity : null, sales: complete ? row.sales_value : null}
      : {spend: complete ? row.spend_value : null, click: complete ? row.ad_click ?? row.click ?? null : null};
    if (!sales && includeProductPurchase) {
      values.productPurchase = complete && !products.has(JSON.stringify(identity))
        ? sourceDecimal(row.intent_counts?.purchase) : null;
    }
    addReportRow(products, identity, row.root_entity_name, values);
  }
  return products;
}

function channelMetrics(products, metrics) {
  const channels = new Map();
  for (const product of products) {
    const identity = channelIdentity(product);
    const resolved = product.channelId && channelTypes.get(product.campaignType) === product.channelType;
    if (!resolved && product.channelId !== null && product.campaignType !== "PERFORMANCE_MAX") continue;
    if (!resolved) {
      identity.channelId = null;
      identity.channelType = null;
    }
    const values = Object.fromEntries(metrics.map(metric => [metric, product[metric] ?? null]));
    addReportRow(channels, identity, product.campaign, values);
  }
  return channels;
}

function campaignDayKey({businessDate, campaignId, currency, sourceTimezone}) {
  return JSON.stringify([businessDate, campaignId, currency, sourceTimezone]);
}

export function projectGoogleProductConversionSales(bundle, options) {
  return [...productMetrics(projectStoredGoogleDataset(bundle, options).rows, true).values()];
}

export function rollupGoogleProductConversionSales(products) {
  return [...channelMetrics(products, salesMetrics).values()];
}

export function rollupGoogleProductConversions({sales, spend}) {
  const channels = mergeSalesAndSpend(channelMetrics(sales, salesMetrics), channelMetrics(spend, spendMetrics));
  const unclassified = new Set(channels.filter(row => row.channelId === null).map(campaignDayKey));
  return channels.map(row => ({
    ...row,
    channelLabel: row.channelId === null ? row.campaignType === "PERFORMANCE_MAX" ? unknownPmaxChannel : "Unknown" : null,
    cpc: unclassified.has(campaignDayKey(row)) ? null : reportCpc(row.click, row.spend),
    roas: unclassified.has(campaignDayKey(row)) ? null : reportRoas(row.sales, row.spend),
  }));
}

export function projectGoogleProductAndChannelConversionSales(bundle, options) {
  return projectShoppingAndPmax(projectStoredGoogleDataset(bundle, options).rows);
}

function projectShoppingAndPmax(rows, includeProductPurchase = false) {
  // Spend follows the advertised item. A different sold item retains the sales,
  // while each performance row contributes to Channel spend only once.
  const sales = productMetrics(rows, true);
  const spend = productMetrics(rows, false, includeProductPurchase);
  return {
    product: mergeSalesAndSpend(sales, spend),
    channel: rollupGoogleProductConversions({sales: sales.values(), spend: spend.values()}),
  };
}

/** Maps the private, shop-bound SQL read to the same output as the local replay. */
export function projectGoogleConversionFacts(facts) {
  const productFacts = [];
  const search = new Map(), catalogEvidence = new Map();
  for (const {table_name: table, ...row} of facts) {
    if (table !== "pd_facts") {
      productFacts.push({table, row});
      continue;
    }
    const identity = channelIdentity({
      platform: "google_ads", businessDate: row.business_date, campaignType: row.campaign_type,
      campaignId: row.root_entity_id, channelType: row.channel_type, channelId: row.channel_id,
      currency: row.source_currency, sourceTimezone: row.source_timezone,
    });
    const complete = row.source_completeness === "complete";
    const key = JSON.stringify(identity);
    const state = reportCatalogUsage("google_ads", complete ? row.catalog_evidence : null, row.business_date);
    catalogEvidence.set(key, catalogEvidence.has(key) && catalogEvidence.get(key) !== state ? "unknown" : state);
    addReportRow(search, identity, row.root_entity_name, {
      sales: complete ? row.sales_value : null,
      purchase: complete ? sourceDecimal(row.sales_quantity) : null,
      click: complete ? sourceDecimal(row.ad_click) : null,
      spend: complete ? sourceDecimal(row.spend_value) : null,
    });
  }
  const {product, channel} = projectShoppingAndPmax(productFacts, true);
  const forReport = ({productPurchase = null, ...row}) => ({...row, catalogUsage: "catalog",
    quantityOrdered: row.purchase, purchase: productPurchase,
    cpc: Object.hasOwn(row, "cpc") ? row.cpc : reportCpc(row.click, row.spend),
    roas: Object.hasOwn(row, "roas") ? row.roas : reportRoas(row.sales, row.spend)});
  const unknown = [], channelOnly = [];
  for (const [key, row] of search) {
    const catalogUsage = catalogEvidence.get(key);
    if (catalogUsage === "non_catalog") channelOnly.push(nonCatalogChannel(row));
    else unknown.push({...unknownProduct(row), catalogUsage});
  }
  return {product: [...product.map(forReport), ...unknown], channel: [...channel.map(forReport), ...unknown, ...channelOnly]};
}
