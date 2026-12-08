import {klaviyoBusinessDayTimeframe} from "./klaviyo-reporting.server.js";

export const META_CATALOG_CONFIGURATION_FAMILY = "meta_ad_catalog_configuration_daily";
export const META_CATALOG_CONFIGURATION_FIELDS = Object.freeze([
  "id", "account_id", "campaign_id", "adset_id", "updated_time",
  "campaign{id,account_id,updated_time,promoted_object}",
  "adset{id,account_id,campaign_id,updated_time,promoted_object}",
  "creative{id,product_set_id,creative_sourcing_spec,object_story_spec,asset_feed_spec,degrees_of_freedom_spec}",
]);

const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
const id = value => typeof value === "string" && /^[1-9][0-9]{0,29}$/.test(value);
function mentionsCatalog(value) {
  if (Array.isArray(value)) return value.some(mentionsCatalog);
  return object(value) && Object.entries(value).some(([key, child]) =>
    (/(?:product_(?:set|catalog|feed|item|group)|(?:^|_)catalog(?:_|$))/.test(key) && child != null && child !== "") || mentionsCatalog(child));
}
function instant(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:Z|[+-]\d{2}:?\d{2})$/.test(value)) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

// Keep IDs, dates and catalog controls. Story text and links are discarded.
export function projectMetaCatalogConfiguration(native, {adId, accountId, businessDate, capturedAt}) {
  const {campaign, adset, creative} = native;
  if (native.id !== adId || native.account_id !== accountId.slice(4) || !id(native.campaign_id) || !id(native.adset_id)
    || campaign?.id !== native.campaign_id || campaign?.account_id !== native.account_id
    || adset?.id !== native.adset_id || adset?.campaign_id !== native.campaign_id
    || adset?.account_id !== native.account_id || !id(creative?.id)) return null;
  const story = creative.object_story_spec;
  const format = object(story) && !creative.asset_feed_spec && !story.template_data && !story.link_data?.child_attachments
    && (object(story.video_data) !== object(story.link_data)) ? (story.video_data ? "video" : "link") : null;
  const extensions = creative.degrees_of_freedom_spec?.creative_features_spec?.product_extensions?.enroll_status;
  const timestamp = value => instant(value) === null ? null : value;
  return {adId, accountId, campaignId: campaign.id, adsetId: adset.id, creativeId: creative.id, businessDate, capturedAt,
    adUpdatedAt: timestamp(native.updated_time), campaignUpdatedAt: timestamp(campaign.updated_time), adsetUpdatedAt: timestamp(adset.updated_time),
    format, catalogReference: [campaign.promoted_object, adset.promoted_object, creative].some(mentionsCatalog),
    productExtensions: ["OPT_IN", "OPT_OUT"].includes(extensions) ? extensions : null};
}

export function confirmsMetaWithoutCatalog(record, {accountId, businessDate, timeZone, row}) {
  if (record?.accountId !== accountId || record.businessDate !== businessDate || record.adId !== row.entity_id
    || record.campaignId !== row.root_entity_id || record.adsetId !== row.parent_entity_id || !id(record.creativeId)
    || !["video", "link"].includes(record.format) || record.catalogReference !== false
    || record.productExtensions !== "OPT_OUT") return false;
  const {start, end} = klaviyoBusinessDayTimeframe({businessDate, timeZone});
  const updates = [record.adUpdatedAt, record.campaignUpdatedAt, record.adsetUpdatedAt].map(instant);
  const captured = instant(record.capturedAt);
  return captured !== null && captured >= Date.parse(end) + 1000 && updates.every(date => date !== null && date <= Date.parse(start));
}
