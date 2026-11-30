import {createHash} from "node:crypto";

const scopeFields = [
  "workspaceId", "installationId", "installationGeneration", "reportScopeKey", "businessDate", "eventHandle", "currency",
];
const dimensionFields = new Set([
  "product_name", "platform", "campaign", "channel", "interactivity", "interacted_channel",
  "contribution_role", "sales_role", "advertised_sku", "advertised_product", "sold_sku", "sold_product",
]);
const metricFields = ["ordered_quantity", "contributed_quantity", "sales_delta", "contribution_to_sales_amount"];
const requiredMetricsByEvent = new Map([
  ["adstable-1.ecosystem_product_sku_probe", ["sales_delta", "ordered_quantity", "contributed_quantity"]],
  ["adstable-1.ecosystem_channel_sku_probe", ["sales_delta", "contribution_to_sales_amount"]],
]);

function isKey(value) {
  return typeof value === "string" && value.trim() !== "" && value.length <= 512;
}

function isBusinessDate(value) {
  if (typeof value !== "string" || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value);
}

function indexRows(rows) {
  if (!Array.isArray(rows)) throw new TypeError("SHOPIFY_REPORT_CORRECTION_ROWS_INVALID");
  const index = new Map();
  for (const {rowKey, dimensions, metrics} of rows) {
    if (!isKey(rowKey) || index.has(rowKey)) throw new TypeError("SHOPIFY_REPORT_CORRECTION_ROW_KEY_INVALID");
    if (!dimensions || Object.getPrototypeOf(dimensions) !== Object.prototype
        || !metrics || Object.getPrototypeOf(metrics) !== Object.prototype
        || Object.keys(metrics).length !== metricFields.length
        || metricFields.some(field => metrics[field] !== null && !Number.isSafeInteger(metrics[field]))) {
      throw new TypeError("SHOPIFY_REPORT_CORRECTION_ROW_INVALID");
    }

    const entries = Object.entries(dimensions).sort(([left], [right]) => left.localeCompare(right, "en"));
    if (entries.some(([field, value]) => !dimensionFields.has(field)
        || (value !== null && (typeof value !== "string" || Buffer.byteLength(value, "utf8") > 128)))) {
      throw new TypeError("SHOPIFY_REPORT_CORRECTION_DIMENSION_INVALID");
    }
    index.set(rowKey, {dimensions: Object.fromEntries(entries.filter(([, value]) => value !== null)), metrics});
  }
  return index;
}

function appendChange(events, rowKey, kind, before, after, requiredMetrics) {
  const changes = {};
  for (const field of metricFields) {
    const oldValue = before?.metrics[field] ?? null;
    const newValue = after?.metrics[field] ?? null;
    if (oldValue === newValue || (newValue === null && oldValue === 0)) continue;
    const difference = (newValue ?? 0) - (oldValue ?? 0);
    if (!Number.isSafeInteger(difference)) throw new RangeError("SHOPIFY_REPORT_CORRECTION_DELTA_OUT_OF_RANGE");
    changes[field] = difference;
  }
  if (Object.keys(changes).length === 0) return true;

  for (const field of requiredMetrics) {
    if (before?.metrics[field] === null || after?.metrics[field] === null) return false;
    // Both observed values were equal, or the removed row contributed zero.
    if (!Object.hasOwn(changes, field)) changes[field] = 0;
  }

  const attributes = {...(after ?? before).dimensions, ...changes};
  if (Object.keys(attributes).length > 15) throw new RangeError("SHOPIFY_REPORT_CORRECTION_FIELD_COUNT_INVALID");
  const eventRowKey = createHash("sha256").update(JSON.stringify([rowKey, kind])).digest("hex");
  events.push({rowKey: eventRowKey, attributes});
  return true;
}

// The caller supplies the last confirmed report state and its verified successor
// at identical coverage. Only a verified complete read may remove a row.
export function diffShopifyReportRevisions(previous, next) {
  if (!previous || !next || !scopeFields.every(field => isKey(previous[field]) && previous[field] === next[field])
      || !isBusinessDate(next.businessDate) || !/^[A-Z]{3}$/.test(next.currency)
      || !isKey(previous.publicationKey) || !isKey(next.publicationKey)
      || next.publicationKey === previous.publicationKey
      || next.previousPublicationKey !== previous.publicationKey) {
    throw new TypeError("SHOPIFY_REPORT_CORRECTION_SCOPE_INVALID");
  }

  if (previous.reportState !== "confirmed" || previous.coverage !== "complete" || next.coverage !== "complete") {
    return {state: "held", reason: "unconfirmed_or_incomplete", events: []};
  }

  const before = indexRows(previous.rows);
  const after = indexRows(next.rows);
  const requiredMetrics = requiredMetricsByEvent.get(next.eventHandle) ?? [];
  const rowKeys = [...new Set([...before.keys(), ...after.keys()])].sort();
  const events = [];
  for (const rowKey of rowKeys) {
    const oldRow = before.get(rowKey);
    const newRow = after.get(rowKey);
    if (oldRow && newRow && metricFields.some(field => oldRow.metrics[field] !== null && newRow.metrics[field] === null)) {
      return {state: "held", reason: "metric_became_unknown", events: []};
    }

    const changedDimensions = oldRow && newRow && JSON.stringify(oldRow.dimensions) !== JSON.stringify(newRow.dimensions);
    const compatible = changedDimensions
      ? appendChange(events, rowKey, "reverse", oldRow, null, requiredMetrics)
        && appendChange(events, rowKey, "apply", null, newRow, requiredMetrics)
      : appendChange(events, rowKey, "delta", oldRow, newRow, requiredMetrics);
    if (!compatible) {
      return {state: "held", reason: "required_metric_unknown", events: []};
    }
  }
  return {state: "ready", businessDate: next.businessDate, publicationKey: next.publicationKey, events};
}
