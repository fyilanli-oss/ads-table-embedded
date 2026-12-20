import {verifyKlaviyoProductCandidateRows} from "../providers/klaviyo-product-identity.server.js";
import {isStoredDatasetSource} from "./dataset-source-reader.server.js";
import {canonicalSourceJson, sourceStoreOwner} from "./source-evidence-store.server.js";
import {KLAVIYO_CLICK_EXTENSION, klaviyoClickDestination, validKlaviyoShopifyProductId} from "../providers/klaviyo-click-source.server.js";
import {KLAVIYO_CATALOG_QUERY, validKlaviyoCatalogCursor} from "../shopify/klaviyo-click-product-verification.server.js";

const fail = code => {throw Error("KLAVIYO_CLICK_PRODUCT_" + code);};

export async function bindKlaviyoClickShopifyProducts(source, datasetRows, input, stop, signal) {
  if (!isStoredDatasetSource(source) || source.owner.provider !== "klaviyo") fail("SOURCE_INVALID");
  if (canonicalSourceJson(sourceStoreOwner(input?.owner)) !== canonicalSourceJson(source.owner)
    || typeof input.admin?.graphql !== "function" || !Array.isArray(input.grantedScopes)
    || !Number.isSafeInteger(input.maxPages) || input.maxPages < 1) fail("SCOPE_INVALID");
  if (!input.grantedScopes.includes("read_products")) return;

  const batches = datasetRows.filter(({table, row}) => table === "pd_facts"
    && row.extension_schema_version === KLAVIYO_CLICK_EXTENSION && row.source_completeness === "complete"
    && row.metric_extensions.coverage === "complete");
  const records = batches.flatMap(({row}) => row.metric_extensions.rows);
  const desired = new Set(records.map(record => record.destinationDigest).filter(Boolean));
  if (!records.length) return;

  const matches = new Map(), titles = new Map(), previousCursors = new Set();
  const admin = input.admin.graphql.bind(input.admin);
  let after = null;
  let complete = desired.size === 0;
  for (let page = 0; !complete && page < input.maxPages; page++) {
    stop();
    const response = await admin(KLAVIYO_CATALOG_QUERY, {variables: {after}, tries: 1, signal});
    if (!response?.ok || typeof response.json !== "function") fail("READ_FAILED");
    const result = await response.json();
    stop();
    const {shop, products} = result?.data ?? {};
    if (result?.errors !== undefined && (!Array.isArray(result.errors) || result.errors.length)
      || shop?.id !== source.owner.shopId || shop?.myshopifyDomain !== source.owner.shopDomain
      || !Array.isArray(products?.nodes) || products.nodes.length > 100
      || typeof products.pageInfo?.hasNextPage !== "boolean") fail("RESPONSE_INVALID");

    for (const product of products.nodes) {
      if (!validKlaviyoShopifyProductId(product?.legacyResourceId)
        || product.id !== "gid://shopify/Product/" + product.legacyResourceId
        || !(product.onlineStoreUrl === null || typeof product.onlineStoreUrl === "string")) fail("RESPONSE_INVALID");
      const address = klaviyoClickDestination(product.onlineStoreUrl);
      if (!address || !desired.has(address.digest)) continue;
      const previous = matches.get(address.digest);
      const productId = product.legacyResourceId;
      const title = product.title;
      if (typeof title === "string" && title.trim() && Buffer.byteLength(title, "utf8") <= 128
        && !/[\u0000-\u001f]/u.test(title)) {
        titles.set(productId, titles.has(productId) && titles.get(productId) !== title ? null : title);
      }
      matches.set(address.digest, previous === undefined || previous === productId ? productId : null);
    }

    complete = !products.pageInfo.hasNextPage;
    if (!complete) {
      after = products.pageInfo.endCursor;
      if (after === null || !validKlaviyoCatalogCursor(after) || previousCursors.has(after)) fail("CURSOR_INVALID");
      previousCursors.add(after);
    }
  }
  // An incomplete catalog cannot prove an unmatched or ambiguous destination.
  if (!complete) return;
  for (const {row} of batches) {
    // The 16 KiB metric extension retains its existing schema and batch size.
    const labels = {};
    for (const record of row.metric_extensions.rows) {
      record.productId = matches.get(record.destinationDigest) ?? null;
      const title = titles.get(record.productId);
      if (title) labels[record.productId] = title;
    }
    if (Object.keys(labels).length) row.provenance.klaviyo_product_titles = labels;
  }
}

