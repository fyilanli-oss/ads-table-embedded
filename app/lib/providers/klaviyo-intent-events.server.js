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

function attributedMessage(event, included) {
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
    const match = campaign && campaignMessage ? ["campaign", campaign, campaignMessage]
      : flow && flowMessage ? ["flow", flow, flowMessage] : null;
    if (!match) return null;
    matches.set(JSON.stringify(match), match);
  }
  return matches.size === 1 ? matches.values().next().value : null;
}

export function aggregateKlaviyoProductIntent(pages, {metric, metricId, start, end}) {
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
    const message = attributedMessage(event, included);
    if (!message) continue;
    const [campaignType, campaignId, channelId] = message;
    for (const productId of event.productIds) {
      const key = JSON.stringify([...message, productId]);
      const row = counted.get(key) ?? {campaignType, campaignId, channelId, productId, count: 0};
      row.count++;
      counted.set(key, row);
    }
  }
  return [...counted].sort(([a],[b]) => a.localeCompare(b)).map(([, row]) => ({...row, count: String(row.count)}));
}

export function validKlaviyoProductIntentRow(row) {
  return row && Object.keys(row).sort().join() === "campaignId,campaignType,channelId,count,productId"
    && ["campaign", "flow"].includes(row.campaignType) && typeof row.campaignId === "string" && idPattern.test(row.campaignId)
    && typeof row.channelId === "string" && idPattern.test(row.channelId)
    && typeof row.productId === "string" && shopifyId.test(row.productId)
    && typeof row.count === "string" && /^[1-9][0-9]{0,4}$/.test(row.count);
}
