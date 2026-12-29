import assert from "node:assert/strict";
import test from "node:test";
import {createGoogleOAuthRuntime} from "../app/lib/oauth/google-oauth-runtime.server.js";
import {createMetaOAuthRuntime} from "../app/lib/oauth/meta-oauth-runtime.server.js";
import {oauthInstallationAuthority, OAUTH_CALLBACK_URIS} from "../app/lib/oauth/oauth-transaction.server.js";
import {oauthPermissionScopes} from "../app/lib/oauth/oauth-permission-profile.server.js";
import {stampGoogleIdentityCredential} from "../app/lib/oauth/google-identity-credential.server.js";
import {createCombinedSetupAccounts} from "../app/lib/oauth/combined-setup-accounts.server.js";
import {createPermissionSettings} from "../app/lib/shopify/permission-settings.server.js";

const id = n => `${String(n).repeat(8)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`;
const owner = oauthInstallationAuthority({workspaceId: id(1), installGeneration: 2, status: "active"});
const now = () => new Date("2026-10-29T12:00:00.000Z");

for(const provider of ["google_ads","meta"])test(`${provider}: status read of clean disconnected connection offers explicit permissions without token/HTTP/write`,async()=>{
  let current={connectionId:id(2),version:42,status:"disconnected",credentialId:null,disconnectedAt:"2026-10-31T09:58:00.000Z"};
  const setup=createCombinedSetupAccounts({provider,enabled:true,lifecycle:{loadCurrent:async()=>current},
    tokenVault:new Proxy({}, {get(){assert.fail("no old credential read");}}),
    runtime:{select(){assert.fail("no selection write");},inspect(){assert.fail("no provider discovery");}}});
  const result=await setup.inspect({installationAuthority:owner});
  assert.equal(result.setupResumeAction,"request_permissions");assert.equal(result.connectionState,"disconnected");
  assert.equal(result.setupComplete,false);assert.deepEqual(result.accounts,[]);
  await assert.rejects(setup.select({installationAuthority:owner,selectedAccountIds:["123"],expectedConnection:{connectionId:id(2),version:42}}),/SELECTION_STATE_INVALID/);
  current={...current,credentialId:id(3)};
  await assert.rejects(setup.inspect({installationAuthority:owner}),/DISCONNECT_INCOMPLETE/);
  current={...current,status:"disconnect_pending",disconnectedAt:null};
  await assert.rejects(setup.inspect({installationAuthority:owner}),/LIFECYCLE_UNAVAILABLE/);
});

