import {labelConversions} from "./conversion-labels.server.js";
import {selectGoogleChannel} from "./google-channel-placement.server.js";
import {sourceDecimal} from "../database/dataset-source-values.server.js";
import {addReportRow, channelIdentity, mergeSalesAndSpend, reportCpc, reportRoas} from "./conversion-metrics.server.js";
import {projectStoredGoogleDataset} from "../providers/stored-dataset-projection.server.js";

const channelTypes = new Map([["PERFORMANCE_MAX", "asset_group"], ["SHOPPING", "ad_group"]]);
const salesMetrics = ["purchase", "sales"];
const unknownPmaxChannel = "Asset Group belirsiz";
const spendMetrics = ["spend", "click"];

function verifiedParent(row) {
  const id = row.verified_shopify_product_id;
  return typeof id === "string" && /^gid:\/\/shopify\/Product\/[1-9][0-9]*$/.test(id) ? {shopifyParent: id} : {};
}

// Resolve native purchase carriers and PMax groups first. Aggregate each side
// separately so a sold-only offer cannot erase another variant's spend.
function parentMetrics(native, performance = false) {
  const result = new Map();
  for (const [key, row] of native) {
    if (!row.shopifyParent) {
      result.set(key, row);
      continue;
    }
    const identity = {...channelIdentity(row), productId: row.shopifyParent};
    const values = {};
    // A missing source stays null. Metrics moved to another group have no key.
    for (const metric of ["click", "spend", "purchase", "quantityOrdered", "sales", "productPurchase"]) {
      if (Object.hasOwn(row, metric)) values[metric] = row[metric];
    }
    // Match the Channel rollup: only offers eligible for this group contribute.
    if (performance && row.channelProductPurchase != null) values.channelProductPurchase = row.channelProductPurchase;
    addReportRow(result, identity, row.campaign, values);
    if (performance) {
      const parent = result.get(JSON.stringify(identity));
      const {productId, merchantId, feedLabel, language} = row;
      parent.googleOffers ??= [];
      if (!row.intentElsewhere) parent.googleOffers.push({productId, merchantId, feedLabel, language});
    }
  }
  return result;
}

// The reader is scoped to one store and account. Keep distinct placements
// for the reporting day until the source of each sale is known.
function salePlacements(rows, report) {
  const placements = new Map();
  function key(row) {
    const context = row.product_context;
    const product = report ? verifiedParent(row).shopifyParent : row.native_product_id ?? row.native_sold_product_id;
    if (!product) return null;
    return JSON.stringify([row.business_date, row.source_timezone, row.source_currency, product,
      context.merchant_id, context.feed_label, context.language ?? context.content_language]);
  }
  for (const {table, row} of rows) {
    if (table !== "cpd_product_performance_facts" || !channelTypes.has(row.campaign_type)
      || row.source_completeness !== "complete") continue;
    const id = key(row);
    if (!id) continue;
    const type = channelTypes.get(row.campaign_type);
    const group = row.channel_resolution === "verified" && row.channel_type === type
      ? row.channel_id : type === "asset_group" && row.pmax_click_asset_group_id === row.pmax_spend_asset_group_id
        ? row.pmax_click_asset_group_id : null;
    if (!group || !row.root_entity_id) {
      placements.set(id, null);
      continue;
    }
    if (!placements.has(id)) placements.set(id, new Map());
    const identity = JSON.stringify([row.campaign_type, row.root_entity_id, type, group]);
    placements.get(id)?.set(identity, {campaignType: row.campaign_type, campaignId: row.root_entity_id,
      campaignName: row.root_entity_name, channelType: type, channelId: group});
  }
  return row => {
    if (!row.native_advertised_product_id || row.native_advertised_product_id === row.native_sold_product_id) return row;
    const target = selectGoogleChannel({
      campaignType: row.campaign_type, campaignId: row.root_entity_id,
      channelType: row.channel_type, channelId: row.channel_resolution === "verified" ? row.channel_id : null,
    }, placements.get(key(row))?.values());
    if (!target) return {...row, channel_resolution: "unresolved", channel_type: null, channel_id: null};
    return {...row, campaign_type: target.campaignType, root_entity_id: target.campaignId,
      root_entity_name: target.campaignName, channel_type: target.channelType,
      channel_id: target.channelId, channel_resolution: "verified"};
  };
}

