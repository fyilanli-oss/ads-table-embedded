import {createIdentityRuntimeAuthorityLoader} from "./identity-runtime-authority.server.js";
import {createGoogleAdsRestClient} from "./google-ads-rest.server.js";
import {readGoogleMerchantAccountLink,takeGoogleMerchantLinkPages} from "./google-merchant-account-link.server.js";
import {readMerchantProductSourceSnapshot,takeMerchantSourcePages} from "./google-product-identity-reader.server.js";
import {quotaBoundaryControl} from "../refresh/quota-native-fetch.server.js";
import {createGoogleCandidateSourceRuleLoader, verifyGoogleMerchantSourceCandidates} from "./google-source-candidates.server.js";
import {runIdentityReadDeadline} from "./identity-read-deadline.server.js";
const sourceCaptures=new WeakMap();
export function takeGoogleIdentitySourceCapture(observation){const capture=sourceCaptures.get(observation);if(!capture)fail("GOOGLE_SOURCE_OBSERVATION_REQUIRED");sourceCaptures.delete(observation);return capture;}

export class GoogleIdentityCollectionError extends Error {
  constructor(code) {super(code); this.name = "GoogleIdentityCollectionError"; this.code = code;}
}
function fail(code) {throw new GoogleIdentityCollectionError(code);}
function freeze(value) {
  if (value && typeof value === "object") {for (const v of Object.values(value)) freeze(v); Object.freeze(value);}
  return value;
}
function positiveInt64(value) {
  return typeof value === "string" && /^[1-9][0-9]{0,18}$/.test(value) && BigInt(value) <= 9223372036854775807n;
}

