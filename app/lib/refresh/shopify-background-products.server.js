import {createHash} from "node:crypto";
import {Session} from "@shopify/shopify-api";
import {createShopifyInstallationOwnerRepository} from "../database/shopify-installation-owner-repository.server.js";
import {permissionContext} from "../oauth/identity-permission-preflight.server.js";
import {parseShopifyPermissionScopePage, SHOPIFY_PERMISSION_SCOPES_QUERY} from "../shopify/permission-scope-protocol.server.js";
import {isQuotaManagedFetchForProvider} from "./quota-native-fetch.server.js";
import {getShopifyAdminRefreshSdkBridge} from "./shopify-admin-sdk-bootstrap.server.js";
import {closeShopifyAdminSdkClient} from "./shopify-admin-sdk-quota-bridge.server.js";

const denied = () => new Error("SHOPIFY_BACKGROUND_PRODUCT_ACCESS_UNAVAILABLE");

const renewing = new Set();
const productShops = new WeakMap();

// Only a client issued after the current scope check can upgrade an installation record.
export function backgroundProductShop(verified) {
  const match = productShops.get(verified?.context?.admin);
  const owner = verified?.installationAuthority, shop = verified?.identity?.shop;
  return match && owner?.workspaceId === match.workspaceId && owner.installGeneration === match.installGeneration
    && shop?.shopId === match.shop.shopId && shop.myshopifyDomain === match.shop.myshopifyDomain ? match.shop : null;
}
function fingerprint(session, domain, allowRenewal = false) {
  if (!(session instanceof Session) || session.isOnline !== false || session.shop !== domain
    || session.id !== `offline_${domain}` || !session.accessToken
    || (session.expires !== undefined && !Number.isFinite(session.expires?.getTime()))
    // Match the router SDK's ensureOfflineTokenIsNotExpired renewal window.
    || (!allowRenewal && session.isExpired(5 * 60 * 1000))) throw denied();
  return createHash("sha256").update(JSON.stringify(session.toPropertyArray(true))).digest("hex");
}

// Dedicated background host only. The worker supplies its own job and quota context.
// Never export the SDK session, unrestricted admin or a browser identity.
export async function openShopifyBackgroundProducts({
  database, shopify, owner, transport, renewalTransport, isCurrent, signal, timeoutMs,
}) {
  const input = permissionContext({...owner, provider: "shopify"});
  const {workspaceId, installGeneration, shopId, shopDomain} = input;
  if (typeof isCurrent !== "function" || !isQuotaManagedFetchForProvider(transport, "shopify_admin")) throw denied();
  const bridge = getShopifyAdminRefreshSdkBridge();
  const owners = createShopifyInstallationOwnerRepository(database);
  const installationId = owner.installationId;
  async function active() {
    signal?.throwIfAborted();
    if (await isCurrent(input) !== true) throw denied();
    const row = await owners.load(input);
    if (!row || (installationId !== undefined && row.installationId !== installationId)) throw denied();
    return row.installationId;
  }
  const id = await active();
  const load = () => shopify.sessionStorage.loadSession(`offline_${shopDomain}`);
  const read = async () => fingerprint(await load(), shopDomain);
  const session = await load();
  const previous = fingerprint(session, shopDomain, true);
  let sdk, initial = previous;
  getShopifyAdminRefreshSdkBridge();
  if (session.isExpired(5 * 60 * 1000)) {
    if (!session.refreshToken || !(session.refreshTokenExpires?.getTime() > Date.now())
      || renewing.has(shopDomain)) throw denied();
    renewing.add(shopDomain);
    try {
      sdk = await bridge.renewOffline({shopify, session, transport: renewalTransport, signal, timeoutMs,
        async current() {
          if (await active() !== id || fingerprint(await load(), shopDomain, true) !== previous) throw denied();
        }});
      initial = await read();
      if (initial === previous || await active() !== id) throw denied();
    } finally {
      renewing.delete(shopDomain);
    }
  } else {
    sdk = await shopify.unauthenticated.admin(shopDomain);
  }
  if (fingerprint(sdk.session, shopDomain) !== initial) throw denied();

  async function check() {
    if (await active() !== id || await read() !== initial) throw denied();
    signal?.throwIfAborted();
    getShopifyAdminRefreshSdkBridge();
  }
  const admin = {async graphql(query, options) {
    await check();
    const response = await sdk.admin.graphql(query, options);
    await check();
    return response;
  }};
  const options = {admin, transport, signal, timeoutMs};
  // This bridge recognizes the existing permission query. Keep it private.
  const scopesClient = bridge.wrapOrders(options);
  try {
    const response = await scopesClient.graphql(SHOPIFY_PERMISSION_SCOPES_QUERY, {tries: 1});
    if (!response.ok) throw denied();
    const {scopes} = parseShopifyPermissionScopePage({
      shop: {id: shopId, myshopifyDomain: shopDomain}, body: await response.json(),
    });
    if (!scopes.includes("read_products") && !scopes.includes("write_products")) throw denied();
  } finally {
    closeShopifyAdminSdkClient(scopesClient);
  }
  const products = bridge.wrap(options);
  const shop = Object.freeze({authority: "shopify_admin_verified", shopId, myshopifyDomain: shopDomain});
  productShops.set(products, {workspaceId, installGeneration, shop});
  return Object.freeze({
    admin: products, shop,
    installation: Object.freeze({authority: "shopify_installation_verified", workspaceId, installGeneration,
      installationId: id, status: "active"}),
    close() { productShops.delete(products); closeShopifyAdminSdkClient(products); },
  });
}
