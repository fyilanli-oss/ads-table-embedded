import "@shopify/shopify-api/adapters/node";
import {abstractFetch, setAbstractFetchFunc} from "@shopify/shopify-api/runtime";
import {createShopifyAdminIdentitySdkBridge} from "../app/lib/refresh/shopify-admin-sdk-quota-bridge.server.js";
import assert from "node:assert/strict";
import test from "node:test";
import {runDevelopmentConversions} from "../app/lib/refresh/development-conversions-start.server.js";
import {openDevelopmentConversionsDatabase} from "../app/lib/database/development-conversions-postgres.server.js";

const operationId = "00000000-0000-4000-8000-000000000001";
const appId = "gid://shopify/App/432251994113";
const shop = {id: "gid://shopify/Shop/42", myshopifyDomain: "adstable-development.myshopify.com", ianaTimezone: "UTC"};

function fixture(provider) {
  const calls = [];
  const target = {operationId, shopId: shop.id, shopDomain: shop.myshopifyDomain, window: {from: "2026-12-15", to: "2026-12-15"}};
  const identity = {shop: {...shop}, currentAppInstallation: {app: {id: appId}, accessScopes: [{handle: "read_products"}]}};
  const owner = {provider, shopId: target.shopId, shopDomain: target.shopDomain};
  const receipt = {jobCompleted: true};
  const database = {async close() {calls.push("close_database");}};
  const input = {
    environment: {
      SHOPIFY_APP_GID: appId, ADSTABLE_DEVELOPMENT_CONVERSIONS_ENABLED: "true",
      ADSTABLE_DEVELOPMENT_SHOPIFY_ADMIN_ACCESS_TOKEN: "synthetic-admin",
      ADSTABLE_DEVELOPMENT_APP_EVENTS_ACCESS_TOKEN: "synthetic-events",
      ADSTABLE_PROVIDER_TOKEN_ACTIVE_KEY_VERSION: "1",
      ADSTABLE_PROVIDER_TOKEN_ENCRYPTION_KEY_V1: Buffer.alloc(32, 2).toString("base64url"),
      ADSTABLE_SESSION_ENCRYPTION_KEY_V1: Buffer.alloc(32, 3).toString("base64url"),
      ADSTABLE_SOURCE_EVIDENCE_ACTIVE_KEY_VERSION: "1",
      ADSTABLE_SOURCE_EVIDENCE_ENCRYPTION_KEY_V1: Buffer.alloc(32, 1).toString("base64url"),
    },
    operationId, provider,
    openDatabase: async () => {calls.push("database");return database;},
    fetchFn: async (url, init) => {
      assert.equal(url, "https://adstable-development.myshopify.com/admin/api/2026-10/graphql.json");
      assert.equal(init.redirect, "error");
      assert.equal(init.headers["X-Shopify-Access-Token"], "synthetic-admin");
      calls.push("verify_shop");
      return Response.json({data: identity});
    },
    executions: {
      [provider]: {
        readPlan: () => ({version: 2, target, merchant: null}),
        create({deliver, loadClickIdentity}) {
          return {
            async run() {
              calls.push("refresh");
              if (provider === "klaviyo") {
                assert.equal(loadClickIdentity, undefined);
              }
              calls.push("dataset_closed");
              assert.equal(await deliver({owner: {...owner, shopId: "wrong"}, receipt}), false);
              return {status: "completed", delivery: await deliver({owner, receipt}) ? "delivered" : "unconfirmed"};
            },
            async close() {calls.push("close_refresh");},
          };
        },
        delivery({database: db, resolveShopTimeZone}) {
          assert.equal(db, database);
          return async args => {
            assert.equal(args.owner, owner);
            assert.equal(args.receipt, receipt);
            assert.equal(args.accessToken, "synthetic-events");
            assert.equal(await resolveShopTimeZone(), "UTC");
            calls.push("delivery");
            return true;
          };
        },
      },
    },
  };
  return {input, calls, target, identity};
}

for (const provider of ["google_ads", "klaviyo"]) {
  test("Development starts one " + provider + " refresh and calls the authorized delivery only after closure", async () => {
    const {input, calls} = fixture(provider);
    assert.deepEqual(await runDevelopmentConversions(input), {status: "completed", delivery: "delivered"});
    assert.deepEqual(calls, ["database", "verify_shop", "refresh", "dataset_closed", "delivery", "close_refresh", "close_database"]);
  });
}

test("Development rejects a different store in the plan before any database or HTTP call", async () => {
  const {input, calls, target} = fixture("google_ads");
  target.shopDomain = "another-shop.myshopify.com";
  assert.equal((await runDevelopmentConversions(input)).reason, "development_plan_invalid");
  assert.deepEqual(calls, []);
});

