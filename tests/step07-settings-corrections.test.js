import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import ts from "typescript";
import {KLAVIYO_SPEND_ERROR, klaviyoSetupAccount, klaviyoSpendError} from "../app/lib/ui/klaviyo-setup-state.js";
import {normalizeKlaviyoEstimatedSpend} from "../app/lib/oauth/klaviyo-oauth-runtime.server.js";

const account = {id: "synthetic-account", name: "Test account", currency: "USD", timezone: "UTC"};
const location = new URL("../app/routes/_admin.settings.tsx", import.meta.url);
const require = createRequire(location);
const compiled = ts.transpileModule(readFileSync(location, "utf8"), {compilerOptions: {
  jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
}}).outputText;

function nodes(element) {
  if (!element || typeof element !== "object") return [];
  if (Array.isArray(element)) return element.flatMap(nodes);
  return [element, ...nodes(element.props?.children)];
}
const text = element => Array.isArray(element) ? element.map(text).join("")
  : element && typeof element === "object" ? text(element.props?.children)
  : element == null || typeof element === "boolean" ? "" : String(element);

test("Settings places permission feedback inside its own provider section, never under Shopify",()=>{
  const h=harness();
  h.permissionResult={providerContent:feature=>require("react").createElement("s-banner",{heading:`feedback-${feature}`})};
  h.render();
  const sections=nodes(h.tree).filter(e=>e.type==="s-section");
  for(const [heading,feature] of [["Meta","meta"],["Google Ads","google_ads"],["Klaviyo","klaviyo"]]){
    const section=sections.find(e=>e.props.heading===heading);
    assert.ok(nodes(section).some(e=>e.props?.heading===`feedback-${feature}`));
    for(const other of sections.filter(e=>e!==section))assert.equal(nodes(other).some(e=>e.props?.heading===`feedback-${feature}`),false);
  }
});

