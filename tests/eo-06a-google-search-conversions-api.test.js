import assert from "node:assert/strict";
import test from "node:test";
import {handleGoogleSearchConversionsRequest as handle} from "../app/lib/reporting/google-search-conversions-request.server.js";

const path = "https://ads.example/api/reports/conversions/google-search";
const dateQuery = "startDate=2026-12-01&endDate=2026-12-02";
const workspace = "11111111-1111-4111-8111-111111111111";
const shop = "gid://shopify/Shop/111";
const domain = "store-a.myshopify.com";

function request(query = dateQuery, headers = {authorization: "Bearer mock-session"}, method = "GET") {
  return new Request(path + "?" + query, {headers, method});
}

function fixture({wrongShop = false, missingOwner = false, authError, sqlError, selected = true, rows = []} = {}) {
  const calls = [];
  const authenticateAdmin = async () => {
    if (authError) throw authError;
    return {
      sessionToken: {dest: "https://" + domain},
      admin: {graphql: async () => Response.json({data: {shop: {
        id: shop, myshopifyDomain: wrongShop ? "other.myshopify.com" : domain,
      }}})},
    };
  };
  const database = {async query(sql, params) {
    calls.push({sql, params});
    if (sql.includes("shopify.resolve_active_installation(")) {
      return {rows: [{workspace_id: workspace, install_generation: "3", installation_status: "active"}]};
    }
    if (sql.includes("shopify.load_active_installation_owner(")) {
      return {rows: missingOwner ? [] : [{workspace_id: workspace, install_generation: "3",
        installation_id: "9007199254740995", installation_status: "active", shop_id: shop, shop_domain: domain}]};
    }
    assert.match(sql, /integrations\.load_provider_account_authority\(\$1::uuid, \$3::bigint, 'google_ads'\)/);
    assert.match(sql, /binding\.connection_id, binding\.reporting_account_id/);
    if (sqlError) throw sqlError;
    return {rows: selected ? [{rows}] : []};
  }};
  return {calls, dependencies: {authenticateAdmin, database}};
}

test("reads the verified installation and selected account, preserving exact report metrics", async () => {
  const rows = [
    {level: "channel", countsTowardTotal: true, spend: "80", purchase: "2", sales: "100", roas: "1.250000"},
    {level: "product", product: "Unknown", countsTowardTotal: false, spend: null, purchase: "2", sales: "100", roas: null},
  ];
  const f = fixture({rows});
  const response = await handle(request(), f.dependencies);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(f.calls.map(call => call.params), [
    [shop, domain], [workspace, 3, shop, domain],
    [workspace, "9007199254740995", 3, "2026-12-01", "2026-12-02"],
  ]);
  assert.deepEqual(await response.json(), {
    version: "google-search-conversions-v1", startDate: "2026-12-01", endDate: "2026-12-02", rows,
  });
});

test("rejects caller-supplied identity and invalid date ranges before authorization or SQL", async () => {
  const f = fixture({authError: new Error("authorization must not run")});
  for (const extra of ["accountId=123", "connectionId=other", "shop=other", "workspaceId=other", "startDate=2026-12-01"]) {
    assert.equal((await handle(request(dateQuery + "&" + extra), f.dependencies)).status, 400);
  }
  for (const range of ["startDate=2026-12-02&endDate=2026-12-01", "startDate=2026-01-01&endDate=2026-12-01",
    "startDate=2026-02-31&endDate=2026-03-03"]) {
    assert.equal((await handle(request(range), f.dependencies)).status, 400);
  }
  assert.equal((await handle(request(dateQuery, {}), f.dependencies)).status, 401);
  assert.equal((await handle(request(dateQuery, {authorization: "Bearer mock-session", origin: "https://other.example"}), f.dependencies)).status, 403);
  const post = await handle(request(dateQuery, {}, "POST"), f.dependencies);
  assert.equal(post.status, 405);
  assert.equal(post.headers.get("allow"), "GET");
  assert.deepEqual(f.calls, []);
});

test("blocks mismatched shops and missing ownership before the report read", async () => {
  for (const options of [{wrongShop: true}, {missingOwner: true}]) {
    const f = fixture(options);
    assert.equal((await handle(request(), f.dependencies)).status, 403);
    assert.ok(!f.calls.some(call => call.sql.includes("read_google_search_conversions")));
  }
});

test("distinguishes no selected account from a selected account with no report rows", async () => {
  const absent = await handle(request(), fixture({selected: false}).dependencies);
  assert.equal(absent.status, 409);
  assert.deepEqual(await absent.json(), {code: "CONVERSIONS_GOOGLE_ACCOUNT_UNAVAILABLE"});
  const empty = await handle(request(), fixture().dependencies);
  assert.equal(empty.status, 200);
  assert.deepEqual((await empty.json()).rows, []);
});

test("preserves Shopify session recovery and keeps internal SQL errors private", async () => {
  const retry = new Response(null, {status: 401, headers: {"X-Shopify-Retry-Invalid-Session-Request": "1"}});
  const session = await handle(request(), fixture({authError: retry}).dependencies);
  assert.equal(session.headers.get("X-Shopify-Retry-Invalid-Session-Request"), "1");
  assert.equal(session.headers.get("cache-control"), "no-store");
  const error = await handle(request(), fixture({sqlError: new Error("private diagnostic")}).dependencies);
  assert.equal(error.status, 503);
  assert.deepEqual(await error.json(), {code: "CONVERSIONS_UNAVAILABLE"});
});