// Real runtimes, repositories and native validators; only I/O is synthetic.
function harness(provider, options = {}) {
  let status = options.status ?? "pending_account_selection", version = 7, credential = id(4);
  let selected = options.selected ?? [], reporting = options.reporting ?? null;
  let draft;
  const reads = [], calls = [], writes = [];
  const accounts = ["123", "456"].map(value => ({id: provider === "meta" ? `act_${value}` : value, name: `Shop ${value}`}));
  const scopes = options.partial ? [oauthPermissionScopes(provider, "identity_v1")[0]] : oauthPermissionScopes(provider, "identity_v1");
  let token = provider === "google_ads" ? stampGoogleIdentityCredential({access_token: "secret-access",
    refresh_token: "secret-refresh", scope: oauthPermissionScopes(provider, "identity_v1").join(" "), expires_in: 3600},
    options.expiredGoogle ? () => new Date(now().valueOf() - 3601000) : now)
    : {access_token: "secret-access", scopes, expires_at: "2026-10-29T13:00:00.000Z", permission_profile: "identity_v1"};
  if (options.partial && provider === "google_ads") token = {...token, scope: scopes.join(" ")};
  if (options.excluded) token = {...token, setupExcludedRootIds: options.excluded};
  if (options.legacy) token = {...token, permission_profile: "reporting_v1"};
  const row = () => ({connection_id: id(2), connection_version: version, lifecycle_status: status,
    credential_id: credential, granted_scopes: scopes, accounts: selected.map(value => accounts.find(a => a.id === value)),
    connected_account_count: selected.length || null, reporting_account_id: reporting});
  const database = {async query(sql, values) {
    reads.push(sql);
    if (sql.includes("load_provider_connection_lifecycle_by_owner")) {
      assert.deepEqual(values, [owner.workspaceId, owner.installGeneration, provider]);
      return {rows: options.absent ? [] : [row()]};
    }
    if (sql.includes("load_provider_connection_lifecycle(")) return {rows: [row()]};
    if (sql.includes("transition_provider_connection_lifecycle(")) {
      assert.deepEqual(values.slice(1,7), [id(2), owner.workspaceId, owner.installGeneration, "meta", version, "reauthorization_required"]);
      status = values[6];
      version++;
      writes.push(status);
      return {rows: [row()]};
    }
    if (sql.includes("load_provider_account_authority")) {
      if (options.authorityReadError) throw Error("READ_FAILED");
      const persisted = row();
      if (options.authorityWrongAccount) persisted.reporting_account_id = "unavailable";
      if (options.authorityWrongConnection) persisted.connection_id = id(6);
      if (options.authorityWrongCredential) persisted.credential_id = id(6);
      if (options.authorityWrongInventory) persisted.accounts = [];
      if (options.changedDuringAuthorityRead) version++;
      return {rows: status === "connected" && !options.authorityMissing ? [persisted] : []};
    }
    if (sql.includes("load_pending_reporting_account_selection")) return {rows: status === "pending_account_selection" && selected.length > 1 ? [row()] : []};
    if (sql.includes("load_pending_provider_account_selection")) {
      if (options.changedBeforeSelection) version++;
      return {rows: status === "pending_account_selection" && !selected.length ? [row()] : []};
    }
    if (sql.includes("current_google_merchant")) return {rows:[]};
    if (sql.includes("pending_google_merchant")) return {rows:draft ? [draft] : []};
    const merchantSave = sql.includes("save_google_merchant_setup");
    if (merchantSave) {
      assert.equal(provider,"google_ads");
      assert.equal(values[3],version);
      const proof=JSON.parse(values[6]);
      version++;
      if(proof.stage!=="verified"){
        draft={advertiser_id:values[4],stage:proof.stage,choices:proof.choices};
        writes.push("pending");
        return {rows:[row()]};
      }
      assert.equal(proof.link,"customers/"+values[4]+"/productLinks/"+proof.id);
      if(values[5]) selected=[JSON.parse(values[5]).id];
      writes.push(values[5] ? "accounts" : "reporting");
      reporting=values[4]; status="connected"; draft=null;
    } else if (sql.includes("complete_pending_provider_account_selection")) {
      writes.push("accounts");
      assert.equal(values[3], version);
      selected = JSON.parse(values[4]).map(a => a.id); version++;
      status = selected.length === 1 ? "connected" : "pending_account_selection";
      reporting = selected.length === 1 ? selected[0] : null;
    } else if (sql.includes("complete_pending_reporting_account_selection")) {
      writes.push("reporting"); assert.equal(values[3], version);
      reporting = values[4]; status = "connected"; version++;
    } else throw Error("UNEXPECTED_DATABASE_OPERATION");
    if (options.writeError) throw Error("WRITE_ACK_LOST");
    // Mirror the actual SQL return columns; never fabricate reporting_account_id
    // on complete_pending_provider_account_selection.
    const receipt = {connection_id: id(2), lifecycle_status: status, connection_version: version,
      ...(sql.includes("complete_pending_provider_account_selection") || (merchantSave && values[5])
        ? {connected_account_count: selected.length} : {reporting_account_id: reporting})};
    if (options.receiptMismatch) receipt.connection_version++;
    if (options.receiptWrongAccount) receipt.reporting_account_id = "unavailable";
    if (options.receiptWrongCount) receipt.connected_account_count = 3;
    if (options.changedAfterWrite) credential = id(5);
    return {rows: [receipt]};
  }};
  const unexpectedOAuth = async () => {throw Error("UNEXPECTED_OAUTH_EXCHANGE");};
  const tokenVault = {assertReady: unexpectedOAuth, store: unexpectedOAuth, take: unexpectedOAuth, remove: unexpectedOAuth,
    async loadProviderTokenSet(input) {
    assert.equal(input.provider, provider); assert.deepEqual(input.installationAuthority, owner);
    assert.equal(input.credentialId, credential);
    if (options.changedDuringVault) version++;
    return token;
  }};
  const fetchFn = async (address,init) => {
    calls.push(address);
    if (options.providerError) return new Response("{}", {status: 503});
    if (options.changedDuringNative) version++;
    if (provider === "google_ads" && address.includes("merchantapi.googleapis.com")) {
      const accountId=address.split("/accounts/").at(-1).split("/")[0];
      if(address.includes("/products/v1/")) return Response.json({}, {status:options.denied ? 403 : 200});
      return Response.json({accountId,name:"accounts/"+accountId,accountName:"Silver Jewelry"});
    }
    if (provider==="google_ads" && init?.body?.includes("FROM product_link")) {
      const target=address.split("/customers/")[1].split("/")[0];
      return Response.json({results:(options.merchants??["777"]).map(mid=>({productLink:{
        type:"MERCHANT_CENTER",productLinkId:mid,resourceName:"customers/"+target+"/productLinks/"+mid,
        merchantCenter:{merchantCenterId:mid}}}))});
    }
    const body = provider === "google_ads"
      ? address.includes("listAccessibleCustomers") ? {resourceNames: ["customers/123", "customers/456", ...(options.excluded ?? []).map(id => "customers/" + id)]}
        : {results: accounts.map(a => ({customerClient: {id: a.id, descriptiveName: a.name, level: 0, manager: false}}))}
      : address.includes("debug_token") ? {data: {app_id: "123", is_valid: !options.invalidMetaGrant, scopes, expires_at: 1893456000}}
        : {data: accounts};
    return new Response(JSON.stringify(body), {status: 200});
  };
  const environment = provider === "google_ads" ? {GOOGLE_ADS_OAUTH_CLIENT_ID: "client", GOOGLE_ADS_OAUTH_CLIENT_SECRET: "secret", GOOGLE_ADS_OAUTH_REDIRECT_URI: OAUTH_CALLBACK_URIS.google_ads}
    : {META_APP_ID: "123", META_APP_SECRET: "secret", META_GRAPH_VERSION: "v26.0", META_OAUTH_REDIRECT_URI: OAUTH_CALLBACK_URIS.meta};
  const runtime = (provider === "google_ads" ? createGoogleOAuthRuntime : createMetaOAuthRuntime)({database,
    tokenVault, environment, now, fetchFn, identityAuthorizationEnabled: options.enabled ?? true});
  return {runtime, setup: runtime.combinedSetup, reads, calls, writes, fetchFn};
}
function incomplete(result, action) {
  assert.equal(result.setupComplete, false); assert.equal(result.setupState, "resume_setup");
  assert.equal(result.setupResumeAction, action);
  assert.doesNotMatch(JSON.stringify(result), /secret-|credentialId|access_token|refresh_token|scope|verifiedAt/);
}
test("B09.8: expired Google access before account selection or at reporting save asks for consent without writes", async () => {
  for (const selected of [[], ["123", "456"]]) {
    const h = harness("google_ads", {expiredGoogle: true, selected});
    const settings = createPermissionSettings({availability: {google_ads: true}, providerRuntime: () => h.runtime});
    const input = {feature: "google_ads", verified: {installationAuthority: owner, context: {}}};
    const prompt = {kind: "status", feature: "google_ads", stage: "request_permissions"};
    const status = await settings.status(input);
    if (selected.length) assert.equal(status.stage, "select_reporting_account");
    else assert.deepEqual(status, prompt);
    const reply = await settings.select({...input, expected: {connectionId: id(2), version: 7},
      operation: selected.length ? "reporting" : "accounts", reportingAccountId: "123", selectedAccountIds: ["123"]});
    assert.deepEqual(reply, prompt);
    assert.deepEqual(h.calls, []);
    assert.deepEqual(h.writes, []);
  }
});