// Execute the actual Settings component and handlers with deterministic hooks.
// This is a logic test, not a native custom-element or visual acceptance test.
function harness({productsGranted = false, accounts = [account], providerRuntime = () => assert.fail("unexpected runtime")} = {}) {
  const h = {cells: [], dirty: false, pendingEffects: [], navigation: {state: "idle"},
    revalidator: {state: "idle", revalidate() { this.state = "loading"; h.dirty = true; }},
    fetcher: {state: "idle", data: undefined, submit(form) {
      h.submissions.push(Object.fromEntries(form)); this.state = "submitting"; h.dirty = true;
    }}, submissions: [], modalHandles: new Map(),
    state: {view: "connected", accounts: [account], reportingAccountId: account.id,
      meta: {view: "connected", accounts: [account], reportingAccountId: account.id},
      klaviyo: {view: "pending", accounts}, permissionAvailability: {}},
  };
  let cursor = 0;
  const hooks = {
    useRef(value) { const i = cursor++; return h.cells[i] ??= {current: value}; },
    useState(value) {
      const i = cursor++;
      if (!(i in h.cells)) h.cells[i] = typeof value === "function" ? value() : value;
      return [h.cells[i], next => {
        next = typeof next === "function" ? next(h.cells[i]) : next;
        if (!Object.is(next, h.cells[i])) { h.cells[i] = next; h.dirty = true; }
      }];
    },
    useEffect(effect, deps) {
      const i = cursor++, previous = h.cells[i];
      if (!previous || deps.some((d,j) => !Object.is(d,previous.deps[j]))) {
        const next = {deps, cleanup: null}; h.cells[i] = next;
        h.pendingEffects.push(() => { previous?.cleanup?.(); next.cleanup = effect(); });
      }
    },
  };
  const verified = {installationAuthority: {workspaceId: "synthetic", installGeneration: 1},
    context: {redirect: path => new Response(null, {status: 302, headers: {Location: path}})}};
  const imported = id => {
    if (id === "react") return {...require(id), ...hooks};
    if (id === "react-router") return {useLoaderData: () => h.state, useActionData: () => h.actionData,
      useNavigation: () => h.navigation, useRevalidator: () => h.revalidator, useFetcher: () => h.fetcher,
      useSubmit: () => (form, options) => {if (!h.navigate) assert.fail("unexpected navigation submission"); h.navigate(form, options);}};
    if (id === "../components/use-permission-settings") return {usePermissionSettings: props => {h.permissionProps = props; return {canManage: () => !props.externalBusy && !props.externalLock.current, busy: props.externalBusy || !!props.externalLock.current, checkingProduct: false, content: null, providerContent: () => null, ...h.permissionResult};}};
    if (id === "../components/adstable-navigation") return {AdsTableNavigation: "AdsTableNavigation"};
    if (id === "../components/product-access-removal") return {ProductAccessRemoval: "ProductAccessRemoval"};
    if (id === "../components/order-access-removal") return {OrderAccessRemoval: "OrderAccessRemoval"};
    if (id === "../shopify.server") return {authenticate: {admin: async () => verified}, database: {}, providerTokenVault: {},
      permissionRelease: {availability: {shopify_products: productsGranted}},
      permissionSetup: {afterReturn: async () => ({basePermissionState: productsGranted ? "permission_ready" : "resume_setup"})}};
    if (id.endsWith("/shopify-route-authority.server.js")) return {resolveShopifyRouteAuthority: async options => h.authority ? h.authority(options) : verified};
    if (id.endsWith("/klaviyo-oauth-runtime.server.js")) return {createKlaviyoOAuthRuntime: providerRuntime, normalizeKlaviyoEstimatedSpend};
    return require(id);
  };
  const exports = {};
  new Function("require", "exports", compiled)(imported, exports);
  h.shouldRevalidate = exports.shouldRevalidate;
  h.action = (fields, target = "") => exports.action({request: new Request(new URL(target, "https://example.test/settings"), {
    method: "POST", body: new URLSearchParams(fields),
  })});
  h.render = () => {
    const savedLocation = globalThis.location, savedHistory = globalThis.history;
    globalThis.location = {href: "https://example.test/settings"};
    globalThis.history = {replaceState() {}};
    try {
      for (let run = 0; run < 12; run++) {
        cursor = 0; h.dirty = false; h.pendingEffects = [];
        h.tree = exports.default();
        const currentModals = [];
        for (const element of nodes(h.tree)) {
          let modal;
          if (element.type === "s-modal") {
            modal = h.modalHandles.get(element.props.id);
            if (!modal) {
              modal = {id: element.props.id, value: "", visible: false, handlers: new Map(),
                addEventListener(name, fn) { if (!this.handlers.has(name)) this.handlers.set(name,new Set()); this.handlers.get(name).add(fn); },
                removeEventListener(name, fn) { this.handlers.get(name)?.delete(fn); },
                emit(name) { for (const fn of [...(this.handlers.get(name) ?? [])]) fn({target:this}); },
                showOverlay() {this.visible=true;this.emit("show");},
                hideOverlay() {this.hideRequested=true;},
                emitHidden() {this.visible=false;this.emit("afterhide");},
              };
              h.modalHandles.set(element.props.id,modal);
            }
            currentModals.push(modal);
          }
          if (element.ref && typeof element.ref === "object") {
            if (modal) element.ref.current = modal;
            else element.ref.current ??= {value: ""};
            if (element.type === "s-page") element.ref.current.querySelectorAll = () => currentModals;
            if (element.props?.value !== undefined) element.ref.current.value = element.props.value;
          }
        }
        for (const effect of h.pendingEffects) effect();
        if (!h.dirty) return h.tree;
      }
      assert.fail("component did not settle");
    } finally { globalThis.location = savedLocation; globalThis.history = savedHistory; }
  };
  h.find = (tag, label) => nodes(h.tree).find(e => e.type === tag && (label === undefined || text(e) === label));
  h.accountModal = () => nodes(h.tree).find(e => e.props?.id === "klaviyo-setup-modal");
  h.modal = () => nodes(h.tree).find(e => e.props?.id === "klaviyo-initial-spend-modal");
  h.field = () => nodes(h.modal()).find(e => e.type === "s-number-field");
  h.input = value => { h.field().props.onInput({currentTarget: {value}}); h.render(); };
  h.chooseAccount = (id = account.id) => {
    nodes(h.accountModal()).find(e=>e.type === "s-choice-list").ref.current.values = [id];
    nodes(h.accountModal()).find(e=>e.type === "s-button" && text(e)==="Continue").props.onClick();
    h.render();
    assert.equal(h.modal().ref.current.visible, false);
    h.accountModal().ref.current.emitHidden(); h.render();
  };
  h.render(); return h;
}

test("spend feedback agrees with the unchanged server for zero, limits and malformed amounts", () => {
  for (const value of ["", " ", "-1", "01", "1e3", "NaN", "Infinity", "1.001", "100000000", null, undefined,
    "0", "0.00", "32", "32.1", "99999999.99"]) {
    let valid = true;
    try { normalizeKlaviyoEstimatedSpend(value); } catch { valid = false; }
    assert.equal(klaviyoSpendError(value) === "", valid, String(value));
  }
});

test("one or multiple Klaviyo accounts always require explicit selection before the separate spend modal", () => {
  assert.equal(klaviyoSetupAccount([], account.id), null);
  assert.equal(klaviyoSetupAccount([account], null), null);
  const other = {...account, id: "other"};
  assert.equal(klaviyoSetupAccount([account,other], "stale"), null);
  assert.equal(klaviyoSetupAccount([account,other], other.id), other);
  const h = harness();
  assert.match(text(h.tree), /Select your account to finish setup\./);
  assert.equal(h.accountModal().props.heading, "Select Klaviyo account");
  assert.equal(h.modal().ref.current.visible, false);
  assert.equal(nodes(h.accountModal()).some(e=>e.type === "s-number-field"), false);
  h.chooseAccount();
  assert.equal(h.accountModal().ref.current.visible, false);
  assert.equal(h.modal().ref.current.visible, true);
  assert.equal(nodes(h.modal()).some(e=>e.type === "s-choice-list"), false);
  const multiple = harness({accounts: [account,other]});
  assert.match(text(multiple.tree), /Select your account to finish setup\./);
  assert.equal(multiple.accountModal().props.heading, "Select Klaviyo account");
  multiple.state.klaviyo.accounts = [];
  multiple.render();
  assert.equal(multiple.field(), undefined);
  assert.equal(multiple.submissions.length, 0);
});