function productMetrics(rows, sales, includeProductPurchase = false) {
  const products = new Map();
  const placeSale = sales && salePlacements(rows, includeProductPurchase);
  const sourceTable = sales ? "cpd_product_sales_facts" : "cpd_product_performance_facts";
  for (const {table, row: source} of rows) {
    if (table !== sourceTable || !channelTypes.has(source.campaign_type)) continue;
    const row = sales ? placeSale(source) : source;

    const channelType = row.channel_resolution === "verified" ? row.channel_type : null;
    const channelId = row.channel_resolution === "verified" ? row.channel_id : null;
    const {merchant_id: merchantId, feed_label: feedLabel, language, content_language: contentLanguage} = row.product_context;
    const identity = {
      platform: "google_ads",
      businessDate: row.business_date,
      campaignType: row.campaign_type,
      campaignId: row.root_entity_id,
      channelType, channelId,
      currency: row.source_currency,
      sourceTimezone: row.source_timezone,
      productId: sales ? row.native_sold_product_id : row.native_product_id,
      merchantId, feedLabel, language: language ?? contentLanguage ?? null,
      ...(includeProductPurchase ? verifiedParent(row) : {}),
    };
    const complete = row.source_completeness === "complete";
    let intentElsewhere = false;
    const values = sales
      ? {purchase: complete ? row.sales_quantity : null, sales: complete ? row.sales_value : null}
      : {spend: complete ? row.spend_value : null, click: complete ? row.ad_click ?? row.click ?? null : null};
    if (!sales && includeProductPurchase) {
      values.productPurchase = (complete || row.pmax_purchase_report === true) && !products.has(JSON.stringify(identity))
        ? sourceDecimal(row.intent_counts?.purchase) : null;
    }
    if (!sales && identity.campaignType === "PERFORMANCE_MAX" && channelId === null) {
      // SQL exposes the per-metric proofs as columns. Stored-source projections keep them in provenance.
      const assignments = [
        ["spend", row.pmax_spend_asset_group_id ?? row.provenance?.pmax_spend_asset_group?.channelId],
        ["click", row.pmax_click_asset_group_id ?? row.provenance?.pmax_click_asset_group?.channelId],
      ];
      if (includeProductPurchase) assignments.push(["productPurchase", row.pmax_purchase_asset_group_id]);
      const byGroup = new Map();
      for (const [metric, group] of assignments) {
        if (values[metric] === null || !/^[1-9][0-9]{0,18}$/.test(group)) continue;
        if (!byGroup.has(group)) byGroup.set(group, {});
        byGroup.get(group)[metric] = values[metric];
        if (identity.shopifyParent) delete values[metric];
        else values[metric] = null;
      }
      const intentGroup = complete && /^[1-9][0-9]{0,18}$/.test(row.intent_counts?.asset_group_id)
        ? row.intent_counts.asset_group_id : null;
      for (const [group, metrics] of byGroup) {
        const counts = row.pmax_purchase_report === true && metrics.productPurchase != null
          ? {...metrics, channelProductPurchase: metrics.productPurchase} : metrics;
        const target = {...identity, channelType: "asset_group", channelId: group};
        addReportRow(products, target, row.root_entity_name, counts);
        if (identity.shopifyParent && group !== intentGroup) products.get(JSON.stringify(target)).intentElsewhere = true;
      }
      if (byGroup.size && Object.values(values).every(value => value === null)) continue;
      intentElsewhere = identity.shopifyParent && intentGroup !== null;
    }
    const shoppingGroup = identity.campaignType === "SHOPPING" && channelType === "ad_group" && channelId !== null;
    if (!sales && includeProductPurchase && (shoppingGroup || row.pmax_purchase_report === true)) {
      values.channelProductPurchase = values.productPurchase;
    }
    addReportRow(products, identity, row.root_entity_name, values);
    if (intentElsewhere) products.get(JSON.stringify(identity)).intentElsewhere = true;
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
    const values = Object.fromEntries(metrics.filter(metric => Object.hasOwn(product, metric)).map(metric => [metric, product[metric]]));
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
  const performance = [...spend];
  const channels = mergeSalesAndSpend(channelMetrics(sales, salesMetrics), channelMetrics(performance, spendMetrics));
  const purchases = channelMetrics(performance.filter(row => row.channelProductPurchase != null), ["channelProductPurchase"]);
  const unclassified = new Set(channels.filter(row => row.channelId === null).map(campaignDayKey));
  return channels.map(row => {
    const count = purchases.get(JSON.stringify(channelIdentity(row)))?.channelProductPurchase;
    return {
      ...row, ...(count == null ? {} : {productPurchase: count}),
      channelLabel: row.channelId === null ? row.campaignType === "PERFORMANCE_MAX" ? unknownPmaxChannel : "Unknown" : null,
      cpc: unclassified.has(campaignDayKey(row)) ? null : reportCpc(row.click, row.spend),
      roas: unclassified.has(campaignDayKey(row)) ? null : reportRoas(row.sales, row.spend),
    };
  });
}

export function projectGoogleProductAndChannelConversionSales(bundle, options) {
  return projectShoppingAndPmax(projectStoredGoogleDataset(bundle, options).rows);
}

function projectShoppingAndPmax(rows, includeProductPurchase = false) {
  // Spend follows the advertised item. A different sold item retains the sales,
  // while each performance row contributes to Channel spend only once.
  const sales = productMetrics(rows, true, includeProductPurchase);
  const spend = productMetrics(rows, false, includeProductPurchase);
  const sold = parentMetrics(sales);
  const advertised = parentMetrics(spend, true);
  // Only performance offers may consume native Intent. A sold-only row may
  // have a different mapping even when its native ID matches an offer.
  if (includeProductPurchase) {
    for (const [key, row] of sold) {
      if (!advertised.has(key)) row.googleOffers = [];
    }
    // Absence of a sold line is different from a sale with an unreadable value.
    // Keep each expense on its own verified parent, never on a cross-sold item.
    for (const [key, row] of advertised) {
      if (!sold.has(key) && row.channelId && !Object.hasOwn(row, "merchantId") && row.spend != null) {
        row.googleCostOnly = true;
      }
    }
  }
  return {
    product: mergeSalesAndSpend(sold, advertised),
    channel: rollupGoogleProductConversions({sales: sales.values(), spend: spend.values()}),
  };
}


/** Keep the Dataset intact. Exclude Search before grouping, labels and totals. */
export function projectGoogleConversionFacts(facts) {
  const reportFacts = facts.filter(row => row.campaign_type !== "SEARCH");
  const productFacts = reportFacts.map(({table_name: table, ...row}) => ({table, row}));
  const {product, channel} = projectShoppingAndPmax(productFacts, true);
  const forReport = ({productPurchase = null, ...row}) => ({...row, catalogUsage: "catalog",
    quantityOrdered: row.purchase, purchase: productPurchase,
    cpc: Object.hasOwn(row, "cpc") ? row.cpc : reportCpc(row.click, row.spend),
    roas: Object.hasOwn(row, "roas") ? row.roas : reportRoas(row.sales, row.spend)});
  return labelConversions("google_ads", reportFacts, {product: product.map(forReport), channel: channel.map(forReport)});
}
