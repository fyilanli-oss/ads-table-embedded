import {emptyDatasetStorageRow, datasetMetricNames, DATASET_EXTENSION_VERSION, GOOGLE_PRODUCT_INTENT_EXTENSION, googleProductIntentMetrics, datasetNativeKey} from "../database/dataset-storage.server.js";
import {recordDatasetCatalogEvidence} from "../database/dataset-catalog-evidence.server.js";
import {isStoredDatasetSource} from "../database/dataset-source-reader.server.js";
import {canonicalSourceJson} from "../database/source-evidence-store.server.js";
import {sourceText, sourceDecimal, addSourceDecimals, positiveSourceDecimal, sourceScalar} from "../database/dataset-source-values.server.js";
import {googleMerchantQuery, GOOGLE_DAILY_PRODUCT_PURCHASE_PLAN, GOOGLE_PMAX_PRODUCT_PURCHASE_FAMILY, buildGooglePmaxProductPurchaseQuery, GOOGLE_CATALOG_USAGE_FAMILY, GOOGLE_DAILY_PRODUCT_INTENT_PLAN, GOOGLE_PRODUCT_INTENT_QUERY_FAMILIES, buildGoogleProductIntentQueries, buildGoogleCatalogUsageQuery, classifyGoogleCartDataRole, buildGoogleReportingQueries, GOOGLE_REPORTING_QUERY_FAMILIES, GOOGLE_DAILY_PRODUCT_QUERY_FAMILIES, GOOGLE_DAILY_PRODUCT_REPORT_PLAN} from "./google-reporting.server.js";
import {googleProductLanguageCode} from "./google-product-language.server.js";
import {buildGooglePmaxSourceLinks} from "./google-pmax-source-links.server.js";
import {klaviyoBusinessDayTimeframe} from "./klaviyo-reporting.server.js";