test("blank initial spend stays in the modal; zero submits once without hiding other providers", () => {
  const h = harness();
  h.chooseAccount();
  h.find("s-button", "Save and connect").props.onClick(); h.render();
  assert.equal(h.field().props.error, KLAVIYO_SPEND_ERROR);
  assert.equal(h.modal().props.heading, "Add estimated email spend");
  assert.equal(h.submissions.length, 0);
  h.input("0");
  const save = h.find("s-button", "Save and connect");
  save.props.onClick(); save.props.onClick(); h.render();
  assert.deepEqual(h.submissions, [{intent: "complete_klaviyo", provider: "klaviyo",
    accountId: account.id, estimatedSpend: "0", billingCurrency: "USD"}]);
  assert.equal(h.find("s-button", "Save and connect").props.loading, true);
  assert.ok(h.modal());
  assert.equal(nodes(h.tree).filter(e=>e.type === "s-badge" && text(e) === "Working").length, 0);
  assert.equal(nodes(h.tree).filter(e=>e.type === "s-badge" && text(e) === "Connected").length, 2);
});

test("account Cancel or missing/foreign selection never advances, writes, or opens spend", () => {
  const h = harness();
  h.accountModal().ref.current.emitHidden(); h.render();
  assert.equal(h.modal().ref.current.visible, false);
  h.find("s-button", "Resume setup").props.onClick(); h.render();
  h.revalidator.state = "idle"; h.render();
  for (const values of [[], ["foreign"], [account.id, "foreign"]]) {
    nodes(h.accountModal()).find(e=>e.type === "s-choice-list").ref.current.values = values;
    h.find("s-button", "Continue").props.onClick(); h.render();
    assert.equal(h.modal().ref.current.visible, false);
    assert.match(nodes(h.accountModal()).find(e=>e.type === "s-choice-list").props.error, /Select one/);
  }
  assert.equal(h.submissions.length, 0);
});

test("account hide transition is one-shot and stale account selection cannot authorize spend", () => {
  const h = harness();
  h.chooseAccount();
  h.accountModal().ref.current.emitHidden(); h.render();
  assert.equal(h.modal().ref.current.visible, true);
  h.state.klaviyo = {view: "pending", accounts: [{...account, id: "replacement"}]}; h.render();
  assert.equal(h.field(), undefined);
  const save = h.find("s-button", "Save and connect");
  assert.equal(save.props.disabled, true); save.props.onClick();
  assert.equal(h.submissions.length, 0);
});

test("server field errors preserve the entered value; unknown failures require a status check", () => {
  const h = harness(); h.chooseAccount(); h.input("12.50"); h.find("s-button", "Save and connect").props.onClick(); h.render();
  h.fetcher.state = "idle";
  h.fetcher.data = {ok: false, provider: "klaviyo", fieldError: KLAVIYO_SPEND_ERROR}; h.render();
  assert.equal(h.field().props.value, "12.50");
  assert.equal(h.field().props.error, KLAVIYO_SPEND_ERROR);
  h.input("15"); h.find("s-button", "Save and connect").props.onClick(); h.render();
  h.fetcher.state = "idle"; h.fetcher.data = {ok: false, provider: "klaviyo", code: "UNKNOWN"}; h.render();
  assert.match(text(h.modal()), /The save could not be confirmed/);
  h.input("18");
  const save = h.find("s-button", "Save and connect");
  assert.equal(save.props.disabled, true);
  save.props.onClick(); assert.equal(h.submissions.length, 2);
  nodes(h.modal()).find(e=>e.type === "s-button" && text(e) === "Check status").props.onClick(); h.render();
  assert.equal(nodes(h.tree).filter(e=>e.type === "s-banner" && e.props.heading === "Verifying access…").length, 1);
  assert.equal(nodes(h.tree).filter(e=>e.type === "s-badge" && text(e) === "Connected").length, 2);
  h.revalidator.state = "idle"; h.render();
  assert.equal(h.find("s-button", "Save and connect").props.disabled, false);
  assert.equal(h.submissions.length, 2);
});

