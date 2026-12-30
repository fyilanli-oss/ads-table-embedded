import assert from "node:assert/strict";
import test from "node:test";
import {createVerifiedShopifyEntitlementRuntime} from "../app/lib/shopify/entitlement-runtime.server.js";
import {readVerifiedShopifyAdminIdentity} from "../app/lib/shopify/admin-identity.server.js";
import {resolveShopifyRouteAuthority} from "../app/lib/shopify/shopify-route-authority.server.js";

function fixture() {
  const shop = {id: "gid://shopify/Shop/123456789", myshopifyDomain: "silver-jewelry.myshopify.com"};
  const request = new Request("https://example.test/settings");
  const calls = {auth: 0, identity: 0, install: 0, pricing: 0};
  async function authenticateAdmin() {
    calls.auth++;
    return {
      sessionToken: {sub: "123", dest: "https://" + shop.myshopifyDomain},
      admin: {graphql: async () => { calls.identity++; return Response.json({data: {shop}}); }},
    };
  }
  const database = {
    async query(sql, values) {
      const row = {workspace_id: "018f3dd8-8b6f-7cc8-9d4b-7d2f7ae51a9a", install_generation: "1"};
      if (sql.includes("shopify.bootstrap_installation")) {
        calls.install++;
        return {rows: [{...row, installation_status: "active", disposition: "existing"}]};
      }
      assert.match(sql, /billing\.apply_shopify_app_pricing_snapshot/);
      calls.pricing++;
      return {rows: [{...row, shop_id: shop.id, shop_domain: shop.myshopifyDomain,
        entitlement_status: "subscription_required", source_observed_at: values[12]}]};
    },
  };
  const runtime = createVerifiedShopifyEntitlementRuntime({
    database,
    partnerApi: {
      appId: "gid://shopify/App/432251994113",
      activeSubscription: async () => ({data: {activeSubscription: null}}),
    },
  });
  async function layout(context) {
    const identity = await readVerifiedShopifyAdminIdentity({...await authenticateAdmin(), loaderContext: context});
    return runtime.reconcile(identity, context);
  }
  function settings(loaderContext) {
    return resolveShopifyRouteAuthority({
      request: request.clone(), authenticateAdmin, database, loaderContext,
    });
  }
  return {calls, layout, settings};
}

test("parallel loaders authenticate separately and share one shop read and one installation write", async () => {
  const {calls, layout, settings} = fixture();
  const context = {};
  const [page, panel] = await Promise.all([layout(context), settings(context)]);
  assert.equal(page.workspaceId, panel.installationAuthority.workspaceId);
  assert.deepEqual(calls, {auth: 2, identity: 1, install: 1, pricing: 1});
});

test("Settings first and two concurrent users keep one installation per request", async () => {
  const {calls, layout, settings} = fixture();
  await Promise.all([{}, {}].map(async context => {
    await settings(context);
    await layout(context);
  }));
  assert.deepEqual(calls, {auth: 4, identity: 2, install: 2, pricing: 2});
});

test("standalone Settings and actions without loader context do their own verification", async () => {
  const {calls, settings} = fixture();
  await settings({});
  await settings();
  await settings();
  assert.deepEqual(calls, {auth: 3, identity: 3, install: 3, pricing: 0});
});

// Exercise the router's own server context creation, without injecting a shared object.
test("React Router scopes concurrent Settings loads to separate request contexts", async () => {
  const {createStaticHandler} = await import("react-router");
  const {calls, layout, settings} = fixture();
  const router = createStaticHandler([{
    id: "admin", path: "/", loader: ({context}) => layout(context),
    children: [{id: "settings", path: "settings", loader: ({context}) => settings(context)}],
  }]);
  const pages = await Promise.all([1, 2].map(() =>
    router.query(new Request("https://example.test/settings"))));
  for (const page of pages) {
    assert.equal(page.errors, null);
    assert.equal(page.loaderData.admin.workspaceId, page.loaderData.settings.installationAuthority.workspaceId);
  }
  assert.deepEqual(calls, {auth: 4, identity: 2, install: 2, pricing: 2});
});

test("each shop, user and session is checked independently within a loader context", async () => {
  const loaderContext = {};
  let reads = 0;
  function read(sub, sid, domain, id) {
    return readVerifiedShopifyAdminIdentity({
      loaderContext,
      sessionToken: {sub, sid, dest: "https://" + domain},
      admin: {graphql: async () => {
        reads++;
        return Response.json({data: {shop: {id: "gid://shopify/Shop/" + id, myshopifyDomain: domain}}});
      }},
    });
  }
  const shop = "silver.myshopify.com";
  await read("1", "a", shop, 1);
  await read("2", "a", shop, 1);
  await read("1", "b", shop, 1);
  const other = await read("1", "a", "gold.myshopify.com", 2);
  assert.equal(other.shop.shopId, "gid://shopify/Shop/2");
  await read(undefined, "a", shop, 1);
  await read(undefined, "a", shop, 1);
  assert.equal(reads, 6);
});
