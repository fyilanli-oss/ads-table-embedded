import {createHash} from "node:crypto";

export const KLAVIYO_LINK_CLICK_FAMILY = "klaviyo_link_clicks";
export const KLAVIYO_CLICK_EXTENSION = "eo07a-klaviyo-send-day-clicks-v1";
export const KLAVIYO_CLICK_BATCH_SIZE = 50;
export const KLAVIYO_CLICK_MEDIA = Object.freeze({
  "Clicked Email": "email",
  "Clicked Text Message": "sms",
  "Clicked SMS": "sms",
  "Clicked WhatsApp": "whatsapp",
});

const calendarDate = value => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const instant = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(instant) && new Date(instant).toISOString().slice(0, 10) === value;
};

export const validKlaviyoShopifyProductId = value => typeof value === "string" && /^[1-9][0-9]{0,19}$/.test(value)
  && BigInt(value) <= 18446744073709551615n;

export function validKlaviyoClickRecord(record, businessDate, {allowProductId = false} = {}) {
  const withProductId = allowProductId && Object.hasOwn(record ?? {}, "productId");
  return !!record && typeof record === "object" && !Array.isArray(record)
    && Object.keys(record).sort().join() === (withProductId ? "clickDate,clicks,destinationDigest,messageId,productId,sendDate"
      : "clickDate,clicks,destinationDigest,messageId,sendDate")
    && (!withProductId || record.productId === null || record.destinationDigest !== null && validKlaviyoShopifyProductId(record.productId))
    && record.clickDate === businessDate && calendarDate(record.clickDate)
    && (record.sendDate === null || calendarDate(record.sendDate) && record.sendDate <= record.clickDate)
    && (record.messageId === null ? record.sendDate === null : typeof record.messageId === "string" && /^[A-Za-z0-9_-]{1,256}$/.test(record.messageId))
    && (record.destinationDigest === null || typeof record.destinationDigest === "string" && /^[a-f0-9]{64}$/.test(record.destinationDigest))
    && typeof record.clicks === "string" && /^[1-9]\d{0,15}$/.test(record.clicks)
    && Number.isSafeInteger(Number(record.clicks));
}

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