// The Shopify-integrated Ordered Product source supplies the native product ID.
// Verify that exact ID and its optional variant in the same store before writing
// a report identity observation. The canonical mapping registry is independent.
export async function bindKlaviyoSaleShopifyProducts(source, datasetRows, input, stop, signal) {
  if (!isStoredDatasetSource(source) || source.owner.provider !== "klaviyo") fail("SOURCE_INVALID");
  if (canonicalSourceJson(sourceStoreOwner(input?.owner)) !== canonicalSourceJson(source.owner)
    || typeof input.admin?.graphql !== "function" || !Array.isArray(input.grantedScopes)) fail("SCOPE_INVALID");
  if (!input.grantedScopes.includes("read_products")) return;
  const sales = datasetRows.filter(({table, row}) => table === "cpd_product_sales_facts"
    && row.source_completeness === "complete" && row.native_sold_product_id !== null);
  if (!sales.length) return;
  const dataset = source.datasets.find(item => item.dataset === "product_performance");
  const metric = dataset.pages.filter(page => page.family === "klaviyo_metrics").flatMap(page => page.payload.records)
    .find(item => item.attributes?.name === "Ordered Product" && item.attributes?.integration?.name === "Shopify");
  const ids = new Set(sales.map(({row}) => row.provider_event_id));
  const events = dataset.pages.filter(page => page.family === "klaviyo_ordered_product_events")
    .flatMap(page => page.payload.records).filter(event => ids.has(event.id));
  const owner = source.owner;
  const result = await verifyKlaviyoProductCandidateRows({events, metric, signal, context: {
    installation: {authority: "shopify_installation_verified", status: "active", workspaceId: owner.workspaceId,
      installGeneration: Number(owner.generation)},
    shop: {authority: "shopify_admin_verified", shopId: owner.shopId, myshopifyDomain: owner.shopDomain},
    admin: {graphql(query, options) {stop(); return input.admin.graphql(query, options);}},
  }});
  stop();
  const byEvent = new Map(result.rows.map(row => [row.provider_event_id, row.product_identity_verification]));
  for (const {row} of sales) {
    const proof = byEvent.get(row.provider_event_id);
    if (proof?.state !== "candidate_verified_in_shop") continue;
    const productId = proof.shopify_product_id.split("/").at(-1);
    const variantId = proof.shopify_variant_id?.split("/").at(-1) ?? null;
    if (productId !== row.native_sold_product_id || variantId !== row.product_context.variant_id) fail("SALE_IDENTITY_MISMATCH");
    row.product_context.shopify_sale_product = {product_id: productId, variant_id: variantId,
      ...(proof.product_title ? {product_title:proof.product_title} : {})};
  }
}

export function readKlaviyoSaleShopifyProduct(row) {
  const proof = row.product_context?.shopify_sale_product;
  if (!proof || typeof proof !== "object" || !["product_id,variant_id","product_id,product_title,variant_id"].includes(Object.keys(proof).sort().join())
    || (Object.hasOwn(proof,"product_title") && (typeof proof.product_title !== "string" || !proof.product_title.trim()
      || Buffer.byteLength(proof.product_title,"utf8") > 128 || /[\u0000-\u001f]/u.test(proof.product_title)))
    || !validKlaviyoShopifyProductId(proof.product_id) || proof.product_id !== row.native_sold_product_id
    || proof.product_id !== row.product_context.product_id || proof.variant_id !== row.product_context.variant_id
    || (proof.variant_id !== null && !validKlaviyoShopifyProductId(proof.variant_id))) return null;
  return proof;
}