test("direct invalid submissions are rejected before completing setup; zero reaches the unchanged runtime", async () => {
  let writes = 0, runtimes = 0;
  const h = harness({productsGranted: true, providerRuntime: () => { runtimes++; return {complete: async input => {
    writes++; assert.equal(input.estimatedSpend, "0");
  }}; }});
  const base = {intent: "complete_klaviyo", provider: "klaviyo", accountId: account.id};
  const invalid = await h.action({...base, estimatedSpend: ""});
  assert.equal(invalid.fieldError, KLAVIYO_SPEND_ERROR);
  assert.equal(writes, 0);
  assert.equal(runtimes, 0);
  const success = await h.action({...base, estimatedSpend: "0"});
  assert.equal(success.status, 302);
  assert.equal(writes, 1);
});

test("navigation and unrelated reloads never mark all three providers Working", () => {
  for (const provider of ["google_ads", "meta", "klaviyo"]) {
    const h = harness();
    h.navigation.state = "submitting";
    h.navigation.formData = new FormData();
    h.navigation.formData.set("provider", provider);
    h.render();
    const working = nodes(h.tree).filter(e=>e.type === "s-section"
      && nodes(e).some(n=>n.type === "s-banner" && n.props.heading === "Verifying access…"));
    assert.deepEqual(working.map(e=>e.props.heading), provider === "klaviyo" ? ["Klaviyo"] : []);
    h.navigation.state = "idle"; h.revalidator.state = "loading"; h.render();
    assert.equal(nodes(h.tree).filter(e=>e.type === "s-badge" && text(e) === "Working").length, 0);
  }
});

test("successful setup replaces the pending modal only after server state becomes Connected", () => {
  const h = harness(); h.chooseAccount(); h.input("32"); h.find("s-button", "Save and connect").props.onClick(); h.render();
  assert.ok(h.modal());
  h.state.klaviyo = {view: "connected", account, current: {id: "period", amount: "32", currency: "USD", effectiveFrom: "2026-10-31", correctionVersion: 0}, periods: []};
  h.fetcher.state = "idle"; h.fetcher.data = undefined; h.render();
  assert.equal(h.modal(), undefined);
  assert.equal(nodes(h.tree).filter(e=>e.type === "s-badge" && text(e) === "Connected").length, 3);
});

test("Products card shows fresh verified access without Connect or technical activation copy", () => {
  const h = harness(); h.state.shopifyProductAccess = "ready"; h.render();
  assert.ok(nodes(h.tree).some(e => e.type === "s-paragraph" && text(e) === "Product access approved"));
  assert.ok(nodes(h.tree).some(e => e.type === "ProductAccessRemoval" && e.props.ready === true));
  assert.equal(nodes(h.tree).some(e => e.type === "s-button" && text(e) === "Connect products"), false);
  assert.equal(text(h.tree).includes("awaiting activation"), false);
});

test("Products missing and unknown remain distinct; unknown offers readback instead of a repeat grant", () => {
  const h = harness(); h.state.shopifyProductAccess = "missing"; h.render();
  assert.ok(nodes(h.tree).some(e => e.type === "s-button" && text(e) === "Connect products"));
  h.state = {...h.state, shopifyProductAccess: "unknown"}; h.render();
  assert.equal(nodes(h.tree).some(e => e.type === "s-button" && text(e) === "Connect products"), false);
  assert.ok(nodes(h.tree).some(e => e.type === "s-button" && text(e) === "Check status"));
});

test("Products status reply updates its card immediately and a new loader cannot retain stale ready state", () => {
  const h = harness(); h.state.shopifyProductAccess = "missing"; h.render();
  h.permissionProps.onProductStatus("ready"); h.render();
  assert.ok(nodes(h.tree).some(e => e.type === "s-paragraph" && text(e) === "Product access approved"));
  h.state = {...h.state, shopifyProductAccess: "missing"}; h.render();
  assert.equal(nodes(h.tree).some(e => e.type === "s-paragraph" && text(e) === "Product access approved"), false);
});

test("verified removal has one English result without the initial not-connected message", () => {
  const h = harness(); h.state.shopifyProductAccess = "missing";
  h.permissionResult = {productRemovalResult: "removed"}; h.render();
  assert.equal(nodes(h.tree).filter(e => e.type === "s-banner" && e.props.heading === "Product access removed.").length, 1);
  assert.equal(text(h.tree).includes("Product access is not connected."), false);
  assert.ok(nodes(h.tree).some(e => e.type === "s-button" && text(e) === "Connect products"));
});

test("Orders card independently reflects verified grant, removal, unknown and a new loader",()=>{
  const h=harness();h.state.shopifyProductAccess="ready";h.state.shopifyOrderAccess="ready";h.render();
  assert.ok(nodes(h.tree).some(e=>e.type==="s-paragraph"&&text(e)==="Order access approved"));
  assert.ok(nodes(h.tree).some(e=>e.type==="OrderAccessRemoval"&&e.props.ready===true));
  assert.equal(nodes(h.tree).some(e=>e.type==="s-button"&&text(e)==="Connect orders"),false);
  h.permissionProps.onOrderStatus("missing");h.permissionResult={orderRemovalResult:"removed"};h.render();
  assert.ok(nodes(h.tree).some(e=>e.type==="s-banner"&&e.props.heading==="Order access removed."));
  assert.equal(text(h.tree).includes("Order access is not connected."),false);
  assert.ok(nodes(h.tree).some(e=>e.type==="s-paragraph"&&text(e)==="Product access approved"));
  assert.ok(nodes(h.tree).some(e=>e.type==="s-button"&&text(e)==="Connect orders"));
  h.state={...h.state,shopifyOrderAccess:"unknown"};h.render();
  assert.equal(nodes(h.tree).some(e=>e.type==="s-button"&&text(e)==="Connect orders"),false);
});

