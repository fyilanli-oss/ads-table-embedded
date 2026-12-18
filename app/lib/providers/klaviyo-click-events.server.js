import {isQuotaManagedFetchForProvider} from "../refresh/quota-native-fetch.server.js";
import {klaviyoClickDestination, KLAVIYO_CLICK_MEDIA} from "./klaviyo-click-source.server.js";
import {KLAVIYO_REPORTING_API_REVISION, klaviyoBusinessDayTimeframe} from "./klaviyo-reporting.server.js";

const endpoint = "https://a.klaviyo.com/api/events";
const id = value => typeof value === "string" && /^[A-Za-z0-9_-]{1,256}$/.test(value);
const fail = reason => {throw Error("KLAVIYO_CLICK_EVENT_" + reason);};

function localDate(ms, formatter) {
  const values = Object.fromEntries(formatter.formatToParts(ms).map(part => [part.type, part.value]));
  return [values.year, values.month, values.day].join("-");
}

function sendDate(properties, messageId, clickMs, formatter) {
  const value = properties?.["$_cohort$message_send_cohort"];
  const match = typeof value === "string" && /^(\d{10}):([A-Za-z0-9_-]{1,256})$/.exec(value);
  if (!match || match[2] !== messageId) return null;
  const sendMs = Number(match[1]) * 1000;
  return sendMs <= clickMs ? localDate(sendMs, formatter) : null;
}

function projectEvent(event, metricId, start, end, formatter) {
  const metric = event?.relationships?.metric?.data;
  const datetime = event?.attributes?.datetime;
  const clickMs = typeof datetime === "string" && /(?:Z|[+-]\d\d:\d\d)$/.test(datetime) ? Date.parse(datetime) : NaN;
  if (event?.type !== "event" || !id(event.id) || metric?.type !== "metric" || metric.id !== metricId
    || !Number.isFinite(clickMs) || clickMs < start || clickMs > end) fail("SCOPE_MISMATCH");
  const properties = event.attributes.event_properties;
  const messageId = id(properties?.$message) ? properties.$message : null;
  return {
    messageId,
    sendDate: sendDate(properties, messageId, clickMs, formatter),
    clickDate: localDate(clickMs, formatter),
    destinationDigest: klaviyoClickDestination(properties?.URL)?.digest ?? null,
  };
}

function cursorOf(body) {
  const link = body.links?.next;
  if (link === null) return null;
  let url;
  try {
    url = new URL(link);
  } catch {
    fail("CURSOR_INVALID");
  }
  const values = url.searchParams.getAll("page[cursor]");
  const [cursor] = values;
  if (url.origin !== "https://a.klaviyo.com" || url.pathname.replace(/\/$/, "") !== "/api/events"
    || url.username || url.password || url.hash || values.length !== 1 || !cursor || cursor.length > 4096
    || cursor !== cursor.trim()) fail("CURSOR_INVALID");
  return cursor;
}

/** Collect one click day. A verified send day can be earlier than this work window. */
export async function readKlaviyoClickEvents({
  transport, checkCurrent, accessToken, grantedScopes, clickedEmailMetric, clickedMetric = clickedEmailMetric, businessDate, timeZone, limits, signal, onVerifiedSend,
} = {}) {
  if (!isQuotaManagedFetchForProvider(transport, "klaviyo") || typeof checkCurrent !== "function"
    || typeof accessToken !== "string" || !accessToken || accessToken.length > 16384 || /\s/.test(accessToken)) fail("AUTHORITY_REQUIRED");
  if (!Array.isArray(grantedScopes) || !grantedScopes.includes("events:read")) fail("SCOPE_MISSING");
  if (clickedMetric?.type !== "metric" || !id(clickedMetric.id)
    || !Object.hasOwn(KLAVIYO_CLICK_MEDIA, clickedMetric.attributes?.name)
    || clickedMetric.attributes?.integration?.name !== "Klaviyo") fail("METRIC_REQUIRED");
  const {maxPages, maxRows, maxBytes} = limits ?? {};
  if ([maxPages, maxRows, maxBytes].some(value => !Number.isSafeInteger(value) || value < 1)) fail("LIMIT_INVALID");
  const metricId = clickedMetric.id;
  const timeframe = klaviyoBusinessDayTimeframe({businessDate, timeZone});
  const start = Date.parse(timeframe.start), end = Date.parse(timeframe.end) + 999;
  const formatter = new Intl.DateTimeFormat("en-CA", {timeZone, year: "numeric", month: "2-digit", day: "2-digit"});
  const url = new URL(endpoint);
  url.searchParams.set("filter", [
    "equals(metric_id,'" + metricId + "')",
    "greater-or-equal(datetime," + timeframe.start + ")",
    "less-than(datetime," + new Date(end + 1).toISOString() + ")",
  ].join(","));
  url.searchParams.set("fields[event]", "id,datetime,event_properties");
  url.searchParams.set("include", "metric");
  url.searchParams.set("fields[metric]", "id");
  url.searchParams.set("page[size]", "200");
  url.searchParams.set("sort", "datetime");
  const headers = {authorization: "Bearer " + accessToken, accept: "application/vnd.api+json", revision: KLAVIYO_REPORTING_API_REVISION};
  const seen = new Map(), groups = new Map(), cursors = new Set();
  const sendEvidence = new Map();
  let bytes = 0, count = 0, complete = false;
  const current = async () => {
    if (signal?.aborted || await checkCurrent() !== true || signal?.aborted) fail("AUTHORITY_REQUIRED");
  };
  for (let page = 0; page < maxPages; page++) {
    await current();
    const response = await transport(url.toString(), {method: "GET", headers, signal});
    if (!response.ok) fail("REQUEST_REJECTED");
    const text = await response.text();
    bytes += Buffer.byteLength(text, "utf8");
    if (bytes > maxBytes) fail("BYTE_LIMIT");
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      fail("RESPONSE_INVALID");
    }
    await current();
    if (!Array.isArray(body?.data) || body.errors !== undefined && (!Array.isArray(body.errors) || body.errors.length)) {
      fail("RESPONSE_INVALID");
    }
    count += body.data.length;
    if (count > maxRows) fail("ROW_LIMIT");
    for (const event of body.data) {
      const row = projectEvent(event, metricId, start, end, formatter);
      const key = JSON.stringify(row);
      const eventTime = Date.parse(event.attributes.datetime);
      if (seen.has(event.id)) {
        if (seen.get(event.id) !== eventTime + ":" + key) fail("DUPLICATE_CONFLICT");
        continue;
      }
      seen.set(event.id, eventTime + ":" + key);
      if (onVerifiedSend && row.sendDate !== null) sendEvidence.set(event.id, {messageId: row.messageId, sendDate: row.sendDate, interactionTime: eventTime});
      const group = groups.get(key);
      if (group) group.clicks++;
      else groups.set(key, {...row, clicks: 1});
    }
    const next = cursorOf(body);
    if (next === null) {
      complete = true;
      break;
    }
    if (cursors.has(next)) fail("CURSOR_LOOP");
    cursors.add(next);
    url.searchParams.set("page[cursor]", next);
  }
  if (complete && onVerifiedSend) onVerifiedSend(sendEvidence);
  return Object.freeze({status: complete ? "complete" : "partial", businessDate, timeZone,
    rows: Object.freeze([...groups.values()].map(Object.freeze))});
}
