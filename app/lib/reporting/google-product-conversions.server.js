import {addSourceDecimals} from "../database/dataset-source-values.server.js";
import {projectStoredGoogleDataset} from "../providers/stored-dataset-projection.server.js";

const channelTypes = new Map([["PERFORMANCE_MAX", "asset_group"], ["SHOPPING", "ad_group"]]);
const sumObserved = (total, amount) => total === null || amount === null ? null : addSourceDecimals(total, amount);
const salesMetrics = ["purchase", "sales"];
const unknownPmaxChannel = "Asset Group belirsiz";
const spendMetrics = ["spend"];

function channelIdentity(row) {
  const {platform, businessDate, campaignType, campaignId, channelType, channelId, currency, sourceTimezone} = row;
  return {platform, businessDate, campaignType, campaignId, channelType, channelId, currency, sourceTimezone};
}

function addRow(groups, identity, campaign, values) {
  const key = JSON.stringify(identity);
  const existing = groups.get(key);
  if (!existing) {
    groups.set(key, {...identity, campaign, ...values});
    return;
  }
  for (const [metric, value] of Object.entries(values)) existing[metric] = sumObserved(existing[metric], value);
}

function productMetrics(rows, sales) {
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
      : {spend: complete ? row.spend_value : null};
    addRow(products, identity, row.root_entity_name, values);
  }
  return products;
}

function channelMetrics(products, metrics) {
  const channels = new Map();
  for (const product of products) {
    const identity = channelIdentity(product);
    const resolved = product.channelId && channelTypes.get(product.campaignType) === product.channelType;
    if (!resolved && product.campaignType !== "PERFORMANCE_MAX") continue;
    if (!resolved) {
      identity.channelId = null;
      identity.channelType = null;
    }
    const values = Object.fromEntries(metrics.map(metric => [metric, product[metric]]));
    addRow(channels, identity, product.campaign, values);
  }
  return channels;
}

function campaignDayKey({businessDate, campaignId, currency, sourceTimezone}) {
  return JSON.stringify([businessDate, campaignId, currency, sourceTimezone]);
}

function mergeSalesAndSpend(sales, spend) {
  return [...new Set([...sales.keys(), ...spend.keys()])].map(key => ({
    purchase: null, sales: null, spend: null, ...sales.get(key), ...spend.get(key),
  }));
}

function reportRoas(sales, spend) {
  if (sales === null || spend === null || spend === "0") return null;
  const [wholeSales, fractionSales = ""] = sales.split(".");
  const [wholeSpend, fractionSpend = ""] = spend.split(".");
  const numerator = BigInt(wholeSales + fractionSales) * 10n ** BigInt(fractionSpend.length + 6);
  const divisor = BigInt(wholeSpend + fractionSpend) * 10n ** BigInt(fractionSales.length);
  const digits = ((numerator + divisor / 2n) / divisor).toString().padStart(7, "0");
  const fraction = digits.slice(-6).replace(/0+$/, "");
  return digits.slice(0, -6) + (fraction ? "." + fraction : "");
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
    channelLabel: row.channelId === null ? unknownPmaxChannel : null,
    roas: unclassified.has(campaignDayKey(row)) ? null : reportRoas(row.sales, row.spend),
  }));
}

export function projectGoogleProductAndChannelConversionSales(bundle, options) {
  return projectShoppingAndPmax(projectStoredGoogleDataset(bundle, options).rows);
}

function projectShoppingAndPmax(rows) {
  // Spend follows the advertised item. A different sold item retains the sales,
  // while each performance row contributes to Channel spend only once.
  const sales = productMetrics(rows, true);
  const spend = productMetrics(rows, false);
  return {
    product: mergeSalesAndSpend(sales, spend),
    channel: rollupGoogleProductConversions({sales: sales.values(), spend: spend.values()}),
  };
}

/** Maps the private, shop-bound SQL read to the same output as the local replay. */
export function projectGoogleConversionFacts(facts) {
  const productFacts = [];
  const search = new Map();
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
    addRow(search, identity, row.root_entity_name, {
      spend: complete ? row.spend_value : null, purchase: complete ? row.sales_quantity : null, sales: complete ? row.sales_value : null,
    });
  }
  const {product, channel} = projectShoppingAndPmax(productFacts);
  for (const row of search.values()) {
    channel.push({...row, channelLabel: null, roas: reportRoas(row.sales, row.spend)});
    product.push({...row, productId: null, product: "Unknown", spend: null, roas: null});
  }
  return {product, channel};
}
