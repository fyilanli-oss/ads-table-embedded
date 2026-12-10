import { pathToFileURL } from "node:url";

const shopId = "gid://shopify/Shop/75618484313";
const appClientId = "58c91f39f69ca282a94ba06e9648be9e";
const timestamp = "2026-12-09T12:00:00.000Z";
const runId = "eo07a-native-channel-development-20261210";
const campaign = "EO-07-A Channel Dataset Proof 466";
const catalog = {
  product: "Gümüş Küpe",
  channel: "Catalog Proof",
  click_count: 10,
  spend_amount: 4000,
  quantity_ordered_count: 2,
  sales_amount: 10000,
  sales_after_spend_amount: 6000,
};
const nonCatalog = {
  product: "Unknown",
  channel: "Non-Catalog Proof",
  click_count: 20,
  spend_amount: 2000,
  sales_amount: 8000,
  sales_after_spend_amount: 6000,
};

export function buildProofEvents() {
  const rows = [
    ["product", "catalog", catalog],
    ["channel", "catalog", catalog],
    ["channel", "non-catalog", nonCatalog],
  ];
  return rows.map(([grain, scenario, attributes]) => ({
    shop_id: shopId,
    event_handle: "adstable-1." + grain + "_conversions_usd",
    timestamp,
    idempotency_key: [runId, grain, scenario].join("-"),
    attributes: { platform: "Meta", campaign, ...attributes },
  }));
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

async function runProof(env, deadline) {
  if (env.VERCEL !== "1" || env.VERCEL_ENV !== "production" ||
      env.SHOPIFY_API_KEY !== appClientId || !env.SHOPIFY_API_SECRET) {
    throw new Error("AdsTable build credentials unavailable");
  }
  const endsAt = Date.parse(deadline);
  const remaining = endsAt - Date.now();
  if (!Number.isFinite(endsAt) || remaining <= 0 || remaining > 3_600_000) {
    throw new Error("Development proof window is closed");
  }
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

  for (const event of buildProofEvents()) {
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
  console.log("ADSTABLE_NATIVE_CHANNEL_PROOF_THREE_RECEIPTS");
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
