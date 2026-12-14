const common = ["platform", "campaign", "channel"];

function conversionsQuery(grain) {
  const namespace = 'event."adstable-1".' + grain + "_conversions_usd.";
  const dimensions = grain === "product" ? ["product", ...common] : [...common, "product"];
  const fields = dimensions.map(field => namespace + field).join(",\n  ");
  const purchase = namespace + "purchase";
  // Older events have no observation field. Preserve their nonzero Purchase totals.
  const observed = namespace + "purchase_observed + " + purchase + " * " + purchase;
  return [
    "FROM app_events",
    "SHOW " + fields + ",",
    "  " + namespace + "click AS click,",
    "  " + namespace + "spend AS spend,",
    "  spend / click AS cpc,",
    "  " + namespace + "quantity_ordered,",
    grain === "channel" ? '  ' + purchase + ' + 0 / (' + observed + ') AS "Purchase",' : "  " + namespace + "conversion_purchase,",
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
