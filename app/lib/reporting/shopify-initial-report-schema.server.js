export const productReportEvent = "adstable-1.product_ad_analysis";
export const channelReportEvent = "adstable-1.channel_ad_analysis";
export const initialReportEventHandles = Object.freeze([productReportEvent, channelReportEvent]);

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
