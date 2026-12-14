import {createHash} from "node:crypto";
import {isKlaviyoEmailClickObservation} from "./klaviyo-email-click-aggregate.server.js";

export const KLAVIYO_LINK_CLICK_FAMILY = "klaviyo_link_clicks";

export function klaviyoClickDestination(value) {
  if (typeof value !== "string" || value.length > 4096) return null;
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return null;
  return {
    digest: createHash("sha256").update(url.origin + url.pathname).digest("hex"),
    handle: /^\/products\/([a-z0-9][a-z0-9-]{0,254})$/.exec(url.pathname)?.[1] ?? null,
  };
}

export function klaviyoClickSourcePage(result, {businessDate, timeZone}) {
  const start = Date.parse(businessDate + "T00:00:00Z");
  if (!Number.isFinite(start) || !isKlaviyoEmailClickObservation(result) || result.from !== businessDate
    || result.until !== new Date(start + 86_400_000).toISOString().slice(0, 10)
    || result.timeZone !== timeZone || result.rows.some(row => row.date !== businessDate)) {
    throw Error("KLAVIYO_CLICK_SOURCE_OBSERVATION_REQUIRED");
  }
  const records = result.rows.map(row => ({
    messageId: row.messageId,
    destinationDigest: klaviyoClickDestination(row.url)?.digest ?? null,
    clicks: String(row.clicks),
  }));
  return {
    family: KLAVIYO_LINK_CLICK_FAMILY,
    selectedFields: ["messageId", "destinationDigest", "clicks"],
    businessDate,
    timeZone,
    dateBasis: "click_event_date",
    coverage: result.status,
    records,
  };
}
