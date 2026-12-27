import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
import test from "node:test";
import ts from "typescript";
import {createRequestHandler} from "react-router";
import {boundary} from "@shopify/shopify-app-react-router/server";
import {createPermissionSettings, PERMISSION_SETTINGS_AVAILABILITY} from "../app/lib/shopify/permission-settings.server.js";
import {permissionAuthorizationTarget, permissionResponseMatches} from "../app/lib/ui/permission-settings-response.js";
import {createPermissionExplanationFlow} from "../app/lib/ui/permission-explanation-flow.js";
import {normalizeKlaviyoEstimatedSpend} from "../app/lib/oauth/klaviyo-oauth-runtime.server.js";
import {readPermissionSetupRelease} from "../app/lib/shopify/permission-release.server.js";

const verified = {context: {}, identity:{shop:{shopId:"gid://shopify/Shop/123"}}, installationAuthority: {workspaceId: "synthetic-workspace", installGeneration: 2}};
const availability = Object.fromEntries(Object.keys(PERMISSION_SETTINGS_AVAILABILITY).map(k => [k, true]));

test("Klaviyo status keeps explicit account confirmation even for one account without beginning OAuth", async () => {
  for (const [accounts, stage] of [
    [[{id: "verified"}], "select_account"],
    [[{id: "one"}, {id: "two"}], "select_account"],
    [[], "select_account"],
  ]) {
    let reads = 0;
    const settings = createPermissionSettings({providerRuntime: () => ({
      inspect: async () => { reads++; return {state: "pending_account_selection", accounts}; },
      oauthBoundary: {begin: () => assert.fail("must not begin")},
    })});
    assert.deepEqual(await settings.status({feature: "klaviyo", verified}), {kind: "status", feature: "klaviyo", stage});
    assert.equal(reads, 1);
  }
});

for (const feature of ["shopify_products", "shopify_orders", "google_ads", "meta"]) {
  test(`${feature}: deployed closed gate prevents every runtime read and request`, async () => {
    const settings = createPermissionSettings({shopify: new Proxy({}, {get: () => assert.fail()}),
      providerRuntime: () => assert.fail()});
    assert.deepEqual(await settings.connect({feature, verified, action: "connect"}), {kind: "unavailable", feature});
    assert.deepEqual(await settings.status({feature, verified}), {kind: "unavailable", feature});
  });
}

for (const feature of ["google_ads", "meta"]) {
  test(`${feature}: fixed entry selects combined identity profile and never reporting-only begin`, async () => {
    const calls = [];
    const settings = createPermissionSettings({availability, providerRuntime: id => {
      assert.equal(id, feature);
      return {oauthBoundary: {begin: () => assert.fail()}, beginCombinedSetup: async args => {
        calls.push(args); return {permissionProfile: "identity_v1", authorizationUrl: "synthetic-auth-target", access_token: "discard"};
      }};
    }});
    assert.deepEqual(await settings.connect({feature, verified, action: "connect"}),
      {kind: "authorization", feature, authorizationUrl: "synthetic-auth-target"});
    assert.deepEqual(calls, [{installationAuthority: verified.installationAuthority}]);
  });

  test(`${feature}: status projects the runtime stage without exposing tokens or performing another begin`, async () => {
    let calls = 0;
    const settings = createPermissionSettings({availability, providerRuntime: () => ({
      beginCombinedSetup: () => assert.fail(), combinedSetup: {inspect: async args => {
        calls++; assert.equal(args.installationAuthority, verified.installationAuthority);
        return {setupResumeAction: "reporting_selected", setupComplete: false, credentialId: "private",
          connectionId: "displayed-connection", connectionVersion: 7, reportingAccountId: "account-1", accounts: [{id: "account-1", name: "Shop"}]};
      }},
    })});
    assert.deepEqual(await settings.status({feature, verified}), {kind: "status", feature, stage: "reporting_selected", connection: {connectionId: "displayed-connection", version: 7, reportingAccountId: "account-1", accounts: [{id: "account-1", name: "Shop"}]}});
    assert.equal(calls, 1);
  });
}

test("Shopify fixed Products/Orders methods preserve authenticated context and independent state", async () => {
  const calls = [];
  const settings = createPermissionSettings({availability, providerRuntime: () => assert.fail(), shopify: {
    prepareProducts: async args => { calls.push(["products", args]); return {basePermissionState: "permission_ready", ordersPermissionState: "unknown"}; },
    prepareOrders: async args => { calls.push(["orders", args]); return {basePermissionState: "permission_ready", ordersPermissionState: "not_connected"}; },
    afterReturn: async () => ({basePermissionState: "unknown", ordersPermissionState: "unknown"}),
  }});
  assert.deepEqual(await settings.connect({feature: "shopify_products", verified, action: "connect"}),
    {kind: "status", feature: "shopify_products", stage: "review_setup"});
  assert.deepEqual(await settings.connect({feature: "shopify_orders", verified, action: "connect"}),
    {kind: "status", feature: "shopify_orders", stage: "request_permissions"});
  assert.deepEqual(calls, [["products", {verified, action: "connect"}], ["orders", {verified, action: "connect"}]]);
  assert.deepEqual(await settings.status({feature: "shopify_products", verified}), {kind: "unknown", feature: "shopify_products"});
});

