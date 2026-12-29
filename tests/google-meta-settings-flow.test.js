import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import ts from "typescript";
import {renderToStaticMarkup} from "react-dom/server";
import {createCombinedSetupAccounts} from "../app/lib/oauth/combined-setup-accounts.server.js";
import {createPermissionSettings} from "../app/lib/shopify/permission-settings.server.js";

const accounts = [{id: "one", name: "First"}, {id: "two", name: "Second"}];
const selection = {connectionId: "connection", version: 7, reportingAccountId: null, accounts};
const owner = {workspaceId: "workspace", installGeneration: 2};
const verified = {context: {}, installationAuthority: owner};
const status = (feature, stage, extra = {}) => ({kind: "status", feature, stage, ...extra});

// Execute the production hook, including its fetcher correlation and afterhide
// handlers. Native rendering/animation remains an explicit owner acceptance gate.
function harness(feature = "meta", initial = {view: "combined"}) {
  const location = new URL("../app/components/use-permission-settings.tsx", import.meta.url);
  const require = createRequire(location);
  const compiled = ts.transpileModule(readFileSync(location, "utf8"), {compilerOptions: {
    jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  }}).outputText;
  const h = {cells: [], effects: [], cursor: 0, dirty: false, requests: [], connections: [], disconnections: [],
    props: {availability: {google_ads: true, meta: true}, productOwner: "shop:workspace:2",
      initialProviders: {[feature]: initial}, onResume: () => assert.fail("must not refresh all providers"),
      onConnection: (...value) => h.connections.push(value),
      onDisconnected: feature => {
        h.disconnections.push(feature);
        h.props = {...h.props, initialProviders: {...h.props.initialProviders, [feature]: {view: "disconnected", notice: "disconnected"}}};
      }},
    fetcher: {state: "idle", data: undefined, submit(value) {h.requests.push(value); h.fetcher.state = "submitting";}},
  };
  const hooks = {
    useRef(value) {return h.cells[h.cursor++] ??= {current: value};},
    useState(value) {
      const i = h.cursor++;
      if (!(i in h.cells)) h.cells[i] = typeof value === "function" ? value() : value;
      return [h.cells[i], next => {next = typeof next === "function" ? next(h.cells[i]) : next;
        if (!Object.is(next, h.cells[i])) {h.cells[i] = next; h.dirty = true;}}];
    },
    useCallback(fn, deps) {
      const i = h.cursor++, previous = h.cells[i];
      if (!previous || deps.some((d, j) => !Object.is(d, previous.deps[j]))) h.cells[i] = {fn, deps};
      return h.cells[i].fn;
    },
    useEffect(fn, deps) {
      const i = h.cursor++, previous = h.cells[i];
      if (!previous || deps.some((d, j) => !Object.is(d, previous.deps[j]))) {
        const next = {deps}; h.cells[i] = next;
        h.effects.push(() => {previous?.cleanup?.(); next.cleanup = fn();});
      }
    },
  };
  const exports = {};
  new Function("require", "exports", compiled)(id => {
    if (id === "react") return {...require(id), ...hooks};
    if (id === "react-router") return {useFetcher: () => h.fetcher};
    if (id.startsWith("./permission-")) return new Proxy({}, {get: (_, name) => name});
    return require(id);
  }, exports);
  h.render = () => {
    for (let i = 0; i < 20; i++) {
      h.cursor = 0; h.effects = []; h.dirty = false;
      h.result = exports.usePermissionSettings(h.props);
      for (const effect of h.effects) effect();
      if (!h.dirty) return;
    }
    assert.fail("hook did not settle");
  };
  h.flush = async () => {for (let i = 0; i < 5; i++) {await Promise.resolve(); h.render();}};
  h.reply = async value => {
    const request = h.requests.at(-1);
    h.fetcher.data = {...value, requestId: request.requestId}; h.fetcher.state = "idle";
    await h.flush();
  };
  h.disconnectModal = () => h.result.content.props.children.find(element => element?.type === "PermissionProviderDisconnect");
  h.modal = () => h.result.content.props.children.find(element => element?.type === "PermissionSetupSelection");
  h.render();
  return h;
}

