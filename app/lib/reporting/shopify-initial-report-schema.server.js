export const productReportEvent = "adstable-1.product_ad_analysis";
export const channelReportEvent = "adstable-1.channel_ad_analysis";
export const initialReportEventHandles = Object.freeze([productReportEvent, channelReportEvent]);

export const usdContributionHandles = Object.freeze(["adstable-1.product_ad_analysis_usd", "adstable-1.channel_ad_analysis_usd"]);

export const productFunnelEvent = "adstable-1.product_funnel";
export const channelFunnelEvent = "adstable-1.channel_funnel";
export const funnelEventHandles = Object.freeze([productFunnelEvent, channelFunnelEvent]);
export const isFunnelEvent = handle => funnelEventHandles.includes(handle);
export const channelFunnelDimensions = Object.freeze(["platform", "campaign_id", "campaign", "channel_id", "channel", "product_id", "product"]);
export const funnelDimensions = Object.freeze(["product_id", "product", "platform", "campaign_id", "campaign", "channel_id", "channel"]);
export const funnelCounts = Object.freeze({
  click: "click_count", addToCart: "add_to_cart_count", checkout: "checkout_count",
  purchase: "purchase_count", unitsSold: "units_sold_count",
});

export function validateFunnelFields(fields) {
  const counts = Object.values(funnelCounts);
  if (!fields || Object.getPrototypeOf(fields) !== Object.prototype
    || funnelDimensions.some(key => typeof fields[key] !== "string" || !fields[key].trim()
      || Array.from(fields[key]).length > 128 || /[\u0000-\u001f]/u.test(fields[key]))
    || !counts.some(key => Object.hasOwn(fields, key))
    || Object.entries(fields).some(([key, n]) => !funnelDimensions.includes(key)
      && (!counts.includes(key) || !Number.isFinite(n) || n < 0 || n > Number.MAX_SAFE_INTEGER))) {
    throw new TypeError("SHOPIFY_FUNNEL_FIELDS_INVALID");
  }
}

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
  if (isFunnelEvent(handle) || isConversionsReportEvent(handle) || usdContributionHandles.includes(handle)) return "USD";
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

// The existing USD definitions have the same attribute sets as their TRY counterparts.
schemas.set(usdContributionHandles[0], schemas.get(productReportEvent));
schemas.set(usdContributionHandles[1], schemas.get(channelReportEvent));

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
    && (eventHandle === productReportEvent || eventHandle === usdContributionHandles[0]
      ? attributes.product_name === "Unknown" && Object.keys(attributes).length === salesOnlyFields.size + 1
      : Object.keys(attributes).length === salesOnlyFields.size)) return;
  if ([...required].some(field => !Object.hasOwn(attributes, field))) {
    throw new TypeError("SHOPIFY_REPORT_EVENT_FIELD_REQUIRED");
  }
}
