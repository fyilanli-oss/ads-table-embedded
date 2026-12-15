const common = ["platform", "campaign", "channel"];

function conversionsQuery(grain) {
  const namespace = 'event."adstable-1".' + grain + "_conversions_usd.";
  const dimensions = grain === "product" ? ["product", ...common] : [...common, "product"];
  const fields = dimensions.map(field => namespace + field).join(",\n  ");
  return [
    "FROM app_events",
    "SHOW " + fields + ",",
    "  " + namespace + "click AS click,",
    "  " + namespace + "spend AS spend,",
    "  spend / click AS cpc,",
    "  " + namespace + "quantity_ordered,",
    "  " + namespace + (grain === "channel" ? "purchase," : "conversion_purchase,"),
    "  " + namespace + "sales AS sales,",
    "  " + namespace + "sales_after_spend AS sales_after_spend,",
    "  sales / spend AS roas",
    "GROUP BY " + fields,
    "WITH GROUP_TOTALS, TOTALS",
    "DURING yesterday",
    "ORDER BY sales DESC",
    "VISUALIZE sales_after_spend TYPE table",
  ].join("\n");
}

// These templates target the Development draft schema. Do not expose links
// until mixed coverage, zero denominators and money rounding pass in Shopify.
export const shopifyConversionsDraftTemplates = Object.freeze([
  Object.freeze({title: "Product Conversions", query: conversionsQuery("product")}),
  Object.freeze({title: "Channel Conversions", query: conversionsQuery("channel")}),
]);

// Development proof only. Shopify must verify how missing observations and subgroup totals render.
export function channelSpendObservationProofQuery(from, until) {
  const namespace = 'event."adstable-1".channel_conversions_usd.';
  const dimensions = [...common, "product"].map(field => namespace + field);
  return [
    "FROM app_events",
    "SHOW " + dimensions.join(", ") + ",",
    "  " + namespace + "sales AS sales,",
    "  " + namespace + "spend AS spend,",
    "  " + namespace + "spend_observed AS spend_observations,",
    "  (sales - spend) * (spend_observations / spend_observations) AS sales_after_spend_proof",
    "WHERE " + namespace + "campaign = 'Spend Observation Proof'",
    "GROUP BY " + dimensions.join(", ") + " WITH GROUP_TOTALS, TOTALS",
    "SINCE " + from + " UNTIL " + until,
    "ORDER BY " + dimensions.map(field => field + " ASC").join(", "),
    "VISUALIZE sales_after_spend_proof TYPE table",
  ].join("\n");
}
