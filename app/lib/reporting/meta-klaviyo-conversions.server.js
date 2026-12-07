import {sourceDecimal} from "../database/dataset-source-values.server.js";
import {addReportRow, channelIdentity, mergeSalesAndSpend, reportRoas} from "./conversion-metrics.server.js";

function dimensions(row) {
  return channelIdentity({
    platform: row.platform, businessDate: row.business_date, campaignType: row.campaign_type,
    campaignId: row.root_entity_id, channelType: row.channel_type, channelId: row.channel_id,
    currency: row.source_currency, sourceTimezone: row.source_timezone,
  });
}

function salesFrom(row) {
  const complete = row.source_completeness === "complete";
  return {purchase: complete ? sourceDecimal(row.sales_quantity) : null, sales: complete ? sourceDecimal(row.sales_value) : null};
}

function projectMeta(facts) {
  const catalog = new Map(), spend = new Map(), sales = new Map(), ads = new Map();
  for (const row of facts) {
    const identity = dimensions(row);
    // Product rows and ad rows use the same report grain, even on older days
    // whose stored ad objective is missing.
    identity.campaignType = "CATALOG";
    const key = JSON.stringify(identity);
    if (row.table_name === "cpd_product_performance_facts" && row.channel_resolution === "verified") {
      const values = {spend: row.source_completeness === "complete" ? sourceDecimal(row.spend_value) : null};
      addReportRow(catalog, identity, row.root_entity_name, values);
      addReportRow(spend, {...identity, productId: row.native_product_id}, row.root_entity_name, values);
    } else if (row.table_name === "pd_facts") {
      ads.set(key, row);
    }
  }
  const adSales = new Map();
  for (const row of facts) {
    if (row.table_name !== "cpd_product_sales_facts" || row.channel_resolution !== "verified") continue;
    const identity = {...dimensions(row), campaignType: "CATALOG"};
    if (!catalog.has(JSON.stringify(identity))) continue;
    const values = salesFrom(row);
    addReportRow(adSales, identity, row.root_entity_name, values);
    addReportRow(sales, {...identity, productId: row.native_sold_product_id}, row.root_entity_name, values);
  }
  return {
    product: mergeSalesAndSpend(sales, spend),
    channel: mergeSalesAndSpend(adSales, catalog).map(row => {
      const ad = ads.get(JSON.stringify(channelIdentity(row)));
      const complete = ad?.source_completeness === "complete" && row.purchase !== null && row.sales !== null && row.spend !== null
        && row.purchase === sourceDecimal(ad.sales_quantity) && row.sales === sourceDecimal(ad.sales_value) && row.spend === sourceDecimal(ad.spend_value);
      return {...row, coverage: complete ? "matched_ad_totals" : "observed_products", roas: complete ? reportRoas(row.sales, row.spend) : null};
    }),
  };
}

function projectKlaviyo(facts) {
  const product = new Map(), channel = new Map();
  for (const row of facts) {
    const identity = dimensions(row);
    if (row.table_name === "pd_facts") {
      addReportRow(channel, identity, row.root_entity_name, salesFrom(row));
    } else if (row.table_name === "cpd_product_sales_facts") {
      addReportRow(product, {...identity, productId: row.native_sold_product_id}, row.root_entity_name, salesFrom(row));
    }
  }
  const withoutCost = row => ({...row, spend: null, roas: null});
  return {product: [...product.values()].map(withoutCost), channel: [...channel.values()].map(withoutCost)};
}

export function projectOtherConversionFacts(provider, facts) {
  return provider === "meta" ? projectMeta(facts) : projectKlaviyo(facts);
}
