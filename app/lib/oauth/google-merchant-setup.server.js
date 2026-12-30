import {createGoogleAdsRestClient} from "../providers/google-ads-rest.server.js";
import {listGoogleMerchantLinks} from "../providers/google-merchant-account-link.server.js";
import {runIdentityReadDeadline} from "../providers/identity-read-deadline.server.js";

const denied = () => ({stage:"merchant_denied", choices:[]});

// Only an unambiguous denial for the account being listed can exclude it.
// General authentication, project and quota failures must stop discovery.
async function accountAccessDenied(response, target) {
  const body = await response.json().catch(() => null);
  const error = body?.error;
  const expected = response.status === 401 ? "UNAUTHENTICATED" : "PERMISSION_DENIED";
  if (error?.code !== response.status || error.status !== expected ||
      !Array.isArray(error.details) || error.details.length !== 1) return false;
  const [detail] = error.details;
  return detail?.["@type"] === "type.googleapis.com/google.rpc.ErrorInfo" &&
    detail.domain === "merchantapi.googleapis.com" &&
    detail.metadata?.REASON === "PERMISSION_DENIED_ACCOUNTS" &&
    detail.metadata.ACCOUNT_IDS === "[" + target + "]";
}

// Only the server-verified pending or active advertiser supplies Ads and login IDs.
export async function checkGoogleMerchant({account, accessToken, developerToken, fetchFn, choice, listOnly = false}) {
  return runIdentityReadDeadline({timeoutMs:120000, run:async signal => {
    const adsClient = createGoogleAdsRestClient({accessToken, developerToken,
      loginCustomerId:account.loginAccountId === account.id ? null : account.loginAccountId,
      fetchFn:(url,init)=>fetchFn(url,{...init,signal,redirect:"error"})});
    const read = async () => (await listGoogleMerchantLinks({adsClient, customerId:account.id,signal})).links;
    const links = await read();
    if (!links.length) return {stage:"merchant_missing",choices:[]};
    const byId = new Map(links.map(link=>[link.merchant_id,link.resource_name]));
    if (links.length !== byId.size) throw new Error("GOOGLE_MERCHANT_LINK_DUPLICATE");
    const requested = listOnly ? null : choice;
    if (requested != null && !byId.has(requested)) throw new Error("GOOGLE_MERCHANT_LINK_CHANGED");
    async function get(path, listingTarget) {
      const response = await fetchFn("https://merchantapi.googleapis.com/"+path,{
        method:"GET",signal,redirect:"error",headers:{authorization:"Bearer "+accessToken,accept:"application/json"}});
      if (listingTarget && (response.status === 401 || response.status === 403)
          && await accountAccessDenied(response, listingTarget)) return null;
      if (!listingTarget && response.status === 403) return null;
      if (!response.ok) throw new Error("GOOGLE_MERCHANT_HTTP_FAILED");
      const data = await response.json();
      if (!data || typeof data !== "object" || Array.isArray(data) || Object.hasOwn(data,"error"))
        throw new Error("GOOGLE_MERCHANT_RESPONSE_INVALID");
      return data;
    }
    const choices = [];
    for (const target of requested ? [requested] : byId.keys()) {
      const info = await get("accounts/v1/accounts/"+target, target);
      if (!info) continue;
      if (info.name !== "accounts/"+target || info.accountId !== target)
        throw new Error("GOOGLE_MERCHANT_ACCOUNT_MISMATCH");
      if (typeof info.accountName !== "string" || !info.accountName.trim() || info.accountName.length>512)
        throw new Error("GOOGLE_MERCHANT_NAME_INVALID");
      choices.push({id:target,name:info.accountName});
    }
    if (!choices.length) return denied();
    if (listOnly || choices.length > 1) return {stage:"select_merchant",choices};
    const id = choices[0].id;
    const sample = await get("products/v1/accounts/"+id+"/products?pageSize=1");
    if (!sample) return denied();
    const products = Object.hasOwn(sample,"products") ? sample.products : [];
    if (!Array.isArray(products) || products.length>1 || products.some(p=>
      typeof p?.name !== "string" || !p.name.startsWith("accounts/"+id+"/products/") || p.name.endsWith("/")))
      throw new Error("GOOGLE_MERCHANT_PRODUCTS_INVALID");
    const after = await read();
    const matches = after.filter(link=>link.merchant_id===id);
    // Auto-selection is valid only for the same set of links, including
    // inaccessible ones. Never silently pick a newly linked alternative.
    const changed = !choice && (after.length !== byId.size ||
      new Set(after.map(link => link.merchant_id)).size !== byId.size ||
      after.some(link => byId.get(link.merchant_id) !== link.resource_name));
    if (matches.length!==1 || matches[0].resource_name!==byId.get(id) || changed)
      throw new Error("GOOGLE_MERCHANT_LINK_CHANGED");
    return {stage:"verified",id,name:choices[0].name,link:byId.get(id)};
  }});
}
