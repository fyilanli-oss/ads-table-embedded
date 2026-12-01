import {sourcePayloadHash} from "../database/source-evidence-store.server.js";
import {resolveReportRetentionPolicy} from "../database/report-retention-policy.server.js";
import {projectShopifyReportDataset} from "./shopify-report-row.server.js";

const resolveSql = `select analytics.resolve_shopify_product_campaign_labels(
  $1::uuid, $2::bigint, $3::bigint, $4::text, $5::timestamptz, $6::jsonb
) as result`;
const platformNames = {google_ads: "Google", meta: "Meta", klaviyo: "Klaviyo"};
const validText = value => typeof value === "string" && value.trim() !== "" && !/[\x00-\x1f\x7f]/.test(value);

function campaignKey({provider, accountId}, {campaignType, campaignId}) {
  if (![provider, accountId, campaignType, campaignId].every(validText)) return null;
  return sourcePayloadHash([provider, accountId, campaignType, campaignId]);
}

function firstLabel(platform, sale, key) {
  const name = validText(sale.campaignName) ? sale.campaignName : sale.campaignId;
  const suffix = " · " + key.slice(0, 16);
  let prefix = "";
  for (const character of platform + " · " + name) {
    if (Buffer.byteLength(prefix + character + suffix, "utf8") > 128) break;
    prefix += character;
  }
  return prefix + suffix;
}

export function createShopifyProductCampaignProjector({database}) {
  return async function project(publication, {owner, receipt, stop}) {
    const platform = platformNames[publication.provider];
    if (!platform || publication.accountId !== owner.accountId) return {coverage: "held"};
    const candidates = new Map();
    for (const sale of publication.sales) {
      const key = campaignKey(publication, sale);
      if (key === null) return {coverage: "held"};
      if (!candidates.has(key)) candidates.set(key, firstLabel(platform, sale, key));
    }
    if (candidates.size === 0) return projectShopifyReportDataset(publication);
    stop();
    const {rows} = await database.query(resolveSql, [
      owner.workspaceId, owner.installationId, owner.generation, owner.shopId,
      resolveReportRetentionPolicy(receipt).until, JSON.stringify(Object.fromEntries(candidates)),
    ]);
    stop();
    const labels = rows?.[0]?.result;
    if (rows?.length !== 1 || !labels || Object.keys(labels).length !== candidates.size
      || [...candidates.keys()].some(key => !validText(labels[key]) || !labels[key].endsWith(key.slice(0, 16))
        || Buffer.byteLength(labels[key], "utf8") > 128)) {
      return {coverage: "held"};
    }
    return projectShopifyReportDataset(publication, {
      productCampaignGroup: sale => labels[campaignKey(publication, sale)],
    });
  };
}
