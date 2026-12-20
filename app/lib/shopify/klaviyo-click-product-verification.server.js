import {klaviyoClickDestination} from "../providers/klaviyo-click-source.server.js";

export const KLAVIYO_CATALOG_QUERY = "#graphql\n" +
  "query AdsTableKlaviyoCatalog($after: String) {\n" +
  "  shop { id myshopifyDomain }\n" +
  "  products(first: 100, after: $after) {\n" +
  "    nodes { id legacyResourceId onlineStoreUrl title }\n" +
  "    pageInfo { hasNextPage endCursor }\n" +
  "  }\n" +
  "}";

export const validKlaviyoCatalogCursor = value => value === null ||
  typeof value === "string" && value.length >= 1 && value.length <= 2048 && !/[\u0000-\u0020\u007f]/.test(value);

const query = `#graphql
  query AdsTableVerifyKlaviyoClickProduct($identifier: ProductIdentifierInput!) {
    shop { id myshopifyDomain }
    productByIdentifier(identifier: $identifier) { id legacyResourceId onlineStoreUrl }
  }`;

export async function verifyKlaviyoClickProducts({admin, shop, destinations, signal}) {
  if (shop?.authority !== "shopify_admin_verified"
    || !/^gid:\/\/shopify\/Shop\/[1-9][0-9]*$/.test(shop.shopId ?? "")
    || !/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(shop.myshopifyDomain ?? "")
    || typeof admin?.graphql !== "function" || !Array.isArray(destinations)) {
    throw Error("KLAVIYO_CLICK_SHOPIFY_AUTHORITY_REQUIRED");
  }
  const {shopId, myshopifyDomain} = shop;
  const lookup = new Map(), bindings = new Map();
  for (const destination of destinations) {
    if (signal?.aborted) throw Error("KLAVIYO_CLICK_PRODUCT_VERIFICATION_ABORTED");
    const candidate = klaviyoClickDestination(destination);
    if (!candidate?.handle) continue;
    if (!lookup.has(candidate.handle)) {
      const response = await admin.graphql(query, {variables: {identifier: {handle: candidate.handle}}, tries: 1, signal});
      if (!response?.ok) throw Error("KLAVIYO_CLICK_PRODUCT_READ_FAILED");
      const body = await response.json();
      if (signal?.aborted) throw Error("KLAVIYO_CLICK_PRODUCT_VERIFICATION_ABORTED");
      if (body?.errors !== undefined && (!Array.isArray(body.errors) || body.errors.length > 0)
        || body?.data?.shop?.id !== shopId || body.data.shop.myshopifyDomain !== myshopifyDomain
        || !Object.hasOwn(body.data, "productByIdentifier")) {
        throw Error("KLAVIYO_CLICK_PRODUCT_RESPONSE_INVALID");
      }
      const product = body.data.productByIdentifier;
      if (product !== null && (typeof product?.legacyResourceId !== "string"
        || !/^[1-9][0-9]{0,19}$/.test(product.legacyResourceId)
        || product.id !== "gid://shopify/Product/" + product.legacyResourceId
        || !(product.onlineStoreUrl === null || typeof product.onlineStoreUrl === "string"))) {
        throw Error("KLAVIYO_CLICK_PRODUCT_RESPONSE_INVALID");
      }
      lookup.set(candidate.handle, product);
    }
    const product = lookup.get(candidate.handle);
    if (product !== null && candidate.digest === klaviyoClickDestination(product.onlineStoreUrl)?.digest) {
      bindings.set(candidate.digest, product.legacyResourceId);
    }
  }
  return bindings;
}
