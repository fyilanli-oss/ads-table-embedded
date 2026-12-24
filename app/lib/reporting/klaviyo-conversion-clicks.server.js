import {validKlaviyoShopifyProductId} from "../providers/klaviyo-click-source.server.js";

const clickTable = "klaviyo_link_clicks";
const dayMs = 86_400_000;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const dateMs = date => typeof date === "string" && datePattern.test(date) ? Date.parse(date + "T00:00:00Z") : NaN;
// Email coverage and costs close independently for each activity day.
// Mobile billing still groups clicks by the original send.
const groupKey = (currency, timezone, medium, day) =>
  JSON.stringify([currency, timezone, medium, medium === "email" ? day : null]);
const messageKey = (date, id) => JSON.stringify([date, id]);
const id = value => typeof value === "string" && /^[A-Za-z0-9_-]{1,256}$/.test(value);

export function klaviyoClickWeights(facts) {
  const sources = new Map();
  for (const fact of facts) {
    if (fact.table_name !== clickTable) continue;
    const date = dateMs(fact.business_date);
    if (!Number.isFinite(date) || typeof fact.source_currency !== "string" || typeof fact.source_timezone !== "string") continue;
    const medium = fact.klaviyo_medium ?? "email";
    if (!["email", "sms", "whatsapp"].includes(medium)) continue;
    const email = medium === "email";
    const key = groupKey(fact.source_currency, fact.source_timezone, medium, fact.business_date);
    let source = sources.get(key);
    if (!source) {
      source = {coverage: new Map(), latest: date, weights: new Map(), unknownThrough: new Map()};
      sources.set(key, source);
    }
    source.latest = Math.max(date, source.latest);
    const complete = fact.coverage === "complete" && Array.isArray(fact.rows);
    source.coverage.set(date, complete && (source.coverage.get(date) ?? true));
    if (!complete) continue;

    for (const link of fact.rows) {
      const sent = dateMs(link?.sendDate), message = link?.messageId;
      if (typeof link?.clicks !== "string" || !/^[1-9]\d{0,15}$/.test(link.clicks)) {
        source.coverage.set(date, false);
        continue;
      }
      if (!id(message) || (!email && (!Number.isFinite(sent) || sent > date))) {
        const scope = !email && id(message) ? message : null;
        source.unknownThrough.set(scope, Math.max(source.unknownThrough.get(scope) ?? -Infinity, date));
        continue;
      }
      const product = validKlaviyoShopifyProductId(link.productId) ? link.productId : null;
      const weightKey = messageKey(email ? fact.business_date : link.sendDate, message);
      if (!source.weights.has(weightKey)) source.weights.set(weightKey, new Map());
      const weights = source.weights.get(weightKey);
      weights.set(product, (weights.get(product) ?? 0n) + BigInt(link.clicks));
    }
  }

  for (const source of sources.values()) {
    let candidate = source.latest;
    while (source.coverage.get(candidate) === true) candidate -= dayMs;
    source.earliestComplete = candidate + dayMs;
  }

  return row => {
    const medium = row.klaviyo_medium ?? (row.klaviyo_email_delivered == null ? null : "email");
    if (row.source_completeness !== "complete" || !["email", "sms", "whatsapp"].includes(medium) || !id(row.channel_id)) return null;
    const source = sources.get(groupKey(row.source_currency, row.source_timezone, medium, row.business_date));
    const sent = dateMs(row.business_date);
    if (!source || !Number.isFinite(sent) || sent < source.earliestComplete || sent > source.latest
      || (source.unknownThrough.get(null) ?? -Infinity) >= sent
      || (source.unknownThrough.get(row.channel_id) ?? -Infinity) >= sent) return null;
    return source.weights.get(messageKey(row.business_date, row.channel_id)) ?? new Map();
  };
}
