import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const shopId = "gid://shopify/Shop/75618484313";
const appClientId = "58c91f39f69ca282a94ba06e9648be9e";
const productEvent = "adstable-1.ecosystem_product_sku_probe";
const channelEvent = "adstable-1.ecosystem_channel_sku_probe";
const fixture = JSON.parse(readFileSync(new URL("./report-quantity-rehearsal.json", import.meta.url), "utf8"));

// These identifiers belong only to the unchanged synthetic Development products.
const rehearsalSkus = new Map([
  ["925 Gümüş 14K Altın Kaplama Yuvarlak Zirkon Taşlı Örgü İp Bileklik", "PROVA-BIL-01"],
  ["925 Gümüş 14K Altın Kaplama Yuvarlak Zirkon Taşlı Örgü İp Kolye", "PROVA-KOL-01"],
  ["925 Gümüş 14K Altın Kaplama Zirkon Taşlı Göz Örgü Kolye", "PROVA-KOL-02"],
  ["925 Gümüş 14K Altın Kaplama Zirkon Taşlı İp Bileklik", "PROVA-BIL-02"],
  ["Gümüş Halhal", "PROVA-HAL-01"],
  ["Gümüş Halka Küpe", "PROVA-KUP-02"],
  ["Gümüş Küpe", "PROVA-KUP-01"],
  ["Gümüş Yüzük", "PROVA-YUZ-01"],
]);
assert.equal(new Set(rehearsalSkus.values()).size, rehearsalSkus.size);

function skuFor(title) {
  if (title === "Unknown") return "Yok";
  const sku = rehearsalSkus.get(title);
  assert.ok(sku, "Missing synthetic SKU");
  return sku;
}

function buildEvents() {
  assert.equal(fixture.currency, "TRY");
  assert.deepEqual(fixture.days.map(day => day.date), ["2026-11-27", "2026-11-28"]);
  const productEvents = [];
  const channelEvents = [];

  for (const day of fixture.days) {
    assert.equal(day.rows.length, 20);
    const timestamp = day.date + "T12:00:00.000Z";
    const dayKey = day.date.replaceAll("-", "");
    const totals = { quantity_ordered: 0, sales_minor: 0, quantity_contributed_to: 0, contribution_to_minor: 0 };

    for (const row of day.rows) {
      const {
        id, product_title, interactivity, interacted_channel, quantity_ordered,
        quantity_contributed_to, sales_minor, contribution_to_minor, ...dimensions
      } = row;
      const contributionFrom = dimensions.contribution_role === "Contribution From";
      assert.ok(contributionFrom || dimensions.contribution_role === "Contribution To");
      assert.ok(contributionFrom ? quantity_ordered > 0 && quantity_contributed_to === 0 :
        quantity_ordered === 0 && quantity_contributed_to > 0);
      for (const field of Object.keys(totals)) {
        assert.ok(Number.isSafeInteger(row[field]) && row[field] >= 0);
        totals[field] += row[field];
      }

      const common = {
        platform: dimensions.platform,
        campaign: dimensions.campaign,
        channel: dimensions.channel,
        contribution_role: dimensions.contribution_role,
        sales_role: dimensions.sales_role,
        advertised_sku: skuFor(dimensions.advertised_product),
        advertised_product: dimensions.advertised_product,
        sold_sku: skuFor(dimensions.sold_product),
        sold_product: dimensions.sold_product,
        ordered_quantity: quantity_ordered,
        contributed_quantity: quantity_contributed_to,
        sales_delta: sales_minor,
        contribution_to_sales_amount: contribution_to_minor,
      };
      assert.notEqual(common.sold_sku, "Yok");
      if (common.sales_role === "Direct") assert.equal(common.advertised_sku, common.sold_sku);
      if (common.sales_role === "Cross Sell") assert.notEqual(common.advertised_sku, common.sold_sku);
      if (common.sales_role === "Indirect") assert.equal(common.advertised_sku, "Yok");
      productEvents.push({
        event_handle: productEvent, timestamp, idempotency_key: "eo06e-sku-p-" + dayKey + "-" + id,
        attributes: {...common, product_name: product_title},
      });
      channelEvents.push({
        event_handle: channelEvent, timestamp, idempotency_key: "eo06e-sku-c-" + dayKey + "-" + id,
        attributes: {...common, interactivity, interacted_channel},
      });
    }
    assert.deepEqual(totals, day.totals);
  }

  assert.equal(productEvents.length, 40);
  assert.equal(channelEvents.length, 40);
  const events = [...productEvents, ...channelEvents];
  assert.equal(new Set(events.map(event => event.idempotency_key)).size, events.length);
  for (const event of events) {
    assert.ok(event.idempotency_key.length <= 64);
    assert.equal(Object.keys(event.attributes).length, event.event_handle === productEvent ? 14 : 15);
    for (const value of Object.values(event.attributes)) {
      assert.ok(typeof value === "string" ? Buffer.byteLength(value, "utf8") <= 128 : Number.isSafeInteger(value));
    }
  }
  return events;
}