for (const [feature,name] of [["meta","Meta"],["google_ads","Google Ads"]]) {
  test("G04.5 "+name+" shows the approved warning only on final confirmation", async () => {
    const file = new URL("../app/components/permission-provider-disconnect.tsx", import.meta.url);
    const require = createRequire(file);
    const compiled = ts.transpileModule(readFileSync(file,"utf8"), {compilerOptions:{
      jsx:ts.JsxEmit.ReactJSX, module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022,
    }}).outputText;
    const component = {};
    new Function("require","exports",compiled)(require,component);
    const h = harness(feature,{view:"connected",connectionBinding:{connectionId:"connection",version:7}});
    const render = () => renderToStaticMarkup(require("react").createElement(component.PermissionProviderDisconnect,h.disconnectModal().props));
    await openDisconnect(h,feature);
    assert.doesNotMatch(render(),/delete|permanently|Shopify Analytics/i);
    const first = h.disconnectModal().props;
    first.onConfirm(()=>{});
    await first.onAfterHide();h.render();
    const html = render();
    assert.ok(html.includes('heading="Disconnect '+name+' and delete data?"'));
    assert.ok(html.includes("All "+name+" data stored by AdsTable will be permanently deleted. This action cannot be undone. Your other connections will not be affected."));
    assert.ok(html.includes("Data previously sent to Shopify Analytics may remain in your reports. Reconnecting may cause previously reported data to be counted twice."));
    assert.match(html,/>Disconnect and delete<\/s-button>/);
    assert.match(html,/>Keep connected<\/s-button>/);
    assert.doesNotMatch(html,/Email Plan Cost|yesterday|24 hours|Historical data remains/i);
    assert.equal(h.requests.length,1);
  });
}

async function openFinalDisconnect(h,feature) {
  await openDisconnect(h,feature);
  const first=h.disconnectModal();
  assert.equal(first.props.final,false);
  let hides=0;
  first.props.onConfirm(()=>hides++);
  first.props.onConfirm(()=>hides++);
  assert.equal(hides,1);
  assert.equal(h.disconnectModal().key,first.key);
  await first.props.onAfterHide();h.render();
  const next=h.disconnectModal();
  assert.equal(next.props.final,true);
  assert.notEqual(first.key,next.key);
  await first.props.onAfterHide();h.render();
  assert.equal(h.disconnectModal().key,next.key);
  assert.equal(h.requests.length,1);
  assert.deepEqual(h.disconnections,[]);
}

async function openDisconnect(h,feature) {
  const opening=h.result.manageProvider(feature,"disconnect");
  h.render();
  assert.equal(h.requests.at(-1).intent,"permission_check_disconnect");
  assert.equal(h.disconnectModal(),undefined);
  await h.reply(status(feature,"disconnect_ready")); await opening; h.render();
  assert.ok(h.disconnectModal());
}

for (const feature of ["google_ads","meta","klaviyo"]) {
  test(feature + ": G04.2 first click checks before opening, fails closed and never revokes", async () => {
    const h=harness(feature,{view:"connected",connectionBinding:{connectionId:"connection",version:7}});
    let shown=0;
    const start=()=>feature==="klaviyo" ? h.result.prepareDisconnect(feature,()=>shown++) : h.result.manageProvider(feature,"disconnect");
    for (const stage of ["refresh_in_progress","unknown","disconnect_ready"]) {
      const count=h.requests.length;
      const opening=start(); void start(); h.render();
      assert.equal(h.requests.length,count+1);
      assert.equal(h.requests.at(-1).intent,"permission_check_disconnect");
      assert.equal(h.disconnectModal(),undefined);
      assert.equal(shown,0);
      await h.reply(stage==="unknown"?{kind:"unknown",feature}:status(feature,stage));
      await opening;h.render();
      if(stage==="disconnect_ready") {
        assert.ok(feature==="klaviyo"?shown===1:h.disconnectModal());
      } else {
        assert.equal(h.disconnectModal(),undefined);assert.equal(shown,0);
        assert.match(renderToStaticMarkup(h.result.providerContent(feature)),stage==="unknown"?/Could not check/:/try again in 5 minutes/);
      }
    }
    assert.deepEqual(h.disconnections,[]);
  });
}

