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
    required: new Set([...commonRequired, "contributed_quantity"]),
    optional: new Set([...skuFields, "ordered_quantity", "purchases", "contribution_to_sales_amount", "platform", "channel", "product_name", "sales_role"]),
  }],
  [channelReportEvent, {
    required: new Set([...commonRequired, "platform", "channel", "interactivity", "interacted_channel",
      "sales_role", "contribution_to_sales_amount"]),
    optional: new Set([...skuFields, ...quantityFields, "purchases"]),
  }],
]);

export function isInitialShopifyReportEvent(eventHandle) {
  return schemas.has(eventHandle);
}

export function validateInitialShopifyReportFields(eventHandle, attributes) {
  const {required, optional} = schemas.get(eventHandle);
  if (Object.keys(attributes).some(field => !required.has(field) && !optional.has(field))) {
    throw new TypeError("SHOPIFY_REPORT_EVENT_FIELD_NOT_ALLOWED_FOR_SOURCE");
  }
  if ([...required].some(field => !Object.hasOwn(attributes, field))) {
    throw new TypeError("SHOPIFY_REPORT_EVENT_FIELD_REQUIRED");
  }
  const purchases = Object.hasOwn(attributes, "purchases");
  if ((purchases && (attributes.platform !== "Meta" || attributes.purchases < 1 || Object.hasOwn(attributes, "ordered_quantity")))
    || (!purchases && eventHandle === productReportEvent && !Object.hasOwn(attributes, "ordered_quantity"))) {
    throw new TypeError("SHOPIFY_REPORT_EVENT_FIELD_REQUIRED");
  }
}