test("Orders resume returns to Products first when base access is missing", async () => {
  const settings = createPermissionSettings({availability, shopify: {
    afterReturn: async () => ({basePermissionState: "resume_setup", ordersPermissionState: "blocked_by_products"}),
  }});
  assert.deepEqual(await settings.status({feature: "shopify_orders", verified}),
    {kind: "status", feature: "shopify_orders", stage: "products_required"});
});

test("Klaviyo keeps the existing five scopes and treats pending account/cost setup as Resume, never another begin", async () => {
  const calls = [];
  const runtime = {
    config: {clientId: "synthetic-client", redirectUri: "https://embedded.adstable.app/auth/klaviyo/callback"},
    oauthBoundary: {begin: async args => { calls.push(args); return {state: "synthetic-state", pkceChallenge: "p".repeat(43)}; }},
    inspect: async () => ({state: "pending_account_selection", accounts: [{id: "private-account"}]}),
  };
  const settings = createPermissionSettings({providerRuntime: () => runtime});
  const result = await settings.connect({feature: "klaviyo", verified, action: "connect"});
  const target = new URL(result.authorizationUrl);
  assert.equal(target.searchParams.get("scope"), "accounts:read campaigns:read flows:read events:read metrics:read");
  assert.deepEqual(calls, [{installationAuthority: verified.installationAuthority, provider: "klaviyo"}]);
  assert.deepEqual(await settings.status({feature: "klaviyo", verified}), {kind: "status", feature: "klaviyo", stage: "select_account"});
  assert.equal(calls.length, 1);
});

test("invalid feature, absent authority and cancel are rejected without creating a provider", async () => {
  const settings = createPermissionSettings({providerRuntime: () => assert.fail()});
  await assert.rejects(settings.connect({feature: "unknown", verified, action: "connect"}));
  await assert.rejects(settings.connect({feature: "klaviyo", verified: {}, action: "connect"}));
  await assert.rejects(settings.connect({feature: "klaviyo", verified, action: "cancel"}));
});

test("permission/read errors propagate once with no alternate begin or retry", async () => {
  let calls = 0;
  const settings = createPermissionSettings({availability, providerRuntime: () => ({
    beginCombinedSetup: () => { calls++; throw new Error("native-failure"); },
  })});
  await assert.rejects(settings.connect({feature: "meta", verified, action: "connect"}), /native-failure/);
  assert.equal(calls, 1);
});

test("checking another feature cannot release an unknown pending Connect", async () => {
  const flow = createPermissionExplanationFlow({canRequest: () => true, request: () => { throw new Error(); }});
  const {session} = flow.open("klaviyo");
  flow.connect(session, () => {});
  await flow.afterHide(session);
  assert.equal(flow.statusObserved(session, "shopify_products"), false);
  assert.equal(flow.open("klaviyo"), null);
  assert.equal(flow.statusObserved(session, "klaviyo"), true);
  assert.ok(flow.open("klaviyo"));
});

test("native targets are provider-bound and stale/mismatched transport replies are rejected", () => {
  const pending = {requestId: "session-1", feature: "klaviyo"};
  const valid = {kind: "authorization", feature: "klaviyo", requestId: "session-1",
    authorizationUrl: "https://www.klaviyo.com/oauth/authorize?state=synthetic"};
  assert.equal(permissionResponseMatches(valid, pending), true);
  for (const invalid of [{...valid, requestId: "session-0"}, {...valid, feature: "meta"},
    {...valid, authorizationUrl: "https://evil.example/oauth/authorize"}, {...valid, kind: "connected"}]) {
    assert.equal(permissionResponseMatches(invalid, pending), false);
  }
  assert.equal(permissionAuthorizationTarget("meta", valid.authorizationUrl), null);
  assert.equal(permissionAuthorizationTarget("klaviyo", "https://secret@www.klaviyo.com/oauth/authorize"), null);
});