for (const feature of ["google_ads", "meta"]) {
  test(`${feature}: G04.6 cancelling the final dialog preserves the binding and resets confirmation`, async () => {
    const initial={view:"connected",connectionBinding:{connectionId:"connection",version:7}};
    const h=harness(feature,initial);
    await openFinalDisconnect(h,feature);
    const final=h.disconnectModal().props;
    await final.onAfterHide();h.render();
    assert.equal(h.disconnectModal(),undefined);
    assert.equal(h.result.busy,false);
    assert.deepEqual(h.disconnections,[]);
    assert.equal(h.requests.length,1);
    assert.deepEqual(h.props.initialProviders[feature].connectionBinding,{connectionId:"connection",version:7});
    await openDisconnect(h,feature);
    await final.onAfterHide();h.render();
    assert.equal(h.disconnectModal().props.final,false);
    assert.deepEqual(h.requests.map(r=>r.intent),["permission_check_disconnect","permission_check_disconnect"]);
  });

  test(`${feature}: G04.2 busy Disconnect keeps the selection and allows explicit retry`, async () => {
    const h = harness(feature, {view:"connected", connectionBinding:{connectionId:"connection",version:7}});
    await openFinalDisconnect(h,feature);
    const modal = h.disconnectModal().props;
    modal.onConfirm(() => {});
    const action = modal.onAfterHide(); h.render();
    await h.reply(status(feature, "reporting_selected", {
      connection:{...selection,reportingAccountId:"one"}, disconnectBusy:true,
    }));
    await action; h.render();
    assert.match(renderToStaticMarkup(h.result.providerContent(feature)), /try again in 5 minutes/);
    assert.deepEqual(h.disconnections, []);
    assert.equal(h.requests.length,2);
    await openDisconnect(h,feature);
    assert.ok(h.disconnectModal());
    assert.equal(h.requests.length,3);
  });

  test(`${feature}: Disconnect checks first; Cancel and stale hide events do not revoke`, async () => {
    const initial = {view: "connected", connectionBinding: {connectionId: "connection", version: 7}};
    const h = harness(feature, initial);
    await openDisconnect(h,feature);
    const modal = h.disconnectModal().props;
    assert.equal(h.requests.length, 1);
    assert.doesNotMatch(renderToStaticMarkup(h.result.providerContent(feature)) ?? "", /Verifying access/);
    assert.equal(h.result.busy, true);
    await modal.onAfterHide(); h.render();
    assert.equal(h.disconnectModal(), undefined); assert.equal(h.requests.length, 1);
    await openDisconnect(h,feature);
    const next = h.disconnectModal();
    await modal.onAfterHide(); h.render();
    assert.equal(h.disconnectModal().key, next.key);
    assert.equal(h.requests.length, 2); assert.deepEqual(h.disconnections, []);
  });

  test(`${feature}: confirmed Disconnect posts once after afterhide and immediately renders Not connected + Connect`, async () => {
    const h = harness(feature, {view: "connected", connectionBinding: {connectionId: "connection", version: 7}});
    await openFinalDisconnect(h,feature);
    const modal = h.disconnectModal().props;
    let hides = 0;
    modal.onConfirm(() => hides++); modal.onConfirm(() => hides++);
    assert.equal(hides, 1); assert.equal(h.requests.length, 1);
    const saving = modal.onAfterHide(); void modal.onAfterHide(); h.render();
    assert.equal(h.requests.length, 2);
    assert.equal(h.requests[1].intent, "permission_disconnect");
    assert.equal(h.requests[1].connectionId, "connection"); assert.equal(h.requests[1].version, "7");
    assert.match(renderToStaticMarkup(h.result.providerContent(feature)), /Disconnecting/);
    await h.reply(status(feature, "request_permissions")); await saving; h.render();
    const html = renderToStaticMarkup(h.result.providerContent(feature));
    assert.match(html, /Not connected/);
    assert.match(html, feature === "meta" ? /Connect Meta/ : /Connect Google Ads/);
    assert.doesNotMatch(html, /Resume setup|Disconnecting|Verifying access/);
    assert.deepEqual(h.disconnections, [feature]); assert.equal(h.requests.length, 2);
    assert.equal(h.result.busy, false);
  });

  test(`${feature}: unknown Disconnect stays unknown and cannot replay or claim success`, async () => {
    const h = harness(feature, {view: "connected", connectionBinding: {connectionId: "connection", version: 7}});
    await openFinalDisconnect(h,feature);
    const modal = h.disconnectModal().props;
    modal.onConfirm(() => {});
    const saving = modal.onAfterHide();
    await h.reply({kind: "unknown", feature}); await saving; h.render();
    const html = renderToStaticMarkup(h.result.providerContent(feature));
    assert.match(html, /could not confirm|Resume setup/); assert.doesNotMatch(html, /Not connected/);
    assert.deepEqual(h.disconnections, []);
    await h.result.manageProvider(feature,"disconnect"); h.render();
    assert.equal(h.requests.length, 2); assert.equal(h.disconnectModal(), undefined);
    const reading = h.result.resumeProvider(feature);
    assert.equal(h.requests[2].intent, "permission_reconcile");
    await h.reply({kind: "unknown", feature}); await reading;
    assert.equal(h.requests.filter(request => request.intent === "permission_disconnect").length, 1);
  });

  test(`${feature}: changed installation cannot complete Disconnect with an old response`, async () => {
    const h = harness(feature, {view: "connected", connectionBinding: {connectionId: "connection", version: 7}});
    await openFinalDisconnect(h,feature);
    const modal = h.disconnectModal().props;
    modal.onConfirm(() => {});
    const saving = modal.onAfterHide();
    h.props = {...h.props, productOwner: "shop:workspace:3"}; h.render();
    await h.reply(status(feature, "request_permissions")); await saving; h.render();
    assert.deepEqual(h.disconnections, []); assert.equal(h.disconnectModal(), undefined);
  });

  test(`${feature}: server rejects a stale connection version before any disconnect adapter`, async () => {
    let writes = 0;
    const runtime = {combinedSetup: {reconcile: async () => ({setupResumeAction: "reporting_selected",
      connectionId: "connection", connectionVersion: 8, reportingAccountId: "one", accounts})},
      disconnect: async () => {writes++; assert.fail("stale confirmed binding must not write");}};
    const settings = createPermissionSettings({availability: {[feature]: true}, providerRuntime: () => runtime});
    await assert.rejects(settings.manage({feature, verified, expected: {connectionId: "connection", version: 7}, operation: "disconnect"}), /BINDING_INVALID/);
    assert.equal(writes, 0);
  });

  test(feature + ": G07 busy change warns, keeps the account and never queues a retry", async () => {
    const h = harness(feature, {view:"connected"});
    for (let attempt=0;attempt<2;attempt++) {
      const current = {...selection,reportingAccountId:"one"};
      const opening = h.result.manageProvider(feature,"reporting");
      await h.reply(status(feature,"reporting_selected",{connection:current})); await opening;
      const modal = h.modal().props;
      modal.onConfirm(modal.model.key,{accountIds:["two"]},()=>{});
      const saving = modal.onAfterHide(modal.model.key);
      const busy = feature==="meta" ? {reportingBusy:true} : {merchantError:"refresh_in_progress"};
      await h.reply(status(feature,"reporting_selected",{connection:current,...busy}));
      await saving; h.render();
      assert.match(renderToStaticMarkup(h.result.providerContent(feature)),/try again in 5 minutes/);
      assert.equal(h.connections.length,0);
      assert.equal(h.requests.filter(r=>r.intent==="permission_change_reporting").length,attempt+1);
    }
  });

  test(`${feature}: Reporting Account management also waits for afterhide and updates only its card`, async () => {
    const h = harness(feature, {view: "connected"});
    const opening = h.result.manageProvider(feature, "reporting");
    await h.reply(status(feature, "reporting_selected", {connection: {...selection, reportingAccountId: "one"}})); await opening;
    const modal = h.modal().props;
    assert.equal(modal.model.stage, "change_reporting");
    modal.onConfirm(modal.model.key, {accountIds: ["two"]}, () => {});
    assert.equal(h.requests.length, 1);
    const saving = modal.onAfterHide(modal.model.key);
    assert.equal(h.requests.at(-1).intent, "permission_change_reporting");
    await h.reply(status(feature, "reporting_selected", {connection: {...selection, reportingAccountId: "two"}})); await saving;
    assert.equal(h.connections[0][1].reportingAccountId, "two");
  });

  test(`${feature}: confirmed browser return opens a server-bound selector once; reload/cancel does not reopen`, async () => {
    const storage = globalThis.sessionStorage;
    const values = new Map([["adstable-permission-return", JSON.stringify({feature, owner: "shop:workspace:2", until: Date.now() + 60000})]]);
    globalThis.sessionStorage = {getItem: key => values.get(key) ?? null, removeItem: key => values.delete(key)};
    try {
      const initial = {view: "combined", permission: status(feature, "select_account", {selection})};
      const h = harness(feature, initial);
      assert.ok(h.modal()); assert.equal(h.requests.length, 0); assert.equal(values.size, 0);
      const modal = h.modal().props; await modal.onAfterHide(modal.model.key); h.render();
      assert.equal(h.modal(), undefined);
      assert.equal(harness(feature, initial).modal(), undefined);
    } finally {globalThis.sessionStorage = storage;}
  });

  test(`${feature}: Reporting Account readback accepts its actual independent SQL period without inventing a connection version bump`, async () => {
    let reportingAccountId = "one", writes = 0;
    const runtime = {combinedSetup: {reconcile: async () => ({setupResumeAction: "reporting_selected", connectionId: "connection",
      connectionVersion: 7, accounts, reportingAccountId})}, changeReporting: async input => {
      writes++; reportingAccountId = input.reportingAccountId; return {connectionId: "connection", reportingAccountId, changed: true};
    }};
    const settings = createPermissionSettings({availability: {[feature]: true}, providerRuntime: () => runtime});
    const result = await settings.manage({feature, verified, expected: selection, operation: "reporting", reportingAccountId: "two"});
    assert.equal(writes, 1); assert.equal(result.connection.version, 7); assert.equal(result.connection.reportingAccountId, "two");
    await assert.rejects(settings.manage({feature, verified, expected: {...selection, version: 6}, operation: "reporting", reportingAccountId: "one"}), /BINDING_INVALID/);
    assert.equal(writes, 1);
  });

  test(`${feature}: account save advances after afterhide without Resume, duplicate write or provider reload`, async () => {
    const h = harness(feature);
    const opening = h.result.resumeProvider(feature);
    await h.reply(status(feature, "select_account", {selection})); await opening;
    const first = h.modal().props;
    let hides = 0;
    first.onConfirm(first.model.key, {accountIds: ["one", "two"]}, () => hides++);
    first.onConfirm(first.model.key, {accountIds: ["one"]}, () => hides++);
    assert.equal(hides, 1); assert.equal(h.requests.length, 1);
    const saving = first.onAfterHide(first.model.key);
    first.onAfterHide(first.model.key);
    assert.equal(h.requests.length, 2);
    assert.equal(h.requests[1].intent, "permission_select_accounts");
    await h.reply(status(feature, "select_reporting_account", {selection: {...selection, version: 8}})); await saving;
    assert.equal(h.modal().props.model.stage, "select_reporting_account");
    assert.equal(h.modal().props.model.selection.version, 8);
    const second = h.modal().props;
    second.onConfirm(second.model.key, {accountIds: ["two"]}, () => {});
    const finishing = second.onAfterHide(second.model.key);
    await h.reply(status(feature, "reporting_selected", {connection: {...selection, version: 9, reportingAccountId: "two"}})); await finishing;
    assert.equal(h.modal(), undefined); assert.equal(h.connections.length, 1);
    assert.equal(h.connections[0][0], feature); assert.equal(h.connections[0][1].reportingAccountId, "two");
    assert.equal(h.requests.length, 3);
  });

  test(`${feature}: cancel never saves/advances; one Resume and no legacy controls`, async () => {
    const h = harness(feature);
    const opening = h.result.resumeProvider(feature);
    await h.reply(status(feature, "select_account", {selection})); await opening;
    const first = h.modal().props;
    await first.onAfterHide(first.model.key); h.render();
    assert.equal(h.requests.length, 1); assert.equal(h.modal(), undefined);
    const html = renderToStaticMarkup(h.result.providerContent(feature));
    assert.equal((html.match(/<s-button/g) ?? []).length, 1);
    assert.match(html, /Resume setup/); assert.doesNotMatch(html, /Reconnect|Check status/);
  });

  test(`${feature}: lost save reply reconciles read-only and never replays selection`, async () => {
    const h = harness(feature);
    const opening = h.result.resumeProvider(feature);
    await h.reply(status(feature, "select_account", {selection})); await opening;
    const first = h.modal().props;
    first.onConfirm(first.model.key, {accountIds: ["one"]}, () => {});
    const saving = first.onAfterHide(first.model.key);
    await h.reply({kind: "unknown", feature}); await saving;
    assert.equal(h.result.canManage(feature), false);
    const recovering = h.result.resumeProvider(feature);
    assert.equal(h.requests.at(-1).intent, "permission_reconcile");
    await h.reply(status(feature, "reporting_selected", {connection: {...selection, version: 8, accounts: [accounts[0]], reportingAccountId: "one"}})); await recovering;
    assert.equal(h.requests.filter(value => value.intent === "permission_select_accounts").length, 1);
    assert.equal(h.connections.length, 1);
  });

  test(`${feature}: changed installation discards the old reply and its pending modal`, async () => {
    const h = harness(feature);
    const opening = h.result.resumeProvider(feature);
    h.props = {...h.props, productOwner: "shop:workspace:3"}; h.render();
    await h.reply(status(feature, "select_account", {selection})); await opening;
    assert.equal(h.modal(), undefined); assert.equal(h.connections.length, 0);
  });

  test(`${feature}: reconciliation uses only durable reads, including expired/missing token scenarios`, async () => {
    const current = {connectionId: "connection", version: 7, credentialId: "private", status: "connected"};
    let reads = 0;
    const forbidden = new Proxy({}, {get: () => assert.fail("no token/native/mutation access")});
    const combined = createCombinedSetupAccounts({provider: feature, enabled: true,
      lifecycle: {loadCurrent: async () => {reads++; return current;}}, runtime: forbidden, tokenVault: forbidden,
      accountAuthority: {load: async input => {assert.deepEqual(input, {...owner, provider: feature});
        return {...current, accounts, reportingAccountId: "two", access_token: "must-not-leave"};}},
      selections: feature === "google_ads" ? new Proxy(forbidden, {get(target,key) {
        if (key !== "currentMerchant") return target[key];
        return async (scope,binding,reporting) => {
          assert.deepEqual(scope,{...owner,provider:feature});
          assert.equal(binding.connectionId,current.connectionId);
          assert.equal(reporting,"two");
          return {id:"777",name:"Silver Jewelry",selectionId:"1"};
        };
      }}) : forbidden});
    const result = await combined.reconcile({installationAuthority: owner});
    assert.equal(result.setupResumeAction, "reporting_selected"); assert.equal(reads, 2);
    assert.doesNotMatch(JSON.stringify(result), /credentialId|private|access_token|must-not-leave/);
    const settings = createPermissionSettings({availability: {[feature]: true}, providerRuntime: () => ({combinedSetup: combined})});
    const projected = await settings.reconcile({feature, verified});
    assert.equal(projected.connection.reportingAccountId, "two");
    if (feature === "google_ads") assert.equal(projected.connection.merchant.id,"777");
  });

  test(`${feature}: reconciliation detects a concurrent version change before publishing Connected`, async () => {
    let version = 7;
    const combined = createCombinedSetupAccounts({provider: feature, enabled: true,
      lifecycle: {loadCurrent: async () => ({connectionId: "connection", credentialId: "credential", status: "connected", version: version++})},
      accountAuthority: {load: async () => ({connectionId: "connection", credentialId: "credential", accounts, reportingAccountId: "two"})}});
    await assert.rejects(combined.reconcile({installationAuthority: owner}), /CONNECTION_CHANGED/);
  });
}

