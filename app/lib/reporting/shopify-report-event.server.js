import {createHash} from "node:crypto";
import {isFunnelEvent, validateFunnelFields, isConversionsReportEvent, reportEventCurrency, validateConversionsReportFields, validateInitialShopifyReportFields} from "./shopify-initial-report-schema.server.js";

const textFields = new Set([
  "product_name", "platform", "campaign", "channel", "interactivity", "interacted_channel",
  "contribution_role", "sales_role", "advertised_sku", "advertised_product", "sold_sku", "sold_product",
]);
const integerFields = new Set([
  "ordered_quantity", "contributed_quantity", "sales_delta", "contribution_to_sales_amount",
]);
const refusedStatuses = new Set([400, 401, 403, 404, 413, 422, 429]);

function digest(value) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function validTimestamp(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value)) {
    return false;
  }
  const date = new Date(value);
  const canonical = value.length === 20 ? `${value.slice(0, -1)}.000Z` : value;
  return Number.isFinite(date.getTime()) && date.toISOString() === canonical;
}

function reportAttributes(attributes) {
  if (!attributes || Object.getPrototypeOf(attributes) !== Object.prototype) {
    throw new TypeError("SHOPIFY_REPORT_EVENT_ATTRIBUTES_INVALID");
  }
  const fields = [];
  for (const [name, value] of Object.entries(attributes)) {
    const text = textFields.has(name);
    if (!text && !integerFields.has(name)) throw new TypeError("SHOPIFY_REPORT_EVENT_FIELD_NOT_ALLOWED");
    if (value === null) continue;
    if (text ? typeof value !== "string" || Buffer.byteLength(value, "utf8") > 128 : !Number.isSafeInteger(value)) {
      throw new TypeError("SHOPIFY_REPORT_EVENT_FIELD_INVALID");
    }
    fields.push([name, value]);
  }
  if (fields.length === 0 || fields.length > 15) throw new RangeError("SHOPIFY_REPORT_EVENT_FIELD_COUNT_INVALID");
  return Object.fromEntries(fields.sort(([left], [right]) => left.localeCompare(right, "en")));
}

// publicationKey is the verified Dataset revision. rowKey identifies one
// logical row within that revision, including its report grain and direction.
export function prepareShopifyReportEvent({shopId, eventHandle, timestamp, publicationKey, rowKey, attributes}) {
  if (typeof shopId !== "string" || !/^gid:\/\/shopify\/Shop\/[1-9]\d{0,19}$/.test(shopId)
      || !reportEventCurrency(eventHandle) || !validTimestamp(timestamp)
      || [publicationKey, rowKey].some(key => typeof key !== "string" || key.trim() === "" || key.length > 512)) {
    throw new TypeError("SHOPIFY_REPORT_EVENT_IDENTITY_INVALID");
  }

  let fields;
  if (isFunnelEvent(eventHandle)) {
    validateFunnelFields(attributes);
    fields = Object.fromEntries(Object.entries(attributes).sort(([a], [b]) => a.localeCompare(b, "en")));
  } else if (isConversionsReportEvent(eventHandle)) {
    validateConversionsReportFields(eventHandle, attributes);
    fields = Object.fromEntries(Object.entries(attributes).sort(([left], [right]) => left.localeCompare(right, "en")));
  } else {
    fields = reportAttributes(attributes);
    validateInitialShopifyReportFields(eventHandle, fields);
  }
  const payload = {
    shop_id: shopId,
    event_handle: eventHandle,
    timestamp: new Date(timestamp).toISOString(),
    idempotency_key: digest(["shopify-report-v1", shopId, eventHandle, publicationKey, rowKey]),
    attributes: fields,
  };
  return {payload, payloadHash: digest(payload)};
}

// submit is supplied by the future authorized transport. One invocation may
// submit at most once. A transport receipt never proves report visibility.
export async function sendShopifyReportEvent(event, submit) {
  if (typeof submit !== "function") throw new TypeError("SHOPIFY_REPORT_EVENT_TRANSPORT_REQUIRED");
  const {payload, payloadHash} = prepareShopifyReportEvent(event);
  const result = {idempotencyKey: payload.idempotency_key, payloadHash};
  let status = null;

  try {
    const response = await submit(payload);
    status = Number.isInteger(response?.status) ? response.status : null;
    if (refusedStatuses.has(status)) return {...result, state: "refused", status};
    if (status === 202 && (await response.json())?.success === true) {
      const replayed = response.headers?.get("Idempotent-Replay")?.toLowerCase() === "true";
      return {...result, state: "received", status, replayed};
    }
  } catch {
    // Transport or body failure leaves receipt unconfirmed.
  }
  return {...result, state: "unconfirmed", status};
}