test("Settings passes pure Shopify Shop GID separately from composite view ownership",()=>{
  const h=harness();h.state={...h.state,shopifyPermissionOwner:"gid://shopify/Shop/123",permissionViewOwner:"gid://shopify/Shop/123:workspace:2"};h.render();
  assert.equal(h.permissionProps.shopifyShopId,"gid://shopify/Shop/123");
  assert.equal(h.permissionProps.productOwner,"gid://shopify/Shop/123:workspace:2");
});

test("Klaviyo save completion removes its modal lock without requiring a fresh Settings view",()=>{
  const h=harness();h.chooseAccount();
  assert.equal(h.permissionProps.externalLock.current,"klaviyo-initial-spend-modal");
  assert.equal(h.permissionProps.externalBusy,true);
  h.input("49");h.find("s-button","Save and connect").props.onClick();h.render();
  assert.equal(nodes(h.tree).filter(e=>e.type==="s-banner"&&e.props.heading==="Saving estimated spend…").length,1);
  assert.equal(h.permissionProps.externalBusy,true);
  h.state={...h.state,klaviyo:{view:"connected",account,current:{id:"period",amount:"49",currency:"USD",effectiveFrom:"2026-11-01",correctionVersion:0},periods:[]}};
  h.fetcher.state="idle";h.fetcher.data=undefined;h.render();
  assert.equal(h.modal(),undefined);assert.equal(h.permissionProps.externalLock.current,null);
  assert.equal(h.permissionProps.externalBusy,false);
  assert.equal(h.find("s-button","Disconnect").props.disabled,undefined);
  assert.equal(h.find("s-button","Update spend").props.disabled,undefined);
  assert.equal(h.submissions.length,1);
  // A late native event from the removed modal cannot re-lock the page.
  h.modalHandles.get("klaviyo-initial-spend-modal").emitHidden();h.render();
  assert.equal(h.permissionProps.externalBusy,false);
});

test("Klaviyo modal cleanup releases only its own lock, and owner changes clear an old modal",()=>{
  const h=harness();h.chooseAccount();
  h.permissionProps.externalLock.current="another-provider-modal";
  h.state={...h.state,klaviyo:{view:"disconnected",notice:null}};h.render();
  assert.equal(h.permissionProps.externalLock.current,"another-provider-modal");
  const other=harness();other.chooseAccount();
  other.state={...other.state,permissionViewOwner:"shop:workspace:3"};other.render();
  assert.equal(other.permissionProps.externalLock.current,null);
  assert.equal(other.permissionProps.externalBusy,false);
  assert.equal(other.submissions.length,0);
});

test("Klaviyo disconnect uses one info progress banner and a verified success notice",()=>{
  const h=harness();h.state={...h.state,klaviyo:{view:"connected",account,current:{amount:"49",currency:"USD",effectiveFrom:"2026-11-01"},periods:[]}};h.render();
  h.navigation.state="submitting";h.navigation.formData=new FormData();h.navigation.formData.set("provider","klaviyo");h.navigation.formData.set("intent","disconnect");h.render();
  assert.equal(nodes(h.tree).filter(e=>e.type==="s-banner"&&e.props.tone==="info"&&e.props.heading==="Disconnecting…").length,1);
  assert.equal(nodes(h.tree).some(e=>e.type==="s-badge"&&text(e)==="Working"),false);
  assert.doesNotMatch(text(h.tree),/Klaviyo was disconnected/);
  h.navigation.state="idle";h.state={...h.state,klaviyo:{view:"disconnected",notice:"disconnected"}};h.render();
  assert.equal(nodes(h.tree).filter(e=>e.type==="s-banner"&&e.props.tone==="success"&&text(e)==="Klaviyo was disconnected.").length,1);
  assert.ok(h.find("s-button","Connect Klaviyo"));
  assert.equal(h.permissionProps.externalBusy,false);
});

test("G04.2 Klaviyo opens the native modal only through a successful preflight", () => {
  const h=harness();
  let open;
  h.permissionResult={prepareDisconnect(feature,callback){assert.equal(feature,"klaviyo");open=callback;}};
  h.state.klaviyo={view:"connected",account,current:{amount:"49",currency:"USD",effectiveFrom:"2026-11-01"},periods:[]};
  h.render();
  const card=nodes(h.tree).find(e=>e.type==="s-section" && e.props.heading==="Klaviyo");
  const button=nodes(card).find(e=>e.type==="s-button" && text(e)==="Disconnect");
  assert.equal(button.props.commandFor,undefined);
  button.props.onClick();
  const modal=h.modalHandles.get("klaviyo-disconnect-modal");
  assert.equal(modal.visible,false);
  open();
  assert.equal(modal.visible,true);
  assert.equal(h.submissions.length,0);
});

