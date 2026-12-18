import {sourceDecimal} from "../database/dataset-source-values.server.js";
import {addReportRow, channelIdentity, reportRatio} from "./conversion-metrics.server.js";
import {reportCatalogUsage} from "./report-catalog-evidence.server.js";

export function projectChannelIntent(platform, facts) {
  if (facts === null) return {status: "unavailable", rows: []};
  if (!Array.isArray(facts)) throw new Error("CONVERSIONS_RESULT_INVALID");
  if (facts.some(row => row.table_name === "channel_intent_range_too_wide")) {
    return {status: "range_too_wide", rows: []};
  }

  const channels = new Map();
  for (const row of facts) {
    if (row.table_name !== "channel_intent") continue;
    const identity = channelIdentity({
      platform, businessDate: row.business_date, campaignType: row.campaign_type,
      campaignId: row.root_entity_id, channelType: row.channel_type, channelId: row.channel_id,
      currency: row.source_currency, sourceTimezone: row.source_timezone,
    });
    const observed = row.source_completeness === "complete";
    addReportRow(channels, identity, row.root_entity_name, {
      click: observed ? sourceDecimal(row.click) : null,
      addToCart: observed ? sourceDecimal(row.add_to_cart) : null,
      checkout: observed ? sourceDecimal(row.checkout) : null,
      purchase: observed ? sourceDecimal(row.purchase) : null,
    });
    channels.get(JSON.stringify(identity)).channelLabel ??= row.channel_name ?? null;
  }

  const rows = [...channels.values()].map(row => ({
    ...row,
    productViews: null,
    viewToCartRate: null,
    cartToCheckoutRate: reportRatio(row.checkout, row.addToCart),
    checkoutToPurchaseRate: reportRatio(row.purchase, row.checkout),
    viewToPurchaseRate: null,
    ...(platform === "klaviyo" ? {coverage: [row.addToCart, row.checkout, row.purchase].includes(null) ? "partial" : "complete"} : {}),
  }));
  return {status: !rows.length ? "no_data" : rows.some(row => row.coverage === "partial") ? "partial" : "available", rows};
}

const googleCatalogChannels = new Map([["SHOPPING", "ad_group"], ["PERFORMANCE_MAX", "asset_group"]]);
const googleIntentMetrics = {addToCart: "add_to_cart", checkout: "checkout", purchase: "purchase"};

function googleIntentRow(fact, resolveIntentGroup) {
  const campaignType = fact.campaign_type;
  const channelType = googleCatalogChannels.get(campaignType);
  const intentGroup = fact.intent_counts?.asset_group_id;
  const channelId = fact.channel_resolution === "verified" && fact.channel_type === channelType ? fact.channel_id
    : resolveIntentGroup && campaignType === "PERFORMANCE_MAX" && fact.source_completeness === "complete"
      && typeof intentGroup === "string" && /^[1-9][0-9]{0,18}$/.test(intentGroup) ? intentGroup : null;
  const scope = channelIdentity({
    platform: "google_ads", businessDate: fact.business_date, campaignType, campaignId: fact.root_entity_id,
    channelType: channelId != null ? channelType : null, channelId,
    currency: fact.source_currency, sourceTimezone: fact.source_timezone,
  });
  const context = fact.product_context ?? {};
  const identity = {
    ...scope, productId: fact.native_product_id, merchantId: context.merchant_id,
    feedLabel: context.feed_label, language: context.language ?? context.content_language ?? null,
  };
  const counts = Object.fromEntries(Object.entries(googleIntentMetrics).map(([field, source]) =>
    [field, sourceDecimal(fact.intent_counts?.[source])]));
  counts.click = fact.source_completeness === "complete" ? sourceDecimal(fact.ad_click) : null;
  return {identity, counts};
}

function withVerifiedPmaxClickGroup(row, clickGroup) {
  if (row.campaignType !== "PERFORMANCE_MAX" || row.channelId !== null || row.click === null
    || typeof clickGroup !== "string" || !/^[1-9][0-9]{0,18}$/.test(clickGroup)) return [row];
  const clickRow = {...row, channelType: "asset_group", channelId: clickGroup,
    channelLabel: undefined, addToCart: null, checkout: null, purchase: null};
  return [clickRow, {...row, click: null}];
}

