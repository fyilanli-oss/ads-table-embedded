import {KLAVIYO_REPORTING_API_REVISION} from "./klaviyo-reporting.server.js";

const id = value => typeof value === "string" && /^[A-Za-z0-9_-]{1,256}$/.test(value);
const invalid = () => { throw Error("response_invalid"); };

export function createKlaviyoIntentOpenReader({transport, guard, canRead, accessToken, timeZone, maxPages, signal}) {
  const events = new Map(), membership = new Map();
  const dates = new Intl.DateTimeFormat("en-CA", {timeZone, year:"numeric", month:"2-digit", day:"2-digit"});
  const headers = {authorization: "Bearer " + accessToken, accept: "application/vnd.api+json", revision: KLAVIYO_REPORTING_API_REVISION};
  let partial = false;

  async function read(url) {
    if (!canRead()) { partial = true; return null; }
    await guard();
    const response = await transport(url.toString(), {method:"GET", headers, signal});
    if (!response.ok) throw Error("provider_http_error");
    const body = await response.json();
    await guard();
    if (!body || body.errors?.length) invalid();
    return body;
  }

  async function open(eventId) {
    if (!id(eventId)) invalid();
    if (events.has(eventId)) return events.get(eventId);
    const url = new URL("https://a.klaviyo.com/api/events/" + eventId);
    url.searchParams.set("include", "metric");
    url.searchParams.set("fields[event]", "id,datetime,timestamp,event_properties");
    url.searchParams.set("fields[metric]", "id,name,integration");
    const body = await read(url);
    if (!body) return null;
    const event = body.data, metricId = event?.relationships?.metric?.data;
    const metric = body.included?.find(row => row?.type === "metric" && row.id === metricId?.id);
    if (event?.type !== "event" || event.id !== eventId || metricId?.type !== "metric" || !metric
      || typeof metric.attributes?.name !== "string") invalid();
    const props = event.attributes?.event_properties, messageId = props?.$message;
    const interactionTime = Date.parse(event.attributes?.datetime);
    const cohort = typeof props?.["$_cohort$message_send_cohort"] === "string"
      ? /^(\d{10}):([A-Za-z0-9_-]{1,256})$/.exec(props["$_cohort$message_send_cohort"]) : null;
    const sentAt = cohort ? Number(cohort[1]) * 1000 : NaN;
    const isOpen = metric.attributes.name === "Opened Email" && metric.attributes.integration?.name === "Klaviyo";
    const evidence = isOpen && id(messageId) && cohort?.[2] === messageId && sentAt <= interactionTime
      ? {kind:"open", messageId, sendDate:dates.format(sentAt), interactionTime} : null;
    if (!evidence && (isOpen || metric.attributes.name === "Clicked Email")) partial = true;
    events.set(eventId, evidence);
    return evidence;
  }

  async function campaignOwnsMessage(campaignId, messageId) {
    if (!id(campaignId) || !id(messageId)) invalid();
    if (!membership.has(campaignId)) {
      const url = new URL("https://a.klaviyo.com/api/campaigns/" + campaignId + "/relationships/campaign-messages");
      const messages = new Set(), cursors = new Set();
      for (let page = 0; page < maxPages; page++) {
        const body = await read(url);
        if (!body) { membership.set(campaignId, null); break; }
        if (!Array.isArray(body.data) || !Object.hasOwn(body.links ?? {}, "next")) invalid();
        for (const message of body.data) {
          if (message?.type !== "campaign-message" || !id(message.id)) invalid();
          messages.add(message.id);
        }
        if (body.links.next === null) {
          membership.set(campaignId, messages);
          break;
        }
        const next = new URL(body.links.next);
        const cursor = next.searchParams.get("page[cursor]");
        if (next.origin !== url.origin || next.pathname !== url.pathname || next.username || next.password || next.hash
          || !cursor || cursor.length > 4096 || next.searchParams.getAll("page[cursor]").length !== 1 || cursors.has(cursor)) invalid();
        cursors.add(cursor);
        url.searchParams.set("page[cursor]", cursor);
      }
      if (!membership.has(campaignId)) { partial = true; membership.set(campaignId, null); }
    }
    return membership.get(campaignId)?.has(messageId) === true;
  }

  return Object.freeze({open, campaignOwnsMessage, get partial() { return partial; }});
}