for(const feature of ["google_ads","meta"]){
  test(feature+": incomplete card messages follow the existing stage without starting I/O",()=>{
    for(const [initial,expected] of [
      [{view:"pending"},"Select your advertiser accounts to finish setup."],
      [{view:"pending_reporting"},"Select your reporting account to finish setup."],
      [{view:"combined",permission:status(feature,"select_account",{selection})},"Select your advertiser accounts to finish setup."],
      [{view:"combined",permission:status(feature,"select_reporting_account",{selection})},"Select your reporting account to finish setup."],
      ...(feature==="google_ads"?[[{view:"permissions_incomplete"},"Complete your permissions to finish setup."]]:[]),
    ]){
      const h=harness(feature,initial);const html=renderToStaticMarkup(h.result.providerContent(feature));
      assert.ok(html.includes(expected));assert.match(html,/Resume setup/);assert.equal(h.requests.length,0);
    }
    for(const initial of [{view:"disconnected"},{view:"error"},{view:"connected"}]){
      const h=harness(feature,initial);const html=renderToStaticMarkup(h.result.providerContent(feature));
      assert.doesNotMatch(html,/Select your|Complete your permissions/);assert.equal(h.requests.length,0);
    }
  });
  test(feature+": successful Disconnect renders exactly one success banner after authoritative completion",async()=>{
    const h=harness(feature,{view:"connected",connectionBinding:{connectionId:"connection",version:7}});
    await openFinalDisconnect(h,feature);
    const modal=h.disconnectModal().props;modal.onConfirm(()=>{});h.render();
    const done=h.disconnectModal().props.onAfterHide();h.render();
    assert.doesNotMatch(renderToStaticMarkup(h.result.providerContent(feature)),/was disconnected/);
    await h.reply(status(feature,"request_permissions"));await done;h.render();
    const html=renderToStaticMarkup(h.result.providerContent(feature));
    assert.match(html,/Not connected/);assert.match(html,/tone="success"/);
    assert.equal(html.split(feature==="meta"?"Meta was disconnected.":"Google Ads was disconnected.").length-1,1);
    assert.equal(h.requests.length,2);assert.equal(h.result.busy,false);
  });
}

