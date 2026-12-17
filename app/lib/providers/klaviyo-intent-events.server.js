import {canonicalSourceJson} from "../database/source-evidence-store.server.js";

export const klaviyoProductIntentFamily = "klaviyo_product_intent_events";
export const klaviyoProductIntentExtension = "eo07a-klaviyo-product-intent-v1";
export const klaviyoProductIntentMetrics = Object.freeze({
  "Viewed Product": "product_views", "Added to Cart": "add_to_cart", "Checkout Started": "checkout",
});
const idPattern = /^[A-Za-z0-9_-]{1,256}$/;
const isId = value => typeof value === "string" && idPattern.test(value);
const shopifyId = /^[1-9][0-9]{0,19}$/;
const invalid = () => {throw Error("KLAVIYO_PRODUCT_INTENT_SOURCE_INVALID");};

export function klaviyoIntentProductIds(metric, properties, readId) {
  function productId(value) {
    const id = readId(value);
    return typeof id === "string" && shopifyId.test(id) ? id : null;
  }
  if (metric !== "Checkout Started") {
    const id = productId(properties?.ProductID);
    return id === null ? [] : [id];
  }
  const lines = (properties?.$extra ?? properties?.extra)?.line_items;
  if (!Array.isArray(lines) || lines.length === 0 || lines.length > 200) return [];
  const products = new Set();
  for (const line of lines) {
    const direct = productId(line?.product_id), nested = productId(line?.product?.id);
    if ((direct && nested && direct !== nested) || (!direct && !nested)) return [];
    products.add(direct ?? nested);
  }
  return [...products].sort();
}

function attributedMessage(event, included, campaignProof) {
  const links = event.relationships?.attributions?.data ?? [];
  if (!Array.isArray(links)) invalid();
  const matches = new Map();
  for (const ref of links) {
    const row = ref?.type === "attribution" && isId(ref.id) ? included.get(ref.id) : null;
    if (!row) return null;
    const relationship = (key, type = key) => {
      const item = row.relationships?.[key]?.data;
      if (item == null) return null;
      if (item.type !== type || !isId(item.id)) invalid();
      return item.id;
    };
    const sourceEvent = relationship("event"), attributedEvent = relationship("attributed-event", "event");
    if (sourceEvent !== event.id && attributedEvent !== event.id) return null;
    const campaign = relationship("campaign"), flow = relationship("flow");
    const campaignMessage = relationship("campaign-message"), flowMessage = relationship("flow-message");
    if ((campaign || campaignMessage) && (flow || flowMessage)) return null;
    const confirmedMessage = campaignMessage ?? (campaignProof?.campaignId === campaign ? campaignProof.messageId : null);
    const match = campaign && confirmedMessage ? ["campaign", campaign, confirmedMessage]
      : flow && flowMessage ? ["flow", flow, flowMessage] : null;
    if (!match) return null;
    matches.set(JSON.stringify(match), match);
  }
  return matches.size === 1 ? matches.values().next().value : null;
}

export function klaviyoIntentInteractionId(event, included) {
  const interactionIds = new Set();
  for (const ref of event.relationships?.attributions?.data ?? []) {
    const row = included.get(ref.id);
    const origin = row?.relationships?.event?.data, interaction = row?.relationships?.["attributed-event"]?.data;
    if (origin?.type !== "event" || origin.id !== event.id || interaction?.type !== "event"
      || !isId(interaction.id) || interaction.id === event.id) return null;
    interactionIds.add(interaction.id);
  }
  return interactionIds.size === 1 ? interactionIds.values().next().value : null;
}

export function klaviyoOpenCampaignCandidate(event, included, evidence) {
  const interactionId = klaviyoIntentInteractionId(event, included);
  const open = evidence?.get(interactionId);
  if (open?.kind !== "open" || !(open.interactionTime <= Date.parse(event.attributes?.datetime))) return null;
  const campaigns = new Set();
  for (const ref of event.relationships.attributions.data) {
    const relations = included.get(ref.id).relationships;
    const campaign = relations.campaign?.data;
    if (campaign?.type !== "campaign" || !isId(campaign.id) || relations.flow?.data
      || relations["flow-message"]?.data || relations["campaign-message"]?.data) return null;
    campaigns.add(campaign.id);
  }
  return campaigns.size === 1 ? {campaignId: campaigns.values().next().value, messageId: open.messageId} : null;
}