test("G03.2: invalid connected Meta token persists reauthorization before another read", async () => {
  const h = harness("meta", {status:"connected", invalidMetaGrant:true, selected:["act_123"], reporting:"act_123"});
  for (let i=0; i<2; i++) {
    const result = await h.setup.inspect({installationAuthority: owner});
    incomplete(result, "request_permissions");
    assert.equal(result.connectionState, "reauthorization_required");
  }
  assert.deepEqual(h.writes, ["reauthorization_required"]);
  assert.equal(h.calls.length, 1);
  assert.match(h.calls[0], /debug_token/);
});

test("B09.8: invalid pending Meta grant resumes at the permission explanation without selecting or writing", async () => {
  for (const selected of [[], ["act_123", "act_456"]]) {
    const h = harness("meta", {invalidMetaGrant: true, selected});
    const result = await h.setup.inspect({installationAuthority: owner});
    incomplete(result, "request_permissions");
    assert.equal(result.connectionState, "pending_account_selection");
    assert.deepEqual(result.accounts, []);
    assert.equal(h.calls.length, 1);
    assert.match(h.calls[0], /debug_token/);
    assert.deepEqual(h.writes, []);
  }
});

for (const provider of ["google_ads", "meta"]) {
  const first = provider === "meta" ? "act_123" : "123", second = provider === "meta" ? "act_456" : "456";
  test(`${provider}: broader grant context cannot use an unbound legacy selection entry`, async () => {
    const h = harness(provider);
    await assert.rejects(h.runtime.select({installationAuthority: owner, selectedAccountIds: [first]}), /BOUND_ENTRY_REQUIRED/);
    assert.deepEqual(h.calls, []); assert.deepEqual(h.writes, []);
  });
  test(`${provider}: displayed stale version stops before native discovery or selection write`, async () => {
    const h = harness(provider);
    await assert.rejects(h.setup.select({installationAuthority: owner, selectedAccountIds: [first],
      expectedConnection: {connectionId: id(2), version: 6}}), /CONNECTION_CHANGED/);
    assert.deepEqual(h.calls, []); assert.deepEqual(h.writes, []);
  });
  test(`${provider}: displayed binding is captured before the first await`, async () => {
    const h = harness(provider), expectedConnection = {connectionId: id(2), version: 7};
    const pending = h.setup.select({installationAuthority: owner, selectedAccountIds: [first], expectedConnection});
    expectedConnection.version = 6;
    incomplete(await pending, "reporting_selected");
    assert.deepEqual(h.writes, ["accounts"]);
  });
  test(`${provider}: combined account entry stays closed, caller cannot enable it`, async () => {
    const h = harness(provider, {enabled: false});
    for (const [method, fields] of [["inspect", {}], ["select", {selectedAccountIds: [first]}], ["finishReporting", {reportingAccountId: first}]]) {
      await assert.rejects(h.setup[method]({installationAuthority: owner, ...fields, enabled: true}), /START_DISABLED/);
    }
    assert.deepEqual(h.reads, []); assert.deepEqual(h.calls, []); assert.deepEqual(h.writes, []);
  });
  test(`${provider}: one account selection and reopening end at reporting selection without a catalog step`, async () => {
    const h = harness(provider);
    incomplete(await h.setup.inspect({installationAuthority: owner}), "select_account");
    const result = await h.setup.select({installationAuthority: owner, selectedAccountIds: [first], setupComplete: true,
      assetVerified: true, provider: "other", permissionProfile: "reporting_v1"});
    incomplete(result, "reporting_selected"); assert.equal(result.connectionState, "connected");
    assert.equal(result.reportingAccountId, first); assert.equal(result.connectionVersion, 8);
    incomplete(await h.setup.inspect({installationAuthority: owner}), "reporting_selected");
    assert.deepEqual(h.writes, ["accounts"]);
  });
  test(`${provider}: multiple accounts require reporting selection without a new OAuth exchange`, async () => {
    const h = harness(provider);
    incomplete(await h.setup.select({installationAuthority: owner, selectedAccountIds: [first, second]}), "select_reporting_account");
    const pending = await h.setup.inspect({installationAuthority: owner});
    incomplete(pending, "select_reporting_account"); assert.equal(pending.connectionState, "pending_account_selection");
    assert.deepEqual(pending.accounts, [{id: first, name: "Shop 123"}, {id: second, name: "Shop 456"}]);
    incomplete(await h.setup.finishReporting({installationAuthority: owner, reportingAccountId: second}), "reporting_selected");
    assert.deepEqual(h.writes, ["accounts", "reporting"]);
    assert.ok(h.calls.every(address => !address.includes("oauth/access_token") && !address.includes("oauth2.googleapis.com")));
  });
  for (const option of ["legacy", "partial", "changedDuringVault", "changedBeforeSelection"]) {
    test(`${provider}: ${option} rejects before native account discovery or selection`, async () => {
      const h = harness(provider, {[option]: true});
      await assert.rejects(h.setup.select({installationAuthority: owner, selectedAccountIds: [first]}));
      assert.deepEqual(h.calls, []); assert.deepEqual(h.writes, []);
    });
  }
  for (const option of ["writeError", "receiptMismatch", "receiptWrongAccount", "receiptWrongCount", "changedAfterWrite",
    "authorityReadError", "authorityMissing", "authorityWrongAccount", "authorityWrongConnection",
    "authorityWrongCredential", "authorityWrongInventory", "changedDuringAuthorityRead"]) {
    test(`${provider}: ${option} is an error after one selection attempt, never completion or retry`, async () => {
      const h = harness(provider, {[option]: true});
      await assert.rejects(h.setup.select({installationAuthority: owner, selectedAccountIds: [first]}));
      assert.deepEqual(h.writes, ["accounts"]);
    });
  }
  test(`${provider}: native failure stops before account write`, async () => {
    const h = harness(provider, {providerError: true});
    await assert.rejects(h.setup.select({installationAuthority: owner, selectedAccountIds: [first]}));
    assert.equal(h.calls.length, 1); assert.deepEqual(h.writes, []);
  });
  test(`${provider}: duplicate or inaccessible accounts cannot be selected`, async () => {
    for (const selectedAccountIds of [[first, first], ["unavailable"]]) {
      const h = harness(provider);
      await assert.rejects(h.setup.select({installationAuthority: owner, selectedAccountIds}));
      assert.deepEqual(h.writes, []);
    }
  });
  test(`${provider}: reporting account must belong to the staged selection`, async () => {
    const h = harness(provider, {selected: [first, second]});
    await assert.rejects(h.setup.finishReporting({installationAuthority: owner, reportingAccountId: "unavailable"}), /REPORTING_ACCOUNT_NOT_SELECTED/);
    assert.deepEqual(h.calls, []); assert.deepEqual(h.writes, []);
  });
  test(`${provider}: lost reporting-selection write acknowledgement is not retried`, async () => {
    const h = harness(provider, {selected: [first, second], writeError: true});
    await assert.rejects(h.setup.finishReporting({installationAuthority: owner, reportingAccountId: first}), /WRITE_ACK_LOST/);
    assert.deepEqual(h.writes, ["reporting"]);
  });
  test(`${provider}: lifecycle changes during inspect cannot produce a setup result`, async () => {
    const h = harness(provider, {changedDuringNative: true});
    await assert.rejects(h.setup.inspect({installationAuthority: owner}), /CONNECTION_CHANGED/);
    assert.deepEqual(h.writes, []);
  });
  test(`${provider}: existing legacy inspect is untouched by the disabled new entry`, async () => {
    const h = harness(provider, {enabled: false, status: "connected", selected: [first], reporting: first});
    assert.equal((await h.runtime.inspect({installationAuthority: owner})).state, "connected");
  });
  for (const options of [{absent: true}, {status: "reauthorization_required"}]) {
    test(`${provider}: ${options.status ?? "absent"} requests authorization, no discovery or write`, async () => {
      const h = harness(provider, options);
      incomplete(await h.setup.inspect({installationAuthority: owner}), "request_permissions");
      assert.deepEqual(h.calls, []); assert.deepEqual(h.writes, []);
    });
  }
  for (const status of ["disconnected", "disconnect_pending", "unknown"]) {
    test(`${provider}: ${status} is not implicitly revived`, async () => {
      const h = harness(provider, {status});
      await assert.rejects(h.setup.inspect({installationAuthority: owner}), status === "disconnected" ? /DISCONNECT_INCOMPLETE/ : /LIFECYCLE_UNAVAILABLE/);
      assert.deepEqual(h.calls, []); assert.deepEqual(h.writes, []);
    });
  }
}

