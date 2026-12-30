import test from "node:test";
import assert from "node:assert/strict";
import "@shopify/shopify-app-react-router/adapters/node";
import "@shopify/shopify-api/adapters/node";
import {shopifyApp, AppDistribution, ApiVersion} from "@shopify/shopify-app-react-router/server";
import {Session} from "@shopify/shopify-api";
import {createEncryptedShopifySessionStorage} from "../app/lib/shopify/encrypted-session-storage.server.js";
import {verifyShopifyProductCandidate, SHOPIFY_PRODUCT_CANDIDATE_QUERIES} from "../app/lib/shopify/product-identity-verification.server.js";
import {SHOPIFY_PERMISSION_SCOPES_QUERY} from "../app/lib/shopify/permission-scope-protocol.server.js";
import {initializeShopifyAdminRefreshSdk, closeShopifyAdminRefreshSdk} from "../app/lib/refresh/shopify-admin-sdk-bootstrap.server.js";
import {openShopifyBackgroundProducts} from "../app/lib/refresh/shopify-background-products.server.js";
import {createQuotaManagedFetch} from "../app/lib/refresh/quota-native-fetch.server.js";
import {createSharedQuotaGuard} from "../app/lib/refresh/shared-quota.server.js";
import {createQuotaScopeResolver} from "../app/lib/refresh/quota-scope-resolver.server.js";

