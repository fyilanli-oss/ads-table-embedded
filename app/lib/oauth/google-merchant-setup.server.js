import {createGoogleAdsRestClient} from "../providers/google-ads-rest.server.js";
import {listGoogleMerchantLinks} from "../providers/google-merchant-account-link.server.js";
import {runIdentityReadDeadline} from "../providers/identity-read-deadline.server.js";

const denied = () => ({stage:"merchant_denied", choices:[]});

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
    const id = listOnly ? null : choice ?? (links.length === 1 ? links[0].merchant_id : null);
    if (id && !byId.has(id)) throw new Error("GOOGLE_MERCHANT_LINK_CHANGED");
    async function get(path) {
      const response = await fetchFn("https://merchantapi.googleapis.com/"+path,{
        method:"GET",signal,redirect:"error",headers:{authorization:"Bearer "+accessToken,accept:"application/json"}});
      if (response.status === 403) return null;
      if (!response.ok) throw new Error("GOOGLE_MERCHANT_HTTP_FAILED");
      const data = await response.json();
      if (!data || typeof data !== "object" || Array.isArray(data) || Object.hasOwn(data,"error"))
        throw new Error("GOOGLE_MERCHANT_RESPONSE_INVALID");
      return data;
    }
    const choices = [];
    for (const target of id ? [id] : byId.keys()) {
      const info = await get("accounts/v1/accounts/"+target);
      if (!info) return denied();
      if (info.name !== "accounts/"+target || info.accountId !== target)
        throw new Error("GOOGLE_MERCHANT_ACCOUNT_MISMATCH");
      if (typeof info.accountName !== "string" || !info.accountName.trim() || info.accountName.length>512)
        throw new Error("GOOGLE_MERCHANT_NAME_INVALID");
      choices.push({id:target,name:info.accountName});
    }
    if (!id) return {stage:"select_merchant",choices};
    const sample = await get("products/v1/accounts/"+id+"/products?pageSize=1");
    if (!sample) return denied();
    const products = Object.hasOwn(sample,"products") ? sample.products : [];
    if (!Array.isArray(products) || products.length>1 || products.some(p=>
      typeof p?.name !== "string" || !p.name.startsWith("accounts/"+id+"/products/") || p.name.endsWith("/")))
      throw new Error("GOOGLE_MERCHANT_PRODUCTS_INVALID");
    const after = await read();
    const matches = after.filter(link=>link.merchant_id===id);
    if (matches.length!==1 || matches[0].resource_name!==byId.get(id) || (!choice && after.length!==1))
      throw new Error("GOOGLE_MERCHANT_LINK_CHANGED");
    return {stage:"verified",id,name:choices[0].name,link:byId.get(id)};
  }});
}