function connectedSettingsFixture() {
  const route = new URL("../app/routes/_admin.settings.tsx", import.meta.url);
  const require = createRequire(route);
  const {createElement} = require("react");
  const source = ts.transpileModule(readFileSync(route, "utf8"), {compilerOptions: {
    jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  }}).outputText;
  const connected = {view: "connected", accounts, reportingAccountId: "one"};
  const loaded = {...connected, meta: connected, shopifyOrderAccess: "missing",
    klaviyo: {view: "connected", account: accounts[0], periods: [], current: {
      amount: "90", currency: "USD", effectiveFrom: "2026-12-01",
    }}};
  const idle = () => ({state: "idle"});
  const empty = () => null;
  const router = {useLoaderData: () => loaded, useActionData: empty, useSubmit: empty,
    useNavigation: idle, useFetcher: idle, useRevalidator: idle};
  const components = {ProductAccessRemoval: empty, OrderAccessRemoval: empty, AdsTableNavigation: empty,
    usePermissionSettings: () => ({providerContent: empty, canManage: () => true})};
  const mod = {};
  new Function("require", "exports", source)(id => {
    if (id === "react-router") return router;
    if (id.startsWith("../components/")) return components;
    if (id.includes(".server") || id.endsWith("/server")) return {};
    return require(id);
  }, mod);
  return {loaded, render: () => renderToStaticMarkup(createElement(mod.default))};
}

