import {bindGoogleDevelopmentIdentity} from "./google-development-identity.server.js";
import {openDevelopmentConversionsDatabase} from "../database/development-conversions-postgres.server.js";
import {createConfiguredSourceEvidenceCipher} from "../database/source-evidence-config.server.js";
import {createGoogleConversionsReportDelivery, createKlaviyoConversionsReportDelivery} from "../reporting/shopify-conversions-delivery.server.js";
import {KLAVIYO_CATALOG_QUERY} from "../shopify/klaviyo-click-product-verification.server.js";
import {createGoogleDailyRefreshExecution} from "./google-daily-refresh.server.js";
import {readGoogleRawCapturePlan} from "./google-raw-server.server.js";
import {createKlaviyoDailyRefreshExecution} from "./klaviyo-daily-refresh.server.js";
import {readKlaviyoRawCapturePlan} from "./klaviyo-raw-server.server.js";

const domain = "adstable-development.myshopify.com";
const appId = "gid://shopify/App/432251994113";
const shopQuery = `query DevelopmentConversionsShop {
  shop { id myshopifyDomain ianaTimezone }
  currentAppInstallation { app { id } accessScopes { handle } }
}`;
const operationPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const stopped = reason => ({status: "stopped", reason, delivery: "waiting_for_dataset"});
const providers = Object.freeze({
  google_ads: {readPlan: readGoogleRawCapturePlan, create: createGoogleDailyRefreshExecution, delivery: createGoogleConversionsReportDelivery},
  klaviyo: {readPlan: readKlaviyoRawCapturePlan, create: createKlaviyoDailyRefreshExecution, delivery: createKlaviyoConversionsReportDelivery},
});
const knownReasons = new Set(["authority_required", "entitlement_required", "provider_throttled", "provider_permission_denied",
  "configuration_missing", "execution_unconfirmed", "klaviyo_day_contains_preconnection_hours", "klaviyo_source_incomplete",
  "dataset_queue_expired", "dataset_queue_aborted", "dataset_queue_duplicate", "close_unconfirmed"]);

export async function runDevelopmentConversions({
  environment, provider, operationId, signal, now = Date.now, fetchFn = globalThis.fetch,
  openDatabase = openDevelopmentConversionsDatabase, executions = providers, captureOptions = {}, googleIdentity,
}) {
  if (environment?.ADSTABLE_DEVELOPMENT_CONVERSIONS_ENABLED !== "true" || !Object.hasOwn(providers, provider)
    || typeof operationId !== "string" || !operationPattern.test(operationId) || signal?.aborted
    || environment.SHOPIFY_APP_GID !== appId) return stopped("development_start_not_enabled");
  const spec = executions[provider];
  let plan;
  try {plan = spec.readPlan(environment, now());}
  catch {return stopped("development_plan_invalid");}
  if (!plan || plan.target.operationId !== operationId || plan.target.shopDomain !== domain
    || plan.target.window.from !== plan.target.window.to || (provider === "google_ads" && plan.version !== 2)) {
    return stopped("development_plan_invalid");
  }
  const shop = plan.target;
  const adminToken = environment.ADSTABLE_DEVELOPMENT_SHOPIFY_ADMIN_ACCESS_TOKEN;
  const eventToken = environment.ADSTABLE_DEVELOPMENT_APP_EVENTS_ACCESS_TOKEN;
  const validToken = value => typeof value === "string" && value.length > 0 && !/\s|[\x00-\x1f]/u.test(value);
  if (!validToken(adminToken) || !validToken(eventToken)) return stopped("development_shopify_authority_required");

  function graphql(query, {variables, signal: child} = {}) {
    const signals = [signal, child, AbortSignal.timeout(10_000)].filter(Boolean);
    return fetchFn(`https://${domain}/admin/api/2026-10/graphql.json`, {
      method: "POST", redirect: "error", signal: AbortSignal.any(signals),
      headers: {"Content-Type": "application/json", "X-Shopify-Access-Token": adminToken},
      body: JSON.stringify({query, variables}),
    });
  }

  let database, execution, result;
  try {
    database = await openDatabase({environment});
  } catch {
    return stopped("development_delivery_database_unavailable");
  }
  try {
    let identity;
    try {
      const response = await graphql(shopQuery);
      if (!response.ok) throw Error("development_shopify_authority_unconfirmed");
      identity = await response.json();
    } catch {throw Error("development_shopify_authority_unconfirmed");}
    const {shop: verified, currentAppInstallation: installation} = identity?.data ?? {};
    const scopes = Array.isArray(installation?.accessScopes) ? installation.accessScopes.map(scope => scope?.handle) : [];
    if (identity?.errors?.length || verified?.id !== shop.shopId || verified.myshopifyDomain !== domain
      || installation?.app?.id !== appId || typeof verified.ianaTimezone !== "string" || !scopes?.includes("read_products")) {
      throw Error("development_shopify_authority_unconfirmed");
    }
    new Intl.DateTimeFormat("en", {timeZone: verified.ianaTimezone});
    let productIdentity;
    if (provider === "google_ads" && plan.merchant !== null) {
      try {productIdentity = bindGoogleDevelopmentIdentity(plan, googleIdentity);}
      catch {throw Error("development_google_identity_required");}
    }
    const delivery = spec.delivery({database, cipher: createConfiguredSourceEvidenceCipher(environment), now,
      fetchFn, resolveShopTimeZone: async () => verified.ianaTimezone});
    execution = spec.create({
      ...captureOptions, productIdentity, environment, operationId, now, fetchFn, signal,
      ...(provider === "klaviyo" ? {async loadClickIdentity({owner}) {
        if (owner.shopId !== verified.id || owner.shopDomain !== domain) return null;
        return {owner, grantedScopes: scopes, maxPages: 20,
          admin: {graphql: (query, options) => {
            if (query !== KLAVIYO_CATALOG_QUERY) throw Error("DEVELOPMENT_CATALOG_QUERY_INVALID");
            return graphql(query, options);
          }}};
      }} : {}),
      async deliver({owner, receipt}) {
        if (signal?.aborted || owner.shopId !== verified.id || owner.shopDomain !== domain) return false;
        return delivery({owner, receipt, accessToken: eventToken, deadlineAt: now() + 60_000,
          stop() {if (signal?.aborted) throw Error("DEVELOPMENT_DELIVERY_ABORTED");}});
      },
    });
    const output = await execution.run();
    result = {
      status: ["completed", "awaiting_dataset", "unconfirmed", "stopped"].includes(output.status) ? output.status : "unconfirmed",
      delivery: ["delivered", "unconfirmed", "waiting_for_dataset"].includes(output.delivery) ? output.delivery : "unconfirmed",
      ...(knownReasons.has(output.datasetReason ?? output.reason) ? {reason: output.datasetReason ?? output.reason} : {}),
    };
  } catch (error) {
    result = stopped(["development_shopify_authority_unconfirmed", "development_google_identity_required"].includes(error?.message)
      ? error.message : "development_execution_unconfirmed");
  } finally {
    const outcomes = await Promise.allSettled([execution?.close(), database.close()]);
    if (outcomes.some(item => item.status === "rejected") && result) {
      result = {...result, status: "unconfirmed", reason: "close_unconfirmed"};
    }
  }
  return result;
}
