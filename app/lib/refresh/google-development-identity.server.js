import {dailyOfferRules,googleShopifyDailyPolicy} from "./google-shopify-daily-policy.server.js";
import {abstractFetch} from "@shopify/shopify-api/runtime";
import {isShopifyAdminIdentitySdkBridge} from "./shopify-admin-sdk-quota-bridge.server.js";

// Dedicated worker dependencies only. The Admin token used to check the app
// installation cannot establish an authenticated Shopify caller by itself.
export function bindGoogleDevelopmentIdentity(plan, services) {
  const {target, merchant} = structuredClone(plan);
  const {verified, backgroundProducts, sdkBridge, sourceRules, limits, planFor, readDecision, poolFactory, sourcePoolFactory} = services ?? {};
  const installation = verified?.installationAuthority;
  const {session, shop} = verified?.identity ?? {};
  const offline = typeof backgroundProducts?.shopify?.unauthenticated?.admin === "function"
    && typeof backgroundProducts.shopify.sessionStorage?.loadSession === "function";
  if (!merchant?.targetAccountId || (!offline && (installation?.authority !== "shopify_installation_verified"
    || installation.status !== "active" || installation.workspaceId !== target.workspaceId
    || String(installation.installGeneration) !== target.installGeneration
    || session?.authority !== "shopify_id_token_verified" || session.shopDomain !== target.shopDomain
    || shop?.authority !== "shopify_admin_verified" || shop.shopId !== target.shopId
    || shop.myshopifyDomain !== target.shopDomain || typeof verified.context?.admin?.graphql !== "function"))
    || !isShopifyAdminIdentitySdkBridge(sdkBridge) || abstractFetch !== sdkBridge.fetch
    || !sourceRules?.length || !limits || typeof planFor !== "function" || typeof readDecision !== "function") {
    throw Error("development_google_identity_required");
  }

  const {checkScope,checkReportScope}=scopeChecks(target,merchant);
  return {
    ...(offline ? {backgroundProducts} : {verified}), sdkBridge, sourceRules: structuredClone(sourceRules), limits: structuredClone(limits),
    poolFactory, sourcePoolFactory,
    planFor(input) {checkScope(input); return planFor(input);},
    checkReportScope,
    async reviewAuthority(request) {
      checkScope(request.claim ?? request);
      return readDecision({kind:"source_rule",operationId:target.operationId,request:structuredClone(request)});
    },
  };
}

function scopeChecks(target, merchant) {
  function checkScope({owner, identity}) {
    if (owner?.provider !== "google_ads" || owner.workspaceId !== target.workspaceId
      || owner.generation !== target.installGeneration || owner.shopId !== target.shopId
      || owner.shopDomain !== target.shopDomain || owner.connectionId !== target.connectionId
      || owner.accountId !== target.accountId || owner.selectionEpoch !== target.selectionId
      || identity?.provider !== "google_ads" || identity.accountId !== target.accountId
      || identity.context?.merchant_id !== merchant.targetAccountId) throw Error("development_google_scope_invalid");
  }
  function checkReportScope(link) {
    checkScope(link);
    if (link.businessDate !== target.window.from || target.window.from !== target.window.to)
      throw Error("development_google_scope_invalid");
  }
  return {checkScope,checkReportScope};
}

// Server-only policy. Source decisions and report decisions remain independent.
export function requireGoogleDailyPolicy(services) {
  const automatic = services?.planFor === undefined && services?.readDecision === undefined;
  if (!Array.isArray(services?.sourceRules) || !services.sourceRules.length || !services.limits
    || (!automatic && (typeof services.planFor !== "function" || typeof services.readDecision !== "function")))
    throw Error("development_google_identity_required");
  const {sourceRules, limits, planFor, readDecision, poolFactory, sourcePoolFactory} = services;
  return {sourceRules:structuredClone(sourceRules), limits:structuredClone(limits),
    planFor, readDecision, poolFactory, sourcePoolFactory};
}

export function bindGoogleDailyIdentity(plan, services, {environment, database, verified, now=Date.now}) {
  const configured = services === undefined ? null : requireGoogleDailyPolicy(services);
  const {target, merchant} = structuredClone(plan);
  if (!merchant?.targetAccountId) throw Error("development_google_identity_required");
  const {checkScope,checkReportScope} = scopeChecks(target, merchant);
  return {
    poolFactory:configured?.poolFactory,
    checkReportScope,
    // Only missing identities need a new Shopify session.
    async prepareNew(input) {
      let policy=configured;
      if (!policy) {
        const {owner,identities}=input;
        for (const identity of identities) checkScope({owner,identity});
        const {maxElapsedMs,maxLinkPages,maxLinks,maxPages,maxRows}=plan.limits;
        policy={sourceRules:dailyOfferRules(owner,identities),
          limits:{maxElapsedMs,maxLinkPages,maxLinks,maxPages,
            maxRows:Math.min(maxRows,plan.storageLimits.maxRows),maxBytes:plan.storageLimits.maxBytes}};
      }
      const {createShopifyAppRuntime} = await import("../shopify/shopify-app-runtime.server.js");
      await import("@shopify/shopify-api/adapters/node");
      const {initializeShopifyAdminRefreshSdk} = await import("./shopify-admin-sdk-bootstrap.server.js");
      const sdkBridge = initializeShopifyAdminRefreshSdk();
      const {shopify} = await createShopifyAppRuntime({environment, database});
      const automatic = policy.planFor ? {} : googleShopifyDailyPolicy({
        sourceRules:policy.sourceRules,sourcePolicy:plan.sourcePolicy,now,
      });
      const bound = bindGoogleDevelopmentIdentity({target,merchant}, {
        ...policy, ...automatic, sdkBridge, backgroundProducts:{shopify,database},
      });
      return {...bound,verified};
    },
  };
}