test("F02.26: denied Google Ads access shows Refresh paused on reopen and keeps account management", () => {
  const {loaded, render} = connectedSettingsFixture();
  loaded.shopifyProductAccess = "ready";
  const google = () => render().split('heading="Google Ads"')[1].split("</s-section>")[0];
  assert.match(google(), /tone="success">Connected/);
  loaded.googleAccessDenied = true;
  for (const access of ["ready", "ready", "missing"]) {
    loaded.shopifyProductAccess = access;
    const card = google();
    assert.match(card, /tone="warning">Refresh paused/);
    assert.doesNotMatch(card, /Connected|account\(s\) connected/);
    assert.match(card, /Google Ads access denied/);
    assert.match(card, /Check access to your Reporting Account/);
    assert.match(card, /Reporting Account: First/);
    assert.match(card, />Reporting Account<\/s-button>/);
    assert.equal(card.includes("Connect Shopify Products to resume data refreshes."), access === "missing");
  }
  loaded.shopifyProductAccess = "ready";
  loaded.googleAccessDenied = false;
  assert.match(google(), /tone="success">Connected/);
  assert.doesNotMatch(google(), /Google Ads access denied|Refresh paused/);
});

test("A09.20: Products removal pauses all three connected cards until access returns", () => {
  const {loaded, render} = connectedSettingsFixture();
  for (const access of ["ready", "missing", "ready"]) {
    loaded.shopifyProductAccess = access;
    const html = render();
    const paused = access === "missing";
    if (paused) assert.match(html, /Not connected/);
    for (const name of ["Meta", "Google Ads", "Klaviyo"]) {
      const card = html.split('heading="' + name + '"')[1]?.split("</s-section>")[0];
      assert.ok(card, name);
      assert.match(card, /Reporting Account: First/);
      assert.equal(card.includes('tone="warning">Connected · Refresh paused</s-badge>'), paused, name);
      assert.equal(card.includes("Connect Shopify Products to resume data refreshes."), paused, name);
      assert.equal(card.includes('tone="success">Connected</s-badge>'), !paused, name);
    }
  }
});