export const STORED_DATASET_PROJECTION_VERSION = "eo05b-stored-native-v1";
const fail = code => {throw Error("DATASET_PROJECTION_" + code);};
const metric = (row, name, value) => {
  row[name] = value; row.metric_support[name] = "supported"; row.observation_state[name] = value === null ? "missing" : "present";
};
const refs = pages => [...new Map(pages.map(p => [p.ref.batch_id + ":" + p.ref.page_id, p.ref])).values()];
export function baseStoredFact(bundle, dataset, table, pages, breakdowns = {}) {
  const row = emptyDatasetStorageRow(table);
  Object.assign(row, {business_date: bundle.scope.window.from, source_timezone: dataset.source.timezone,
    reporting_scope: {time_basis: "native_query_business_date", conversion_scope: "normal", units: "native_count_and_source_currency", attribution: "native_query_parameters", native_breakdowns: breakdowns},
    source_identity: null, metric_support: {}, observation_state: {}, metric_extensions: {}, extension_schema_version: DATASET_EXTENSION_VERSION,
    provenance: {projection_version: STORED_DATASET_PROJECTION_VERSION, sources: refs(pages), source_context: dataset.sourceContext},
    source_batch_id: dataset.receipt.batchId, source_completeness: dataset.receipt.sourceState,
    source_currency: dataset.source.currency, target_currency: null, fx_rate_id: null, fx_state: "missing", fx_engine_version: null});
  for (const name of datasetMetricNames(table)) metric(row, name, null);
  if (table !== "pd_facts") Object.assign(row, {channel_type: null, channel_id: null, channel_resolution: "unresolved", product_context: {}});
  if (table === "cpd_product_sales_facts") Object.assign(row, {sales_role: "Unclassified", sales_role_evidence: {}, native_sales_metrics: {}});
  return row;
}
export {metric as setStoredMetric};
function fields(record) {
  if (!record || !Array.isArray(record.fields)) fail("FIELDS_INVALID");
  const out = {};
  for (const entry of record.fields) {
    if (!entry || typeof entry.field !== "string" || Object.hasOwn(out, entry.field)) fail("FIELDS_INVALID");
    out[entry.field] = entry.value;
  }
  return out;
}
export {fields as storedFieldMap};
function googleRecords(dataset, families, day, account, allowCatalogUsage = false) {
  const window = {start: day, end: day};
  const query = {...buildGoogleReportingQueries({dateWindow: window, productLanguages: false}), ...buildGoogleProductIntentQueries(window, {productLanguages: false}), [GOOGLE_PMAX_PRODUCT_PURCHASE_FAMILY]: buildGooglePmaxProductPurchaseQuery(window), [GOOGLE_CATALOG_USAGE_FAMILY]: buildGoogleCatalogUsageQuery(window)};
  const found = new Set(), result = [];
  const extendedQueries = {...buildGoogleReportingQueries({dateWindow: window, pmaxDatedSales: true, campaignFeedTypes: true}), ...buildGoogleProductIntentQueries(window)};
  extendedQueries[GOOGLE_PMAX_PRODUCT_PURCHASE_FAMILY] = buildGooglePmaxProductPurchaseQuery(window, {includeIntent: true});
  const merchantId = dataset.read?.quotaContext?.merchant?.targetAccountId;
  for (const map of [query, extendedQueries]) {
    for (const family of Object.keys(map)) map[family] = googleMerchantQuery(family,map[family],merchantId);
  }
  const versionedFamilies = new Set(["pmax_product_group_aggregate_daily", "campaign_context", GOOGLE_PMAX_PRODUCT_PURCHASE_FAMILY,
    "shopping_product_daily", "shopping_cart_data_product_sales_daily", "search_cart_data_product_sales_daily", "shopping_product_intent_daily"]);
  const seenQueries = new Map();
  for (const page of dataset.pages) {
    if (!families.includes(page.family) && !(allowCatalogUsage && page.family === GOOGLE_CATALOG_USAGE_FAMILY)) fail("FAMILY_INVALID");
    found.add(page.family);
    const versioned = versionedFamilies.has(page.family);
    const expectedQuery = versioned && page.payload.query === extendedQueries[page.family]
      ? extendedQueries[page.family] : query[page.family];
    if (versioned) {
      if (seenQueries.has(page.family) && seenQueries.get(page.family) !== expectedQuery) fail("QUERY_CHANGED");
      seenQueries.set(page.family, expectedQuery);
    }
    if (page.payload.query !== expectedQuery || !Array.isArray(page.payload.selectedFields)
      || page.payload.selectedFields.join() !== /^SELECT\s+([\s\S]+?)\s+FROM\s/i.exec(expectedQuery)[1].split(",").map(x => x.trim()).join()) fail("QUERY_CHANGED");
    for (const record of page.payload.records) {
      const f = fields(record);
      if (Object.keys(f).some(k => !page.payload.selectedFields.includes(k)) || sourceText(f["customer.id"]) !== account
        || f["segments.date"] !== undefined && f["segments.date"] !== day) fail("NATIVE_SCOPE_INVALID");
      if (merchantId && !page.family.startsWith("search_") && page.family !== "campaign_context") {
        for (const field of ["segments.product_merchant_id","campaign.shopping_setting.merchant_id"]) {
          if (page.payload.selectedFields.includes(field) && sourceText(f[field]) !== merchantId) fail("NATIVE_SCOPE_INVALID");
        }
      }
      if (page.family === GOOGLE_PMAX_PRODUCT_PURCHASE_FAMILY) {
        const category = f["segments.conversion_action_category"];
        const expanded = expectedQuery === extendedQueries[page.family];
        if (category !== "PURCHASE" && (!expanded || !["ADD_TO_CART", "BEGIN_CHECKOUT"].includes(category))) fail("CONVERSION_CATEGORY_INVALID");
      }
      result.push({f, page, family: page.family, record});
    }
  }
  if (families.some(f => !found.has(f))) fail("FAMILY_MISSING");
  return result;
}
const get = (f, key, nullable = false) => sourceText(f[key], {nullable});
function googleLeaf(f, family) {
  const shopping = family.startsWith("ad_group_") || family.startsWith("shopping_ad_group_"), pmax = family.startsWith("pmax_asset_group_");
  const type = shopping ? "ad_group" : pmax ? "asset_group" : "ad";
  if (f["campaign.advertising_channel_type"] !== (shopping ? "SHOPPING" : pmax ? "PERFORMANCE_MAX" : "SEARCH")) fail("NATIVE_SCOPE_INVALID");
  const entityId = get(f, shopping ? "ad_group.id" : pmax ? "asset_group.id" : "ad_group_ad.ad.id");
  return {entity_type: type, entity_id: entityId, campaign_id: get(f, "campaign.id"),
    ...!pmax ? {ad_group_id: get(f, "ad_group.id")} : {asset_group_id: entityId}};
}
function googleProductIdentity(f, sales) {
  const native = {campaign_id: get(f, "campaign.id"), merchant_id: get(f, "segments.product_merchant_id"), feed_label: get(f, "segments.product_feed_label"),
    language: get(f, "segments.product_language", true)};
  if (f["ad_group.id"] !== undefined) native.ad_group_id = get(f, "ad_group.id");
  if (sales) {native.sold_product_id = get(f, "segments.product_sold_item_id"); native.advertised_product_id = get(f, "segments.product_item_id", true);}
  else native.product_id = get(f, "segments.product_item_id");
  return native;
}
function pmaxNativeRow({f}) {
  const row = {};
  for (const [field, value] of Object.entries(f)) {
    const [resource, property] = field.split(".").map(key => key.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase()));
    (row[resource] ??= {})[property] = sourceScalar(value);
  }
  return row;
}

function advertisedPmaxKey({f}) {
  return JSON.stringify([f["campaign.id"], f["segments.product_merchant_id"], f["segments.product_feed_label"],
    f["segments.product_language"], f["segments.product_item_id"]].map(sourceScalar));
}

function reviewedPmaxProductLinks(bundle, account, accountRows, productRows, review) {
  if (!review?.owner || canonicalSourceJson(review.owner) !== canonicalSourceJson(bundle.owner)) return new Map();
  const sales = productRows.filter(item => item.family === "pmax_cart_data_product_sales_daily");
  const pd = accountRows.filter(item => item.family === "pmax_asset_group_channel_daily");
  const performance = productRows.filter(item => item.family === "pmax_product_daily");
  if (!sales.length && !performance.length) return new Map();
  const performancePages = new Map(performance.map(item => [advertisedPmaxKey(item), item.page]));
  const {product_sales_links, product_performance_links} = buildGooglePmaxSourceLinks({
    scope: {workspace_id: bundle.owner.workspaceId, install_generation: Number(bundle.owner.generation),
      connection_id: bundle.owner.connectionId, reporting_account_id: bundle.owner.accountId},
    dateWindow: {start: bundle.scope.window.from, end: bundle.scope.window.to},
    timezone: account.source.timezone,
    pdRows: pd.map(pmaxNativeRow),
    productRows: performance.map(pmaxNativeRow),
    saleRows: sales.map(pmaxNativeRow),
    listingEvidence: review.listingEvidence,
  });
  const links = new Map();
  for (const link of product_performance_links) {
    if (link.state === "resolved_from_reviewed_membership") {
      const product = performance[link.source_row_index];
      links.set(product, {channelId: link.channel_id, channelPage: pd[link.pd_row_index].page, performancePage: product.page});
    }
  }
  for (const link of product_sales_links) {
    if (link.state === "resolved_from_reviewed_membership") {
      const sale = sales[link.source_row_index];
      links.set(sale, {channelId: link.channel_id, channelPage: pd[link.pd_row_index].page,
        performancePage: performancePages.get(advertisedPmaxKey(sale))});
    }
  }
  return links;
}

