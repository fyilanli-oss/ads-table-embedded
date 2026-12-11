import {sourceDecimal} from "../database/dataset-source-values.server.js";
import {addReportRow, channelIdentity, reportRatio} from "./conversion-metrics.server.js";

export function projectChannelIntent(platform, facts) {
  if (facts === null) return {status: "unavailable", rows: []};
  if (!Array.isArray(facts)) throw new Error("CONVERSIONS_RESULT_INVALID");
  if (facts.some(row => row.table_name === "channel_intent_range_too_wide")) {
    return {status: "range_too_wide", rows: []};
  }

  const channels = new Map();
  for (const row of facts) {
    if (row.table_name !== "channel_intent") continue;
    const identity = channelIdentity({
      platform, businessDate: row.business_date, campaignType: row.campaign_type,
      campaignId: row.root_entity_id, channelType: row.channel_type, channelId: row.channel_id,
      currency: row.source_currency, sourceTimezone: row.source_timezone,
    });
    const observed = row.source_completeness === "complete";
    addReportRow(channels, identity, row.root_entity_name, {
      addToCart: observed ? sourceDecimal(row.add_to_cart) : null,
      checkout: observed ? sourceDecimal(row.checkout) : null,
      purchase: observed ? sourceDecimal(row.purchase) : null,
    });
    channels.get(JSON.stringify(identity)).channelLabel ??= row.channel_name ?? null;
  }

  return {status: channels.size ? "available" : "no_data", rows: [...channels.values()].map(row => ({
    ...row,
    productViews: null,
    viewToCartRate: null,
    cartToCheckoutRate: reportRatio(row.checkout, row.addToCart),
    checkoutToPurchaseRate: reportRatio(row.purchase, row.checkout),
    viewToPurchaseRate: null,
  }))};
}
