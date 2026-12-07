import {canonicalSourceJson} from "../database/source-evidence-store.server.js";
import {projectStoredMetaDataset} from "../providers/stored-meta-dataset.server.js";

function decimalParts(value) {
  const [whole, fraction = ""] = value.split(".");
  return {units: BigInt(whole + fraction), scale: fraction.length};
}

function reportRoas(sales, spend) {
  if (sales === null || spend === null || spend === "0") return null;
  const numerator = decimalParts(sales), denominator = decimalParts(spend);
  // Match a six-decimal report ratio without rounding the original money values.
  const divisor = denominator.units * 10n ** BigInt(numerator.scale);
  const dividend = numerator.units * 10n ** BigInt(denominator.scale + 6);
  const units = (dividend + divisor / 2n) / divisor;
  const digits = units.toString().padStart(7, "0");
  const fraction = digits.slice(-6).replace(/0+$/, "");
  return digits.slice(0, -6) + (fraction ? "." + fraction : "");
}

/**
 * Builds the non-catalog slice for a verified Meta Dataset day. The reviewed
 * cohort is a server-side input for this isolated replay. Empty Insights product
 * results, campaign objective and destination links cannot establish this cohort.
 */
export function projectMetaNonCatalogConversions(bundle, reviewedCohort) {
  const {rows} = projectStoredMetaDataset(bundle);
  const result = {channel: [], product: []};
  if (!Array.isArray(reviewedCohort?.nonCatalogAdIds) || !reviewedCohort.owner
      || canonicalSourceJson(reviewedCohort.owner) !== canonicalSourceJson(bundle.owner)
      || reviewedCohort.businessDate !== bundle.scope.window.from
      || bundle.datasets.some(dataset => dataset.receipt.sourceState !== "complete")) return result;

  const productAdIds = new Set(rows.filter(item => item.table === "cpd_product_performance_facts")
    .map(({row}) => row.channel_id));
  const nonCatalogAdIds = new Set(reviewedCohort.nonCatalogAdIds);
  for (const {table, row} of rows) {
    if (table !== "pd_facts" || !nonCatalogAdIds.has(row.entity_id) || productAdIds.has(row.entity_id)) continue;

    const shared = {
      platform: "meta",
      businessDate: row.business_date,
      campaignId: row.root_entity_id,
      campaign: row.root_entity_name,
      channelId: row.entity_id,
      channel: row.entity_name,
      currency: row.source_currency,
      sourceTimezone: row.source_timezone,
      purchase: row.purchase,
      sales: row.purchase_value,
    };
    result.channel.push({...shared, spend: row.spend_value, roas: reportRoas(shared.sales, row.spend_value)});
    result.product.push({...shared, product: "Unknown", spend: null, roas: null});
  }
  return result;
}
