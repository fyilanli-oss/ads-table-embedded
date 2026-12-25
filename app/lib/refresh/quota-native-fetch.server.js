// Quota at the actual HTTP boundary, not once per report/snapshot.
import {quotaResponseFeedback} from "./quota-response-feedback.server.js";
import {googleQuotaObservation} from "./google-quota-observation.server.js";
import {shopifyAdminIdentityFamily,shopifyAdminCostFeedback} from "./shopify-admin-identity-quota.server.js";
import {SHOPIFY_ADMIN_COST_UNIT} from "./shared-quota.server.js";
import {shopifyOrderReadFamily,SHOPIFY_ORDER_READ_API_VERSION} from "../shopify/order-read-protocol.server.js";
import {shopifyPermissionScopeFamily} from "../shopify/permission-scope-protocol.server.js";
import {META_CATALOG_CONFIGURATION_FIELDS} from "../providers/meta-catalog-configuration.server.js";
const controls=new WeakMap();
const managed=new WeakMap();
const readExecutions=new WeakMap();
// One data-read boundary only. This is attempt accounting, NOT quota/owner authority.
// Never share with the separate Partner entitlement boundary or serialize for replay.
export function createQuotaReadExecution() {
  const execution=Object.freeze({});
  readExecutions.set(execution,{attempts:0,closed:false});
  return execution;
}
// Brand proves only this local transport construction, never authority or configured limits.
export function isQuotaManagedFetchForProvider(value,provider) {return managed.get(value)===provider;}
const metaIdentityFields = Object.freeze([
  ["identity_ad", "id,account_id,campaign_id,adset_id,creative"],
  ["identity_adset", "id,account_id,promoted_object"],
  ["identity_adset", "id,account_id,promoted_object,campaign_id"],
  ["identity_creative", "id,account_id,product_set_id"],
  ["identity_product_set", "id,product_catalog"],
  ["catalog_products", "id,retailer_id,retailer_product_group_id,product_catalog,product_feed"],
].map(([family, fields]) => Object.freeze([family, fields.split(",").sort().join(",")])));
function metaIdentityFamily(url, catalog, init) {
  const allowed = catalog ? ["fields", "appsecret_proof", "limit", "after"] : ["fields", "appsecret_proof"];
  if (init?.body != null || [...url.searchParams.keys()].some(k => !allowed.includes(k) || url.searchParams.getAll(k).length !== 1)) return null;
  const requested = url.searchParams.get("fields");
  if (!catalog && requested === META_CATALOG_CONFIGURATION_FIELDS.join(",")) return "identity_ad";
  const fields = (requested ?? "").split(",");
  if (fields.some(f => !/^[a-z_]+$/.test(f)) || new Set(fields).size !== fields.length
    || catalog && url.searchParams.get("limit") !== "100") return null;
  const key = fields.sort().join(","), selected = metaIdentityFields.find(([, expected]) => expected === key)?.[0];
  return catalog ? selected === "catalog_products" ? selected : null : selected === "catalog_products" ? null : selected;
}
function control(status,priorBoundaryAttempts=null) {
  const error=new Error(status==="waiting"?"SHARED_QUOTA_WAITING":"SHARED_QUOTA_NOT_DISPATCHED");
  controls.set(error,Object.freeze({status,boundaryExternalOutcome:"not_sent",priorBoundaryAttempts}));
  return error;
}
export function quotaBoundaryControl(error) {return controls.get(error)??null;}