test("D01 C07.1-7,10: Merchant choices are bound to the reporting candidate across resume",async()=>{
  const h=harness("google_ads",{merchants:["777","888"]});
  await h.setup.select({installationAuthority:owner,selectedAccountIds:["123","456"]});
  const result=await h.setup.finishReporting({installationAuthority:owner,reportingAccountId:"456"});
  assert.equal(result.setupResumeAction,"select_merchant");
  assert.equal(result.connectionState,"pending_account_selection");
  const resume=await h.setup.inspect({installationAuthority:owner});
  assert.deepEqual(resume.accounts,["777","888"].map(id=>({id,name:"Silver Jewelry"})));
  assert.equal(resume.reportingAccountId,"456");
  assert.equal(h.calls.some(a=>a.includes("/products/v1/")),false);
  const saved=await h.setup.finishMerchant({installationAuthority:owner,merchantChoice:"888",
    expectedConnection:{connectionId:resume.connectionId,version:resume.connectionVersion}});
  assert.equal(saved.connectionState,"connected");
  assert.equal(saved.reportingAccountId,"456");
  assert.deepEqual(h.calls.filter(a=>a.includes("/products/v1/")),
    ["https://merchantapi.googleapis.com/products/v1/accounts/888/products?pageSize=1"]);
});
for(const [stage,inputs] of [["merchant_missing",{merchants:[]}],["merchant_denied",{denied:true}]]){
  test("D01 C07.8-9: stay pending on "+stage,async()=>{
    const h=harness("google_ads",inputs);
    const result=await h.setup.select({installationAuthority:owner,selectedAccountIds:["123"]});
    assert.equal(result.setupResumeAction,stage);
    assert.equal(result.connectionState,"pending_account_selection");
    assert.deepEqual(h.writes,["pending"]);
  });
}