test("E01.5 offline Shopify product and variant share a verified parent without a browser session", async t => {
  const domain = "test.myshopify.com";
  const owner = {workspaceId: "11111111-1111-4111-8111-111111111111", installGeneration: 3,
    shopId: "gid://shopify/Shop/12", shopDomain: domain, installationId: "1"};
  const database = {async query(sql, values) {
    assert.match(sql, /load_active_installation_owner/);
    assert.deepEqual(values, [owner.workspaceId, 3, owner.shopId, domain]);
    return {rows: [{installation_id: "1", workspace_id: owner.workspaceId, install_generation: 3,
      shop_id: owner.shopId, shop_domain: domain, installation_status: "active"}]};
  }};
  let stored;
  const sessionStorage = createEncryptedShopifySessionStorage({
    environment: {ADSTABLE_SESSION_ENCRYPTION_KEY_V1: Buffer.alloc(32, 7).toString("base64url")},
    repository: {async store(row) { stored = row; }, async load(id) {
      assert.equal(id, `offline_${domain}`);
      return stored;
    }},
  });
  await sessionStorage.storeSession(new Session({id: `offline_${domain}`, shop: domain, state: "synthetic",
    isOnline: false, accessToken: "synthetic-admin", scope: "read_products", expires: new Date(Date.now() + 3600000)}));
  const shopify = shopifyApp({apiKey: "a".repeat(32), apiSecretKey: "b".repeat(32), apiVersion: ApiVersion.October26,
    scopes: ["read_products"], appUrl: "https://embedded.adstable.app", authPathPrefix: "/auth",
    sessionStorage, distribution: AppDistribution.AppStore, future: {expiringOfflineAccessTokens: true}});
  initializeShopifyAdminRefreshSdk();
  t.after(() => closeShopifyAdminRefreshSdk());
  const calls = [], renewals = [];
  const context = {provider: "shopify_admin", clientScopeKey: "a".repeat(64), connectionScopeKey: "b".repeat(64),
    connectionEpoch: 3, accountId: domain, organizationId: null, apiVersion: "2026-10"};
  const store = {resolveRoute: async x => x.routeKey,
    reserve: async x => ({...x, status: "reserved", dispatchBeforeMs: Date.now()+10000, dispatchBudgetMs: 10000,
      costBudget: {unit: "shopify_admin_query_points", reservedRequestedCost: 10}}),
    settle: async () => true, stop: async () => true, recordFeedback: async () => true};
  const resolve = createQuotaScopeResolver({store, loadContext: async () => context});
  const product = {id: "gid://shopify/Product/10", legacyResourceId: "10", title: "Silver Necklace"};
  const transport = createQuotaManagedFetch({provider: "shopify_admin", lane: "background",
    guard: createSharedQuotaGuard({store, now: Date.now}), resolveOperation: resolve,
    isDispatchCurrent: async (d,k) => await resolve(d) === k,
    fetchFn: async (endpoint, init) => {
      if (renewals.length) assert.equal(init.headers.get("x-shopify-access-token"), "rotated-admin");
      const {query, variables} = JSON.parse(init.body);
      calls.push(query);
      const data = {shop: {id: owner.shopId, myshopifyDomain: domain}};
      if (query === SHOPIFY_PERMISSION_SCOPES_QUERY) data.currentAppInstallation = {
        id: "gid://shopify/AppInstallation/123", accessScopes: [{handle: "read_products"}]};
      else if (variables.productId) data.product = product;
      else data.productVariant = {id: "gid://shopify/ProductVariant/20", legacyResourceId: "20", product};
      return Response.json({data, extensions: {cost: {requestedQueryCost: 8, actualQueryCost: 5,
        throttleStatus: {maximumAvailable: 1000, currentlyAvailable: 995, restoreRate: 50}}}});
    }});
  const access = await openShopifyBackgroundProducts({database, shopify, owner, transport,
    isCurrent: async input => input.workspaceId === owner.workspaceId && input.installGeneration === 3});
  t.after(() => access.close());
  assert.deepEqual(Object.keys(access).sort(), ["admin", "close", "installation", "shop"]);
  for (const candidate of [{productId: "10"}, {variantId: "20"}]) {
    const result = await verifyShopifyProductCandidate({...access, ...candidate});
    assert.equal(result.state, "candidate_verified_in_shop");
    assert.equal(result.candidate.product_id, product.id);
    assert.equal(result.product_title, product.title);
  }
  assert.deepEqual(calls, [SHOPIFY_PERMISSION_SCOPES_QUERY, SHOPIFY_PRODUCT_CANDIDATE_QUERIES.identity_product,
    SHOPIFY_PRODUCT_CANDIDATE_QUERIES.identity_variant]);
  access.close();
  await t.test("SDK rotates the encrypted offline session with one dedicated quota debit", async () => {
    const session = await sessionStorage.loadSession(`offline_${domain}`);
    session.expires = new Date(Date.now()+60000);
    session.refreshToken = "synthetic-refresh";
    session.refreshTokenExpires = new Date(Date.now()+86400000);
    await sessionStorage.storeSession(session);
    const receipts = [];
    const quota = {
      async resolveRoute(identity) {
        assert.equal(identity.provider, "shopify_oauth");
        assert.notEqual(identity.connectionScopeKey, context.connectionScopeKey);
        return identity.routeKey;
      },
      async reserve(x) {
        receipts.push(["reserve", x.attemptId]);
        return {...x, status: "reserved", dispatchBeforeMs: Date.now()+10000, dispatchBudgetMs: 10000};
      },
      async settle(x) { receipts.push(["settle", x.attemptId]); return true; },
      async stop() { return false; },
    };
    const resolveRenewal = createQuotaScopeResolver({store: quota, loadContext: async ({provider}) => {
      assert.equal(provider, "shopify_admin");
      return context;
    }});
    const renewalTransport = createQuotaManagedFetch({provider: "shopify_oauth", lane: "background",
      guard: createSharedQuotaGuard({store: quota, now: Date.now}), resolveOperation: resolveRenewal,
      isDispatchCurrent: async (d,k) => await resolveRenewal(d) === k,
      fetchFn: async (url, init) => {
        assert.equal(url, `https://${domain}/admin/oauth/access_token`);
        assert.equal(init.redirect, "error");
        renewals.push(JSON.parse(init.body).grant_type);
        return Response.json({access_token: "rotated-admin", scope: "read_products", expires_in: 3600,
          refresh_token: "rotated-refresh", refresh_token_expires_in: 7776000});
      }});
    for (const candidate of [{productId: "10"}, {variantId: "20"}]) {
      const updated = await openShopifyBackgroundProducts({database, shopify, owner, transport, renewalTransport,
        isCurrent: async input => input.workspaceId === owner.workspaceId && input.installGeneration === 3});
      try {
        const result = await verifyShopifyProductCandidate({...updated, ...candidate});
        assert.equal(result.state, "candidate_verified_in_shop");
        assert.equal(result.candidate.product_id, product.id);
      } finally { updated.close(); }
    }
    assert.deepEqual(renewals, ["refresh_token"]);
    assert.deepEqual(receipts, [["reserve", receipts[0][1]], ["settle", receipts[0][1]]]);
    assert.doesNotMatch(JSON.stringify(stored), /rotated-/);
    const updated = await sessionStorage.loadSession(session.id);
    assert.equal(updated.accessToken, "rotated-admin");
    assert.equal(updated.refreshToken, "rotated-refresh");
    assert.deepEqual(calls.slice(3), [SHOPIFY_PERMISSION_SCOPES_QUERY, SHOPIFY_PRODUCT_CANDIDATE_QUERIES.identity_product,
      SHOPIFY_PERMISSION_SCOPES_QUERY, SHOPIFY_PRODUCT_CANDIDATE_QUERIES.identity_variant]);
  });
});
