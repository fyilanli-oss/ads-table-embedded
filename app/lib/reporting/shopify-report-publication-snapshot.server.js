import {sourcePayloadHash} from "../database/source-evidence-store.server.js";
import {isFunnelEvent, funnelDimensions, validateFunnelFields, conversionsDimensions, isConversionsReportEvent, validateConversionsReportFields} from "./shopify-initial-report-schema.server.js";

const pageFamily = "shopify-report-publication-v1";
const rowsPerPage = 1000;
const hash = /^[a-f0-9]{64}$/;
const datePattern = /^(?!0000)\d{4}-\d{2}-\d{2}$/;
const sourceIdFields = ["installationId", "installationGeneration", "sourceBatchId"];
const bindingFields = [
  "workspaceId", ...sourceIdFields, "shopId", "reportScopeKey", "businessDate", "eventHandle", "currency",
  "publicationKey", "retainUntil",
];
const dimensions = new Set([
  "product_name", "platform", "campaign", "channel", "interactivity", "interacted_channel",
  "contribution_role", "sales_role", "advertised_sku", "advertised_product", "sold_sku", "sold_product",
]);
const metrics = ["ordered_quantity", "contributed_quantity", "sales_delta", "contribution_to_sales_amount"];
const envelopeFields = ["keyVersion", "plainBytes", "payloadHash", "ciphertext", "nonce", "authTag"];

function isObject(value) {
  return value !== null && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype;
}

function isInstant(value) {
  return typeof value === "string" && /^(?!0000)\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
}

function snapshotBinding(publication, now) {
  if (!isObject(publication)) throw new TypeError("SHOPIFY_REPORT_SNAPSHOT_BINDING_INVALID");
  const {workspaceId, shopId, reportScopeKey, businessDate, eventHandle, currency, publicationKey, retainUntil} = publication;
  const originalDay = businessDate + "T00:00:00.000Z";
  if (!isInstant(now) || !isInstant(retainUntil) || retainUntil <= now
    || typeof workspaceId !== "string" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(workspaceId)
    || sourceIdFields.some(field => typeof publication[field] !== "string" || !/^[1-9]\d{0,18}$/.test(publication[field])
      || BigInt(publication[field]) > 9223372036854775807n)
    || typeof shopId !== "string" || !/^gid:\/\/shopify\/Shop\/[1-9]\d{0,19}$/.test(shopId)
    || typeof reportScopeKey !== "string" || !hash.test(reportScopeKey)
    || typeof businessDate !== "string" || !datePattern.test(businessDate) || !isInstant(originalDay)
    || typeof eventHandle !== "string" || !/^[a-zA-Z0-9_.\/-]{1,128}$/.test(eventHandle) || eventHandle.startsWith("shopify.")
    || typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency)
    || typeof publicationKey !== "string" || !hash.test(publicationKey)) {
    throw new TypeError("SHOPIFY_REPORT_SNAPSHOT_BINDING_INVALID");
  }
  return Object.fromEntries(bindingFields.map(field => [field, publication[field]]));
}

function projection(row, handle) {
  if (isFunnelEvent(handle) || isConversionsReportEvent(handle)) {
    const required = isFunnelEvent(handle) ? funnelDimensions : conversionsDimensions;
    if (!isObject(row) || typeof row.rowKey !== "string" || !hash.test(row.rowKey)
      || !isObject(row.dimensions) || !isObject(row.metrics)
      || Object.keys(row.dimensions).length !== required.length
      || Object.keys(row.dimensions).some(field => !required.includes(field))
      || Object.keys(row.metrics).some(field => required.includes(field))) {
      throw new TypeError("SHOPIFY_REPORT_SNAPSHOT_ROW_INVALID");
    }
    if (isFunnelEvent(handle)) validateFunnelFields({...row.dimensions, ...row.metrics});
    else validateConversionsReportFields(handle, {...row.dimensions, ...row.metrics});
    return {rowKey: row.rowKey, dimensions: {...row.dimensions}, metrics: {...row.metrics}};
  }
  if (!isObject(row) || typeof row.rowKey !== "string" || !hash.test(row.rowKey)
    || !isObject(row.dimensions) || !isObject(row.metrics)
    || Object.entries(row.dimensions).some(([field, value]) => !dimensions.has(field)
      || (value !== null && (typeof value !== "string" || Buffer.byteLength(value, "utf8") > 128)))
    || Object.keys(row.metrics).length !== metrics.length
    || metrics.some(field => !Object.hasOwn(row.metrics, field)
      || (row.metrics[field] !== null && !Number.isSafeInteger(row.metrics[field])))) {
    throw new TypeError("SHOPIFY_REPORT_SNAPSHOT_ROW_INVALID");
  }
  if (row.attributionDate !== undefined && (row.dimensions.platform !== "Klaviyo"
    || !datePattern.test(row.attributionDate) || !isInstant(row.attributionDate + "T00:00:00.000Z"))) {
    throw new TypeError("SHOPIFY_REPORT_SNAPSHOT_ROW_INVALID");
  }
  return {rowKey: row.rowKey, dimensions: {...row.dimensions}, metrics: {...row.metrics},
    ...(row.attributionDate !== undefined ? {attributionDate: row.attributionDate} : {})};
}