test("D01 C07.11-19: opening the linked list never switches Merchant, confirmation checks only the chosen products",async()=>{
  const {checkGoogleMerchant}=await import("../app/lib/oauth/google-merchant-setup.server.js");
  const merchants=["777"];
  const h=harness("google_ads",{merchants});
  const input={account:{id:"123",loginAccountId:"123"},accessToken:"test",developerToken:"test",fetchFn:h.fetchFn};
  const list=()=>checkGoogleMerchant({...input,listOnly:true});
  assert.deepEqual((await list()).choices.map(x=>x.id),["777"]);
  merchants.push("888");
  assert.deepEqual((await list()).choices.map(x=>x.id),merchants);
  assert.equal(h.calls.some(path=>path.includes("/products/v1/")),false);
  assert.equal(h.writes.length,0);
  const saved=await checkGoogleMerchant({...input,choice:"888"});
  assert.deepEqual(saved,{stage:"verified",id:"888",name:"Silver Jewelry",link:"customers/123/productLinks/888"});
  assert.deepEqual(h.calls.filter(path=>path.includes("/products/v1/")),
    ["https://merchantapi.googleapis.com/products/v1/accounts/888/products?pageSize=1"]);
});

test("C08.1: Google pending setup revalidates the two eligible accounts without the rejected third", async () => {
  const h = harness("google_ads", {excluded: ["789"]});
  incomplete(await h.setup.inspect({installationAuthority: owner}), "select_account");
  incomplete(await h.setup.select({installationAuthority: owner, selectedAccountIds: ["123", "456"]}), "select_reporting_account");
  incomplete(await h.setup.finishReporting({installationAuthority: owner, reportingAccountId: "123"}), "reporting_selected");
  assert.equal(h.calls.filter(url => url.includes("listAccessibleCustomers")).length, 3);
  assert.equal(h.calls.filter(url => url.includes("/customers/456/")).length, 3);
  assert.equal(h.calls.filter(url => url.includes("/customers/789/")).length, 0);
  assert.deepEqual(h.writes, ["accounts", "reporting"]);
});