for (const count of [1,2,0]) test("D01 C07.20-25 Reporting Account switch with "+count+" linked Merchant accounts",async()=>{
  const old={connectionId:"connection",connectionVersion:7,setupResumeAction:"reporting_selected",
    reportingAccountId:"one",accounts,merchant:{selectionId:"11",id:"777",name:"Silver"}};
  let active=old;
  const choices=[{id:"888",name:"Gold"},{id:"999",name:"Pearl"}].slice(0,count);
  const runtime={combinedSetup:{reconcile:async()=>active},async changeReporting({reportingAccountId,previous,merchantId}){
    assert.equal(reportingAccountId,"two");
    assert.equal(previous,old);
    if (!count) return {stage:"merchant_missing"};
    if (count>1 && !merchantId) return {stage:"select_merchant",choices};
    const chosen=merchantId ? choices.find(c=>c.id===merchantId) : choices[0];
    active={...old,reportingAccountId,merchant:{...chosen,selectionId:"12"}};
    return {connectionId:old.connectionId,reportingAccountId,merchantId:chosen.id,selectionId:"12"};
  }};
  const settings=createPermissionSettings({availability:{google_ads:true},providerRuntime:()=>runtime});
  const args={feature:"google_ads",operation:"reporting",verified,expected:selection,reportingAccountId:"two",selectionId:"11"};
  let response=await settings.manage(args);
  if (!count) {
    assert.equal(response.merchantError,"merchant_missing");
    assert.equal(response.connection.reportingAccountId,"one");
    assert.equal(response.connection.merchant.id,"777");
    return;
  }
  if (count>1) {
    assert.equal(response.stage,"switch_merchant");
    assert.equal(response.selection.reportingAccountId,"two");
    assert.deepEqual(response.selection.accounts,choices);
    assert.equal(active,old);
    response=await settings.manage({...args,merchantId:"999"});
  }
  assert.equal(response.connection.reportingAccountId,"two");
  assert.equal(response.connection.merchant.id,count===1?"888":"999");
  assert.deepEqual(response.connection.accounts,accounts);
});

test("G02.5 Google scope loss on Reporting Account change offers reconnect immediately without retry", async () => {
  const h = harness("google_ads", {view:"connected"});
  h.props.productsReady = true;
  h.props.onReauthorization = feature => {
    assert.equal(feature, "google_ads");
    h.props.initialProviders.google_ads = {view:"reauthorization"};
  };
  h.render();
  const opening = h.result.manageProvider("google_ads", "reporting");
  const connection = {...selection, reportingAccountId:"one", merchant:{id:"777", selectionId:"12"}};
  await h.reply(status("google_ads", "reporting_selected", {connection}));
  await opening;
  const modal = h.modal().props;
  modal.onConfirm(modal.model.key, {accountIds:["two"]}, () => {});
  const saving = modal.onAfterHide(modal.model.key);
  assert.equal(h.requests[1].intent, "permission_change_reporting");
  await h.reply(status("google_ads", "request_permissions", {reauthorizationRequired:true}));
  await saving;
  h.render();
  assert.equal(h.requests.length, 2);
  assert.deepEqual(h.connections, []);
  assert.deepEqual(h.disconnections, []);
  const html = renderToStaticMarkup(h.result.providerContent("google_ads"));
  assert.match(html, /Reconnect Google Ads/);
  assert.doesNotMatch(html, /Resume setup|Not connected/);
});