test("G04.5 Klaviyo includes Email Plan Cost history only in the second warning", () => {
  const h=harness();
  h.state.klaviyo={view:"connected",account,current:{amount:"49",currency:"USD",effectiveFrom:"2026-11-01"},periods:[]};
  h.render();
  const modal=id=>nodes(h.tree).find(e=>e.props.id===id);
  assert.doesNotMatch(text(modal("klaviyo-disconnect-modal")),/delete|permanently|Shopify Analytics/i);
  const last=modal("klaviyo-disconnect-final");
  assert.equal(last.props.heading,"Disconnect Klaviyo and delete data?");
  assert.deepEqual(nodes(last).filter(e=>e.type==="s-paragraph").map(text),[
    "All Klaviyo data stored by AdsTable, including your Email Plan Cost history, will be permanently deleted. This action cannot be undone. Your other connections will not be affected.",
    "Data previously sent to Shopify Analytics may remain in your reports. Reconnecting may cause previously reported data to be counted twice.",
  ]);
  assert.deepEqual(nodes(last).filter(e=>e.type==="s-button").map(text),["Disconnect and delete","Keep connected"]);
  assert.equal(h.submissions.length,0);
});

test("G04.6 Klaviyo Keep connected closes only the final dialog and permits a fresh start",()=>{
  const h=harness();
  h.state.klaviyo={view:"connected",account,current:{amount:"49",currency:"USD",effectiveFrom:"2026-11-01"},periods:[]};
  const before=structuredClone(h.state.klaviyo);
  let checks=0;
  h.permissionResult={prepareDisconnect(feature,open){assert.equal(feature,"klaviyo");checks++;open();}};
  h.render();
  const first=h.modalHandles.get("klaviyo-disconnect-modal"),last=h.modalHandles.get("klaviyo-disconnect-final");
  const button=(id,slot)=>nodes(nodes(h.tree).find(e=>e.props.id===id)).find(e=>e.props.slot===slot);
  const open=()=>nodes(nodes(h.tree).find(e=>e.type==="s-section"&&e.props.heading==="Klaviyo"))
    .find(e=>e.type==="s-button"&&text(e)==="Disconnect").props.onClick();
  open();h.render();
  button(first.id,"primary-action").props.onClick();first.emitHidden();h.render();
  assert.equal(last.visible,true);
  const cancel=button(last.id,"secondary-actions");
  assert.equal(text(cancel),"Keep connected");
  assert.equal(cancel.props.commandFor,last.id);
  assert.equal(cancel.props.command,"--hide");
  assert.equal(cancel.props.onClick,undefined);
  last.emitHidden();h.render();
  assert.equal(h.permissionProps.externalLock.current,null);
  assert.equal(h.permissionProps.externalBusy,false);
  assert.deepEqual(h.state.klaviyo,before);
  open();h.render();
  assert.equal(checks,2);assert.equal(first.visible,true);assert.equal(last.visible,false);
  assert.equal(h.submissions.length,0);
});

test("G04.4 Klaviyo waits for the first afterhide before asking for final confirmation",()=>{
  const h=harness();
  h.state.klaviyo={view:"connected",account,current:{amount:"49",currency:"USD",effectiveFrom:"2026-11-01"},periods:[]};
  h.render();
  const first=h.modalHandles.get("klaviyo-disconnect-modal"),last=h.modalHandles.get("klaviyo-disconnect-final");
  const button=id=>nodes(nodes(h.tree).find(e=>e.props.id===id)).find(e=>e.props.slot==="primary-action");
  first.showOverlay();first.emitHidden();h.render();
  assert.equal(last.visible,false);
  h.state.klaviyo={...h.state.klaviyo,connectionId:"original",connectionVersion:3};
  h.permissionResult={prepareDisconnect(feature,open){assert.equal(feature,"klaviyo");open();}};
  h.render();
  const card=nodes(h.tree).find(e=>e.type==="s-section"&&e.props.heading==="Klaviyo");
  nodes(card).find(e=>e.type==="s-button"&&text(e)==="Disconnect").props.onClick();h.render();
  button(first.id).props.onClick();button(first.id).props.onClick();
  assert.equal(first.hideRequested,true);assert.equal(last.visible,false);
  first.emitHidden();h.render();
  assert.equal(last.visible,true);assert.equal(h.permissionProps.externalLock.current,last.id);
  assert.equal(h.submissions.length,0);
  const actions=[];
  h.navigate=form=>actions.push(Object.fromEntries(form));
  h.state.klaviyo={...h.state.klaviyo,connectionId:"replacement",connectionVersion:4};
  h.render();
  button(last.id).props.onClick();
  button(last.id).props.onClick();
  assert.deepEqual(actions,[{intent:"disconnect",provider:"klaviyo",connectionId:"original",version:"3"}]);
});

