import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const shopId = "gid://shopify/Shop/75618484313";
const appClientId = "58c91f39f69ca282a94ba06e9648be9e";
const proofDate = "2026-12-07";
const campaign = "EO-07-A Klaviyo Send-Day Spend Proof";
const productHandle = "adstable-1.product_conversions_usd";
const channelHandle = "adstable-1.channel_conversions_usd";

export function buildProofEvents() {
  const events = JSON.parse(readFileSync(new URL("./events.json", import.meta.url), "utf8"));
  const spends = new Map([["Lotus", 2000], ["Kare Zirkon", 6000], ["Unknown", 2000]]);
  const handles = [productHandle, productHandle, productHandle, channelHandle, channelHandle, channelHandle];
  assert.equal(events.length, handles.length);
  events.forEach((event, index) => {
    const report = index < 3 ? "product" : "channel";
    assert.equal(event.shop_id, shopId);
    assert.equal(event.event_handle, handles[index]);
    assert.equal(event.timestamp, proofDate + "T12:00:00.000Z");
    assert.equal(event.idempotency_key, "eo07a-klaviyo-spend-" + proofDate + "-" + report + "-" + (index % 3 + 1));
    assert.equal(event.attributes.campaign, campaign);
    assert.equal(event.attributes.platform, "Klaviyo");
  });
  for (const handle of [productHandle, channelHandle]) {
    const entries = events.filter(event => event.event_handle === handle);
    assert.deepEqual(new Map(entries.map(({attributes}) => [attributes.product, attributes.spend_amount])), spends);
  }
  return events;
}

async function post(path, body, token) {
  const headers = { "Content-Type": "application/json", "User-Agent": "AdsTable-Development-Conversions/1.0" };
  if (token) headers.Authorization = "Bearer " + token;
  return fetch("https://api.shopify.com/" + path, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
  });
}

export async function runProof(env, deadline) {
  if (env.VERCEL !== "1" || env.VERCEL_ENV !== "production" ||
      env.SHOPIFY_API_KEY !== appClientId || !env.SHOPIFY_API_SECRET) {
    throw new Error("AdsTable build credentials unavailable");
  }
  const endsAt = Date.parse(deadline);
  const remaining = endsAt - Date.now();
  if (!Number.isFinite(endsAt) || remaining <= 0 || remaining > 3_600_000) {
    throw new Error("Development proof window is closed");
  }
  const events = buildProofEvents();
  let auth;
  try {
    auth = await post("auth/access_token", {
      client_id: appClientId,
      client_secret: env.SHOPIFY_API_SECRET,
      grant_type: "client_credentials",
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
    console.log(JSON.stringify({ id: event.idempotency_key, status: 202, success: true }));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === "--validate-only") {
    console.log(JSON.stringify(buildProofEvents(), null, 2));
  } else if (process.argv[2] === "--send-development-proof") {
    try {
      await runProof(process.env, process.argv[3]);
    } catch (error) {
      console.error("Shopify Development proof stopped. " + error.message);
    }
    // A provider receipt must never result in a deployable artifact.
    process.exitCode = 78;
  } else {
    process.exitCode = 1;
  }
}