test("G01.2 Meta expiry prompts reconnection on status and reload without disconnecting", async () => {
  const h = harness("meta", {view:"connected"});
  h.props.productsReady = true;
  h.props.onReauthorization = feature => {
    assert.equal(feature, "meta");
    h.props.initialProviders.meta = {view:"reauthorization"};
  };
  h.render();
  const reading = h.result.resumeProvider("meta");
  assert.equal(h.requests[0].intent, "permission_status");
  await h.reply(status("meta", "request_permissions", {reauthorizationRequired: true}));
  await reading;
  h.render();
  assert.deepEqual(h.disconnections, []);
  assert.equal(h.requests.length, 1);
  const reopened = harness("meta", {view:"reauthorization"});
  reopened.render();
  for (const screen of [h, reopened]) {
    const card = screen.result.providerContent("meta");
    const html = renderToStaticMarkup(card);
    assert.match(html, /Reauthorization required/);
    assert.match(html, /Meta authorization has expired/);
    assert.match(html, /Reconnect Meta/);
    assert.doesNotMatch(html, /Missing Meta permissions|Not connected|Resume setup/);
    const button = card.props.children.find(child => child?.type === "s-button");
    assert.equal(!!button.props.disabled, !screen.props.productsReady);
  }
});

test("F02.7 Meta rerequests only from the confirmed missing-permission explanation", async () => {
  for (const initial of [{view:"reauthorization", missingScopes:["ads_read"]}, {view:"reauthorization"}, {view:"disconnected"}]) {
    const h = harness("meta", initial);
    h.props.productsReady = true;
    h.render();
    const card = h.result.providerContent("meta");
    const button = card.props.children.find(child => child?.type === "s-button");
    assert.equal(button.props.children, initial.view === "reauthorization" ? "Reconnect Meta" : "Connect Meta");
    button.props.onClick();
    h.render();
    const modal = h.result.content.props.children.find(child => child?.type === "PermissionExplanation").props;
    assert.equal(modal.snapshot.phase, "explaining");
    assert.equal(h.requests.length, 0);
    modal.onConnect(modal.snapshot.session, () => {});
    assert.equal(h.requests.length, 0);
    const done = modal.onAfterHide(modal.snapshot.session);
    await h.flush();
    assert.equal(h.requests.length, 1);
    assert.equal(h.requests[0].intent, "permission_connect");
    assert.equal(h.requests[0].rerequest, initial.missingScopes ? "1" : undefined);
    await h.reply({kind:"status", feature:"meta", stage:"products_required"});
    await done;
  }
});

test("F02.6 Meta account check and selection do not confirm an inaccessible account", async () => {
  const h = harness("meta", {view:"connected"});
  const connection = {...selection, reportingAccountId:"one"};
  const opening = h.result.manageProvider("meta", "reporting");
  assert.equal(h.requests[0].reportingAccess, "1");
  await h.reply(status("meta", "reporting_selected", {connection, metaAccessError:"unavailable"}));
  await opening;
  assert.equal(h.modal(), undefined);
  assert.match(renderToStaticMarkup(h.result.providerContent("meta")), /could not be verified/);
  const retry = h.result.manageProvider("meta", "reporting");
  await h.reply(status("meta", "reporting_selected", {connection}));
  await retry;
  const modal = h.modal().props;
  modal.onConfirm(modal.model.key, {accountIds:["two"]}, () => {});
  const saving = modal.onAfterHide(modal.model.key);
  await h.reply(status("meta", "reporting_selected", {connection, metaAccessError:"lost"}));
  await saving;
  assert.deepEqual(h.connections, []);
  assert.match(renderToStaticMarkup(h.result.providerContent("meta")), /Access lost/);
});

test("F02.12 Settings keeps the access warning only for the same Google Reporting Account", () => {
  const route = readFileSync(new URL("../app/routes/_admin.settings.tsx", import.meta.url), "utf8");
  const callback = route.slice(route.indexOf("onConnection(feature, connection) {"), route.indexOf("onProductStatus(value)"));
  const body = ts.transpileModule("const callbacks = {" + callback + "};", {
    compilerOptions: {target: ts.ScriptTarget.ES2022},
  }).outputText;
  const loaded = {view: "connected", reportingAccountId: "one", googleAccessDenied: true,
    connectionBinding: {connectionId: "connection", version: 7}};
  let overrides = null;
  const apply = update => { overrides = update(overrides); };
  function choose(id) {
    const state = {...loaded, ...overrides?.google_ads};
    const callbacks = new Function("state", "loaded", "setProviderOverrides", body + "return callbacks;")(state, loaded, apply);
    callbacks.onConnection("google_ads", {...selection, version: 8, reportingAccountId: id, merchant: {id: "99"}});
    return {...loaded, ...overrides.google_ads};
  }
  assert.equal(choose("one").googleAccessDenied, true);
  assert.equal(choose("two").googleAccessDenied, false);
  assert.equal(choose("two").googleAccessDenied, false);
});