test("Development stops when the delivery database is unavailable, before any provider or Shopify request", async () => {
  const {input, calls} = fixture("google_ads");
  input.openDatabase = async () => {throw Error("synthetic connection failure");};
  assert.equal((await runDevelopmentConversions(input)).reason, "development_delivery_database_unavailable");
  assert.deepEqual(calls, []);
});

test("Development rejects a Shopify installation from another app without starting the provider", async () => {
  const {input, calls, identity} = fixture("klaviyo");
  identity.currentAppInstallation.app.id = "gid://shopify/App/123";
  assert.equal((await runDevelopmentConversions(input)).reason, "development_shopify_authority_unconfirmed");
  assert.deepEqual(calls, ["database", "verify_shop", "close_database"]);
});

test("Development database refuses an overprivileged or wrong role and closes the pool", async () => {
  let closed = false;
  await assert.rejects(openDevelopmentConversionsDatabase({
    environment: {ADSTABLE_DEVELOPMENT_CONVERSIONS_DATABASE_URL: "postgresql://adstable_shopify_conversions_runner.podpwkrpmjiksskxhwsu:"
      + "d".repeat(32) + "@aws-0-eu-central-1.pooler.supabase.com:6543/postgres?sslmode=require"},
    poolFactory: () => ({
      async query() {return {rows: [{role: "adstable_shopify_conversions_runner", allowed: false}]};},
      async end() {closed = true;},
    }),
  }), /DEVELOPMENT_CONVERSIONS_ROLE_REQUIRED/);
  assert.equal(closed, true);
});

test("E01.5 Google Development starts a selected Merchant day without a separate report decision service",async()=>{
  const {input,target,calls}=fixture("google_ads");
  input.executions.google_ads.readPlan=()=>({version:2,target,merchant:{targetAccountId:"99"}});
  assert.deepEqual(await runDevelopmentConversions(input),{status:"completed",delivery:"delivered"});
  assert.deepEqual(calls,["database","verify_shop","refresh","dataset_closed","delivery","close_refresh","close_database"]);
});

test("Google Development forwards the verified Admin and scoped Merchant reviews to the daily execution", async () => {
  const {input, target, calls} = fixture("google_ads");
  Object.assign(target, {workspaceId: "00000000-0000-4000-8000-000000000002", installGeneration: "1",
    connectionId: "00000000-0000-4000-8000-000000000003", accountId: "1234567890", selectionId: "1"});
  const owner = {...target, provider: "google_ads", generation: "1", selectionEpoch: "1"};
  const identity = {provider: owner.provider, accountId: owner.accountId, context: {merchant_id: "99"}, nativeId: "shopify_US_42_81"};
  const admin = {graphql: async () => Response.json({data: {shop}})};
  const sdkBridge = createShopifyAdminIdentitySdkBridge(), previous = abstractFetch;
  const decisions = [];
  input.googleIdentity = {
    verified: {installationAuthority: {authority: "shopify_installation_verified", status: "active",
      workspaceId: target.workspaceId, installGeneration: 1}, context: {admin},
      identity: {session: {authority: "shopify_id_token_verified", shopDomain: target.shopDomain},
        shop: {authority: "shopify_admin_verified", shopId: shop.id, myshopifyDomain: shop.myshopifyDomain}}},
    sdkBridge, sourceRules: [{state: "verified_source_rule", product_context: identity.context}],
    limits: {maxBytes: 2097152, maxElapsedMs: 60000, maxLinkPages: 1, maxLinks: 100, maxPages: 10, maxRows: 1000},
    planFor: item => item.identity.nativeId,
    readDecision: args => decisions.push(args),
  };
  const spec = input.executions.google_ads;
  spec.readPlan = () => ({version: 2, target, merchant: {targetAccountId: "99"}});
  const source = {owner, identity, snapshotHash: "a".repeat(64), proposalHash: "b".repeat(64)};
  const link = {claim: {owner, identity, businessDate: target.window.from}, proposalHash: "c".repeat(64)};
  spec.create = ({productIdentity}) => ({
    async run() {
      assert.equal(productIdentity.verified.context.admin, admin);
      assert.equal(productIdentity.sdkBridge, sdkBridge);
      assert.equal(productIdentity.planFor({owner, identity}), identity.nativeId);
      await productIdentity.reviewAuthority(source);
      productIdentity.checkReportScope(link.claim);
      return {status: "awaiting_dataset", delivery: "waiting_for_dataset"};
    },
    async close() {calls.push("close_refresh");},
  });
  setAbstractFetchFunc(sdkBridge.fetch);
  try {
    assert.equal((await runDevelopmentConversions(input)).status, "awaiting_dataset");
    assert.deepEqual(decisions, [{kind: "source_rule", operationId, request: source}]);
    assert.deepEqual(calls, ["database", "verify_shop", "close_refresh", "close_database"]);
  } finally {setAbstractFetchFunc(previous);}
});