test("G04.2 Klaviyo busy Disconnect warns without clearing the connected account", async () => {
  const h = harness({providerRuntime: () => ({
    async disconnect() { return {status:"refresh_in_progress"}; }
  })});
  h.state.klaviyo = {view:"connected",account,current:{amount:"49",currency:"USD",effectiveFrom:"2026-11-01"},periods:[]};
  h.render();
  h.actionData = await h.action({provider:"klaviyo",intent:"disconnect",connectionId:"connection",version:"3"});
  h.render();
  assert.equal(h.actionData.code, "DISCONNECT_REFRESH_IN_PROGRESS");
  assert.ok(nodes(h.tree).some(e => e.type==="s-banner" && e.props.tone==="warning"
    && e.props.heading?.includes("try again in 5 minutes")));
  assert.doesNotMatch(text(h.tree), /Klaviyo was disconnected/);
  assert.ok(h.modalHandles.has("klaviyo-disconnect-modal"));
});

test("Klaviyo management modal lock is rebound after a request removes and restores connected controls",()=>{
  const h=harness();h.state={...h.state,klaviyo:{view:"connected",account,current:{amount:"49",currency:"USD",effectiveFrom:"2026-11-01"},periods:[]}};h.render();
  const modal=h.modalHandles.get("klaviyo-disconnect-modal");modal.showOverlay();h.render();
  assert.equal(h.permissionProps.externalLock.current,"klaviyo-disconnect-modal");
  h.navigation.state="submitting";h.navigation.formData=new FormData();h.navigation.formData.set("provider","klaviyo");h.navigation.formData.set("intent","disconnect");h.render();
  assert.equal(h.permissionProps.externalLock.current,null);assert.equal(h.permissionProps.externalBusy,true);
  h.navigation.state="idle";h.render(); // An unconfirmed request must permit a later explicit dialog, without any auto retry.
  modal.showOverlay();h.render();assert.equal(h.permissionProps.externalLock.current,"klaviyo-disconnect-modal");
  modal.emitHidden();h.render();assert.equal(h.permissionProps.externalBusy,false);assert.equal(h.submissions.length,0);
});

