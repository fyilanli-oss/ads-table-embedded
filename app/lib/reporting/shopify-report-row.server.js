import {reportCatalogUsage} from "./report-catalog-evidence.server.js";
import {sourcePayloadHash} from "../database/source-evidence-store.server.js";
import {productReportEvent, channelReportEvent} from "./shopify-initial-report-schema.server.js";

function observedDecimal(value, support, observation, field) {
  if (support === "supported" && observation === "present") {
    if (typeof value !== "string") throw new TypeError(`${field}_INVALID`);
    return value;
  }
  if (value !== null) throw new TypeError(`${field}_STATE_MISMATCH`);
  return null;
}

function exactInteger(value, decimalPlaces, field) {
  if (value === null) return null;
  const parts = /^(-?)([0-9]{1,32})(?:\.([0-9]{1,32}))?$/.exec(value);
  if (!parts) throw new TypeError(`${field}_INVALID`);

  const [, sign, whole, fraction = ""] = parts;
  if (/[1-9]/.test(fraction.slice(decimalPlaces))) {
    throw new RangeError(`${field}_PRECISION_UNSUPPORTED`);
  }
  const result = Number(`${sign}${whole}${fraction.slice(0, decimalPlaces).padEnd(decimalPlaces, "0")}`);
  if (!Number.isSafeInteger(result)) throw new RangeError(`${field}_OUT_OF_RANGE`);
  return result === 0 ? 0 : result;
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

  const quantity = exactInteger(observedDecimal(sale.salesQuantity, sale.quantitySupport,
    sale.quantityObservation, "SHOPIFY_REPORT_QUANTITY"), 0, "SHOPIFY_REPORT_QUANTITY");
  const value = observedDecimal(sale.salesValue, sale.valueSupport, sale.valueObservation, "SHOPIFY_REPORT_SALES");
  if (value !== null && sale.currency !== currency) throw new TypeError("SHOPIFY_REPORT_CURRENCY_MISMATCH");
  const amount = exactInteger(value, minorUnitDigits, "SHOPIFY_REPORT_SALES");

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

function channelContribution(sale, role, placements) {
  if (sale.channelResolution !== "verified") return noChannel;
  const source = channelIdentity(sale);
  if (!source) return noChannel;
  if (role === "Direct") return {interactivity: "Same Channel", interacted_channel: "This Channel"};
  if (role !== "Cross Sell") return noChannel;

  const targets = placements.get(sale.soldProductId);
  if (targets?.size !== 1) return noChannel;
  const [target] = targets.values();
  if (targets.has(source)) return {interactivity: "Same Channel", interacted_channel: "This Channel"};
  if (target.campaignType === sale.campaignType && target.campaignId === sale.campaignId) {
    return {interactivity: "Other Channels in Campaign", interacted_channel: target.channelId};
  }
  const label = `${target.campaignName} · ${target.channelId}`;
  const fallback = `${target.campaignId} · ${target.channelId}`;
  if (!usableLabel(label) && !usableLabel(fallback)) return noChannel;
  return {interactivity: "Other Channels in Other Campaigns", interacted_channel: usableLabel(label) ? label : fallback};
}

function metricProjection(sale, direction, advertisedSku, soldSku) {
  const {advertised_sku, sold_sku, ...metrics} = toShopifyReportRow(sale, {
    direction, currency: "TRY", minorUnitDigits: 2, advertisedSku, soldSku,
  });
  return {skuDimensions: {advertised_sku, sold_sku}, metrics};
}

function verifiedProduct(products, id) {
  if (id === null) return {title: null, sku: null};
  const item = products.get(id);
  if (!item || item.productId !== id || item.state !== "verified") return {title: null, sku: null};
  return {title: usableLabel(item.title) ? item.title : null, sku: usableLabel(item.sku) ? item : null};
}

// Each verified native sale has one From entry. A second entry can only add
// contribution; its identity remains stable across changes in labels or grouping.
export function projectShopifyReportDataset(publication, {products = new Map()} = {}) {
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
      || sale.currency !== "TRY" || typeof sale.salesValue !== "string") {
      return hold("catalog_evidence_invalid");
    }
    let value;
    try {
      value = exactInteger(sale.salesValue, 2, "SHOPIFY_REPORT_SALES");
    } catch (error) {
      if (/^SHOPIFY_REPORT_SALES_(?:INVALID|PRECISION_UNSUPPORTED|OUT_OF_RANGE)$/.test(error?.message ?? "")) {
        return hold("metric_unrepresentable");
      }
      throw error;
    }
    salesOnlyChannels.add(key);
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
  for (const sale of publication.searchChannelSales ?? []) {
    const key = channelIdentity(sale);
    if (publication.provider !== "google_ads" || !key || sale.channelType !== "ad_group"
      || searchTotals.has(key) || sale.sourceCompleteness !== "complete" || sale.currency !== "TRY"
      || typeof sale.salesValue !== "string") return hold("search_channel_evidence_invalid");
    try {
      searchTotals.set(key, {sale, total: exactInteger(sale.salesValue, 2, "SHOPIFY_REPORT_SALES"), known: 0});
    } catch (error) {
      if (/^SHOPIFY_REPORT_SALES_(?:INVALID|PRECISION_UNSUPPORTED|OUT_OF_RANGE)$/.test(error?.message ?? "")) return hold("metric_unrepresentable");
      throw error;
    }
  }
  const seen = new Set();
  const placements = rememberPlacements(publication.placements);
  for (const sale of publication.sales) {
    // The verified Channel amount already covers every sale on this Channel.
    if (sale && salesOnlyChannels.has(channelIdentity(sale))) continue;
    if (sale?.sourceCompleteness !== "complete" || sale.soldMappingMissing !== false || sale.advertisedMappingMissing !== false
      || !isProductId(sale.soldProductId) || sale.advertisedProductId !== null && !isProductId(sale.advertisedProductId)) {
      return hold("product_evidence_missing");
    }
    if (typeof sale.rowKey !== "string" || !rowDigest.test(sale.rowKey) || seen.has(sale.rowKey)) return hold("row_identity_invalid");
    seen.add(sale.rowKey);
    const mappedRole = mappedRoles.get(sale.salesRole);
    const sameProduct = sale.advertisedProductId === sale.soldProductId;
    if (!mappedRole || mappedRole === "Direct" && !sameProduct
      || mappedRole === "Cross Sell" && (sameProduct || sale.advertisedProductId === null)) {
      return hold("sale_role_conflict");
    }
    const role = sale.advertisedProductId === null ? "Indirect" : mappedRole;
    const advertised = verifiedProduct(products, sale.advertisedProductId);
    const sold = verifiedProduct(products, sale.soldProductId);
    const campaign = usableLabel(sale.campaignName) ? sale.campaignName : sale.campaignId;
    if (!usableLabel(campaign)) return hold("campaign_evidence_missing");
    const channel = sale.channelResolution === "verified" && usableLabel(sale.channelId)
      ? publication.provider === "klaviyo" && usableLabel(sale.channelName) ? sale.channelName : sale.channelId : unknown;
    const soldTitle = sold.title ?? (publication.provider === "klaviyo" && usableLabel(sale.soldProductTitle) ? sale.soldProductTitle : sale.soldProductId);
    const common = {platform, campaign, channel, sales_role: role,
      advertised_product: advertised.title ?? sale.advertisedProductId ?? unknown, sold_product: soldTitle};
    const relation = channelContribution(sale, role, placements);
    try {
      const {skuDimensions, metrics} = metricProjection(sale, from, advertised.sku, sold.sku);
      if (Object.hasOwn(sale, "purchaseEvents")) {
        if (publication.provider !== "meta" || sale.advertisedProductId !== null || metrics.ordered_quantity !== null) {
          return hold("metric_unrepresentable");
        }
        const purchases = exactInteger(sale.purchaseEvents, 0, "SHOPIFY_REPORT_QUANTITY");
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
      const rowKey = sourcePayloadHash([sale.rowKey, from]);
      const dimensions = {...common, ...skuDimensions, contribution_role: from};
      productRows.push({rowKey, dimensions: {...dimensions, product_name: soldTitle}, metrics});
      channelRows.push({rowKey, dimensions: {...dimensions, ...relation}, metrics});

      if (role === "Cross Sell") {
        const counterpart = metricProjection(sale, to, advertised.sku, sold.sku);
        const contribution = {...common, ...counterpart.skuDimensions, contribution_role: to};
        const contributionKey = sourcePayloadHash([sale.rowKey, to]);
        productRows.push({rowKey: contributionKey,
          dimensions: {...contribution, product_name: advertised.title ?? sale.advertisedProductId}, metrics: counterpart.metrics});
        if (relation !== noChannel) {
          channelRows.push({rowKey: contributionKey, dimensions: {...contribution, ...relation}, metrics: counterpart.metrics});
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
  for (const [key, {sale, total, known}] of searchTotals) {
    const remainder = total - known;
    if (!Number.isSafeInteger(remainder) || remainder < 0) return hold("search_channel_sales_mismatch");
    if (remainder === 0) continue;
    const campaign = usableLabel(sale.campaignName) ? sale.campaignName : sale.campaignId;
    const dimensions = {platform, campaign, channel: sale.channelId, advertised_product: unknown, sold_product: unknown};
    const metrics = {ordered_quantity: null, contributed_quantity: null, sales_delta: remainder, contribution_to_sales_amount: null};
    channelRows.push({rowKey: sourcePayloadHash(["search-unidentified-sales", key]), dimensions, metrics});
  }
  return {coverage: "complete", currency: "TRY", views: [
    {eventHandle: productReportEvent, rows: productRows},
    {eventHandle: channelReportEvent, rows: channelRows},
  ]};
}
