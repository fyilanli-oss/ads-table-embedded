import {isQuotaManagedFetchForProvider} from "../refresh/quota-native-fetch.server.js";
import {KLAVIYO_REPORTING_API_REVISION, KlaviyoReportingError} from "./klaviyo-reporting.server.js";

const endpoint = "https://a.klaviyo.com/api/metric-aggregates";
const pageSize = 500;
const dayMs = 86_400_000;
const maxBytes = 2_000_000;
const observations = new WeakSet();
export const isKlaviyoEmailClickObservation = value => observations.has(value);
const nativeId = value => typeof value === "string" && /^[A-Za-z0-9_-]{1,256}$/.test(value);
const fail = code => { throw new KlaviyoReportingError(code, code); };

function localDate(instant, formatter) {
  const values = Object.fromEntries(formatter.formatToParts(instant).map(({type, value}) => [type, value]));
  return [values.year, values.month, values.day].join("-");
}

function completedDays(now, timeZone, businessDate) {
  if (!(now instanceof Date) || !Number.isFinite(now.getTime()) || typeof timeZone !== "string" || !timeZone) {
    fail("KLAVIYO_CLICK_AGGREGATE_WINDOW_INVALID");
  }
  let formatter;
  try {
    formatter = new Intl.DateTimeFormat("en-CA", {timeZone, year: "numeric", month: "2-digit", day: "2-digit"});
  } catch {
    fail("KLAVIYO_CLICK_AGGREGATE_WINDOW_INVALID");
  }
  const end = localDate(now, formatter);
  if (businessDate !== undefined) {
    const start = Date.parse(businessDate + "T00:00:00Z");
    if (!Number.isFinite(start) || new Date(start).toISOString().slice(0, 10) !== businessDate || businessDate >= end) {
      fail("KLAVIYO_CLICK_AGGREGATE_WINDOW_INVALID");
    }
    return {formatter, dates: [businessDate], end: new Date(start + dayMs).toISOString().slice(0, 10)};
  }
  const endDay = Date.parse(end + "T00:00:00Z");
  const dates = Array.from({length: 7}, (_, index) => new Date(endDay - (7 - index) * dayMs).toISOString().slice(0, 10));
  return {formatter, dates, end};
}

function reportUrl(value) {
  if (typeof value !== "string" || !value || value.length > 4096) return null;
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return null;
    // Tracking parameters and fragments can include recipient-specific data.
    return url.origin + url.pathname;
  } catch {
    return null;
  }
}

function projectPage(payload, window, rows, nativeGroups) {
  const attrs = payload?.data?.attributes;
  if (payload?.data?.type !== "metric-aggregate" || !Array.isArray(attrs?.data)
    || attrs.data.length > pageSize || !Array.isArray(attrs.dates)) {
    fail("KLAVIYO_CLICK_AGGREGATE_RESPONSE_INVALID");
  }

  const dates = attrs.dates.map(value => {
    if (typeof value !== "string" || !/(?:Z|[+-]\d{2}:\d{2})$/.test(value) || !Number.isFinite(Date.parse(value))) {
      fail("KLAVIYO_CLICK_AGGREGATE_RESPONSE_INVALID");
    }
    return localDate(new Date(value), window.formatter);
  });
  const dateCoverage = dates.length === window.dates.length && dates.every((day, index) => day === window.dates[index]);
  if (!dateCoverage && (dates.length || attrs.data.length)) fail("KLAVIYO_CLICK_AGGREGATE_WINDOW_MISMATCH");

  for (const row of attrs.data) {
    const {dimensions, measurements} = row ?? {};
    const counts = measurements?.count;
    if (!Array.isArray(dimensions) || ![0, 2].includes(dimensions.length)
      || dimensions.some(value => value != null && typeof value !== "string")
      || !Array.isArray(counts) || counts.length !== dates.length
      || counts.some(count => !Number.isSafeInteger(count) || count < 0)) {
      fail("KLAVIYO_CLICK_AGGREGATE_RESPONSE_INVALID");
    }
    const group = JSON.stringify(dimensions);
    if (nativeGroups.has(group)) fail("KLAVIYO_CLICK_AGGREGATE_RESPONSE_INVALID");
    nativeGroups.add(group);
    const messageId = nativeId(dimensions[0]) ? dimensions[0] : null;
    const url = reportUrl(dimensions[1]);
    for (const [index, clicks] of counts.entries()) {
      const date = dates[index];
      const key = JSON.stringify([date, messageId, url]);
      const total = (rows.get(key)?.clicks ?? 0) + clicks;
      if (!Number.isSafeInteger(total)) fail("KLAVIYO_CLICK_AGGREGATE_RESPONSE_INVALID");
      rows.set(key, {date, messageId, url, clicks: total});
    }
  }
}

