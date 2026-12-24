import { sourceDecimal, addSourceDecimals } from "../database/dataset-source-values.server.js";
import { projectGoogleIntent } from "./channel-intent.server.js";
import { channelIdentity, reportRatio } from "./conversion-metrics.server.js";
import { projectShopifyIntentDraft } from "./shopify-intent-draft.server.js";

const key = (...parts) => JSON.stringify(parts);
const metrics = ["click", "addToCart", "checkout", "purchase", "unitsSold"];
const saleTable = "cpd_product_sales_facts";
const googleOffer = (row, productId, context) =>
  key(
    row.business_date,
    row.source_currency,
    row.source_timezone,
    row.campaign_type,
    row.root_entity_id,
    context.merchant_id,
    context.feed_label,
    context.language ?? context.content_language,
    productId,
  );
const labelKey = (day, type, campaign, channelType, channel) =>
  key(day, type, campaign, channelType, channel);

function remember(labels, id, label) {
  if (!label?.trim()) return;
  labels.set(id, labels.has(id) && labels.get(id) !== label ? null : label);
}

function collectLabels(facts) {
  const labels = new Map();
  for (const f of facts) {
    if (f.table_name !== "channel_intent" || f.source_completeness !== "complete") continue;
    const id = labelKey(f.business_date, f.campaign_type, f.root_entity_id, f.channel_type, f.channel_id);
    remember(labels, "campaign" + id, f.root_entity_name);
    remember(labels, "channel" + id, f.channel_name);
  }
  return labels;
}

function applyLabels(row, labels) {
  const id = labelKey(row.businessDate, row.campaignType, row.campaignId, row.channelType, row.channelId);
  return {
    ...row,
    campaign: labels.get("campaign" + id) ?? (row.campaign === row.campaignId ? null : row.campaign),
    channel: labels.get("channel" + id) ?? (row.channel === row.channelId ? null : row.channel),
  };
}

function accumulate(map, id, amount) {
  const units = sourceDecimal(amount);
  map.set(id, units === null || map.get(id) === null ? null : addSourceDecimals(map.get(id) ?? null, units));
}

function googleRows(rows, facts) {
  const labels = collectLabels(facts),
    products = new Map(),
    quantities = new Map();
  for (const f of facts) {
    if (!["SHOPPING", "PERFORMANCE_MAX"].includes(f.campaign_type)) continue;
    const channel = f.channel_resolution === "verified" ? f.channel_id : null;
    const offer = googleOffer(f, f.native_product_id ?? f.advertised_id, f.product_context ?? {});
    if (f.table_name === "cpd_product_performance_facts") {
      products.set(key(offer, channel), f);
    } else if (
      f.table_name === saleTable &&
      f.advertised_id &&
      f.advertised_id === f.native_sold_product_id
    ) {
      accumulate(quantities, key(offer, channel), f.source_completeness === "complete" ? f.lead_units : null);
    }
  }

  const parents = new Map(),
    matched = new Set(),
    byOffer = new Map();
  for (const row of rows) {
    const offer = googleOffer(
      {
        business_date: row.businessDate,
        source_currency: row.currency,
        source_timezone: row.sourceTimezone,
        campaign_type: row.campaignType,
        root_entity_id: row.campaignId,
      },
      row.productId,
      { merchant_id: row.merchantId, feed_label: row.feedLabel, language: row.language },
    );
    const id = key(offer, row.channelId);
    const fact = products.get(id) ?? products.get(key(offer, null));
    const parent = fact?.verified_shopify_product_id;
    const verified = /^gid:\/\/shopify\/Product\/[1-9][0-9]*$/.test(parent);
    const productId = verified ? parent : row.productId;
    const group = key(channelIdentity(row), productId, verified ? null : offer);
    const product = verified ? (fact.verified_shopify_product_title ?? null) : null;
    if (quantities.has(id)) matched.add(id);
    byOffer.set(offer, { ...row, productId, product });
    const current = {
      ...applyLabels(row, labels),
      productId,
      product,
      unitsSold: quantities.get(id) ?? null,
    };
    const existing = parents.get(group);
    if (!existing) parents.set(group, current);
    else
      for (const metric of metrics) {
        existing[metric] =
          existing[metric] == null || current[metric] == null
            ? null
            : addSourceDecimals(existing[metric], current[metric]);
      }
  }
  // The sale carries its own channel evidence. Never assign its units to a
  // different Asset Group just because that group has the click.
  for (const [id, units] of quantities) {
    if (matched.has(id) || units == null) continue;
    const [offer, channelId] = JSON.parse(id);
    const source = byOffer.get(offer);
    if (source?.campaignType !== "PERFORMANCE_MAX") continue;
    const row = {
      ...source,
      channelId,
      channelType: channelId ? "asset_group" : null,
      channel: null,
      click: null,
      addToCart: null,
      checkout: null,
      purchase: null,
      unitsSold: units,
    };
    const group = key(
      channelIdentity(row),
      row.productId,
      row.productId.startsWith("gid://shopify/Product/") ? null : offer,
    );
    const existing = parents.get(group);
    if (existing) existing.unitsSold = addSourceDecimals(existing.unitsSold, units);
    else parents.set(group, applyLabels(row, labels));
  }
  return [...parents.values()];
}