export function validKlaviyoOpenCampaign(value) {
  return value && Object.keys(value).sort().join() === "campaignId,messageId" && isId(value.campaignId) && isId(value.messageId);
}

export function klaviyoIntentSendDate(event, included, sends, messageId) {
  if (!sends?.size || !isId(messageId)) return null;
  const evidence = sends.get(klaviyoIntentInteractionId(event, included));
  if (!evidence || evidence.messageId !== messageId || !(evidence.interactionTime <= Date.parse(event.attributes?.datetime))) return null;
  return evidence.sendDate;
}

export function klaviyoIntentDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

export function aggregateKlaviyoProductIntent(pages, {metric, metricId, start, end, sends, campaignProofs}) {
  if (!Object.hasOwn(klaviyoProductIntentMetrics, metric) || !isId(metricId)) invalid();
  const included = new Map(), events = new Map(), counted = new Map();
  for (const page of pages) for (const row of page.included) {
    if (row.type !== "attribution") continue;
    if (!isId(row.id)) invalid();
    if (included.has(row.id) && canonicalSourceJson(included.get(row.id)) !== canonicalSourceJson(row)) invalid();
    included.set(row.id, row);
  }
  for (const page of pages) for (const event of page.records) {
    const eventTime = Date.parse(event.attributes?.datetime);
    if (event.type !== "event" || !isId(event.id) || !Number.isFinite(eventTime)
      || eventTime < Date.parse(start) || eventTime > Date.parse(end)
      || event.relationships?.metric?.data?.type !== "metric" || event.relationships.metric.data.id !== metricId) invalid();
    if (events.has(event.id)) {
      if (canonicalSourceJson(events.get(event.id)) !== canonicalSourceJson(event)) invalid();
      continue;
    }
    events.set(event.id, event);
    const message = attributedMessage(event, included, campaignProofs?.get(event.id));
    if (!message) continue;
    const [campaignType, campaignId, channelId] = message;
    const sendDate = klaviyoIntentSendDate(event, included, sends, channelId);
    for (const productId of event.productIds) {
      const key = JSON.stringify([...message, productId]);
      const row = counted.get(key) ?? {campaignType, campaignId, channelId, productId, count: 0};
      row.count++;
      if (sendDate !== null) {
        row.sendDays ??= {};
        row.sendDays[sendDate] = (row.sendDays[sendDate] ?? 0) + 1;
      }
      counted.set(key, row);
    }
  }
  return [...counted].sort(([a],[b]) => a.localeCompare(b)).map(([, row]) => ({
    ...row, count: String(row.count),
    ...(row.sendDays ? {sendDays: Object.fromEntries(Object.entries(row.sendDays).sort().map(([day, count]) => [day, String(count)]))} : {}),
  }));
}

export function validKlaviyoProductIntentRow(row) {
  const sendDays = row?.sendDays;
  const hasSendDays = Object.hasOwn(row ?? {}, "sendDays");
  return row && Object.keys(row).sort().join() === (hasSendDays ? "campaignId,campaignType,channelId,count,productId,sendDays"
    : "campaignId,campaignType,channelId,count,productId")
    && (!hasSendDays || sendDays && typeof sendDays === "object" && !Array.isArray(sendDays)
      && Object.keys(sendDays).length > 0 && Object.entries(sendDays).every(([day, count]) =>
        klaviyoIntentDate(day) && typeof count === "string" && /^[1-9][0-9]{0,4}$/.test(count))
      && Object.values(sendDays).reduce((sum, count) => sum + Number(count), 0) <= Number(row.count))
    && ["campaign", "flow"].includes(row.campaignType) && typeof row.campaignId === "string" && idPattern.test(row.campaignId)
    && typeof row.channelId === "string" && idPattern.test(row.channelId)
    && typeof row.productId === "string" && shopifyId.test(row.productId)
    && typeof row.count === "string" && /^[1-9][0-9]{0,4}$/.test(row.count);
}
