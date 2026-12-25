import {resolveShopifyProductNumber, verifyShopifyProductCandidate} from "../shopify/product-identity-verification.server.js";
import {validStoredDatasetCatalogEvidence} from "./dataset-catalog-evidence.server.js";
import {isStoredDatasetSource} from "./dataset-source-reader.server.js";
import {canonicalSourceJson, sourceStoreOwner} from "./source-evidence-store.server.js";

const fail = code => {throw Error("META_INTENT_PRODUCT_" + code);};
const id = value => typeof value === "string" && /^[1-9][0-9]{0,19}$/.test(value) && BigInt(value) <= 18446744073709551615n;
const reference = value => typeof value === "string" && value.trim().length > 0 && value.length <= 256
  && !/[\u0000-\u001f]/u.test(value);
function reviewedShopifyId(nativeId) {
  if (typeof nativeId !== "string" || nativeId.length > 512 || /[\u0000-\u001f]/u.test(nativeId)) return null;
  const match = /^(\d+)(?:, \S.*)?$/u.exec(nativeId);
  return id(match?.[1]) ? match[1] : null;
}
const rowKey = row => JSON.stringify([row.business_date, row.root_entity_id, row.channel_id, row.native_product_id]);
const channelKey = (day, campaign, channel, currency, timezone) => JSON.stringify([day, campaign, channel, currency, timezone]);

export function readMetaIntentShopifyProduct(row) {
  const identity = row.product_context?.shopify_intent_product;
  const sourceId = reviewedShopifyId(row.native_product_id);
  if (!identity || typeof identity !== "object" || Object.keys(identity).sort().join() !==
    "product_id,sku,source_reference,source_type,variant_id"
    || !reference(identity.source_reference) || !id(identity.product_id)
    || !(identity.sku === null || reference(identity.sku))
    || identity.source_type === "product" && (identity.variant_id !== null || identity.product_id !== sourceId)
    || identity.source_type === "variant" && (!id(identity.variant_id) || identity.variant_id !== sourceId)
    || !["product", "variant"].includes(identity.source_type)) return null;
  return identity;
}

// Only the private work loader supplies reviewed source identities and a shop-scoped Admin
// client. There is no default rule, no request input and no fallback from an unverified number.
export async function bindMetaIntentShopifyProducts(source, rows, input, stop, signal) {
  if (!isStoredDatasetSource(source) || source.owner.provider !== "meta") fail("SOURCE_INVALID");
  if (canonicalSourceJson(sourceStoreOwner(input?.owner)) !== canonicalSourceJson(source.owner)
    || !Array.isArray(input.reviews) || !Number.isSafeInteger(input.maxLookups) || input.maxLookups < 1
    || input.reviews.length > input.maxLookups || typeof input.admin?.graphql !== "function") fail("SCOPE_INVALID");

  const owner = source.owner, reviews = structuredClone(input.reviews);
  const admin = {graphql: input.admin.graphql.bind(input.admin)};
  const {catalogAds, products} = indexMetaProducts(rows);
  return bindReviewedProducts(source, reviews, admin, owner, catalogAds, products, stop, signal);
}

function indexMetaProducts(rows) {
  const catalogAds = new Map(), products = new Map();
  for (const {table, row} of rows) {
    if (table === "pd_facts" && row.entity_type === "ad") {
      const key = channelKey(row.business_date, row.root_entity_id, row.entity_id, row.source_currency, row.source_timezone);
      const proof = row.provenance.catalog_evidence;
      const proven = row.source_completeness === "complete" && proof?.usesProductCatalog === true
        && validStoredDatasetCatalogEvidence("meta", proof, row.business_date);
      catalogAds.set(key, proven && (catalogAds.get(key) ?? true));
    }
    if (table === "cpd_product_performance_facts") {
      const key = rowKey(row);
      products.set(key, products.has(key) ? null : row);
    }
  }

  return {catalogAds, products};
}

