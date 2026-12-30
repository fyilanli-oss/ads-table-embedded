import {contributionDraftRow} from "./contribution-draft.js";
import {selectGoogleChannel} from "./google-channel-placement.server.js";
import {reportCatalogUsage} from "./report-catalog-evidence.server.js";
import {sourcePayloadHash} from "../database/source-evidence-store.server.js";
import {initialReportEventHandles, usdContributionHandles, reportEventCurrency} from "./shopify-initial-report-schema.server.js";

function observedDecimal(value, support, observation, field) {
  if (support === "supported" && observation === "present") {
    if (typeof value !== "string") throw new TypeError(`${field}_INVALID`);
    return value;
  }
  if (value !== null) throw new TypeError(`${field}_STATE_MISMATCH`);
  return null;
}

function scaledInteger(value, decimalPlaces, field) {
  if (value === null) return null;
  const parts = /^(-?)([0-9]{1,32})(?:\.([0-9]{1,32}))?$/.exec(value);
  if (!parts) throw new TypeError(`${field}_INVALID`);

  const [, sign, whole, fraction = ""] = parts;
  const money = field === "SHOPIFY_REPORT_SALES";
  if (!money && /[1-9]/.test(fraction.slice(decimalPlaces))) {
    throw new RangeError(`${field}_PRECISION_UNSUPPORTED`);
  }
  // Match Conversions: round each sale once, half away from zero, before applying its sign.
  const digits = fraction.slice(0, decimalPlaces).padEnd(decimalPlaces, "0");
  const increment = money && (fraction[decimalPlaces] ?? "0") >= "5" ? 1n : 0n;
  const magnitude = BigInt(whole + digits) + increment;
  if (magnitude > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError(`${field}_OUT_OF_RANGE`);
  return Number(sign === "-" ? -magnitude : magnitude);
}

function skuForProduct(productId, verifiedSku) {
  if (verifiedSku == null) return null;
  if (!productId || verifiedSku.productId !== productId) {
    throw new TypeError("SHOPIFY_REPORT_SKU_PRODUCT_MISMATCH");
  }
  if (typeof verifiedSku.sku !== "string" || verifiedSku.sku.trim() === "") {
    throw new TypeError("SHOPIFY_REPORT_SKU_INVALID");
  }
  return verifiedSku.sku;
}

// The published report supplies the sale fields. The caller supplies the
// already-resolved report direction and any verified product-level SKUs.
export function toShopifyReportRow(sale, {direction, currency, minorUnitDigits, advertisedSku, soldSku}) {
  const from = direction === "Contribution From";
  if (!from && direction !== "Contribution To") throw new TypeError("SHOPIFY_REPORT_DIRECTION_INVALID");
  if (typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency)
      || !Number.isInteger(minorUnitDigits) || minorUnitDigits < 0 || minorUnitDigits > 4) {
    throw new TypeError("SHOPIFY_REPORT_CURRENCY_INVALID");
  }

  const quantity = scaledInteger(observedDecimal(sale.salesQuantity, sale.quantitySupport,
    sale.quantityObservation, "SHOPIFY_REPORT_QUANTITY"), 0, "SHOPIFY_REPORT_QUANTITY");
  const value = observedDecimal(sale.salesValue, sale.valueSupport, sale.valueObservation, "SHOPIFY_REPORT_SALES");
  if (value !== null && sale.currency !== currency) throw new TypeError("SHOPIFY_REPORT_CURRENCY_MISMATCH");
  const amount = scaledInteger(value, minorUnitDigits, "SHOPIFY_REPORT_SALES");

  return {
    advertised_sku: skuForProduct(sale.advertisedProductId, advertisedSku),
    sold_sku: skuForProduct(sale.soldProductId, soldSku),
    ordered_quantity: from ? quantity : 0,
    contributed_quantity: from ? 0 : quantity,
    sales_delta: from ? amount : 0,
    contribution_to_sales_amount: from ? 0 : amount,
  };
}

const platforms = new Map([["google_ads", "Google"], ["meta", "Meta"], ["klaviyo", "Klaviyo"]]);
const mappedRoles = new Map([["Advertised", "Direct"], ["Cross-sell", "Cross Sell"],
  ["Assisted", "Assisted"], ["Triggered", "Triggered"], ["Unclassified", "Unclassified"]]);