// Native dated lead sales can identify an explicit single-product filter.
// They do not reconstruct a listing tree or identify cross-sold products.
function datedPmaxSaleLinks(productRows, day) {
  const productKey = (campaign, product) => JSON.stringify([campaign, product]);
  const candidates = new Map(), blockedCampaigns = new Set(), directRows = new Map();
  for (const {f, family, page} of productRows) {
    if (family === "pmax_cart_data_product_sales_daily"
      && get(f, "segments.product_item_id", true) === get(f, "segments.product_sold_item_id", true)) {
      const key = productKey(get(f, "campaign.id"), get(f, "segments.product_item_id", true));
      directRows.set(key, (directRows.get(key) ?? 0) + 1);
    }
    if (family !== "pmax_product_group_aggregate_daily"
      || !page.payload.selectedFields.includes("metrics.lead_units_sold")) continue;
    const campaign = get(f, "campaign.id", true), type = get(f, "asset_group_listing_group_filter.type", true);
    if (type === "SUBDIVISION" || type === "UNIT_EXCLUDED") continue;
    const units = sourceDecimal(f["metrics.lead_units_sold"]), value = sourceDecimal(f["metrics.lead_revenue_micros"]);
    if (units === "0" && value === "0") continue;
    const product = get(f, "asset_group_listing_group_filter.case_value.product_item_id.value", true);
    const channelId = get(f, "asset_group.id", true), filterId = get(f, "asset_group_listing_group_filter.id", true);
    const merchant = get(f, "campaign.shopping_setting.merchant_id", true), feed = get(f, "campaign.shopping_setting.feed_label", true);
    if (!campaign || !product || !channelId || !filterId || !merchant || !feed || type !== "UNIT_INCLUDED"
      || f["asset_group_listing_group_filter.listing_source"] !== "SHOPPING" || f["segments.date"] !== day
      || units === null || units === "0" || value === null) {
      blockedCampaigns.add(campaign);
      continue;
    }
    const key = productKey(campaign, product);
    candidates.set(key, candidates.has(key) ? null : {channelId, page, units, value, merchant, feed});
  }
  const links = new Map();
  for (const item of productRows) {
    if (item.family !== "pmax_cart_data_product_sales_daily") continue;
    const {f} = item, campaign = get(f, "campaign.id");
    const product = get(f, "segments.product_item_id", true), key = productKey(campaign, product);
    const candidate = candidates.get(key);
    if (!candidate || blockedCampaigns.has(campaign) || blockedCampaigns.has(null) || directRows.get(key) !== 1
      || f["segments.date"] !== day || f["campaign.advertising_channel_type"] !== "PERFORMANCE_MAX"
      || product !== get(f, "segments.product_sold_item_id", true)
      || candidate.merchant !== get(f, "segments.product_merchant_id", true)
      || candidate.feed !== get(f, "segments.product_feed_label", true)
      || candidate.units !== sourceDecimal(f["metrics.units_sold"])
      || candidate.value !== sourceDecimal(f["metrics.revenue_micros"])
      || candidate.units !== sourceDecimal(f["metrics.lead_units_sold"])
      || candidate.value !== sourceDecimal(f["metrics.lead_revenue_micros"])) continue;
    links.set(item, candidate);
  }
  return links;
}

// Cross-sold items never select the originating group. Require a single observed
// group for the campaign that day and the advertised item's own matched activity.
function addDatedCrossSellLinks(links, accountRows, productRows, day, clicks, spend, reviewed) {
  const groups = new Map(), advertised = new Map();
  for (const {family, f, page} of accountRows) {
    if (family !== "pmax_asset_group_channel_daily") continue;
    const campaign = get(f, "campaign.id");
    groups.set(campaign, groups.has(campaign) || f["segments.date"] !== day ? null
      : {channelId: get(f, "asset_group.id"), page});
  }
  for (const item of productRows) {
    const {family, f} = item;
    if (family === "pmax_product_group_aggregate_daily") {
      const campaign = get(f, "campaign.id");
      if (groups.get(campaign)?.channelId !== get(f, "asset_group.id", true)) groups.set(campaign, null);
    }
    if (family !== "pmax_product_daily") continue;
    const click = clicks.get(item), cost = spend.get(item);
    if (!click || click.amount === "0" || click.channelId !== cost?.channelId || click.page !== cost.page
      || reviewed.has(item) && reviewed.get(item).channelId !== click.channelId) continue;
    advertised.set(advertisedPmaxKey(item), {channelId: click.channelId, page: click.page, performancePage: item.page});
  }
  for (const item of productRows) {
    const {family, f} = item;
    if (family !== "pmax_cart_data_product_sales_daily" || f["segments.date"] !== day
      || get(f, "segments.product_item_id", true) === get(f, "segments.product_sold_item_id", true)
      || !positiveSourceDecimal(f["metrics.cross_sell_units_sold"])
      || positiveSourceDecimal(f["metrics.lead_units_sold"]) || positiveSourceDecimal(f["metrics.lead_revenue_micros"])) continue;
    const group = groups.get(get(f, "campaign.id")), source = advertised.get(advertisedPmaxKey(item));
    if (group && source?.channelId === group.channelId) links.set(item, {...source, channelPage: group.page});
  }
}