class RehearsalError extends Error {}

async function post(path, payload, token) {
  const headers = { "Content-Type": "application/json", "User-Agent": "AdsTable-Analytics-Rehearsal/1.0" };
  if (token) headers.Authorization = `Bearer ${token}`;
  return fetch(`https://api.shopify.com/${path}`, {
    method: "POST",
    headers,
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
    body: JSON.stringify(payload),
  });
}

async function sendEvents(events, env) {
  if (env.VERCEL !== "1" || env.VERCEL_ENV !== "production") throw new RehearsalError("Vercel production build required");
  if (env.SHOPIFY_API_KEY !== appClientId || !env.SHOPIFY_API_SECRET) throw new RehearsalError("AdsTable credentials unavailable");
  if (env.ADSTABLE_ANALYTICS_TEST_SHOP_GID !== shopId) throw new RehearsalError("Test shop identity mismatch");
  const expires = Date.parse(env.ADSTABLE_ANALYTICS_PROBE_EXPIRES_AT ?? "");
  const remaining = expires - Date.now();
  if (!Number.isFinite(expires) || remaining <= 0 || remaining > 3_600_000) {
    throw new RehearsalError("One-hour rehearsal window required");
  }

  const auth = await post("auth/access_token", {
    client_id: appClientId,
    client_secret: env.SHOPIFY_API_SECRET,
    grant_type: "client_credentials",
  });
  if (!auth.ok) throw new RehearsalError("Shopify token request returned HTTP " + auth.status);
  const credential = await auth.json();
  if (credential.token_type !== "Bearer" || !credential.access_token) {
    throw new RehearsalError("Shopify did not return an App Events bearer token");
  }

  for (const event of events) {
    if (Date.now() >= expires) throw new RehearsalError("Rehearsal window ended");
    const response = await post("app/2026-10/events", { shop_id: shopId, ...event }, credential.access_token);
    if (response.status !== 202 || response.headers.get("Idempotent-Replay") === "true") {
      throw new RehearsalError("Shopify " + event.idempotency_key + " returned HTTP " + response.status + " or an existing receipt");
    }
    if ((await response.json()).success !== true) {
      throw new RehearsalError("Shopify " + event.idempotency_key + " receipt could not be verified");
    }
    console.log(JSON.stringify({ id: event.idempotency_key, event: event.event_handle, status: 202, success: true }));
  }
}

try {
  const events = buildEvents();
  if (process.argv.includes("--validate-only")) {
    console.log(JSON.stringify({ product_events: 40, channel_events: 40, verified: true }));
  } else {
    await sendEvents(events, process.env);
  }
} catch (error) {
  const detail = error instanceof RehearsalError ? error.message : "Provider or local validation result could not be confirmed";
  console.error("Shopify Analytics SKU rehearsal stopped. " + detail);
  process.exitCode = 1;
}