const productGid = /^gid:\/\/shopify\/Product\/[1-9]\d*$/;
const isProductId = value => typeof value === "string" && productGid.test(value);
// A missing sold mapping is explicit in the SQL publication. Do not infer
// a missing identity from a malformed ID or invent a placement for it.
export function isGoogleUnmappedCrossSale(provider, sale) {
  return provider === "google_ads" && sale?.salesRole === "Cross-sell"
    && sale.sourceCompleteness === "complete" && sale.advertisedMappingMissing === false
    && isProductId(sale.advertisedProductId) && sale.soldMappingMissing === true && sale.soldProductId === null
    && sale.quantitySupport === "supported" && sale.quantityObservation === "present"
    && sale.valueSupport === "supported" && sale.valueObservation === "present";
}

const rowDigest = /^[a-f0-9]{64}$/;
const from = "Contribution From";
const to = "Contribution To";
const unknown = "Unknown";
const noChannel = Object.freeze({interactivity: unknown, interacted_channel: unknown});

function usableLabel(value) {
  return typeof value === "string" && value.trim() !== "" && Buffer.byteLength(value, "utf8") <= 128
    && !/[\u0000-\u001f]/.test(value);
}

function channelIdentity(row) {
  return [row.campaignType, row.campaignId, row.channelType, row.channelId].every(usableLabel)
    ? JSON.stringify([row.campaignType, row.campaignId, row.channelType, row.channelId]) : null;
}

function rememberPlacements(rows) {
  const products = new Map();
  for (const row of rows) {
    const channel = channelIdentity(row);
    if (!channel || !isProductId(row.productId)) continue;
    if (!products.has(row.productId)) products.set(row.productId, new Map());
    const byChannel = products.get(row.productId);
    const label = usableLabel(row.campaignName) ? row.campaignName : row.campaignId;
    const existing = byChannel.get(channel);
    byChannel.set(channel, {...row, campaignName: existing && existing.campaignName !== label ? row.campaignId : label});
  }
  return products;
}

// Resolve the advertising offer independently of the product that was bought.
// All rows come from the same account, date and source receipts.
function placementResolver(publication, advertisedPlacements) {
  const sources = new Map(), unresolved = new Set();
  function key(row, id) {
    const [context, offer] = row.pmaxOffer ?? [];
    if (!isProductId(id) || !context?.merchant_id || !context.feed_label || !offer) return null;
    return JSON.stringify([row.campaignType, row.campaignId, id, context.merchant_id,
      context.feed_label, context.content_language ?? context.language, offer]);
  }
  // Match a missing performance group only to the same campaign, Merchant and offer.
  const verifiedOffers = new Set(advertisedPlacements
    .filter(row => channelIdentity(row)).map(row => key(row, row.productId)).filter(Boolean));
  for (const row of publication.placements) {
    if (!row.pmaxOffer) continue;
    const k = key(row, row.productId);
    if (!channelIdentity(row) && !verifiedOffers.has(k)) unresolved.add(row.productId);
    if (!k) continue;
    const channel = channelIdentity(row) && row.channelType === "asset_group" ? row.channelId : null;
    sources.set(k, sources.has(k) && sources.get(k) !== channel ? null : channel);
  }
  return {unresolved, resolve(sale) {
    if (publication.provider !== "google_ads" || sale?.salesRole !== "Cross-sell"
      || sale.channelResolution !== "unresolved" || !sale.pmaxOffer) return sale;
    const channelId = sources.get(key(sale, sale.advertisedProductId));
    return channelId ? {...sale, channelId, channelType: "asset_group", channelResolution: "verified"} : sale;
  }};
}

function googleDisplayNames(publication) {
  const titles = new Map(), channels = new Map();
  if (publication.provider === "google_ads") {
    const remember = (id, title) => {
      if (!isProductId(id) || !usableLabel(title)) return;
      titles.set(id, titles.has(id) && titles.get(id) !== title ? null : title);
    };
    for (const row of publication.placements) remember(row.productId, row.productTitle);
    for (const row of publication.sales) remember(row?.soldProductId, row?.soldProductTitle);
    for (const row of publication.googleChannels ?? []) {
      const key = channelIdentity(row);
      if (key && usableLabel(row.channelName)) channels.set(key, row.channelName);
    }
  }
  return {titles, channelLabel: row => channels.get(channelIdentity(row)) ?? row.channelId};
}

