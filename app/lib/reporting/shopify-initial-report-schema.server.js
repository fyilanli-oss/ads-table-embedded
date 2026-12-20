export const productReportEvent = "adstable-1.product_ad_analysis";
export const channelReportEvent = "adstable-1.channel_ad_analysis";
export const initialReportEventHandles = Object.freeze([productReportEvent, channelReportEvent]);

export const conversionsEventHandles = Object.freeze({
  product: "adstable-1.product_conversions_usd",
  channel: "adstable-1.channel_conversions_usd",
});
export const conversionsReportEventHandles = Object.freeze(Object.values(conversionsEventHandles));
export const conversionsDimensions = Object.freeze(["product", "platform", "campaign", "channel"]);
const conversionCurrencyFields = ["spend_amount", "sales_amount", "sales_after_spend_amount"];

export function isConversionsReportEvent(handle) {
  return conversionsReportEventHandles.includes(handle);
}

export function reportEventCurrency(handle) {
  if (isConversionsReportEvent(handle)) return "USD";
  return isInitialShopifyReportEvent(handle) ? "TRY" : null;
}

export function validateConversionsReportFields(eventHandle, attributes) {
  // Existing publication snapshots use this validator too. Accept historical
  // Purchase values on replay, even though new Conversions drafts omit them.
  const purchaseField = eventHandle === conversionsEventHandles.product ? "conversion_purchase_count" : "purchase_count";
  const counts = ["click_count", "quantity_ordered_count", purchaseField];
  if (!isConversionsReportEvent(eventHandle) || Object.getPrototypeOf(attributes ?? {}) !== Object.prototype
    || conversionsDimensions.some(field => typeof attributes?.[field] !== "string"
      || !attributes[field].trim() || Array.from(attributes[field]).length > 128 || /[\u0000-\u001f]/u.test(attributes[field]))
    || Object.entries(attributes).some(([field, value]) => {
      if (conversionsDimensions.includes(field)) return false;
      if (counts.includes(field)) return !Number.isFinite(value) || value < 0 || value > Number.MAX_SAFE_INTEGER;
      return !conversionCurrencyFields.includes(field) || !Number.isSafeInteger(value)
        || field !== "sales_after_spend_amount" && value < 0;
    })) throw new TypeError("SHOPIFY_CONVERSIONS_EVENT_FIELDS_INVALID");
}

const commonRequired = [
  "advertised_product", "sold_product", "campaign", "sales_delta", "contribution_role",
];
const skuFields = ["advertised_sku", "sold_sku"];
const quantityFields = ["ordered_quantity", "contributed_quantity"];
const schemas = new Map([
  [productReportEvent, {
    required: new Set([...commonRequired, ...quantityFields]),
    optional: new Set([...skuFields, "contribution_to_sales_amount", "platform", "channel", "product_name", "sales_role"]),
  }],
  [channelReportEvent, {
    required: new Set([...commonRequired, "platform", "channel", "interactivity", "interacted_channel",
      "sales_role", "contribution_to_sales_amount"]),
    optional: new Set([...skuFields, ...quantityFields]),
  }],
]);

export function isInitialShopifyReportEvent(eventHandle) {
  return schemas.has(eventHandle);
}

const salesOnlyFields = new Set([
  "platform", "campaign", "channel", "advertised_product", "sold_product", "sales_delta",
]);

export function validateInitialShopifyReportFields(eventHandle, attributes) {
  const {required, optional} = schemas.get(eventHandle);
  if (Object.keys(attributes).some(field => !required.has(field) && !optional.has(field))) {
    throw new TypeError("SHOPIFY_REPORT_EVENT_FIELD_NOT_ALLOWED_FOR_SOURCE");
  }
  if (attributes.advertised_product === "Unknown" && attributes.sold_product === "Unknown"
    && [...salesOnlyFields].every(field => Object.hasOwn(attributes, field))
    && (eventHandle === productReportEvent
      ? attributes.product_name === "Unknown" && Object.keys(attributes).length === salesOnlyFields.size + 1
      : Object.keys(attributes).length === salesOnlyFields.size)) return;
  if ([...required].some(field => !Object.hasOwn(attributes, field))) {
    throw new TypeError("SHOPIFY_REPORT_EVENT_FIELD_REQUIRED");
  }
}
