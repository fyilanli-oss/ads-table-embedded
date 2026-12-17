import {createShopifyInstallationOwnerRepository} from "../database/shopify-installation-owner-repository.server.js";
import {resolveReadOnlyShopifyRouteAuthority} from "../shopify/shopify-route-authority.server.js";
import {resolveComparisonCalendar} from "./compare-calendar.server.js";

import {projectChannelIntent, projectGoogleIntent} from "./channel-intent.server.js";
import {projectShopifyIntentDraft} from "./shopify-intent-draft.server.js";
import {projectMetaChannelIntent, readMetaProductIntent} from "./meta-product-intent.server.js";
import {summarizeConversions} from "./conversion-metrics.server.js";
import {projectGoogleConversionFacts} from "./google-product-conversions.server.js";
import {projectOtherConversionFacts} from "./meta-klaviyo-conversions.server.js";

const scopedRead = provider =>
  `analytics.read_conversions_facts($1::uuid, $2::bigint, $3::bigint, $4::date, $5::date, '${provider}')`;
const READ_SQL = `select ${scopedRead("google_ads")} as google_ads`;
const ALL_SQL = `select ${scopedRead("google_ads")} as google_ads, ${scopedRead("meta")} as meta, ${scopedRead("klaviyo")} as klaviyo, pg_catalog.to_regprocedure('analytics.read_meta_product_intent_facts(uuid,bigint,bigint,date,date)') is not null as meta_product_intent_ready`;

function combinedFacts(data) {
  const product = [], channel = [], providers = {}, channelIntent = {};
  const googleIntent = projectGoogleIntent(data.google_ads ?? null);
  if (Object.hasOwn(data, "google_ads")) channelIntent.google_ads = googleIntent.channel;
  for (const [provider, facts] of Object.entries(data)) {
    if (provider === "klaviyo") channelIntent.klaviyo = projectChannelIntent(provider, facts);
    if (facts === null) {
      providers[provider] = "unavailable";
      continue;
    }
    if (!Array.isArray(facts)) throw new Error("CONVERSIONS_RESULT_INVALID");
    providers[provider] = "available";
    const conversionFacts = facts.filter(row => !["channel_intent", "channel_intent_range_too_wide", "klaviyo_product_intent_clicks", "klaviyo_channel_intent_product"].includes(row.table_name));
    const view = provider === "google_ads" ? projectGoogleConversionFacts(conversionFacts) : projectOtherConversionFacts(provider, conversionFacts);
    product.push(...view.product);
    channel.push(...view.channel);
  }
  const dataReadiness = Object.hasOwn(data, "klaviyo")
    ? {klaviyo: {status: "pending_live_data", label: "Gerçek veri kabulü bekliyor"}}
    : {};
  const shopifyIntentDraft = Object.hasOwn(data, "klaviyo") ? projectShopifyIntentDraft({
    googleIntent: projectGoogleIntent(data.google_ads ?? null, {resolvePmaxIntentGroup: true}), klaviyoChannelIntent: channelIntent.klaviyo, klaviyoProducts: product.filter(row => row.platform === "klaviyo"),
    klaviyoFacts: data.klaviyo ?? [],
  }) : undefined;
  return {providers, dataReadiness, channelIntent, googleProductIntent: googleIntent.product, shopifyIntentDraft,
    ...summarizeConversions(product, channel)};
}

function json(body, status = 200, headers = {}) {
  return Response.json(body, {status, headers: {...headers, "cache-control": "no-store"}});
}

export async function handleGoogleConversionsRequest(request, {authenticateAdmin, database, includeAllProviders = false}) {
  if (request.method !== "GET") return json({code: "CONVERSIONS_METHOD_NOT_ALLOWED"}, 405, {allow: "GET"});
  const url = new URL(request.url);
  const origin = request.headers.get("origin");
  if (origin !== null && origin !== url.origin) return json({code: "CONVERSIONS_ORIGIN_INVALID"}, 403);
  if (!/^Bearer \S+$/i.test(request.headers.get("authorization") ?? "")) {
    return json({code: "CONVERSIONS_SESSION_REQUIRED"}, 401);
  }

  const params = url.searchParams;
  if ([...params.keys()].some(key => key !== "startDate" && key !== "endDate")
      || params.getAll("startDate").length !== 1 || params.getAll("endDate").length !== 1) {
    return json({code: "CONVERSIONS_REQUEST_INVALID"}, 400);
  }
  let range;
  try {
    range = resolveComparisonCalendar({
      view: "table", startDate: params.get("startDate"), endDate: params.get("endDate"),
    }).primary;
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return json({code: "CONVERSIONS_RANGE_INVALID"}, 400);
  }

  try {
    const {identity, installationAuthority} = await resolveReadOnlyShopifyRouteAuthority({
      request, authenticateAdmin, database,
    });
    const owner = await createShopifyInstallationOwnerRepository(database).load({
      workspaceId: installationAuthority.workspaceId, installGeneration: installationAuthority.installGeneration,
      shopId: identity.shop.shopId, shopDomain: identity.shop.myshopifyDomain,
    });
    if (!owner) return json({code: "CONVERSIONS_SCOPE_UNAVAILABLE"}, 403);

    const scope = [owner.workspaceId, owner.installationId, owner.installGeneration, range.startDate, range.endDate];
    const result = await database.query(includeAllProviders ? ALL_SQL : READ_SQL, scope);
    if (!includeAllProviders && result?.rows?.length === 1 && result.rows[0].google_ads === null) return json({code: "CONVERSIONS_GOOGLE_ACCOUNT_UNAVAILABLE"}, 409);
    if (result?.rows?.length !== 1) {
      throw new Error("CONVERSIONS_RESULT_INVALID");
    }
    const {meta_product_intent_ready: metaProductIntentReady, ...facts} = result.rows[0];
    const view = combinedFacts(facts);
    if (includeAllProviders) {
      const metaProductIntent = facts.meta === null
        ? {status: "unavailable", rows: []}
        : metaProductIntentReady === true
          ? await readMetaProductIntent(database, scope, facts.meta)
          : {status: "pending_migration", rows: []};
      view.channelIntent.meta = projectMetaChannelIntent(view.channel, metaProductIntent, facts.meta);
      return json({version: "conversions-v1", ...range, ...view, metaProductIntent});
    }
    const {product, channel, totals, metricColumns, charts} = view;
    return json({version: "google-conversions-v1", ...range, product, channel, totals, metricColumns, charts});
  } catch (error) {
    if (error instanceof Response) {
      const headers = new Headers(error.headers);
      headers.set("cache-control", "no-store");
      return new Response(error.body, {status: error.status, statusText: error.statusText, headers});
    }
    if (["INSTALLATION_RESOLVE_ACTIVE_RESULT_INVALID", "ACTIVE_INSTALLATION_REQUIRED", "SHOP_ID_TOKEN_ADMIN_IDENTITY_MISMATCH"].includes(error?.message)
        || (error?.code === "42501" && error.message === "GOOGLE_CONVERSIONS_SCOPE_UNAVAILABLE")) {
      return json({code: "CONVERSIONS_SCOPE_UNAVAILABLE"}, 403);
    }
    if (error?.code === "54000" && error.message === "GOOGLE_CONVERSIONS_TOO_MANY_FACTS") {
      return json({code: "CONVERSIONS_NARROW_DATE_RANGE"}, 422);
    }
    return json({code: "CONVERSIONS_UNAVAILABLE"}, 503);
  }
}