function channelContribution(sale, role, placements, unresolved, channelLabel, provider) {
  if (sale.channelResolution !== "verified") return noChannel;
  const source = channelIdentity(sale);
  if (!source) return noChannel;
  if (role === "Direct") return {interactivity: "Same Channel", interacted_channel: "This Channel", targetId: sale.channelId};
  if (role !== "Cross Sell") return noChannel;

  const targets = placements.get(sale.soldProductId);
  if (unresolved.has(sale.soldProductId)) return noChannel;
  const target = provider === "google_ads" ? selectGoogleChannel(sale, targets?.values())
    : targets?.size === 1 ? targets.values().next().value : null;
  if (!target) return noChannel;
  if (channelIdentity(target) === source) return {interactivity: "Same Channel", interacted_channel: "This Channel", targetId: sale.channelId};
  const targetName = channelLabel(target);
  if (target.campaignType === sale.campaignType && target.campaignId === sale.campaignId) {
    return {interactivity: "Other Channels in Campaign", interacted_channel: targetName, targetId: target.channelId};
  }
  const label = `${target.campaignName} · ${targetName}`;
  const fallback = `${target.campaignId} · ${target.channelId}`;
  if (!usableLabel(label) && !usableLabel(fallback)) return noChannel;
  return {interactivity: "Other Channels in Other Campaigns", interacted_channel: usableLabel(label) ? label : fallback, targetId: target.channelId};
}

function metricProjection(sale, direction, advertisedSku, soldSku, currency) {
  const {advertised_sku, sold_sku, ...metrics} = toShopifyReportRow(sale, {
    direction, currency, minorUnitDigits: 2, advertisedSku, soldSku,
  });
  return {skuDimensions: {advertised_sku, sold_sku}, metrics};
}

// Only an explicit missing mapping with a null SQL join can fall back.
// Missing flags, malformed IDs and incomplete source rows remain ineligible.
export function allowsUnmappedContribution(provider, sale) {
  return (provider === "google_ads" || provider === "klaviyo")
    && sale?.sourceCompleteness === "complete"
    && (sale.soldMappingMissing === true || sale.advertisedMappingMissing === true)
    && (sale.soldMappingMissing === true ? sale.soldProductId === null
      : sale.soldMappingMissing === false && isProductId(sale.soldProductId))
    && (sale.advertisedMappingMissing === true ? sale.advertisedProductId === null
      : sale.advertisedMappingMissing === false && (sale.advertisedProductId === null || isProductId(sale.advertisedProductId)));
}

function verifiedProduct(products, id) {
  if (id === null) return {title: null, sku: null};
  const item = products.get(id);
  if (!item || item.productId !== id || item.state !== "verified") return {title: null, sku: null};
  return {title: usableLabel(item.title) ? item.title : null, sku: usableLabel(item.sku) ? item : null};
}

// Each verified native sale has one From entry. A second entry can only add
// contribution; its identity remains stable across changes in labels or grouping.
export function projectShopifyReportDataset(publication, options) {
  return projectRows(publication, options, false, initialReportEventHandles);
}

export function projectUsdContributionDataset(publication, options) {
  return projectRows(publication, options, false, usdContributionHandles);
}

export function projectContributionDraft(publication, options) {
  return projectRows(publication, options, true, usdContributionHandles);
}