function googleIntentOutput(row) {
  return {...row, productViews: null, viewToCartRate: null, viewToPurchaseRate: null,
    cartToCheckoutRate: reportRatio(row.checkout, row.addToCart),
    checkoutToPurchaseRate: reportRatio(row.purchase, row.checkout),
    coverage: [row.addToCart, row.checkout, row.purchase].every(count => count !== null) ? "complete" : "partial"};
}

function catalogScopeKey(row) {
  return JSON.stringify([row.businessDate, row.campaignType, row.campaignId, row.currency, row.sourceTimezone]);
}

export function projectGoogleIntent(facts, {resolvePmaxIntentGroup = false} = {}) {
  const nativeChannel = projectChannelIntent("google_ads", facts);
  if (facts === null) return {product: nativeChannel, channel: nativeChannel};

  const products = new Map(), pmaxClickGroups = new Map();
  const productCatalogProof = new Set();
  const nonCatalogScopes = new Set();
  for (const fact of facts) {
    if (!googleCatalogChannels.has(fact.campaign_type)) continue;
    const catalogUsage = reportCatalogUsage("google_ads", fact.catalog_evidence, fact.business_date);
    const {identity, counts} = googleIntentRow(fact, resolvePmaxIntentGroup);
    if (catalogUsage === "non_catalog") nonCatalogScopes.add(catalogScopeKey(identity));
    if (fact.table_name !== "cpd_product_performance_facts") continue;
    const key = JSON.stringify(identity);
    if (fact.source_completeness === "complete" && catalogUsage === "catalog") productCatalogProof.add(key);
    const observed = products.has(key) ? {click: null, addToCart: null, checkout: null, purchase: null} : counts;
    if (resolvePmaxIntentGroup) pmaxClickGroups.set(key, products.has(key) ? null : fact.pmax_click_asset_group_id);
    products.set(key, {...identity, ...observed, campaign: fact.root_entity_name,
      ...(identity.channelId != null && fact.channel_name != null ? {channelLabel: fact.channel_name} : {}),
    });
  }

  const expand = ([key, row]) => withVerifiedPmaxClickGroup(row, pmaxClickGroups.get(key));
  const rows = [...products].flatMap(expand);
  const productRows = [...products]
    .filter(([key, row]) => productCatalogProof.has(key) && !nonCatalogScopes.has(catalogScopeKey(row)))
    .flatMap(expand).map(googleIntentOutput);
  const groups = new Map();
  const unresolved = new Set(rows.filter(row => row.channelId == null).map(catalogScopeKey));
  const unresolvedClick = new Set([...products].filter(([key, row]) =>
    row.channelId == null && expand([key, row]).length === 1).map(([, row]) => catalogScopeKey(row)));
  for (const row of rows) {
    if (row.channelId == null) continue;
    const identity = channelIdentity(row);
    const counts = Object.fromEntries(Object.keys(googleIntentMetrics).map(metric => [
      metric, unresolved.has(catalogScopeKey(row)) ? null : row[metric],
    ]));
    counts.click = unresolvedClick.has(catalogScopeKey(row)) ? null : row.click;
    addReportRow(groups, identity, row.campaign, counts);
    if (row.channelLabel != null) groups.get(JSON.stringify(identity)).channelLabel ??= row.channelLabel;
  }
  const channels = [...groups.values()].map(googleIntentOutput);
  const search = nativeChannel.rows.filter(row => row.campaignType === "SEARCH");
  const status = list => list.length === 0 ? "no_data" : list.some(row => row.coverage === "partial") ? "partial" : "available";
  return {
    product: {status: status(productRows), rows: productRows},
    channel: {status: nativeChannel.status === "range_too_wide" ? "range_too_wide"
      : unresolved.size ? "partial" : status([...channels, ...search]),
      rows: [...channels, ...search]},
  };
}