// Each metric must independently agree with its own single-product source.
function datedPmaxPerformanceLinks(productRows, day, metric, conversion = null) {
  const sourceFamily = conversion ? GOOGLE_PMAX_PRODUCT_PURCHASE_FAMILY : "pmax_product_group_aggregate_daily";
  const allowZero = metric === "metrics.clicks" || conversion?.zero === true;
  const productKey = (campaign, product) => JSON.stringify([campaign, product]);
  const candidates = new Map(), blockedCampaigns = new Set(), performanceCounts = new Map();
  for (const {f, family, page} of productRows) {
    const campaign = get(f, "campaign.id", true);
    if (family === "pmax_product_daily") {
      const key = productKey(campaign, get(f, "segments.product_item_id"));
      performanceCounts.set(key, (performanceCounts.get(key) ?? 0) + 1);
    }
    if (family !== sourceFamily
      || !page.payload.selectedFields.includes("asset_group_listing_group_filter.case_value.product_item_id.value")) continue;
    if (conversion && f["segments.conversion_action_category"] !== conversion.category) continue;
    const type = get(f, "asset_group_listing_group_filter.type", true);
    if (type === "SUBDIVISION" || type === "UNIT_EXCLUDED") continue;
    const amount = sourceDecimal(f[metric]);
    if (amount === "0" && !allowZero) continue;
    if (allowZero && amount === null) {
      blockedCampaigns.add(campaign);
      continue;
    }
    const product = get(f, "asset_group_listing_group_filter.case_value.product_item_id.value", true);
    const channelId = get(f, "asset_group.id", true), filterId = get(f, "asset_group_listing_group_filter.id", true);
    const merchant = get(f, "campaign.shopping_setting.merchant_id", true), feed = get(f, "campaign.shopping_setting.feed_label", true);
    if (!campaign || !product || !channelId || !/^[1-9][0-9]{0,18}$/.test(channelId) || !filterId || !merchant || !feed
      || type !== "UNIT_INCLUDED" || f["asset_group_listing_group_filter.listing_source"] !== "SHOPPING"
      || f["segments.date"] !== day || amount === null) {
      blockedCampaigns.add(campaign);
      continue;
    }
    const key = productKey(campaign, product);
    candidates.set(key, candidates.has(key) ? null : {channelId, page, amount, merchant, feed});
  }
  const links = new Map();
  for (const item of productRows) {
    if (item.family !== "pmax_product_daily") continue;
    const {f} = item, campaign = get(f, "campaign.id");
    const key = productKey(campaign, get(f, "segments.product_item_id"));
    const candidate = candidates.get(key);
    const amount = conversion ? conversion.intent.get(canonicalSourceJson(googleProductIdentity(f, false)))?.counts[conversion.field]
      : sourceDecimal(f[metric]);
    if (!candidate || blockedCampaigns.has(campaign) || blockedCampaigns.has(null) || performanceCounts.get(key) !== 1
      || f["segments.date"] !== day || candidate.amount !== amount
      || candidate.merchant !== get(f, "segments.product_merchant_id", true)
      || candidate.feed !== get(f, "segments.product_feed_label", true)) continue;
    links.set(item, candidate);
  }
  return links;
}

function addGoogleNonCatalogEvidence(account, accountRows, groups, day) {
  const pages = account.pages.filter(page => page.family === GOOGLE_CATALOG_USAGE_FAMILY);
  if (!pages.length
    || pages.some((page, index) => page.payload.ordinal !== index || page.payload.hasNextPage !== (index < pages.length - 1))) return;
  const byCampaign = new Map();
  for (const item of accountRows.filter(item => item.family === GOOGLE_CATALOG_USAGE_FAMILY)) {
    const key = get(item.f, "campaign.id");
    if (!byCampaign.has(key)) byCampaign.set(key, []);
    byCampaign.get(key).push(item);
  }
  const ads = new Map();
  for (const {row, base} of groups.values()) {
    if (row.campaign_type !== "SEARCH") continue;
    if (!ads.has(row.root_entity_id)) ads.set(row.root_entity_id, []);
    ads.get(row.root_entity_id).push({row, base});
  }
  for (const [campaign, members] of ads) {
    const observations = byCampaign.get(campaign);
    if (observations?.length !== 1 || members.some(({row, base}) =>
      !base || row.source_completeness !== "complete" || row.impression === null)) continue;
    const [{f, page}] = observations;
    if (f["campaign.advertising_channel_type"] !== "SEARCH" || f["segments.date"] !== day
      || f["segments.ad_using_product_data"] !== false) continue;
    const total = sourceDecimal(f["metrics.impressions"]);
    const expected = members.reduce((sum, {row}) => addSourceDecimals(sum, row.impression), "0");
    if (!positiveSourceDecimal(total) || total !== expected) continue;
    for (const {row} of members) recordDatasetCatalogEvidence(row, "google_ads", "google_ad_product_data", page.ref, false);
  }
}

// Campaign configuration is a snapshot. An observation captured outside the
// reporting day cannot establish that the feed was attached on that day.
function googleSearchCampaignFeeds(account, accountRows, day) {
  const links = new Map();
  const {start, end} = klaviyoBusinessDayTimeframe({businessDate: day, timeZone: account.source.timezone});
  const observed = Date.parse(account.read.observedAt), completed = Date.parse(account.read.completedAt);
  if (!(observed >= Date.parse(start) && completed >= observed && completed < Date.parse(end) + 1000)) return links;
  const candidates = new Map();
  for (const {family, f, page} of accountRows) {
    if (family !== "campaign_context" || f["campaign.advertising_channel_type"] !== "SEARCH") continue;
    const campaign = get(f, "campaign.id"), merchantId = get(f, "campaign.shopping_setting.merchant_id", true);
    const feed = f["campaign.feed_types"];
    const usable = Array.isArray(feed) && feed.includes("MERCHANT_CENTER_FEED") && !feed.some(value => value === "UNKNOWN" || value === "UNSPECIFIED");
    const attachment = usable ? {page, merchantId, feedLabel: get(f, "campaign.shopping_setting.feed_label", true)} : null;
    candidates.set(campaign, candidates.has(campaign) ? null : attachment);
  }
  for (const [campaign, attachment] of candidates) if (attachment) links.set(campaign, attachment);
  return links;
}