function descriptor(provider,input,init) {
  if(typeof input!=="string"&&!(input instanceof URL)) throw control("not_configured");
  let url;
  try {url=new URL(input);} catch {throw control("not_configured");}
  const method=(init?.method??"GET").toUpperCase();
  if(url.protocol!=="https:"||url.username||url.password||url.hash) throw control("not_configured");
  const path=url.pathname.replace(/\/$/,"");
  let family,accountId=null,version=null,organizationId=null;
  if(provider==="shopify_partner"&&url.origin==="https://partners.shopify.com"&&method==="POST") {
    const match=path.match(/^\/([1-9][0-9]*)\/api\/(\d{4}-\d{2})\/graphql\.json$/);
    if(match){family="partner_graphql";version=match[2];organizationId=match[1];}
  } else if(provider==="shopify_oauth"&&method==="POST"&&url.port===""&&/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(url.hostname)
    &&url.href==="https://"+url.hostname+"/admin/oauth/access_token"&&init.headers.get("content-type")==="application/json") {
    let grant;
    try {grant=JSON.parse(init.body);} catch {throw control("not_configured");}
    if(grant?.grant_type==="refresh_token"&&Object.keys(grant).sort().join(",")==="client_id,client_secret,grant_type,refresh_token"
      &&Object.values(grant).every(v=>typeof v==="string"&&v.trim())) {
      family="token";accountId=url.hostname;
    }
  } else if(provider==="shopify_admin"&&method==="POST"&&/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(url.hostname)&&url.port==="") {
    const match=path.match(/^\/admin\/api\/(\d{4}-(?:01|04|07|10))\/graphql\.json$/);
    if(match&&!url.search&&url.pathname===path) {
      version=match[1];accountId=url.hostname;
      family=shopifyAdminIdentityFamily(init?.body)
        ??(version===SHOPIFY_ORDER_READ_API_VERSION?(shopifyOrderReadFamily(init?.body)??shopifyPermissionScopeFamily(init?.body)):null);
    }
  } else if(provider==="meta"&&url.origin==="https://graph.facebook.com") {
    const match=path.match(/^\/(v[0-9]+\.[0-9]+)\/(act_[0-9]+)\/insights$/);
    if(match&&method==="GET"){family=url.searchParams.get("breakdowns")==="product_id"?"product_insights":"insights";version=match[1];accountId=match[2];}
    const common=path.match(/^\/(v[0-9]+\.[0-9]+)\/(oauth\/access_token|debug_token|me\/adaccounts|me\/permissions)$/);
    if(common&&((common[2]==="me/permissions"&&method==="DELETE")||(common[2]!=="me/permissions"&&["GET","POST"].includes(method)))) {
      version=common[1];family=({"oauth/access_token":"token","debug_token":"token_debug","me/adaccounts":"account_discovery","me/permissions":"revoke"})[common[2]];
    }
    const identity = path.match(/^\/(v[0-9]+\.[0-9]+)\/[1-9][0-9]{0,29}(\/products)?$/);
    if (identity && method === "GET") {
      family = metaIdentityFamily(url, Boolean(identity[2]), init);
      version = identity[1];
      // Graph object/catalog IDs are NOT ad-account IDs. Current account/client scope
      // must still come from the trusted context loader and approved operation profile.
    }
  } else if(provider==="google_ads") {
    if(url.origin==="https://oauth2.googleapis.com"&&method==="POST"&&["/token","/revoke"].includes(path)) family=path==="/token"?"token":"revoke";
    if(url.origin==="https://googleads.googleapis.com") {
      const search=path.match(/^\/(v[0-9]+)\/customers\/([0-9]+)\/googleAds:search$/);
      const discovery=path.match(/^\/(v[0-9]+)\/customers:listAccessibleCustomers$/);
      if(search&&method==="POST"){family="reporting_query";version=search[1];accountId=search[2];}
      if(discovery&&method==="GET"){family="account_discovery";version=discovery[1];}
    }
    if(url.origin==="https://merchantapi.googleapis.com"&&method==="GET"&&init?.body==null) {
      const products=path.match(/^\/products\/v1\/accounts\/([1-9][0-9]{0,18})\/products$/);
      const queryOk=[...url.searchParams.keys()].every(k=>["pageSize","pageToken"].includes(k)&&url.searchParams.getAll(k).length===1);
      if(products&&BigInt(products[1])<=9223372036854775807n&&queryOk&&url.searchParams.get("pageSize")==="1000") {
        family="merchant_products";version="products/v1";accountId=products[1];
      }
    }
  } else if(provider==="klaviyo"&&url.origin==="https://a.klaviyo.com") {
    const families={"/api/metrics":["GET","metrics"],"/api/events":["GET","events"],"/api/accounts":["GET","account_discovery"],
      "/api/campaign-values-reports":["POST","campaign_values"],"/api/flow-values-reports":["POST","flow_values"],"/oauth/token":["POST","token"],"/oauth/revoke":["POST","revoke"]};
    if(families[path]?.[0]===method) family=families[path][1];
    if(path==="/api/metric-aggregates"&&method==="POST"&&!url.search&&typeof init?.body==="string") family="email_click_aggregate";
    // Event detail has its own native rate limit. Never reuse the list-events quota.
    if(/^\/api\/events\/[A-Za-z0-9_-]{1,256}$/.test(path)&&method==="GET"&&init?.body==null
      &&[...url.searchParams.keys()].length===3
      &&["include","fields[event]","fields[metric]"].every(k=>url.searchParams.getAll(k).length===1)
      &&url.searchParams.get("include")==="metric"&&["id,datetime,timestamp","id,datetime,timestamp,event_properties"].includes(url.searchParams.get("fields[event]"))
      &&url.searchParams.get("fields[metric]")==="id,name,integration") family="event_detail";
    if(/^\/api\/campaigns\/[A-Za-z0-9_-]{1,256}\/relationships\/campaign-messages$/.test(path)
      &&method==="GET"&&init?.body==null&&[...url.searchParams.keys()].every(k=>k==="page[cursor]")
      &&url.searchParams.getAll("page[cursor]").length<=1) family="campaign_message_relationships";
  }
  if(!family) throw control("not_configured");
  if(provider==="klaviyo"&&path.startsWith("/api/")) version=init.headers?.get?.("revision")??null;
  // include modifiers may have extra quotas. Never send filter/fields/query/body/token to resolver.
  if(provider==="klaviyo"&&(url.searchParams.getAll("include").length>1||[...url.searchParams.keys()].some(k=>k.startsWith("additional-fields")))) throw control("not_configured");
  const includes=provider==="klaviyo"?(url.searchParams.get("include")??"").split(",").filter(Boolean).sort():[];
  if(includes.some(v=>!/^[a-z][a-z0-9_.-]{0,63}$/.test(v))) throw control("not_configured");
  return Object.freeze({provider,family,accountId,organizationId,version,includes:Object.freeze([...new Set(includes)])});
}