// Daily Meta support requires Facebook & Instagram by Meta. The contract is not
// evidence of a sold product or proof of the catalog's external data source.
export async function bindDailyMetaProducts(source, rows, withProducts, stop, signal) {
  if (!isStoredDatasetSource(source) || source.owner.provider !== "meta") fail("SOURCE_INVALID");
  const {catalogAds, products} = indexMetaProducts(rows);
  const groups = new Map();
  for (const row of products.values()) {
    if (!row || row.source_completeness !== "complete" || row.business_date !== source.scope.window.from
      || !id(row.channel_id) || !id(row.root_entity_id)
      || !catalogAds.get(channelKey(row.business_date,row.root_entity_id,row.channel_id,row.source_currency,row.source_timezone))) continue;
    const nativeId = reviewedShopifyId(row.native_product_id);
    if (!nativeId) continue;
    if (!groups.has(nativeId)) groups.set(nativeId, []);
    groups.get(nativeId).push(row);
  }
  if (!groups.size) return;
  await withProducts(async ({admin,shop,installation}) => {
    const owner = source.owner;
    if (owner.workspaceId !== installation.workspaceId || owner.generation !== String(installation.installGeneration)
      || owner.installationId !== String(installation.installationId)
      || owner.shopId !== shop.shopId || owner.shopDomain !== shop.myshopifyDomain) fail("SCOPE_INVALID");
    for (const [nativeId, targets] of groups) {
      stop();
      const match = await resolveShopifyProductNumber({admin,shop,installation,nativeId,signal});
      stop();
      if (!match) continue;
      for (const row of targets) row.product_context.shopify_intent_product = {
        product_id:match.productId, variant_id:match.variantId, sku:null,
        source_type:match.variantId ? "variant" : "product",
        source_reference:"meta_product_delivery:shopify_admin:" + nativeId,
      };
    }
  });
}

async function bindReviewedProducts(source, reviews, admin, owner, catalogAds, products, stop, signal) {
  const plan = new Map();
  for (const review of reviews) {
    if (!review || Object.keys(review).sort().join() !== "adId,businessDate,campaignId,nativeId,sourceReference,type"
      || review.businessDate !== source.scope.window.from || !id(review.adId) || !id(review.campaignId)
      || !reviewedShopifyId(review.nativeId) || !reference(review.sourceReference)
      || !["product", "variant"].includes(review.type)) fail("REVIEW_INVALID");
    const key = JSON.stringify([review.businessDate, review.campaignId, review.adId, review.nativeId]);
    const row = products.get(key);
    if (plan.has(key) || !row || row.source_completeness !== "complete"
      || catalogAds.get(channelKey(row.business_date, row.root_entity_id, row.channel_id, row.source_currency, row.source_timezone)) !== true) fail("ROW_UNVERIFIED");
    plan.set(key, {review, row});
  }

  const installation = {authority: "shopify_installation_verified", status: "active",
    workspaceId: owner.workspaceId, installGeneration: Number(owner.generation)};
  const shop = {authority: "shopify_admin_verified", shopId: owner.shopId, myshopifyDomain: owner.shopDomain};
  const verified = new Map(), bindings = [];
  for (const {review, row} of plan.values()) {
    stop();
    const sourceId = reviewedShopifyId(review.nativeId);
    const lookup = JSON.stringify([review.type, sourceId]);
    if (!verified.has(lookup)) verified.set(lookup, await verifyShopifyProductCandidate({
      admin, shop, installation, signal, [review.type === "variant" ? "variantId" : "productId"]: sourceId,
    }));
    stop();
    const match = verified.get(lookup);
    if (match.state !== "candidate_verified_in_shop") continue;
    const productId = match.candidate.product_id.split("/").at(-1);
    bindings.push({row, identity: {product_id: productId,
      variant_id: review.type === "variant" ? sourceId : null,
      sku: reference(match.product_sku) ? match.product_sku : null,
      source_type: review.type, source_reference: review.sourceReference}});
  }
  for (const {row, identity} of bindings) row.product_context.shopify_intent_product = identity;
}