function googleIntentByProduct(productRows) {
  const intent = new Map(), performanceCounts = new Map();
  for (const item of productRows) {
    const performance = item.family === "shopping_product_daily" || item.family === "pmax_product_daily";
    if (!performance && !GOOGLE_PRODUCT_INTENT_QUERY_FAMILIES.includes(item.family)) continue;
    const campaignType = get(item.f, "campaign.advertising_channel_type");
    if (campaignType !== (item.family.startsWith("shopping_") ? "SHOPPING" : "PERFORMANCE_MAX")) fail("NATIVE_SCOPE_INVALID");
    const key = canonicalSourceJson(googleProductIdentity(item.f, false));
    if (performance) {
      performanceCounts.set(key, (performanceCounts.get(key) ?? 0) + 1);
      continue;
    }
    const metricName = googleProductIntentMetrics[get(item.f, "segments.conversion_action_category")];
    if (!metricName || !Object.hasOwn(googleProductIntentMetrics, get(item.f, "segments.conversion_action_category"))) fail("CONVERSION_CATEGORY_INVALID");
    const count = sourceDecimal(item.f["metrics.conversions"]);
    if (count === null) continue;
    if (!intent.has(key)) intent.set(key, {counts: {}, pages: []});
    const group = intent.get(key);
    if (Object.hasOwn(group.counts, metricName) && group.counts[metricName] !== count) fail("DUPLICATE_CONFLICT");
    group.counts[metricName] = count;
    group.pages.push(item.page);
  }
  for (const key of intent.keys()) if (performanceCounts.get(key) !== 1) intent.delete(key);
  return intent;
}

// A segmented all-zero PURCHASE row is normally suppressed by Google. Absence
// alone is not evidence: require explicit zero totals on the same ad and day.
function explicitZero(value) {
  const token = sourceScalar(value);
  return typeof token === "string" && /^-?0(?:\.0+)?(?:[eE][+-]?\d+)?$/.test(token);
}
function completeSearchPages(account, family) {
  const pages = account.pages.filter(page => page.family === family);
  const count = pages.reduce((n, page) => n + page.payload.records.length, 0);
  return pages.length && pages.every(({payload}, i) => payload.ordinal === i
    && payload.hasNextPage === (i < pages.length - 1)
    && (payload.declaredTotal == null || payload.declaredTotal === String(count))) ? pages : null;
}

function recordVerifiedSearchZeros(account, groups) {
  // The reader issues packageReceipts only after validating the whole group.
  // Retain each package's original partial status for the storage constraint.
  if (!completeSearchPages(account, "search_ad_channel_daily")) return;
  const pages = completeSearchPages(account, "search_ad_conversion_action_daily");
  if (!pages) return;
  for (const {row, zeroTotals, actions} of groups.values()) {
    if (!zeroTotals || actions.size) continue;
    const sources = refs([...row.provenance.sources.map(ref => ({ref})), ...pages]);
    if (sources.length > 32) continue; // Never truncate Dataset provenance.
    row.provenance.sources = sources;
    metric(row, "purchase_value", "0");
  }
}