function nextCursor(link) {
  if (link == null) return {cursor: null, invalid: false};
  let url;
  try {
    url = new URL(link);
  } catch {
    return {cursor: null, invalid: true};
  }
  const cursors = url.searchParams.getAll("page_cursor");
  const [cursor] = cursors;
  const valid = url.origin === "https://a.klaviyo.com"
    && url.pathname.replace(/\/$/, "") === "/api/metric-aggregates"
    && !url.username && !url.password && !url.hash && cursors.length === 1
    && Boolean(cursor) && cursor.length <= 4096 && cursor === cursor.trim();
  return {cursor: valid ? cursor : null, invalid: !valid};
}

/** Server-only reader. The caller supplies the metric from the verified account, an
 * existing credential and a current-account check. Does not refresh or persist.
 */
export async function readKlaviyoEmailClickAggregate({
  transport, checkCurrent, accessToken, grantedScopes, clickedEmailMetric, timeZone, businessDate, maxPages, now = new Date(),
} = {}) {
  if (!isQuotaManagedFetchForProvider(transport, "klaviyo") || typeof checkCurrent !== "function"
    || typeof accessToken !== "string" || !accessToken || accessToken.length > 16384 || /\s/.test(accessToken)) {
    fail("KLAVIYO_CLICK_AGGREGATE_AUTHORITY_REQUIRED");
  }
  if (!Array.isArray(grantedScopes) || !grantedScopes.includes("metrics:read")) {
    fail("KLAVIYO_CLICK_AGGREGATE_SCOPE_MISSING");
  }
  if (clickedEmailMetric?.type !== "metric" || !nativeId(clickedEmailMetric.id)
    || clickedEmailMetric.attributes?.name !== "Clicked Email"
    || clickedEmailMetric.attributes.integration?.name !== "Klaviyo") {
    fail("KLAVIYO_CLICK_AGGREGATE_METRIC_REQUIRED");
  }
  const window = completedDays(now, timeZone, businessDate);
  if (!Number.isSafeInteger(maxPages) || maxPages < 1) fail("KLAVIYO_CLICK_AGGREGATE_PAGE_LIMIT_INVALID");
  const attributes = {
    metric_id: clickedEmailMetric.id,
    measurements: ["count"],
    interval: "day",
    by: ["$message", "URL"],
    filter: [
      "greater-or-equal(datetime," + window.dates[0] + "T00:00:00)",
      "less-than(datetime," + window.end + "T00:00:00)",
    ],
    timezone: timeZone,
    page_size: pageSize,
  };
  const rows = new Map(), nativeGroups = new Set(), cursors = new Set();
  let cursor = null, partial = false, responseBytes = 0;
  for (let index = 0; index < maxPages; index++) {
    if (await checkCurrent() !== true) fail("KLAVIYO_CLICK_AGGREGATE_AUTHORITY_REQUIRED");
    const response = await transport(endpoint, {
      method: "POST",
      headers: {
        authorization: "Bearer " + accessToken,
        accept: "application/vnd.api+json",
        "content-type": "application/vnd.api+json",
        revision: KLAVIYO_REPORTING_API_REVISION,
      },
      body: JSON.stringify({data: {type: "metric-aggregate", attributes: {
        ...attributes, ...(cursor === null ? {} : {page_cursor: cursor}),
      }}}),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) fail("KLAVIYO_CLICK_AGGREGATE_REQUEST_REJECTED");
    const body = await response.text();
    responseBytes += Buffer.byteLength(body, "utf8");
    if (responseBytes > maxBytes) fail("KLAVIYO_CLICK_AGGREGATE_RESPONSE_LIMIT_EXCEEDED");
    let payload;
    try {
      payload = JSON.parse(body);
    } catch {
      fail("KLAVIYO_CLICK_AGGREGATE_RESPONSE_INVALID");
    }
    if (await checkCurrent() !== true) fail("KLAVIYO_CLICK_AGGREGATE_AUTHORITY_REQUIRED");
    if (payload?.errors?.length) fail("KLAVIYO_CLICK_AGGREGATE_RESPONSE_INVALID");
    projectPage(payload, window, rows, nativeGroups);

    const next = nextCursor(payload.links?.next);
    const fullPageWithoutContinuation = payload.data.attributes.data.length === pageSize && !Object.hasOwn(payload.links ?? {}, "next");
    partial = next.invalid || next.cursor !== null || fullPageWithoutContinuation;
    if (next.cursor === null) break;
    if (cursors.has(next.cursor)) fail("KLAVIYO_CLICK_AGGREGATE_CURSOR_REPEATED");
    cursors.add(next.cursor);
    cursor = next.cursor;
  }
  const result = Object.freeze({
    status: partial ? "partial" : rows.size ? "observed" : "not_observed_in_this_execution",
    from: window.dates[0],
    until: window.end,
    timeZone,
    rows: Object.freeze([...rows.values()].map(Object.freeze)),
  });
  observations.add(result);
  return result;
}