function sortedRows(rows, handle) {
  if (!Array.isArray(rows)) throw new TypeError("SHOPIFY_REPORT_SNAPSHOT_ROWS_INVALID");
  const result = rows.map(row => projection(row, handle)).sort((left, right) => left.rowKey.localeCompare(right.rowKey, "en"));
  if (result.some((row, index) => row.rowKey === result[index - 1]?.rowKey)) {
    throw new TypeError("SHOPIFY_REPORT_SNAPSHOT_DUPLICATE_ROW");
  }
  return result;
}

function pageBinding(binding, ordinal) {
  const conversions = isConversionsReportEvent(binding.eventHandle);
  const funnel = isFunnelEvent(binding.eventHandle);
  return {
    owner: binding,
    attemptId: binding.publicationKey,
    ordinal,
    page: {
      family: pageFamily, ordinal, origin: "dataset-publication", schemaVersion: 1, sanitizerVersion: 1,
      captureLayer: "report-projection", numericFidelity: funnel ? "exact-counts" : conversions ? "minor-units-and-exact-counts" : "integer-minor-units",
      fieldCoverage: funnel ? "shopify-product-funnel-v1" : conversions ? "shopify-conversions-row-v1" : "shopify-report-row-v1",
    },
  };
}

function snapshotDigest(binding, rowCount, pages) {
  return sourcePayloadHash({binding, family: pageFamily, rowCount, hashes: pages.map(page => page.payloadHash)});
}

function verifiedSpendBasis(value, binding) {
  if (!isConversionsReportEvent(binding.eventHandle) || !isObject(value) ||
      Object.keys(value).length !== 5 || typeof value.periodId !== "string" ||
      !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(value.periodId) ||
      typeof value.version !== "string" || !/^[1-9]\d{0,18}$/.test(value.version) ||
      typeof value.amount !== "string" || !/^\d{1,8}(?:\.\d{1,2})?$/.test(value.amount) ||
      value.currency !== binding.currency || !datePattern.test(value.effectiveFrom) ||
      !isInstant(value.effectiveFrom + "T00:00:00.000Z") || value.effectiveFrom > binding.businessDate) {
    throw new Error("KLAVIYO_SPEND_BASIS_INVALID");
  }
  return value;
}

// Only the internal Dataset receipt reader supplies publication and coverage.
// Creating an envelope does not record delivery or report visibility.
export function prepareShopifyReportPublicationSnapshot({publication, rows, cipher, now, spendBasis}) {
  const binding = snapshotBinding(publication, now);
  if (publication.coverage !== "complete") throw new Error("SHOPIFY_REPORT_SNAPSHOT_PARTIAL");
  const selected = sortedRows(rows, binding.eventHandle);
  const pages = [];
  const pageCount = Math.max(1, Math.ceil(selected.length / rowsPerPage));
  for (let ordinal = 0; ordinal < pageCount; ordinal++) {
    const start = ordinal * rowsPerPage;
    const batch = selected.slice(start, start + rowsPerPage);
    // Keep internal evidence encrypted once per view, outside Shopify row attributes.
    const payload = ordinal === 0 && spendBasis !== undefined
      ? {rows: batch, spendBasis: verifiedSpendBasis(spendBasis, binding)} : batch;
    const sealed = cipher.seal({...pageBinding(binding, ordinal), payload});
    pages.push(Object.fromEntries(envelopeFields.map(field => [field, sealed[field]])));
  }
  return {binding, rowCount: selected.length, digest: snapshotDigest(binding, selected.length, pages), pages};
}

// The expected binding and digest come from the retained storage reference,
// independently of the supplied ciphertext. Visibility is verified separately.
export function readShopifyReportPublicationSnapshot({publication, expectedDigest, snapshot, cipher, now}) {
  const binding = snapshotBinding(publication, now);
  if (publication.coverage !== "complete" || !isObject(snapshot)
    || !Number.isSafeInteger(snapshot.rowCount) || snapshot.rowCount < 0
    || typeof expectedDigest !== "string" || !hash.test(expectedDigest) || snapshot.digest !== expectedDigest
    || !Array.isArray(snapshot.pages) || snapshot.pages.length !== Math.max(1, Math.ceil(snapshot.rowCount / rowsPerPage))
    || !isObject(snapshot.binding) || sourcePayloadHash(snapshot.binding) !== sourcePayloadHash(binding)
    || snapshot.pages.some(page => !isObject(page) || typeof page.payloadHash !== "string" || !hash.test(page.payloadHash))
    || snapshotDigest(binding, snapshot.rowCount, snapshot.pages) !== expectedDigest) {
    throw new Error("SHOPIFY_REPORT_SNAPSHOT_READBACK_INVALID");
  }

  const rows = [];
  let spendBasis;
  for (const [ordinal, page] of snapshot.pages.entries()) {
    const {page: metadata, ...context} = pageBinding(binding, ordinal);
    const envelope = Object.fromEntries(envelopeFields.map(field => [field, page[field]]));
    let batch = cipher.open({...context, page: {...metadata, ...envelope}});
    if (ordinal === 0 && isObject(batch) && Object.keys(batch).length === 2) {
      spendBasis = verifiedSpendBasis(batch.spendBasis, binding);
      batch = batch.rows;
    }
    if (!Array.isArray(batch) || batch.length !== Math.min(rowsPerPage, snapshot.rowCount - ordinal * rowsPerPage)) {
      throw new Error("SHOPIFY_REPORT_SNAPSHOT_READBACK_INVALID");
    }
    rows.push(...batch);
  }
  return {...binding, ...(spendBasis ? {spendBasis} : {}), coverage: "complete", rows: sortedRows(rows, binding.eventHandle)};
}