function projectRows(publication, {products = new Map()} = {}, draft, handles) {
  const currency = reportEventCurrency(handles[0]);
  const hold = reason => ({coverage: "held", reason});
  const platform = platforms.get(publication?.provider);
  if (!platform || !Array.isArray(publication.sales) || !Array.isArray(publication.placements) || !(products instanceof Map)) {
    return hold("publication_invalid");
  }

  const productRows = [];
  const channelRows = [];
  if (publication.channelSales !== undefined && !Array.isArray(publication.channelSales)) {
    return hold("catalog_evidence_invalid");
  }
  const salesOnlyChannels = new Set();
  for (const sale of publication.channelSales ?? []) {
    const key = channelIdentity(sale);
    const campaign = usableLabel(sale.campaignName) ? sale.campaignName : sale.campaignId;
    if (!key || !usableLabel(campaign) || salesOnlyChannels.has(key) || sale.sourceCompleteness !== "complete"
      || reportCatalogUsage(publication.provider, sale.catalogEvidence, publication.businessDate) !== "non_catalog"
      || sale.currency !== currency || typeof sale.salesValue !== "string") {
      return hold("catalog_evidence_invalid");
    }
    let value;
    try {
      value = scaledInteger(sale.salesValue, 2, "SHOPIFY_REPORT_SALES");
    } catch (error) {
      if (/^SHOPIFY_REPORT_SALES_(?:INVALID|PRECISION_UNSUPPORTED|OUT_OF_RANGE)$/.test(error?.message ?? "")) {
        return hold("metric_unrepresentable");
      }
      throw error;
    }
    salesOnlyChannels.add(key);
    if (draft) continue;
    const rowKey = sourcePayloadHash(["sales-only-non-catalog", key]);
    const dimensions = {platform, campaign, channel: sale.channelId,
      advertised_product: unknown, sold_product: unknown};
    const metrics = {ordered_quantity: null, contributed_quantity: null,
      sales_delta: value, contribution_to_sales_amount: null};
    productRows.push({rowKey, dimensions: {...dimensions, product_name: unknown}, metrics});
    channelRows.push({rowKey, dimensions, metrics});
  }
  const searchTotals = new Map();
  if (publication.searchChannelSales !== undefined && !Array.isArray(publication.searchChannelSales)) return hold("publication_invalid");
  // SQL campaignType can describe the root entity ("campaign"), not the Ads network.
  const excludedCampaigns = new Set();
  for (const sale of publication.searchChannelSales ?? []) {
    if (draft) {
      if (sale?.campaignId) excludedCampaigns.add(sale.campaignId);
      continue;
    }
    const key = channelIdentity(sale);
    if (publication.provider !== "google_ads" || !key || sale.channelType !== "ad_group"
      || searchTotals.has(key) || sale.sourceCompleteness !== "complete" || sale.currency !== currency
      || typeof sale.salesValue !== "string") return hold("search_channel_evidence_invalid");
    try {
      searchTotals.set(key, {sale, total: scaledInteger(sale.salesValue, 2, "SHOPIFY_REPORT_SALES"), known: 0});
    } catch (error) {
      if (/^SHOPIFY_REPORT_SALES_(?:INVALID|PRECISION_UNSUPPORTED|OUT_OF_RANGE)$/.test(error?.message ?? "")) return hold("metric_unrepresentable");
      throw error;
    }
  }
  const seen = new Set();
  // A verified Google Asset Group sale identifies the advertised item even
  // when its performance row only carries metric-specific group references.
  const advertisedPlacements = publication.provider === "google_ads" ? publication.sales
    .filter(s => s?.channelType === "asset_group" && s.channelResolution === "verified"
      && s.sourceCompleteness === "complete" && s.advertisedMappingMissing === false
      && (s.salesRole === "Advertised" || s.salesRole === "Cross-sell"))
    .map(s => ({...s, productId: s.advertisedProductId})) : [];
  const placements = rememberPlacements([...publication.placements, ...advertisedPlacements]);
  const {resolve, unresolved} = placementResolver(publication, advertisedPlacements);
  const {titles, channelLabel} = googleDisplayNames(publication);
  for (const original of publication.sales) {
    if (draft && publication.provider === "google_ads"
      && (original?.campaignType === "SEARCH" || excludedCampaigns.has(original?.campaignId))) continue;
    const sale = resolve(original);
    // The verified Channel amount already covers every sale on this Channel.
    if (sale && salesOnlyChannels.has(channelIdentity(sale))) continue;
    const unmapped = allowsUnmappedContribution(publication.provider, sale);
    if (!unmapped && (sale?.sourceCompleteness !== "complete" || sale.soldMappingMissing !== false || sale.advertisedMappingMissing !== false
      || !isProductId(sale.soldProductId) || sale.advertisedProductId !== null && !isProductId(sale.advertisedProductId))) {
      return hold("product_evidence_missing");
    }
    if (typeof sale.rowKey !== "string" || !rowDigest.test(sale.rowKey) || seen.has(sale.rowKey)) return hold("row_identity_invalid");
    seen.add(sale.rowKey);
    const mappedRole = mappedRoles.get(sale.salesRole);
    const sameProduct = sale.advertisedProductId === sale.soldProductId;
    if (!mappedRole || !unmapped && (mappedRole === "Direct" && !sameProduct
      || mappedRole === "Cross Sell" && (sameProduct || sale.advertisedProductId === null))) {
      return hold("sale_role_conflict");
    }
    const unknownRole = unmapped && !isGoogleUnmappedCrossSale(publication.provider, sale);
    const role = unknownRole ? unknown : sale.advertisedProductId === null ? "Indirect" : mappedRole;
    const advertised = verifiedProduct(products, sale.advertisedProductId);
    const sold = verifiedProduct(products, sale.soldProductId);
    const campaign = usableLabel(sale.campaignName) ? sale.campaignName : sale.campaignId;
    if (!usableLabel(campaign)) return hold("campaign_evidence_missing");
    const channel = sale.channelResolution === "verified" && usableLabel(sale.channelId)
      ? publication.provider === "klaviyo" && usableLabel(sale.channelName) ? sale.channelName : channelLabel(sale) : unknown;
    const advertisedTitle = advertised.title ?? titles.get(sale.advertisedProductId) ?? sale.advertisedProductId ?? unknown;
    const soldTitle = sale.soldMappingMissing ? "Unknown Product" : sold.title ?? titles.get(sale.soldProductId) ?? (publication.provider === "klaviyo" && usableLabel(sale.soldProductTitle) ? sale.soldProductTitle : sale.soldProductId);
    const common = {platform, campaign, channel, sales_role: role,
      advertised_product: advertisedTitle, sold_product: soldTitle};
    const interaction = channelContribution(sale, role, placements, unresolved, channelLabel, publication.provider);
    const {targetId = null, ...relation} = interaction;
    const append = (level, row) => {
      const rows = level === "product" ? productRows : channelRows;
      rows.push(draft ? contributionDraftRow(level, row, sale, targetId) : row);
    };
    try {
      const {skuDimensions, metrics} = metricProjection(sale, from, advertised.sku, sold.sku, currency);
      if (Object.hasOwn(sale, "purchaseEvents")) {
        if (publication.provider !== "meta" || sale.advertisedProductId !== null || metrics.ordered_quantity !== null) {
          return hold("metric_unrepresentable");
        }
        const purchases = scaledInteger(sale.purchaseEvents, 0, "SHOPIFY_REPORT_QUANTITY");
        if (purchases === null || purchases < 1) return hold("required_metric_unknown");
        metrics.ordered_quantity = purchases;
      }
      if (metrics.ordered_quantity === null || metrics.sales_delta === null) {
        return hold("required_metric_unknown");
      }
      const search = searchTotals.get(channelIdentity(sale));
      if (search && sale.channelResolution === "verified") {
        search.known += metrics.sales_delta;
        if (!Number.isSafeInteger(search.known)) return hold("metric_unrepresentable");
      }
      const timing = publication.provider === "klaviyo" && sale.channelResolution === "verified"
        && sale.attributionDate && sale.attributionDate !== publication.businessDate
        ? {attributionDate: sale.attributionDate} : {};
      const rowKey = sourcePayloadHash([sale.rowKey, from]);
      const dimensions = {...common, ...skuDimensions, contribution_role: unknownRole ? unknown : from};
      append("product", {rowKey, ...timing, dimensions: {...dimensions, product_name: soldTitle}, metrics});
      append("channel", {rowKey, ...timing, dimensions: {...dimensions, ...relation}, metrics});

      if (role === "Cross Sell") {
        const counterpart = metricProjection(sale, to, advertised.sku, sold.sku, currency);
        const contribution = {...common, ...counterpart.skuDimensions, contribution_role: to};
        const contributionKey = sourcePayloadHash([sale.rowKey, to]);
        append("product", {rowKey: contributionKey,
          dimensions: {...contribution, product_name: advertisedTitle}, metrics: counterpart.metrics});
        // A verified Google source owns the contribution even without a target placement.
        // Search is excluded by the Dataset reader and carries no advertised product.
        const verifiedGoogleSource = publication.provider === "google_ads"
          && (sale.channelType === "ad_group" || sale.pmaxOffer)
          && sale.channelResolution === "verified" && channelIdentity(sale);
        if (!sale.soldMappingMissing && (interaction !== noChannel || verifiedGoogleSource)) {
          append("channel", {rowKey: contributionKey, dimensions: {...contribution, ...relation}, metrics: counterpart.metrics});
        }
      }
    } catch (error) {
      if (error?.message === "SHOPIFY_REPORT_CURRENCY_MISMATCH") return hold("currency_mismatch");
      if (/^SHOPIFY_REPORT_(?:QUANTITY|SALES)_(?:PRECISION_UNSUPPORTED|OUT_OF_RANGE|STATE_MISMATCH|INVALID)$/.test(error?.message ?? "")) {
        return hold("metric_unrepresentable");
      }
      throw error;
    }
  }
  if (draft) return {coverage: "complete", currency, views: [
    {level: "product", rows: productRows}, {level: "channel", rows: channelRows},
  ]};
  for (const [key, {sale, total, known}] of searchTotals) {
    const remainder = total - known;
    if (!Number.isSafeInteger(remainder) || remainder < 0) return hold("search_channel_sales_mismatch");
    if (remainder === 0) continue;
    const campaign = usableLabel(sale.campaignName) ? sale.campaignName : sale.campaignId;
    const dimensions = {platform, campaign, channel: sale.channelId, advertised_product: unknown, sold_product: unknown};
    const metrics = {ordered_quantity: null, contributed_quantity: null, sales_delta: remainder, contribution_to_sales_amount: null};
    channelRows.push({rowKey: sourcePayloadHash(["search-unidentified-sales", key]), dimensions, metrics});
  }
  return {coverage: "complete", currency, views: [
    {eventHandle: handles[0], rows: productRows},
    {eventHandle: handles[1], rows: channelRows},
  ]};
}
