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

  function checkScope({owner, identity}) {
    if (owner?.provider !== "google_ads" || owner.workspaceId !== target.workspaceId
      || owner.generation !== target.installGeneration || owner.shopId !== target.shopId
      || owner.shopDomain !== target.shopDomain || owner.connectionId !== target.connectionId
      || owner.accountId !== target.accountId || owner.selectionEpoch !== target.selectionId
      || identity?.provider !== "google_ads" || identity.accountId !== target.accountId
      || identity.context?.merchant_id !== merchant.targetAccountId) throw Error("development_google_scope_invalid");
  }
  // Existing stores validate each decision ID, digest, snapshot and expiry.
  // Never reuse a source rule approval for a report link.
  const review = kind => async request => {
    checkScope(request.claim ?? request);
    if (kind === "report_link" && request.claim.businessDate !== target.window.from)
      throw Error("development_google_scope_invalid");
    return readDecision({kind, operationId: target.operationId, request: structuredClone(request)});
  };
  return {
    ...(offline ? {backgroundProducts} : {verified}), sdkBridge, sourceRules: structuredClone(sourceRules), limits: structuredClone(limits),
    poolFactory, sourcePoolFactory,
    planFor(input) {checkScope(input); return planFor(input);},
    reviewAuthority: review("source_rule"), reviewReportLink: review("report_link"),
  };
}