function googleSource(bundle, reviewedPmaxMembership, googleDailyPackages) {
  const account = bundle.datasets.find(d => d.dataset === "account_performance"), products = bundle.datasets.find(d => d.dataset === "product_performance");
  if (!account || !products) fail("DATASET_MISSING");
  const day = bundle.scope.window.from, accountRows = googleRecords(account, GOOGLE_REPORTING_QUERY_FAMILIES.slice(0, 9), day, bundle.owner.accountId, true);
  const reportPlan = products.read?.reportPlan;
  const purchaseEnabled = reportPlan === GOOGLE_DAILY_PRODUCT_PURCHASE_PLAN;
  const intentEnabled = purchaseEnabled || reportPlan === GOOGLE_DAILY_PRODUCT_INTENT_PLAN;
  if (reportPlan !== undefined && !intentEnabled && reportPlan !== GOOGLE_DAILY_PRODUCT_REPORT_PLAN) fail("GOOGLE_REPORT_PLAN_INVALID");
  const productFamilies = intentEnabled
    ? [...GOOGLE_DAILY_PRODUCT_QUERY_FAMILIES, ...GOOGLE_PRODUCT_INTENT_QUERY_FAMILIES,
      ...(purchaseEnabled ? [GOOGLE_PMAX_PRODUCT_PURCHASE_FAMILY] : [])]
    : reportPlan === GOOGLE_DAILY_PRODUCT_REPORT_PLAN ? GOOGLE_DAILY_PRODUCT_QUERY_FAMILIES : GOOGLE_REPORTING_QUERY_FAMILIES.slice(9);
  if (account.read?.quotaContext?.merchant?.targetAccountId !== products.read?.quotaContext?.merchant?.targetAccountId)
    fail("NATIVE_SCOPE_INVALID");
  const productRows = googleRecords(products, productFamilies, day, bundle.owner.accountId);
  // The reader validates all pages of multipart groups before returning a bundle.
  const completeDataset = dataset => dataset.receipt.sourceState === "complete" || Boolean(dataset.packageReceipts);
  // Only the daily writer verifies the entire group again in PostgreSQL.
  // Physical receipts stay partial, including when a logical day is complete.
  const verifiedDay = googleDailyPackages === true && [account, products].every(completeDataset)
    && [account, products].some(dataset => dataset.packageReceipts);
  const accountComplete = verifiedDay || account.receipt.sourceState === "complete";
  const productsComplete = verifiedDay || products.receipt.sourceState === "complete";
  const productIntent = intentEnabled && [account, products].every(completeDataset)
    ? googleIntentByProduct(productRows) : new Map();
  const identity = accountRows.filter(r => r.family === "account_identity");
  if (identity.length !== 1 || get(identity[0].f, "customer.currency_code") !== account.source.currency
    || get(identity[0].f, "customer.time_zone") !== account.source.timezone) fail("ACCOUNT_CONTEXT_INVALID");
  const contextPage = identity[0].page, groups = new Map(), output = [], auxiliary = new Set();
  for (const item of accountRows) {
    const conversion = item.family.endsWith("conversion_action_daily") && item.family !== "conversion_action_daily";
    const base = ["ad_group_channel_daily", "search_ad_channel_daily", "pmax_asset_group_channel_daily"].includes(item.family);
    if (!conversion && !base) {auxiliary.add(item.family); continue;}
    const native = googleLeaf(item.f, item.family), key = canonicalSourceJson(native);
    let g = groups.get(key);
    if (!g) {
      const row = baseStoredFact(bundle, account, "pd_facts", [item.page, contextPage]);
      if (verifiedDay) row.source_completeness = "complete";
      Object.assign(row, {entity_type: native.entity_type, entity_id: native.entity_id,
        entity_name: get(item.f, native.entity_type === "ad_group" ? "ad_group.name" : native.entity_type === "asset_group" ? "asset_group.name" : "ad_group_ad.ad.name", true),
        root_entity_type: "campaign", root_entity_id: native.campaign_id, root_entity_name: get(item.f, "campaign.name", true),
        parent_entity_type: native.entity_type === "ad" ? "ad_group" : "campaign", parent_entity_id: native.entity_type === "ad" ? native.ad_group_id : native.campaign_id,
        parent_entity_name: get(item.f, native.entity_type === "ad" ? "ad_group.name" : "campaign.name", true), campaign_type: get(item.f, "campaign.advertising_channel_type"),
        source_identity: {kind: "daily", namespace: "entity_performance", native}});
      g = {row, base: null, basePage: null, actions: new Map()}; groups.set(key, g);
    }
    const r = g.row;
    r.provenance.sources = refs([...r.provenance.sources.map(ref => ({ref})), item.page]);
    if (base) {
      const fingerprint = canonicalSourceJson(item.record);
      if (g.base !== null && g.base !== fingerprint) fail("DUPLICATE_CONFLICT");
      if (g.base !== null) continue;
      g.base = fingerprint;
      g.basePage = item.page;
      const merchantId = get(item.f, "campaign.shopping_setting.merchant_id", true);
      if (item.family === "pmax_asset_group_channel_daily" && r.source_completeness === "complete"
        && /^[1-9][0-9]{0,18}$/.test(merchantId ?? "")) {
        recordDatasetCatalogEvidence(r, "google_ads", "google_campaign_feed", item.page.ref);
      }
      metric(r, "impression", sourceDecimal(item.f["metrics.impressions"])); metric(r, "ad_click", sourceDecimal(item.f["metrics.clicks"]));
      metric(r, "spend_value", sourceDecimal(item.f["metrics.cost_micros"], {micros: true}));
      g.zeroTotals = item.family === "search_ad_channel_daily" && item.f["segments.date"] === day
        && (positiveSourceDecimal(r.impression) || positiveSourceDecimal(r.ad_click))
        && explicitZero(item.f["metrics.conversions"])
        && explicitZero(item.f["metrics.conversions_value"]);
    } else {
      const action = get(item.f, "segments.conversion_action"), category = get(item.f, "segments.conversion_action_category");
      const names = {ADD_TO_CART: ["add_to_cart", "add_to_cart_value"], BEGIN_CHECKOUT: ["checkout", "checkout_value"], PURCHASE: ["purchase", "purchase_value"]}[category];
      if (!names) fail("CONVERSION_CATEGORY_INVALID");
      const fp = canonicalSourceJson(item.record);
      if (g.actions.has(action)) {if (g.actions.get(action) !== fp) fail("DUPLICATE_CONFLICT"); continue;} g.actions.set(action, fp);
      for (const [i, field] of ["metrics.conversions", "metrics.conversions_value"].entries()) {
        const n = sourceDecimal(item.f[field]); metric(r, names[i], addSourceDecimals(r[names[i]], n));
      }
    }
  }
  if (completeDataset(account)) recordVerifiedSearchZeros(account, groups);
  if (accountComplete) addGoogleNonCatalogEvidence(account, accountRows, groups, day);
  const searchFeeds = accountComplete ? googleSearchCampaignFeeds(account, accountRows, day) : new Map();
  const searchGroupPages = new Map();
  const searchConflicts = new Set([...groups.values()].filter(({row}) => row.campaign_type === "SEARCH"
    && row.provenance.catalog_evidence?.usesProductCatalog === false && searchFeeds.has(row.root_entity_id))
    .map(({row}) => row.root_entity_id));
  for (const {row, base, basePage} of groups.values()) {
    const search = row.campaign_type === "SEARCH";
    if (search && base && row.source_completeness === "complete") {
      searchGroupPages.set(JSON.stringify([row.root_entity_id, row.parent_entity_id]), basePage);
    }
    const attachment = search && searchFeeds.get(row.root_entity_id);
    if (attachment && searchConflicts.has(row.root_entity_id)) delete row.provenance.catalog_evidence;
    else if (attachment && base) {
      recordDatasetCatalogEvidence(row, "google_ads", "google_search_campaign_feed", attachment.page.ref);
    }
    output.push({table: "pd_facts", row});
  }
  const pmaxLinks = productsComplete && accountComplete
    ? reviewedPmaxProductLinks(bundle, account, accountRows, productRows, reviewedPmaxMembership) : new Map();
  const datedLinks = [account, products].every(completeDataset) ? datedPmaxSaleLinks(productRows, day) : new Map();
  const impressionLinks = [account, products].every(completeDataset) ? datedPmaxPerformanceLinks(productRows, day, "metrics.impressions") : new Map();
  const spendLinks = [account, products].every(completeDataset) ? datedPmaxPerformanceLinks(productRows, day, "metrics.cost_micros") : new Map();
  const clickLinks = [account, products].every(completeDataset) ? datedPmaxPerformanceLinks(productRows, day, "metrics.clicks") : new Map();
  if (clickLinks.size && spendLinks.size) addDatedCrossSellLinks(datedLinks, accountRows, productRows, day, clickLinks, spendLinks, pmaxLinks);
  const intentLinks = (category, field, zero = true) => purchaseEnabled && [account, products].every(completeDataset)
    ? datedPmaxPerformanceLinks(productRows, day, "metrics.conversions", {category, field, zero, intent: productIntent}) : new Map();
  const purchaseLinks = intentLinks("PURCHASE", "purchase", false);
  const intentPurchaseLinks = intentLinks("PURCHASE", "purchase");
  const addToCartLinks = intentLinks("ADD_TO_CART", "add_to_cart");
  const checkoutLinks = intentLinks("BEGIN_CHECKOUT", "checkout");
  for (const item of productRows) {
    const performance = ["shopping_product_daily", "pmax_product_daily"].includes(item.family);
    const sale = ["shopping_cart_data_product_sales_daily", "search_cart_data_product_sales_daily", "pmax_cart_data_product_sales_daily"].includes(item.family);
    if (!performance && !sale) {auxiliary.add(item.family); continue;}
    const campaignType = item.family.startsWith("shopping_") ? "SHOPPING" : item.family.startsWith("search_") ? "SEARCH" : "PERFORMANCE_MAX";
    if (item.f["campaign.advertising_channel_type"] !== campaignType) fail("NATIVE_SCOPE_INVALID");
    const f = item.f, table = performance ? "cpd_product_performance_facts" : "cpd_product_sales_facts", native = googleProductIdentity(f, sale);
    const breakdowns = performance ? Object.fromEntries(Object.entries(f).filter(([k]) => k.startsWith("segments.product_")
      && !["segments.product_item_id", "segments.product_merchant_id", "segments.product_feed_label", "segments.product_language"].includes(k)).map(([k, v]) => [k, sourceScalar(v)])) : {};
    const reviewedLink = pmaxLinks.get(item), datedLink = datedLinks.get(item);
    const pmaxLink = reviewedLink && datedLink && reviewedLink.channelId !== datedLink.channelId ? null : datedLink ?? reviewedLink;
    const sourcePages = [item.page, contextPage];
    if (pmaxLink && pmaxLink === datedLink) {
      sourcePages.push(datedLink.page);
      if (datedLink.performancePage) sourcePages.push(datedLink.performancePage, datedLink.channelPage);
    }
    else if (pmaxLink) sourcePages.push(pmaxLink.channelPage, pmaxLink.performancePage);
    const intent = performance ? productIntent.get(canonicalSourceJson(native)) : undefined;
    if (intent) sourcePages.push(...intent.pages);
    const r = baseStoredFact(bundle, products, table, sourcePages, breakdowns);
    // A multipart row belongs to the physical package containing its page,
    // not necessarily the first receipt of the assembled product dataset.
    r.source_batch_id=item.page.ref.batch_id;
    r.source_completeness = productsComplete && accountComplete ? "complete" : "partial";
    if (!pmaxLink) {
      const spend = r.source_completeness === "complete" ? spendLinks.get(item) : null;
      const click = r.source_completeness === "complete" ? clickLinks.get(item) : null;
      const purchase = intentPurchaseLinks.get(item);
      const addToCart = addToCartLinks.get(item), checkout = checkoutLinks.get(item);
      if (click && addToCart?.channelId === click.channelId && checkout?.channelId === click.channelId
        && purchase?.channelId === click.channelId) {
        r.provenance.pmax_intent_asset_group = {
          channelId: click.channelId, clickPageId: click.page.ref.page_id, addToCartPageId: addToCart.page.ref.page_id,
          checkoutPageId: checkout.page.ref.page_id, purchasePageId: purchase.page.ref.page_id,
        };
        sourcePages.push(click.page, addToCart.page, checkout.page, purchase.page);
      }
      for (const [field, link] of [
        ["pmax_impression_asset_group", r.source_completeness === "complete" ? impressionLinks.get(item) : null],
        ["pmax_spend_asset_group", spend], ["pmax_click_asset_group", click],
        ["pmax_purchase_asset_group", purchaseLinks.get(item)],
      ]) {
        if (!link) continue;
        r.provenance[field] = {channelId: link.channelId, sourcePageId: link.page.ref.page_id};
        sourcePages.push(link.page);
      }
      r.provenance.sources = refs(sourcePages);
    }
    Object.assign(r, {root_entity_type: "campaign", root_entity_id: native.campaign_id, root_entity_name: get(f, "campaign.name", true),
      campaign_type: get(f, "campaign.advertising_channel_type"), product_context: {merchant_id: native.merchant_id, feed_label: native.feed_label, language: googleProductLanguageCode(native.language)},
      source_identity: {kind: "daily", namespace: performance ? "product_performance" : "product_sales", native}});
    if (native.ad_group_id && r.campaign_type === "SHOPPING") Object.assign(r, {channel_type: "ad_group", channel_id: native.ad_group_id, channel_resolution: "verified"});
    if (r.campaign_type === "SEARCH" && r.source_completeness === "complete") {
      // The cart row identifies the sold product and Ad Group independently of ad format.
      const channelPage = searchGroupPages.get(JSON.stringify([native.campaign_id, native.ad_group_id]));
      if (channelPage && /^[1-9][0-9]{0,18}$/.test(native.merchant_id) && native.sold_product_id) {
        Object.assign(r, {channel_type: "ad_group", channel_id: native.ad_group_id, channel_resolution: "verified"});
        sourcePages.push(channelPage);
        const feed = searchConflicts.has(native.campaign_id) ? null : searchFeeds.get(native.campaign_id);
        if (feed?.merchantId === native.merchant_id && (!feed.feedLabel || feed.feedLabel === native.feed_label)) {
          sourcePages.push(feed.page);
          recordDatasetCatalogEvidence(r, "google_ads", "google_search_campaign_feed", feed.page.ref);
        }
        r.provenance.sources = refs(sourcePages);
      }
    }
    if (pmaxLink) Object.assign(r, {channel_type: "asset_group", channel_id: pmaxLink.channelId, channel_resolution: "verified"});
    if (performance) {
      r.native_product_id = native.product_id;
      if (intent) {
        r.extension_schema_version = GOOGLE_PRODUCT_INTENT_EXTENSION;
        r.metric_extensions = intent.counts;
      }
      if (r.source_completeness === "complete" && /^[1-9][0-9]{0,18}$/.test(native.merchant_id)
        && positiveSourceDecimal(f["metrics.impressions"])) {
        recordDatasetCatalogEvidence(r, "google_ads", "google_product_delivery", item.page.ref);
      }
      metric(r, "impression", sourceDecimal(f["metrics.impressions"])); metric(r, "click", sourceDecimal(f["metrics.clicks"]));
      metric(r, "spend_value", sourceDecimal(f["metrics.cost_micros"], {micros: true}));
    } else {
      const quantity = sourceDecimal(f["metrics.units_sold"]), value = sourceDecimal(f["metrics.revenue_micros"], {micros: true});
      if (quantity === null || quantity === "0") fail("SALE_QUANTITY_UNPROVEN");
      const search = item.family === "search_cart_data_product_sales_daily";
      const leadEvidence = !search && ["metrics.lead_units_sold", "metrics.lead_revenue_micros"].some(k => positiveSourceDecimal(f[k]));
      const crossSellEvidence = !search && ["metrics.cross_sell_units_sold", "metrics.cross_sell_revenue_micros"].some(k => positiveSourceDecimal(f[k]));
      const role = classifyGoogleCartDataRole({advertisedItemId: native.advertised_product_id, soldItemId: native.sold_product_id,
        normalObserved: quantity !== null || value !== null, leadEvidence, crossSellEvidence});
      Object.assign(r, {native_sold_product_id: native.sold_product_id, native_advertised_product_id: native.advertised_product_id,
        sales_role: role, sales_role_evidence: {rule: "existing_google_cart_data_role", advertised: native.advertised_product_id, sold: native.sold_product_id, leadEvidence, crossSellEvidence},
        native_sales_metrics: Object.fromEntries(Object.entries(f).filter(([k]) => k.startsWith("metrics.")).map(([k, v]) => [k, sourceDecimal(v)]))});
      metric(r, "sales_quantity", quantity); metric(r, "sales_value", value);
    }
    output.push({table, row: r});
  }
  return {rows: output, holds: [], auxiliary: [...auxiliary]};
}