export function createQuotaManagedFetch({provider,guard,resolveOperation,isDispatchCurrent,lane,fetchFn=globalThis.fetch,readExecution}) {
  if(!["shopify_partner","shopify_admin","shopify_oauth","meta","google_ads","klaviyo"].includes(provider)||typeof guard?.execute!=="function"||typeof resolveOperation!=="function"
    ||!["interactive","background"].includes(lane)||typeof fetchFn!=="function"||managed.has(fetchFn)
    ||readExecution!==undefined&&(!readExecutions.has(readExecution)||provider==="shopify_partner")) throw new Error("QUOTA_NATIVE_TRANSPORT_INPUT_INVALID");
  if(provider==="shopify_oauth"&&(lane!=="background"||typeof isDispatchCurrent!=="function"))throw Error("QUOTA_NATIVE_TRANSPORT_INPUT_INVALID");
  const shared=readExecutions.get(readExecution);
  let attempts=0,closed=false;
  const count=()=>shared?.attempts??attempts;
  const isClosed=()=>closed||shared?.closed===true;
  const seal=()=>{if(shared)shared.closed=true;};
  const fetchManaged=async(input,init={})=>{
    let abortSignal;
    const onAbort=()=>seal();
    try {
    if(isClosed()) throw control("not_configured",count());
    // Copy mutable URL/header/form objects BEFORE awaiting resolver or quota persistence.
    let requestUrl,requestInit;
    try {
      if(typeof input!=="string"&&!(input instanceof URL)) throw Error();
      requestUrl=new URL(input).toString();
      if(init.body!=null&&typeof init.body!=="string"&&!(init.body instanceof URLSearchParams)) throw Error();
      requestInit={method:(init.method??"GET").toUpperCase(),headers:new Headers(init.headers),
        ...(init.body==null?{}:{body:init.body.toString()}),...(init.signal?{signal:init.signal}:{}),redirect:"error"};
    } catch {throw control("not_configured");}
    const metadata=descriptor(provider,requestUrl,requestInit);
    if(requestInit.signal?.aborted) throw control("not_sent");
    if(shared&&requestInit.signal) {
      abortSignal=requestInit.signal;
      abortSignal.addEventListener("abort",onAbort,{once:true});
    }
    let operationKey;
    try {operationKey=await resolveOperation(metadata);} catch {throw control("not_configured");}
    if(!/^[a-f0-9]{64}$/.test(operationKey??"")) throw control("not_configured");
    if(isClosed()||requestInit.signal?.aborted) throw control("not_sent",count());
    let response,rejected=false,quotaSignal=null,quotaObservation=null,adminPayload,costBudgetExceeded=false;
    let result;
    try {result=await guard.execute({operationKey,lane,...provider==="shopify_admin"?{requiredCostUnit:SHOPIFY_ADMIN_COST_UNIT}:{},
      beforeDispatch:async()=>{
        if(isClosed()||requestInit.signal?.aborted) return false;
        const current=isDispatchCurrent?await isDispatchCurrent(metadata,operationKey):true;
        return current===true&&!isClosed()&&!requestInit.signal?.aborted;
      },run:async(requestedCostCeiling)=>{
      // No silent redirect: credentials cannot move to another target or bypass a second debit.
      if(isClosed()||requestInit.signal?.aborted) throw Error("QUOTA_NATIVE_DISPATCH_CLOSED");
      if(provider==="shopify_admin"&&(!Number.isSafeInteger(requestedCostCeiling)||requestedCostCeiling<1))throw Error("QUOTA_NATIVE_COST_BUDGET_REQUIRED");
      if(count()>=Number.MAX_SAFE_INTEGER) {seal();throw Error("QUOTA_NATIVE_ATTEMPT_COUNT_EXHAUSTED");}
      if(shared)shared.attempts++;else attempts++;
      try {
      response=await fetchFn(requestUrl,requestInit);
      if(!response||typeof response.ok!=="boolean"||typeof response.json!=="function") {seal();return {outcome:"unknown"};}
      rejected=!response.ok;
      if((response.headers?.get?.("content-type")??"").includes("json")) {
        try {
          const payload=await response.clone().json();
          if(provider==="shopify_oauth") {
            // Validate before settlement. Never persist token fields in quota feedback.
            rejected ||= ![payload?.access_token,payload?.refresh_token].every(t=>typeof t==="string"&&t.trim())
              || Boolean(payload?.associated_user)
              || ![payload?.expires_in,payload?.refresh_token_expires_in].every(n=>Number.isSafeInteger(n)&&n>0);
          }
          if(provider==="shopify_admin")adminPayload=payload;
          quotaObservation=googleQuotaObservation(metadata,response.status,payload);
          const errors=Array.isArray(payload?.errors)?payload.errors:[];
          rejected=rejected||Boolean(payload?.error)||errors.length>0;
          if(provider==="shopify_admin"&&payload&&Object.hasOwn(payload,"errors")&&!Array.isArray(payload.errors))rejected=true;
          // Exact provider-specific GraphQL codes only; HTTP status or mixed errors cannot widen a stop.
          if(provider==="shopify_partner"&&[200,429].includes(response.status)&&!payload?.error&&errors.length>0
            &&errors.every(error=>String(error?.extensions?.code)==="429")) quotaSignal="shopify_partner_throttled";
          if(provider==="shopify_admin"&&[200,429].includes(response.status)&&!payload?.error&&errors.length>0
            &&errors.every(error=>error?.extensions?.code==="THROTTLED"))quotaSignal="shopify_admin_throttled";
        } catch {rejected=true;}
      } else if(provider==="shopify_oauth") rejected=true;
      const feedback=provider==="shopify_admin"?shopifyAdminCostFeedback(response.status,adminPayload):quotaResponseFeedback(metadata,response);
      if(provider==="shopify_admin"&&["shopify_admin_cost_observed","shopify_admin_cost_partial"].includes(feedback.kind)) {
        costBudgetExceeded=feedback.requestedQueryCost>requestedCostCeiling;
        if(costBudgetExceeded){rejected=true;closed=true;seal();}
      }
      // Admin success needs a complete native cost observation; missing/invalid is never zero.
      if(provider==="shopify_admin"&&feedback.kind!=="shopify_admin_cost_observed")rejected=true;
      if(rejected)seal();
      return rejected?{outcome:"rejected",connectionFailure:[401,403].includes(response.status),quotaSignal,feedback,quotaObservation,
        ...costBudgetExceeded?{costBudgetExceeded:true}:{}}:{outcome:"success",value:response,feedback};
      } catch(error) {seal();throw error;}
    }});} catch {throw new Error("QUOTA_NATIVE_TRANSPORT_UNAVAILABLE");}
    if(result?.status==="returned") {
      if(shared?.closed)throw new Error("QUOTA_NATIVE_TRANSPORT_STOPPED");
      return result.value;
    }
    seal();
    if(result?.status==="stopped"&&result.stopRecorded===true&&costBudgetExceeded)throw new Error("QUOTA_NATIVE_COST_BUDGET_EXCEEDED");
    // Keep native HTTP 401/403/429 handlers, but only AFTER the quota stop persists.
    // The native parser owns the unchanged response; its body never enters quota persistence.
    if(result?.status==="stopped"&&result.stopRecorded===true&&rejected&&response) {
      if(response.ok) throw new Error("QUOTA_NATIVE_PROVIDER_REJECTED");
      return response;
    }
    if(["waiting","not_configured","clock_invalid","already_reserved","not_sent"].includes(result?.status)) {
      // A first-boundary wait terminates this execution's transport, including pending concurrent entries.
      if(result.status==="waiting"&&count()===0) closed=true;
      throw control(result.status,count());
    }
    // Unknown external execution must never be misclassified as a proven-not-sent wait.
    throw new Error("QUOTA_NATIVE_TRANSPORT_STOPPED");
    } catch(error) {
      seal();
      // Preserve the authentic error identity through SDK wrappers; update its
      // immutable receipt to the whole read's physical attempts, never caller JSON.
      if(shared&&controls.has(error)) {
        const proof=controls.get(error);
        controls.set(error,Object.freeze({...proof,priorBoundaryAttempts:count()}));
      }
      throw error;
    } finally {
      abortSignal?.removeEventListener("abort",onAbort);
    }
  };
  managed.set(fetchManaged,provider);
  return fetchManaged;
}