function loadRoute({authenticate = async () => verified, providerRuntime = () => assert.fail(), release, shopify = {}} = {}) {
  const sourceLocation = new URL("../app/routes/_admin.settings.tsx", import.meta.url);
  const require = createRequire(sourceLocation);
  const source = readFileSync(sourceLocation, "utf8");
  const output = ts.transpileModule(source, {compilerOptions: {jsx: ts.JsxEmit.ReactJSX,
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText;
  const exports = {};
  const imported = id => {
    if (id === "../shopify.server") return {authenticate: {admin: authenticate}, database: {}, providerTokenVault: {}, permissionSetup: shopify, permissionRelease: release};
    if (id === "../components/use-permission-settings") return {usePermissionSettings: () => assert.fail()};
    if (id === "../components/adstable-navigation") return {AdsTableNavigation: () => assert.fail()};
    if (id === "../components/product-access-removal") return {ProductAccessRemoval: () => assert.fail()};
    if (id === "../components/order-access-removal") return {OrderAccessRemoval: () => assert.fail()};
    if (id.endsWith("/shopify-route-authority.server.js")) return {resolveShopifyRouteAuthority: async ({request, authenticateAdmin}) => authenticateAdmin(request)};
    if (id.endsWith("/google-oauth-runtime.server.js")) return {createGoogleOAuthRuntime: providerRuntime};
    if (id.endsWith("/meta-oauth-runtime.server.js")) return {createMetaOAuthRuntime: providerRuntime};
    if (id.endsWith("/klaviyo-oauth-runtime.server.js")) return {createKlaviyoOAuthRuntime: providerRuntime, normalizeKlaviyoEstimatedSpend};
    return require(id);
  };
  new Function("require", "exports", output)(imported, exports);
  return exports;
}
const formRequest = (fields) => new Request("https://embedded.adstable.app/settings", {
  method: "POST", body: new URLSearchParams(fields),
});
const requestId = "00000000-0000-4000-8000-000000000001";

const productsOnly = {afterReturn: async () => ({basePermissionState: "permission_ready", ordersScopeState: "not_connected"})};
const productFlags = {ADSTABLE_SHOPIFY_PERMISSION_REQUESTS_ENABLED: "true", ADSTABLE_SHOPIFY_OPTIONAL_SCOPES_RELEASED: "true"};

test("A09.2–4 and A09.7 require a fresh Products grant before either provider start path", async () => {
  const release = readPermissionSetupRelease({...productFlags, ADSTABLE_GOOGLE_IDENTITY_OAUTH_ENABLED: "true", ADSTABLE_META_IDENTITY_OAUTH_ENABLED: "true"});
  let reads = 0, starts = 0;
  const route = loadRoute({release, shopify: {afterReturn: async args => {
    assert.equal(args.verified, verified);
    reads++;
    return {basePermissionState: "resume_setup"};
  }}, providerRuntime: () => { starts++; throw Error("Unexpected provider creation"); }});
  for (const feature of ["meta", "google_ads", "klaviyo"]) {
    const reply = await route.action({request: formRequest({intent: "permission_connect", feature, requestId})});
    assert.deepEqual(reply, {kind: "status", feature, stage: "products_required", requestId});
    const legacy = await route.action({request: formRequest({intent: "begin", provider: feature})});
    assert.deepEqual(legacy, {ok: false, provider: feature, code: "SHOPIFY_PRODUCTS_REQUIRED"});
  }
  assert.equal(starts, 0);
  assert.equal(reads, 6);
});

test("actual Settings action passes the server release into the native combined runtime exactly once", async () => {
  for (const [feature, key, authorizationUrl] of [
    ["google_ads", "ADSTABLE_GOOGLE_IDENTITY_OAUTH_ENABLED", "https://accounts.google.com/o/oauth2/v2/auth"],
    ["meta", "ADSTABLE_META_IDENTITY_OAUTH_ENABLED", "https://www.facebook.com/v26.0/dialog/oauth"],
  ]) {
    let starts = 0; const options = [];
    const route = loadRoute({shopify: productsOnly, release: readPermissionSetupRelease({...productFlags, [key]: "true"}), providerRuntime: input => {
      options.push(input);
      return {beginCombinedSetup: async () => { starts++; return {permissionProfile: "identity_v1", authorizationUrl}; }};
    }});
    const result = await route.action({request: formRequest({intent: "permission_connect", feature, requestId})});
    assert.deepEqual(result, {kind: "authorization", feature, authorizationUrl, requestId});
    assert.equal(starts, 1); assert.equal(options.length, 1);
    assert.equal(options[0].identityAuthorizationEnabled, true);
  }
});

test("actual Settings action authenticates before reading form or constructing provider runtimes", async () => {
  let formRead = false;
  const route = loadRoute({authenticate: async () => { throw new Error("unauthorized"); }});
  await assert.rejects(route.action({request: {formData: async () => { formRead = true; }}}), /unauthorized/);
  assert.equal(formRead, false);
});

test("actual Settings action cannot be forced to open a closed server gate through form flags", async () => {
  const route = loadRoute();
  for (const intent of ["permission_connect"]) {
    const reply = await route.action({request: formRequest({intent, feature: "google_ads", requestId,
      identityAuthorizationEnabled: "true", permissionProfile: "reporting_v1"})});
    assert.deepEqual(reply, {kind: "unavailable", feature: "google_ads", requestId});
  }
});

test("actual Settings action rejects an invalid feature and preserves authentication Responses", async () => {
  const route = loadRoute();
  const reply = await route.action({request: formRequest({intent: "permission_connect", feature: "__proto__", requestId})});
  assert.equal(reply.status, 400);
  const native = new Response(null, {status: 401, headers: {"X-Native-Test": "preserved"}});
  const blocked = loadRoute({authenticate: () => { throw native; }});
  await assert.rejects(blocked.action({request: formRequest({})}), error => error === native);
});

test("actual Settings action returns unknown without raw errors and never retries a failed Klaviyo begin", async () => {
  let attempts = 0;
  const route = loadRoute({shopify: productsOnly, release: readPermissionSetupRelease(productFlags), providerRuntime: () => ({oauthBoundary: {begin: async () => {
    attempts++; throw new Error("private-error-body");
  }}})});
  assert.deepEqual(await route.action({request: formRequest({intent: "permission_connect", feature: "klaviyo", requestId})}),
    {kind: "unknown", feature: "klaviyo", requestId});
  assert.equal(attempts, 1);
});

test("actual Google failure logs its allowlisted reason while client receives only unknown",async()=>{
  let attempts=0;const logs=[],saved=console.error;
  console.error=value=>logs.push(JSON.parse(value));
  try{
    const route=loadRoute({shopify:productsOnly,release:{availability:{google_ads:true,shopify_products:true}},providerRuntime:()=>({beginCombinedSetup:async()=>{
      attempts++;throw Object.assign(new Error("IDENTITY_OAUTH_DISCONNECT_INCOMPLETE"),{detail:"SECRET",token:"SECRET"});
    }})});
    const reply=await route.action({request:formRequest({intent:"permission_connect",feature:"google_ads",requestId})});
    assert.deepEqual(reply,{kind:"unknown",feature:"google_ads",requestId});assert.equal(attempts,1);
    assert.deepEqual(logs,[{event:"adstable_permission_error",code:"IDENTITY_OAUTH_DISCONNECT_INCOMPLETE",feature:"google_ads",intent:"permission_connect",requestId}]);
    assert.doesNotMatch(JSON.stringify([reply,logs]),/SECRET/);
  }finally{console.error=saved;}
});

test("permission actions do not implicitly rerun existing provider loaders", () => {
  const route = loadRoute();
  for (const intent of ["permission_connect", "permission_status", "permission_revoke_products", "permission_select_accounts", "permission_select_reporting"]) {
    assert.equal(route.shouldRevalidate({formData: new URLSearchParams({intent}), defaultShouldRevalidate: true}), false);
  }
  assert.equal(route.shouldRevalidate({formData: new URLSearchParams({intent: "select"}), defaultShouldRevalidate: true}), true);
  for (const code of ["KLAVIYO_ESTIMATED_SPEND_INVALID", "KLAVIYO_SETUP_FAILED"]) {
    assert.equal(route.shouldRevalidate({formData: new URLSearchParams({intent: "complete_klaviyo"}),
      actionResult: {ok: false, provider: "klaviyo", code}, defaultShouldRevalidate: true}), false);
  }
});

test("actual Settings loader keeps pending broader grants in bound account selection", async () => {
  const route = loadRoute({providerRuntime: () => ({inspect: async () => ({state: "pending_account_selection",
    pending: {connectionId: "connection", version: 2, scopes: ["catalog_management", "https://www.googleapis.com/auth/content"]},
    accounts: [{id: "123", name: "Shop", currency: "USD", timezone: "UTC"}],
  })})});
  const result = await route.loader({request: new Request("https://embedded.adstable.app/settings")});
  assert.equal(result.view, "combined");
  assert.equal(result.meta.view, "combined");
  assert.equal(result.permissionAvailability.google_ads, false);
  assert.equal(result.permissionAvailability.meta, false);
});

test("removed catalog actions reject before constructing any provider runtime", async () => {
  let calls = 0;
  const route = loadRoute({providerRuntime: () => {calls++; assert.fail("Removed action must do no I/O");}});
  for (const intent of ["permission_discover_assets", "permission_verify_assets"]) {
    const reply = await route.action({request: formRequest({intent, feature: "meta", requestId,
      merchantId: "99", businessId: "88", catalogId: "77"})});
    assert.equal(reply.status, 400);
  }
  assert.equal(calls, 0);
});

test("single and multiple connected accounts return to the existing reporting view without catalog work", async () => {
  for (const count of [1, 3]) {
    let reads = 0;
    const accounts = Array.from({length: count}, (_, i) => ({id: String(123 + i), name: `Shop ${i}`,
      currency: "USD", timezone: "UTC"}));
    const route = loadRoute({providerRuntime: () => ({inspect: async () => {
      reads++;
      return {state: "connected", connection: {reportingAccountId: accounts[0].id, accounts,
        grantedScopes: ["catalog_management", "https://www.googleapis.com/auth/content"]}};
    }})});
    const result = await route.loader({request: new Request("https://embedded.adstable.app/settings")});
    assert.equal(result.view, "connected");
    assert.equal(result.meta.view, "connected");
    assert.equal(result.reportingAccountId, accounts[0].id);
    assert.equal(result.meta.reportingAccountId, accounts[0].id);
    assert.equal(result.accounts.length, count);
    assert.equal(reads, 3); // Existing Google/Meta/Klaviyo inspect only; no asset reader exists in fixture.
  }
});

test("connected Google/Meta loaders prepare public disconnect bindings and reject a changed connection", async () => {
  for (const changed of [false, true]) {
    let reads = 0;
    const accounts = [{id: "one", name: "First"}, {id: "two", name: "Second"}];
    const route = loadRoute({release: readPermissionSetupRelease({ADSTABLE_GOOGLE_IDENTITY_OAUTH_ENABLED: "true", ADSTABLE_META_IDENTITY_OAUTH_ENABLED: "true"}),
      providerRuntime: () => ({inspect: async () => ({state: "connected", connection: {
        connectionId: "connection", credentialId: "PRIVATE-CREDENTIAL", accounts, reportingAccountId: "one",
      }}), combinedSetup: {reconcile: async ({installationAuthority}) => {
        reads++; assert.equal(installationAuthority, verified.installationAuthority);
        return {setupResumeAction: "reporting_selected", connectionId: changed ? "replacement" : "connection",
          connectionVersion: 7, accounts, reportingAccountId: "one", credentialId: "MUST-NOT-LEAVE"};
      }}})});
    const result = await route.loader({request: new Request("https://embedded.adstable.app/settings")});
    assert.equal(reads, 2);
    for (const provider of [result, result.meta]) {
      assert.equal(provider.view, changed ? "error" : "connected");
      if (!changed) assert.deepEqual(provider.connectionBinding, {connectionId: "connection", version: 7});
    }
    assert.doesNotMatch(JSON.stringify(result), /PRIVATE-CREDENTIAL|MUST-NOT-LEAVE/);
  }
});

// Use the real production Router Single Fetch pipeline, not only boundary.headers
// in isolation: a leaf action error has its own header aggregation in .data requests.
function settingsHttpHandler(route) {
  return createRequestHandler({
    entry: {module: {default: () => assert.fail("data request must not render a document"),
      handleError: () => assert.fail("unexpected Router server error")}},
    routes: {
      root: {id: "root", path: "", module: {default: () => null}},
      "routes/_admin": {id: "routes/_admin", parentId: "root", module: {
        default: () => null, ErrorBoundary: () => null, headers: boundary.headers,
      }},
      "routes/_admin.settings": {id: "routes/_admin.settings", parentId: "routes/_admin",
        path: "settings", module: {...route, loader: () => null}},
    },
    assets: {version: "synthetic", routes: {}, entry: {module: "synthetic", imports: []}},
    publicPath: "/", assetsBuildDirectory: "synthetic", basename: "/", future: {},
    ssr: true, isSpaMode: false, prerender: [],
    routeDiscovery: {mode: "initial", manifestPath: "/__manifest"},
  }, "production");
}
const reauthorizeHeader = "X-Shopify-API-Request-Failure-Reauthorize-Url";
const shopifyRelease = readPermissionSetupRelease({ADSTABLE_SHOPIFY_PERMISSION_REQUESTS_ENABLED: "true",
  ADSTABLE_SHOPIFY_OPTIONAL_SCOPES_RELEASED: "true"});
const settingsDataRequest = feature => new Request("https://embedded.adstable.app/settings.data", {
  method: "POST", body: new URLSearchParams({intent: "permission_connect", feature, requestId}),
});

test("real Settings .data returns fixed App Bridge preparation without a full-page redirect", async () => {
  for(const [feature,method,scope] of [["shopify_products","prepareProducts","read_products"],["shopify_orders","prepareOrders","read_orders"]]){
    let calls=0;const binding={shopId:"gid://shopify/Shop/123",appInstallationId:"gid://shopify/AppInstallation/9",installGeneration:2};
    const route=loadRoute({release:shopifyRelease,shopify:{[method]:async()=>{calls++;return{outcome:"scope_request_prepared",scope,binding};}}});
    const response=await settingsHttpHandler(route)(settingsDataRequest(feature));
    assert.equal(response.status,200);assert.equal(response.headers.get(reauthorizeHeader),null);assert.equal(calls,1);
    const body=await response.text();assert.ok(body.includes("scope_request"));assert.ok(body.includes(scope));
  }
});

test("Settings .data never invents a redirect or permission success for ordinary auth failures", async () => {
  for (const status of [401, 403]) {
    const route = loadRoute({authenticate: async () => {throw new Response(null, {status});}});
    const response = await settingsHttpHandler(route)(settingsDataRequest("shopify_products"));
    assert.equal(response.status, status);
    assert.equal(response.headers.get(reauthorizeHeader), null);
    await response.text();
  }
});

test("Settings .data keeps normal permission status as data without redirecting or re-requesting", async () => {
  let calls = 0;
  const route = loadRoute({release: shopifyRelease, shopify: {prepareProducts: async () => {
    calls++; return {basePermissionState: "permission_ready", ordersPermissionState: "not_connected"};
  }}});
  const response = await settingsHttpHandler(route)(settingsDataRequest("shopify_products"));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get(reauthorizeHeader), null);
  assert.equal(calls, 1);
  const body = await response.text();
  assert.ok(body.includes("review_setup"));
});

test("actual Settings loader reads fresh Products permission once without starting OAuth", async () => {
  for (const [nativeState, expected] of [["permission_ready", "ready"], ["resume_setup", "missing"], ["failure", "unknown"]]) {
    let reads = 0;
    const owner = {...verified, identity: {shop: {shopId: "gid://shopify/Shop/123"}}};
    const route = loadRoute({release: shopifyRelease, authenticate: async () => owner,
      providerRuntime: () => ({inspect: async () => ({state: "disconnected"})}),
      shopify: {afterReturn: async ({verified: current}) => {
        assert.equal(current, owner); reads++;
        if (nativeState === "failure") throw new Error("private detail");
        return {basePermissionState: nativeState};
      }, prepareProducts: () => assert.fail("loader must never request consent")},
    });
    const reply = await route.loader({request: new Request("https://embedded.adstable.app/settings")});
    assert.equal(reply.shopifyProductAccess, expected);
    assert.equal(reply.shopifyPermissionOwner, "gid://shopify/Shop/123");
    assert.equal(reads, 1);
  }
});

test("actual Settings Products removal uses only authenticated fixed runtime and sanitizes failure", async () => {
  for (const failure of [false, true]) {
    let mutations = 0;
    const route = loadRoute({release: shopifyRelease, shopify: {revokeProducts: async args => {
      mutations++; assert.equal(args.verified, verified); assert.equal(args.action, "revoke");
      if (failure) throw Error("SECRET_TOKEN");
      return {basePermissionState: "resume_setup"};
    }}});
    const reply = await route.action({request: formRequest({intent: "permission_revoke_products", feature: "shopify_products", requestId, scopes: "read_orders"})});
    assert.deepEqual(reply, failure ? {kind: "unknown", feature: "shopify_products", requestId}
      : {kind: "status", feature: "shopify_products", stage: "request_permissions", requestId});
    assert.equal(mutations, 1);
    const wrong = await route.action({request: formRequest({intent: "permission_revoke_products", feature: "shopify_orders", requestId})});
    assert.equal(wrong.kind, "unknown"); assert.equal(mutations, 1);
  }
  const closed = loadRoute({shopify: {revokeProducts: () => assert.fail()}});
  assert.equal((await closed.action({request: formRequest({intent: "permission_revoke_products", feature: "shopify_products", requestId})})).kind, "unavailable");
});

test("actual Orders action uses only fixed revokeOrders and never Products or provider adapters", async () => {
  let orders=0;
  const route=loadRoute({release:shopifyRelease,shopify:{revokeOrders:async args=>{
    orders++;assert.equal(args.action,"revoke");assert.equal(args.verified,verified);
    return {ordersScopeState:"not_connected",basePermissionState:"permission_ready"};
  },revokeProducts:()=>assert.fail()}});
  const result=await route.action({request:formRequest({intent:"permission_revoke_orders",feature:"shopify_orders",requestId,scopes:"read_products"})});
  assert.deepEqual(result,{kind:"status",feature:"shopify_orders",stage:"request_permissions",requestId});assert.equal(orders,1);
  const wrong=await route.action({request:formRequest({intent:"permission_revoke_orders",feature:"shopify_products",requestId})});
  assert.equal(wrong.kind,"unknown");assert.equal(orders,1);
});

test("actual Settings loader reads granted Products/Orders once and does not request orders", async()=>{
  let reads=0;
  const route=loadRoute({release:shopifyRelease,providerRuntime:()=>({inspect:async()=>({state:"disconnected"})}),shopify:{afterReturn:async()=>{
    reads++;return{basePermissionState:"permission_ready",ordersScopeState:"permission_ready"};
  },prepareOrders:()=>assert.fail()}});
  const result=await route.loader({request:new Request("https://embedded.adstable.app/settings")});
  assert.equal(result.shopifyProductAccess,"ready");assert.equal(result.shopifyOrderAccess,"ready");assert.equal(reads,1);
});

for(const mode of ["valid","foreign_shop","stale_generation","new_app_installation","foreign_result_shop","new_result_generation"]){
  test(`App Bridge readback ${mode} uses current server authority instead of browser grant claims`,async()=>{
    const binding={shopId:"gid://shopify/Shop/123",appInstallationId:"gid://shopify/AppInstallation/9",installGeneration:2};
    let reads=0;
    const settings=createPermissionSettings({availability,shopify:{afterReturn:async()=>{
      reads++;return{...binding,...(mode==="new_app_installation"?{appInstallationId:"gid://shopify/AppInstallation/10"}:{}),...(mode==="foreign_result_shop"?{shopId:"gid://shopify/Shop/456"}:{}),...(mode==="new_result_generation"?{installGeneration:3}:{}),basePermissionState:"permission_ready"};
    }},providerRuntime:()=>assert.fail()});
    const expected={...binding,...(mode==="foreign_shop"?{shopId:"gid://shopify/Shop/456"}:{}),...(mode==="stale_generation"?{installGeneration:1}:{})};
    const run=()=>settings.status({feature:"shopify_products",verified,expectedScopeBinding:expected});
    if(mode==="valid")assert.deepEqual(await run(),{kind:"status",feature:"shopify_products",stage:"review_setup"});
    else await assert.rejects(run(),/SCOPE_BINDING/);
    assert.equal(reads,["foreign_shop","stale_generation"].includes(mode)?0:1);
  });
}

test("actual Settings action checks scope binding after an App Bridge result without accepting browser status",async()=>{
  const expected={shopId:"gid://shopify/Shop/123",appInstallationId:"gid://shopify/AppInstallation/9",installGeneration:2};
  const route=loadRoute({release:shopifyRelease,shopify:{afterReturn:async()=>({...expected,basePermissionState:"resume_setup"})}});
  const result=await route.action({request:formRequest({intent:"permission_status",feature:"shopify_products",requestId,expectedScopeBinding:JSON.stringify(expected),result:"granted-all",granted:"read_products"})});
  assert.deepEqual(result,{kind:"status",feature:"shopify_products",stage:"request_permissions",requestId});
});

test("Shopify Connect diagnostics log only exact known server failures without raw details",async()=>{
  const {logPermissionFailure}=await import("../app/lib/server-error-log.server.js");
  const logs=[],saved=console.error;console.error=value=>logs.push(JSON.parse(value));
  try{
    for(const code of ["SHOPIFY_SETUP_OPTIONAL_SCOPE_NOT_DEPLOYED","SHOPIFY_PERMISSION_SCOPES_READ_FAILED","SECRET_PRIVATE_ERROR"]){
      logPermissionFailure({feature:"shopify_products",intent:"permission_connect",requestId,error:Object.assign(new Error(code),{details:{token:"SECRET"},cause:Error("SECRET")})});
    }
    assert.deepEqual(logs.map(x=>x.code),["SHOPIFY_SETUP_OPTIONAL_SCOPE_NOT_DEPLOYED","SHOPIFY_PERMISSION_SCOPES_READ_FAILED","PERMISSION_OPERATION_UNCONFIRMED"]);
    assert.doesNotMatch(JSON.stringify(logs),/SECRET|token|cause/);
  }finally{console.error=saved;}
});

for (const path of ["merchant", "reporting"]) {
  test("C07.33 keeps the current Google pair during refresh and accepts a verified retry via " + path, async () => {
    const current = {
      setupResumeAction:"reporting_selected", connectionId:"connection", connectionVersion:7,
      accounts:[{id:"123",name:"Silver"},{id:"456",name:"Gold"}],
      reportingAccountId:"123", merchant:{selectionId:"8",id:"91",name:"Silver Jewelry"},
    };
    const next = {...current,reportingAccountId:path === "merchant" ? "123" : "456",
      merchant:{selectionId:"9",id:"92",name:"Gold Jewelry"}};
    let active = current, busy = true;
    const change = async () => {
      if (busy) return {stage:"refresh_in_progress"};
      active = next;
      return path === "merchant" ? {stage:"verified",selectionId:"9"}
        : {connectionId:"connection",reportingAccountId:"456",merchantId:"92",selectionId:"9"};
    };
    const settings = createPermissionSettings({availability,providerRuntime:()=>({
      combinedSetup:{reconcile:async()=>active},manageMerchant:change,changeReporting:change,
    })});
    const args = {feature:"google_ads",verified,merchantId:"92",selectionId:"8",
      expected:{connectionId:"connection",version:7}};
    const submit = () => path === "merchant" ? settings.merchant(args)
      : settings.manage({...args,operation:"reporting",reportingAccountId:"456"});
    const paused = await submit();
    assert.equal(paused.merchantError,"refresh_in_progress");
    assert.equal(paused.connection.reportingAccountId,"123");
    assert.deepEqual(paused.connection.merchant,current.merchant);
    busy = false;
    const retry = await submit();
    assert.equal(retry.merchantError,undefined);
    assert.deepEqual(retry.connection.merchant,next.merchant);
    assert.equal(retry.connection.reportingAccountId,next.reportingAccountId);
  });
}

test("F03.5–7 stale setup forms cannot write when Products is missing or cannot be verified", async () => {
  const release = readPermissionSetupRelease({...productFlags, ADSTABLE_GOOGLE_IDENTITY_OAUTH_ENABLED: "true",
    ADSTABLE_META_IDENTITY_OAUTH_ENABLED: "true"});
  for (const missing of [true, false]) {
    let reads = 0, runtimes = 0;
    const route = loadRoute({release, shopify: {afterReturn: async ({verified: authority}) => {
      assert.equal(authority, verified);
      reads++;
      if (!missing) throw new Error("SHOPIFY_TEMPORARY");
      return {basePermissionState: "resume_setup"};
    }}, providerRuntime: () => { runtimes++; throw new Error("UNEXPECTED_RUNTIME"); }});
    for (const feature of ["meta", "google_ads"]) {
      const steps = ["permission_select_accounts", "permission_select_reporting"];
      if (feature === "google_ads") steps.push("permission_select_merchant");
      for (const intent of steps) {
        const reply = await route.action({request: formRequest({intent, feature, requestId})});
        assert.deepEqual(reply, missing ? {kind: "status", feature, stage: "products_required", requestId}
          : {kind: "unknown", feature, requestId});
      }
      for (const intent of ["select", "finish_reporting"]) {
        const reply = await route.action({request: formRequest({intent, provider: feature})});
        assert.deepEqual(reply, {ok: false, provider: feature, code: "SHOPIFY_PRODUCTS_REQUIRED"});
      }
    }
    const reply = await route.action({request: formRequest({intent: "complete_klaviyo", provider: "klaviyo",
      estimatedSpend: "90", billingCurrency: "USD"})});
    assert.deepEqual(reply, {ok: false, provider: "klaviyo", code: "SHOPIFY_PRODUCTS_REQUIRED"});
    assert.equal(reads, 10);
    assert.equal(runtimes, 0);
  }
});

test("F03 and E10.10 never parse a Settings form after failed authentication", async () => {
  let reads = 0, runtimes = 0;
  const failure = new Error("session unavailable");
  const route = loadRoute({authenticate: async () => { throw failure; },
    providerRuntime: () => { runtimes++; throw new Error("unexpected runtime"); }});
  function submission(fields, search = "") {
    const request = formRequest(fields);
    const post = new Request(request.url + search, request);
    const parse = post.formData.bind(post);
    post.formData = () => { reads++; return parse(); };
    return post;
  }
  for (const feature of ["shopify_products", "meta", "google_ads", "klaviyo"]) {
    const request = submission({intent: "permission_connect", feature, requestId});
    await assert.rejects(route.action({request}), err => err === failure);
    assert.equal(request.bodyUsed, false);
  }
  const status = {provider: "klaviyo", intent: "check_klaviyo_spend"};
  const hint = "?check_klaviyo_spend=1";
  for (const fields of [status, {provider: "klaviyo", intent: "update_klaviyo_spend", estimatedSpend: "120"}]) {
    const request = submission(fields, hint);
    assert.deepEqual(await route.action({request}),
      {ok: false, provider: "klaviyo", code: "KLAVIYO_SPEND_UPDATE_UNCONFIRMED"});
    assert.equal(request.bodyUsed, false);
  }
  const native = new Response(null, {status: 401});
  const expired = loadRoute({authenticate: async () => { throw native; }});
  await assert.rejects(expired.action({request: submission(status, hint)}), err => err === native);
  assert.equal(reads, 0);
  assert.equal(runtimes, 0);
});