export function validateStoredProjectionScope(bundle) {
  if (!isStoredDatasetSource(bundle)) fail("VERIFIED_SOURCE_REQUIRED");
  for (const dataset of bundle.datasets) {
    const start = Date.parse(klaviyoBusinessDayTimeframe({businessDate: bundle.scope.window.from, timeZone: dataset.source.timezone}).start);
    if (!Number.isFinite(start) || start < dataset.source.eligibleFromMs) fail("PRE_CONNECTION_HOURS");
  }
}
export function finalizeStoredProjection(bundle, result) {
  const unique = new Map();
  for (const item of result.rows) {
    const key = item.table + ":" + datasetNativeKey({owner: bundle.owner, ...item}).hash;
    const semantic = canonicalSourceJson({...item.row, provenance: null});
    if (unique.has(key)) {
      const old = unique.get(key); if (old.semantic !== semantic) fail("DUPLICATE_CONFLICT");
      old.item.row.provenance.sources = refs([...old.item.row.provenance.sources, ...item.row.provenance.sources].map(ref => ({ref})));
    } else unique.set(key, {item, semantic});
  }
  return {...result, rows: [...unique.values()].map(x => x.item), sourceVerified: true, authorizesActivation: false, consumerReceipt: false};
}
// Reviewed membership here is for isolated replay. The storage and scheduler
// entry points supply only an authenticated source bundle.
export function projectStoredGoogleDataset(bundle, {reviewedPmaxMembership, googleDailyPackages = false} = {}) {
  validateStoredProjectionScope(bundle); if (bundle.owner.provider !== "google_ads") fail("PROVIDER_MISMATCH");
  return finalizeStoredProjection(bundle, googleSource(bundle, reviewedPmaxMembership, googleDailyPackages));
}