// Prepared server-only read. merchantId is a target, never authority: a native active Ads
// relationship must match it before source collection. No caller loadCurrent override.
async function collectGoogleIdentitySource({verified, database, tokenVault, merchantId, developerToken,
  fetchFn = fetch, now = () => new Date(), signal, maxPages = 100, maxRows = 10000,
  maxLinkPages = 100, maxLinks = 10000, maxElapsedMs = 120000, sourceRules, dailyIdentities, withShopify,captureSource=false} = {}) {
  if (!positiveInt64(merchantId) || typeof developerToken !== "string" || !developerToken || developerToken.length > 256
    || /[\u0000-\u0020\u007f]/.test(developerToken) || typeof fetchFn !== "function" || typeof now !== "function"
    || ![maxPages, maxRows, maxLinkPages, maxLinks, maxElapsedMs].every(Number.isSafeInteger)
    || maxPages < 1 || maxPages > 1000 || maxLinkPages < 1 || maxLinkPages > 1000
    || maxRows < 1 || maxRows > 100000 || maxLinks < 1 || maxLinks > 100000
    || maxElapsedMs < 1 || maxElapsedMs > 600000||typeof captureSource!=="boolean") fail("GOOGLE_IDENTITY_COLLECTION_INPUT_INVALID");
  function clock() {
    const value = now(); if (!(value instanceof Date) || !Number.isFinite(value.valueOf())) fail("GOOGLE_IDENTITY_TIME_INVALID");
    return value.valueOf();
  }
  const started = clock(), loader = createIdentityRuntimeAuthorityLoader({verified, database, tokenVault, provider: "google_ads", now, signal});
  // Reviewed server entries are detached before the first await. Default registry is empty.
  if (withShopify && Array.isArray(sourceRules) && sourceRules.some(r=>r?.state==="daily_google_youtube_candidate")
    && (!Array.isArray(dailyIdentities) || dailyIdentities.length!==sourceRules.length
      || !sourceRules.every(rule=>dailyIdentities.some(identity=>identity.provider==="google_ads"
        && identity.nativeId===rule.nativeId && identity.accountId===rule.scope?.platform_account_id
        && Object.keys(rule.product_context).every(k=>rule.product_context[k]===identity.context[k])))))
    fail("GOOGLE_IDENTITY_DAILY_CONTEXT_CHANGED");
  const rules = withShopify ? createGoogleCandidateSourceRuleLoader({rules: sourceRules}) : null;
  const nativeGraphql = withShopify ? verified.context.admin.graphql.bind(verified.context.admin) : null;
  const productChecks = [];
  let current, nativeQuotaControl = null;
  function check() {
    if (signal?.aborted) fail("GOOGLE_IDENTITY_ABORTED");
    const time = clock(); if (time < started || time - started > maxElapsedMs) fail("GOOGLE_IDENTITY_OBSERVATION_STALE");
  }
  async function recheck() {
    check(); current = await loader.loadCurrent(); check();
    if (!positiveInt64(current.account.id) || current.account.login_account_id !== null && !positiveInt64(current.account.login_account_id)) fail("GOOGLE_IDENTITY_ACCOUNT_INVALID");
  }
  const boundFetch = async (endpoint, init) => {
    await recheck(); let response;
    try {response = await fetchFn(endpoint, {...init, redirect: "error", signal});}
    catch (error) {if (quotaBoundaryControl(error)) nativeQuotaControl = error; throw error;}
    check();
    return {ok: response?.ok, status: response?.status, headers: response?.headers, async json() {
      const body = await response.json(); check(); await recheck(); return body;
    }};
  };
  try {
    await recheck();
    const adsClient = createGoogleAdsRestClient({accessToken: current.tokenSet.access_token, developerToken,
      loginCustomerId: current.account.login_account_id, fetchFn: boundFetch});
    const linkOptions = {adsClient, customerId: current.account.id, merchantId, maxPages: maxLinkPages, maxLinks, signal,captureSource};
    const before = await readGoogleMerchantAccountLink(linkOptions);
    if (before.state !== "confirmed") fail("GOOGLE_IDENTITY_MERCHANT_LINK_NOT_CONFIRMED");
    await recheck();
    const source = await readMerchantProductSourceSnapshot({merchantId, accessToken: current.tokenSet.access_token,
      fetchFn: boundFetch, signal, maxPages, maxRows,captureSource});
    await recheck();
    let productCandidates = null;
    if (withShopify) {
      const admin = {async graphql(query, options) {
        await recheck(); let response;
        try {response = await nativeGraphql(query, {...options, tries: 1, signal});}
        catch (error) {if (quotaBoundaryControl(error)) nativeQuotaControl = error; throw error;}
        check();
        return {ok: response?.ok, status: response?.status, async json() {
          const body = await response.json(); check(); await recheck(); return body;
        }};
      }};
      // Keep every Merchant page as evidence. Verify only missing daily offers.
      let candidates=source;
      if(dailyIdentities!==undefined){
        const records=source.records.filter(record=>dailyIdentities.some(identity=>
          identity.accountId===current.account.id && identity.nativeId===record.native_product_id
          && Object.keys(record.product_context).every(k=>record.product_context[k]===identity.context[k])));
        if(records.length!==dailyIdentities.length)fail("GOOGLE_IDENTITY_DAILY_CONTEXT_CHANGED");
        candidates={...source,records};
      }
      productCandidates = await verifyGoogleMerchantSourceCandidates({source:candidates, ownerScope: {
        workspace_id: current.installation.workspaceId, installation_generation: current.installation.installGeneration,
        provider_connection_id: current.connectionId, platform: "google_ads", platform_account_id: current.account.id},
      context: {installation: current.installation, shop: current.shop, admin}, sourceRules: rules, signal, maxRows, ...(captureSource ? {onVerification: value => productChecks.push(value)} : {})});
      await recheck();
    }
    const after = await readGoogleMerchantAccountLink(linkOptions);
    if (after.state !== "confirmed" || before.link.resource_name !== after.link.resource_name) fail("GOOGLE_IDENTITY_MERCHANT_LINK_CHANGED");
    await recheck();
    const result=freeze({provider: "google_ads", source: withShopify ? "native_Ads_Merchant_and_Shopify_candidate_collection" : "native_Ads_Merchant_link_and_product_collection",
      account_id: current.account.id, merchant_id: merchantId, connection_id: current.connectionId,
      connection_version: current.connectionVersion, installation: current.installation, shop: current.shop,
      native_source: source, ...(withShopify ? {product_identity_candidates: productCandidates} : {}), link_evidence: {before, after,
        started_at: new Date(started).toISOString(), completed_at: new Date(clock()).toISOString()},
      provider_link_verified: true, relationship_scope: "observed_direct_Ads_Merchant_relationship_only",
      installation_id: current.installation_id, reporting_selection_epoch: current.reporting_selection_epoch, canonical_scope_ready: false, shopify_mapping_state: "not_resolved",
      authorizes_activation: false, persistable: false, mapping_write_performed: false, source_facts_changed: false,
      remaining: ["canonical_authority_scope_to_source_binding", "real_source_format_evidence_and_reviewed_rule_registration",
        ...(withShopify ? [] : ["Shopify_candidate_verification_composition"]), "quota_dispatch_and_prewrite_controls"]});
    if(captureSource)sourceCaptures.set(result,freeze({productChecks, scopedCandidates:withShopify&&dailyIdentities!==undefined, owner:{workspaceId:current.installation.workspaceId,
      installationId:current.installation_id,generation:String(current.installation.installGeneration),shopId:current.shop.shopId,
      shopDomain:current.shop.myshopifyDomain,provider:"google_ads",connectionId:current.connectionId,connectionVersion:String(current.connectionVersion),
      accountId:current.account.id,selectionEpoch:current.reporting_selection_epoch,credentialId:current.credentialId},
      pages:[...takeGoogleMerchantLinkPages(before).map(p=>({...p,phase:"before"})),...takeMerchantSourcePages(source),
        ...takeGoogleMerchantLinkPages(after).map(p=>({...p,phase:"after"}))],
      merchantId,completedAt:result.link_evidence.completed_at}));
    return result;
  } catch (error) {
    if (nativeQuotaControl !== null) throw nativeQuotaControl;
    if (quotaBoundaryControl(error)) throw error;
    if (error instanceof GoogleIdentityCollectionError) throw error;
    fail(signal?.aborted ? "GOOGLE_IDENTITY_ABORTED" : "GOOGLE_IDENTITY_COLLECTION_FAILED");
  }
}

// Separate locked modes: supplying flags/rules to the native-only entry cannot enable parsing.
export function collectGoogleMerchantIdentityEvidence(options = {}) {
  return runIdentityReadDeadline({signal: options.signal, timeoutMs: options.maxElapsedMs,
    run: signal => collectGoogleIdentitySource({...options, signal, withShopify: false})});
}
export function collectGoogleVerifiedProductCandidateEvidence(options = {}) {
  return runIdentityReadDeadline({signal: options.signal, timeoutMs: options.maxElapsedMs,
    run: signal => collectGoogleIdentitySource({...options, signal, withShopify: true})});
}