const messageKey = (day, currency, zone, type, campaign, channel, product) =>
  key(day, currency, zone, type, campaign, channel, product);

function klaviyoRows(rows, facts) {
  const labels = collectLabels(facts),
    titles = new Map(),
    quantities = new Map();
  for (const f of facts) {
    if (f.table_name === "klaviyo_product_intent_clicks" && f.coverage === "complete") {
      for (const click of f.rows) remember(titles, key(f.business_date, click.productId), click.productTitle);
    }
    const counts = f.intent_counts;
    if (f.table_name !== saleTable || f.source_completeness !== "complete" || !f.native_sold_product_id)
      continue;
    const product = f.native_sold_product_id;
    const proof = f.product_context?.shopify_sale_product;
    if (proof?.product_id === product) remember(titles, key(f.business_date, product), proof.product_title);
    if (!counts?.action_in_range || counts.attribution_reason === "attribution_not_observed") continue;
    const open = f.channel_resolution === "unresolved" ? counts.open_sale : null;
    if (!open && f.channel_resolution !== "verified") continue;
    // Count every item line, including lines whose order was counted already.
    const id = messageKey(
      f.business_date,
      f.source_currency,
      f.source_timezone,
      open ? "campaign" : f.campaign_type,
      open?.campaignId ?? f.root_entity_id,
      open?.messageId ?? f.channel_id,
      product,
    );
    const label = labelKey(
      f.business_date,
      open ? "campaign" : f.campaign_type,
      open?.campaignId ?? f.root_entity_id,
      open ? "campaign_message" : f.channel_type,
      open?.messageId ?? f.channel_id,
    );
    remember(labels, "campaign" + label, counts.message_labels?.campaign ?? f.root_entity_name);
    remember(labels, "channel" + label, counts.message_labels?.channel ?? f.channel_name);
    accumulate(quantities, id, f.sales_quantity);
  }
  return rows.map((row) => {
    const id = messageKey(
      row.businessDate,
      row.currency,
      row.sourceTimezone,
      row.campaignType,
      row.campaignId,
      row.channelId,
      row.productId,
    );
    return {
      ...applyLabels(row, labels),
      product: titles.get(key(row.businessDate, row.productId)) ?? null,
      unitsSold: quantities.get(id) ?? null,
    };
  });
}

function funnelRow(row) {
  const { click, addToCart, checkout, purchase, unitsSold } = row;
  return {
    ...channelIdentity(row),
    productId: row.productId,
    product: row.product,
    platformLabel: row.platformLabel,
    campaign: row.campaign,
    channel: row.channel,
    click,
    addToCart,
    clickToCartRate: reportRatio(addToCart, click),
    checkout,
    cartToCheckoutRate: reportRatio(checkout, addToCart),
    purchase,
    checkoutToPurchaseRate: reportRatio(purchase, checkout),
    clickToPurchaseRate: reportRatio(purchase, click),
    unitsSold,
  };
}

export function projectProductFunnel({ google_ads, klaviyo }) {
  const googleIntent = projectGoogleIntent(google_ads ?? null, { resolvePmaxIntentGroup: true });
  // Start with activity-day facts only. Conversions uses send-day attribution.
  const { product } = projectShopifyIntentDraft({
    googleIntent,
    klaviyoProducts: [],
    klaviyoFacts: klaviyo ?? [],
  });
  return [
    ...googleRows(
      product.filter((row) => row.platform === "google_ads"),
      google_ads ?? [],
    ),
    ...klaviyoRows(
      product.filter((row) => row.platform === "klaviyo"),
      klaviyo ?? [],
    ),
  ].map(funnelRow);
}

const read = (provider) =>
  `analytics.read_product_funnel_facts($1::uuid,$2::bigint,$3::bigint,$4::date,$5::date,'${provider}') as ${provider}`;

export async function readProductFunnel(database, owner, range, providers = ["google_ads", "klaviyo"]) {
  const selected = ["google_ads", "klaviyo"].filter((provider) => providers.includes(provider));
  if (!selected.length || selected.length !== providers.length) throw Error("FUNNEL_PROVIDER_INVALID");
  const { rows } = await database.query("select " + selected.map(read).join(", "), [
    owner.workspaceId,
    owner.installationId,
    owner.installGeneration,
    range.startDate,
    range.endDate,
  ]);
  if (rows.length !== 1 || selected.some((p) => rows[0][p] !== null && !Array.isArray(rows[0][p]))) {
    throw Error("FUNNEL_RESULT_INVALID");
  }
  return { product: projectProductFunnel(rows[0]), unavailable: selected.filter((p) => rows[0][p] === null) };
}
