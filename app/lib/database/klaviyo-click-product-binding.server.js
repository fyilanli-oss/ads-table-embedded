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

  const records = datasetRows.filter(({table, row}) => table === "pd_facts"
    && row.extension_schema_version === KLAVIYO_CLICK_EXTENSION && row.source_completeness === "complete"
    && row.metric_extensions.coverage === "complete").flatMap(({row}) => row.metric_extensions.rows);
  const desired = new Set(records.map(record => record.destinationDigest).filter(Boolean));
  if (!records.length) return;

  const matches = new Map(), previousCursors = new Set();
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
  for (const record of records) record.productId = matches.get(record.destinationDigest) ?? null;
}