test("E10.10 Klaviyo Update spend separates a normal save, validation and unknown outcome", async () => {
  const connection = {connectionId:"bound", connectedAt:"2026-12-01", connectionVersion:3, account};
  const period = amount => ({id:"period", amount, currency:"USD", billingConfirmed:true,
    effectiveFrom:"2026-12-25", correctionVersion:1});
  let updates = 0, reads = 0;
  const h = harness({providerRuntime: () => ({
    async updateSpend({estimatedSpend}) {
      normalizeKlaviyoEstimatedSpend(estimatedSpend);
      if (++updates === 2) throw Error("KLAVIYO_SPEND_UPDATE_UNCONFIRMED");
    },
    async inspect({connectedOnly}) {
      assert.equal(connectedOnly, true);
      if (++reads === 1) throw Error("LOCAL_INTERRUPTION");
      return {state:"connected", connection, spend:{...connection,current:period("120"),periods:[period("120")]}};
    }
  })});
  const update = {provider:"klaviyo",intent:"update_klaviyo_spend",estimatedSpend:"120"};
  const status = {provider:"klaviyo",intent:"check_klaviyo_spend"};
  const card = () => nodes(h.tree).find(e=>e.type === "s-section" && e.props.heading === "Klaviyo");
  const check = () => nodes(card()).find(e=>e.type === "s-button" && text(e) === "Check status");
  h.state.klaviyo = {view:"connected",...connection,current:period("90"),periods:[period("90")]};
  h.render();
  assert.equal(check(),undefined);
  assert.equal((await h.action(update)).status,302);
  h.actionData = await h.action({...update,estimatedSpend:""});
  h.render();
  assert.equal(check(),undefined);
  assert.ok(text(card()).includes(KLAVIYO_SPEND_ERROR));
  const unknown = reply => {
    h.actionData = reply;
    h.render();
    assert.ok(check());
    assert.match(text(card()),/Connected We couldn't verify|ConnectedWe couldn't verify/);
    assert.doesNotMatch(text(card()),/90 USD|could not be connected|Try again/);
    assert.equal(h.find("s-button","Update spend"),undefined);
  };
  unknown(await h.action(update));
  let submitted, target;
  h.navigate = (form,options) => {
    assert.equal(options.method,"post");
    target = options.action;
    assert.equal(target, "?check_klaviyo_spend=1");
    submitted=Object.fromEntries(form);
  };
  check().props.onClick();
  assert.deepEqual(submitted,status);
  h.authority=async()=>{throw Error("LOCAL_INTERRUPTION");};
  unknown(await h.action(submitted, target));
  assert.equal(reads,0);
  h.authority=undefined;
  unknown(await h.action(submitted, target));
  h.actionData=await h.action(submitted, target);
  h.render();
  assert.match(text(card()),/120 USD/);
  assert.doesNotMatch(text(card()),/90 USD|couldn't verify|could not be connected/);
  assert.equal(check(),undefined);
  assert.equal(updates,2);
  assert.equal(reads,2);
  for(const input of [update,status]){
    const formData=new FormData();
    for(const [k,v] of Object.entries(input))formData.set(k,v);
    assert.equal(h.shouldRevalidate({formData,actionResult:{ok:false},defaultShouldRevalidate:true}),false);
  }
  h.state={...h.state,klaviyo:{...h.state.klaviyo,current:period("130")}};
  h.render();
  assert.match(text(card()),/130 USD/);
  assert.doesNotMatch(text(card()),/120 USD/);
});

test("Klaviyo only offers Update spend and rejects a previously opened Change value form", async () => {
  const writes = [];
  const h = harness({providerRuntime: () => ({
    changeValue() { writes.push("correct"); },
    updateSpend() { writes.push("append"); },
  })});
  const current = {id:"period", amount:"90", currency:"USD", billingConfirmed:true,
    effectiveFrom:"2026-12-25", correctionVersion:1};
  h.state.klaviyo = {view:"connected", account, current, periods:[current]};
  h.render();
  assert.ok(h.find("s-button","Update spend"));
  assert.equal(h.find("s-button","Change value"), undefined);
  const result = await h.action({provider:"klaviyo", intent:"change_klaviyo_value",
    periodId:"period", correctionVersion:"1", estimatedSpend:"120"});
  assert.equal(result.code, "KLAVIYO_SETUP_ACTION_INVALID");
  assert.deepEqual(writes, []);
});

test("G04.7 Disconnect rejects missing, ambiguous or invalid selections before dispatch", async () => {
  const calls=[];
  const h=harness({providerRuntime:()=>({async disconnect(input){calls.push(input);return {status:"disconnected"};}})});
  const binding={connectionId:"original",version:"3"};
  for(const provider of ["meta","google_ads","klaviyo"]){
    for(const intent of ["disconnect","retry_disconnect","permission_disconnect"]){
      const key=intent==="permission_disconnect"?"feature":"provider";
      const fields={intent,[key]:provider,...binding};
      for(const field of ["connectionId","version",key]){
        const missing=new URLSearchParams(fields);missing.delete(field);
        const duplicate=new URLSearchParams(fields);duplicate.append(field,fields[field]);
        for(const form of [missing,duplicate]){
          assert.equal((await h.action(form)).status,400);
        }
      }
      for(const version of ["0","-1","1.5","3e0","9007199254740992"]){
        assert.equal((await h.action({...fields,version})).status,400);
      }
      assert.equal((await h.action({...fields,[key]:"unknown"})).status,400);
    }
  }
  assert.equal(calls.length,0);
  for(const intent of ["disconnect","retry_disconnect"]){
    const reply=await h.action({provider:"klaviyo",intent,...binding});
    assert.equal(reply.status,302);
    const input=calls.at(-1);
    assert.deepEqual(input[intent==="disconnect"?"expected":"retry"],{connectionId:"original",version:3});
    assert.equal(input[intent==="disconnect"?"retry":"expected"],undefined);
  }
  assert.equal(calls.length,2);
});

for (const provider of ["meta", "google_ads", "klaviyo"]) {
  test("G04.19 " + provider + " checks status without retrying an active disconnect", () => {
    const h = harness({productsGranted:true});
    h.state = {...h.state, shopifyProductAccess:"ready", shopifyOrderAccess:"ready",
      klaviyo:{view:"connected",account,current:{amount:"90",currency:"USD",effectiveFrom:"2026-12-01"},periods:[]}};
    h.navigate = form => h.submissions.push(Object.fromEntries(form));
    const show = retryAvailable => {
      const card = {view:"disconnect_pending", connectionId:"connection", version:3, retryAvailable};
      h.state = {...h.state, ...(provider === "google_ads" ? card : {[provider]:card})};
      h.render();
    };
    show(false);
    assert.ok(!h.find("s-button","Retry"));
    assert.doesNotMatch(text(h.tree), /couldn't complete|was disconnected|Retry to finish/);
    const check = h.find("s-button","Check status");
    assert.ok(check && !check.props.disabled);
    check.props.onClick();
    assert.equal(h.revalidator.state,"loading");
    assert.equal(h.submissions.length,0);
    h.revalidator.state = "idle";
    show(true);
    assert.match(text(h.tree), /Retry to finish disconnecting/);
    assert.doesNotMatch(text(h.tree), /was disconnected/);
    h.find("s-button","Retry").props.onClick();
    assert.deepEqual(h.submissions,[{intent:"retry_disconnect",provider,connectionId:"connection",version:"3"}]);
  });
}
