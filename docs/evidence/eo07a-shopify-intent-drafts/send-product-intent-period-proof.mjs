import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";

const shopId = "gid://shopify/Shop/75618484313";
const appClientId = "58c91f39f69ca282a94ba06e9648be9e";
const expectedDates = ["2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"];
const countKeys = ["product_view_count", "add_to_cart_count", "checkout_count", "purchase_count"];

export function buildProofEvents() {
  const fixture = JSON.parse(readFileSync(new URL("./product-intent-period-fixture.json", import.meta.url), "utf8"));
  assert.deepEqual(fixture.dates, expectedDates);
  assert.deepEqual(fixture.dailyMetricOrder, ["product_views", "add_to_cart", "checkout", "purchases"]);
  assert.equal(fixture.products.length, 19);
  const groups = new Set();
  const totals = expectedDates.map(() => [0, 0, 0, 0]);

  const events = fixture.products.flatMap(({platform, campaign, channel, product, days}) => {
    const attributes = {platform, campaign, channel, product};
    assert(["Meta", "Google Ads", "Klaviyo"].includes(platform));
    for (const label of Object.values(attributes)) {
      assert(typeof label === "string" && label.trim() && Buffer.byteLength(label, "utf8") <= 128);
      assert(!/^(?:Unknown|Lotus|Kare Zirkon)$/.test(label));
    }
    const group = JSON.stringify([platform, campaign, channel, product]);
    assert(!groups.has(group));
    groups.add(group);
    assert.equal(days.length, expectedDates.length);
    return days.map((counts, dayIndex) => {
      const date = expectedDates[dayIndex];
      assert.equal(counts.length, countKeys.length);
      const metrics = Object.fromEntries(countKeys.map((name, i) => {
        assert(Number.isSafeInteger(counts[i]) && counts[i] >= 0);
        totals[dayIndex][i] += counts[i];
        return [name, counts[i]];
      }));
      const hash = createHash("sha256").update(date + "\n" + group).digest("hex").slice(0, 32);
      return {
        shop_id: shopId,
        event_handle: "adstable-1.product_conversions_usd",
        timestamp: date + "T12:00:00.000Z",
        idempotency_key: "eo07a-intent-dec10-13-" + hash,
        attributes: {...attributes, ...metrics},
      };
    });
  });
  assert.equal(events.length, 76);
  assert.equal(new Set(events.map(event => event.idempotency_key)).size, 76);
  assert.deepEqual(totals, [[402, 56, 27, 11], [407, 60, 29, 13], [399, 53, 26, 8], [402, 57, 29, 13]]);
  return events;
}

async function post(path, body, token) {
  const headers = {"Content-Type": "application/json", "User-Agent": "AdsTable-Development-Product-Intent/1.0"};
  if (token) headers.Authorization = "Bearer " + token;
  return fetch("https://api.shopify.com/" + path, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
  });
}

export async function sendProof(env, deadline) {
  if (env.VERCEL !== "1" || env.VERCEL_ENV !== "production" ||
      env.SHOPIFY_API_KEY !== appClientId || !env.SHOPIFY_API_SECRET) {
    throw new Error("AdsTable build credentials unavailable");
  }
  const endsAt = Date.parse(deadline);
  const now = Date.now();
  if (!Number.isFinite(endsAt) || endsAt <= now || endsAt - now > 3_600_000) {
    throw new Error("Development proof window is closed");
  }
  const events = buildProofEvents();
  if (events.some(event => Date.parse(event.timestamp) > now)) {
    throw new Error("Development proof contains a future timestamp");
  }
  let auth;
  try {
    auth = await post("auth/access_token", {
      client_id: appClientId, client_secret: env.SHOPIFY_API_SECRET, grant_type: "client_credentials",
    });
  } catch {
    throw new Error("Shopify token request outcome unconfirmed");
  }
  if (!auth.ok) throw new Error("Shopify token request HTTP " + auth.status);
  const credentials = await auth.json().catch(() => null);
  if (credentials?.token_type !== "Bearer" || typeof credentials.access_token !== "string" ||
      !credentials.access_token) throw new Error("Missing Shopify App Events bearer token");

  for (const event of events) {
    if (Date.now() >= endsAt) throw new Error("Development proof window ended");
    let response;
    try {
      response = await post("app/2026-10/events", event, credentials.access_token);
    } catch {
      throw new Error("Shopify submission outcome unconfirmed for " + event.idempotency_key);
    }
    const receipt = response.status === 202 ? await response.json().catch(() => null) : null;
    if (receipt?.success !== true || response.headers.get("Idempotent-Replay") === "true") {
      throw new Error("No new Shopify receipt for " + event.idempotency_key + " (HTTP " + response.status + ")");
    }
    console.log(JSON.stringify({id: event.idempotency_key, date: event.timestamp.slice(0, 10), status: 202, success: true}));
  }
  console.log("Development Product Intent proof complete: 76 new Shopify receipts.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === "--validate-only") {
    const events = buildProofEvents();
    console.log(JSON.stringify({records: events.length, target: shopId, dates: expectedDates}));
  } else if (process.argv[2] === "--send-development-proof") {
    try {
      await sendProof(process.env, process.argv[3]);
    } catch (error) {
      console.error("Shopify Development proof stopped. " + error.message);
    }
    // A provider receipt must never result in a deployable artifact.
    process.exitCode = 78;
  } else {
    process.exitCode = 1;
  }
}
