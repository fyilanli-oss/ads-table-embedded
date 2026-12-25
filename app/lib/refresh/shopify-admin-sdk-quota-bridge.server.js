import {AsyncLocalStorage} from "node:async_hooks";
import {abstractFetch} from "@shopify/shopify-api/runtime";
import {isQuotaManagedFetchForProvider} from "./quota-native-fetch.server.js";
import {shopifyAdminIdentityFamily} from "./shopify-admin-identity-quota.server.js";
import {shopifyOrderReadFamily} from "../shopify/order-read-protocol.server.js";
import {shopifyPermissionScopeFamily} from "../shopify/permission-scope-protocol.server.js";
import {IdentityReadDeadlineError,runIdentityReadDeadline} from "../providers/identity-read-deadline.server.js";
const wrappedClients=new WeakSet();
const bridges=new WeakSet();
const bridgeClosers=new WeakMap();
const orderClients=new WeakMap();
const clientClosers=new WeakMap();
const orderReadFamily=raw=>shopifyOrderReadFamily(raw)??shopifyPermissionScopeFamily(raw);
export function isShopifyAdminIdentitySdkBridge(value) {return bridges.has(value);}
export function isShopifyAdminOrderSdkClient(value) {return orderClients.has(value);}
export function closeShopifyAdminOrderSdkClient(value) {orderClients.get(value)?.();}
export function closeShopifyAdminSdkClient(value) {clientClosers.get(value)?.();}
export function closeShopifyAdminIdentitySdkBridge(value) {bridgeClosers.get(value)?.();}

// Inactive SDK hook. Explicit bootstrap installation is a separate gate; no global setter,
// fallback fetch, token/session loader, config change or authority inference here.
export function createShopifyAdminIdentitySdkBridge() {
  const context=new AsyncLocalStorage();
  const lifetime=new AbortController();
  const fail=code=>new Error(`SHOPIFY_ADMIN_SDK_${code}`);
  async function fetch(input,init) {
    if(lifetime.signal.aborted)throw fail("RUNTIME_CLOSED");
    const call=context.getStore();
    if(!call)throw fail("UNBOUND_HTTP");
    if(call.closed||call.signal.aborted||call.failure)throw call.failure??fail("EXECUTION_CLOSED");
    if(call.requests++!==0) {call.failure=fail("EXTRA_HTTP_FORBIDDEN");throw call.failure;}
    try {
      const response=await call.transport(input,{...init,signal:call.signal});
      if(call.closed||call.signal.aborted||lifetime.signal.aborted)throw fail("EXECUTION_CLOSED");
      // Quota stop was already persisted. Do not hand native 401/403 to SDK auth recovery.
      if(!response?.ok)throw fail("NATIVE_REQUEST_FAILED");
      return response;
    } catch(error) {call.failure=error;throw error;}
  }
  function wrap({admin,transport,signal,timeoutMs=120000,...extra}={},classify=shopifyAdminIdentityFamily) {
    if(lifetime.signal.aborted)throw fail("RUNTIME_CLOSED");
    if(Object.keys(extra).length||typeof admin?.graphql!=="function"||wrappedClients.has(admin)||!isQuotaManagedFetchForProvider(transport,"shopify_admin")
      ||signal!==undefined&&!(signal instanceof AbortSignal)||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>600000)throw fail("INPUT_INVALID");
    const graphql=admin.graphql.bind(admin);
    const clientLifetime=new AbortController();
    let busy=false,failed=false;
    const client=Object.freeze({async graphql(query,options={}) {
      if(lifetime.signal.aborted)throw fail("RUNTIME_CLOSED");
      if(busy)throw fail("CONCURRENT_CALL_FORBIDDEN");
      if(failed)throw fail("EXECUTION_CLOSED");
      let variables,external;
      try {
        if(!options||typeof options!=="object"||Object.keys(options).some(k=>!["variables","tries","signal"].includes(k))
          ||options.tries!==undefined&&options.tries!==1||options.signal!==undefined&&!(options.signal instanceof AbortSignal))throw Error();
        variables=structuredClone(options.variables);
        if(!classify(JSON.stringify({query,variables})))throw Error();
        const signals=[signal,options.signal,clientLifetime.signal,lifetime.signal].filter(Boolean);external=AbortSignal.any(signals);
      } catch {throw fail("INPUT_INVALID");}
      busy=true;let call;
      try {
        return await runIdentityReadDeadline({signal:external,timeoutMs,run:child=>{
          call={transport,signal:child,requests:0,closed:false,failure:null};
          return context.run(call,async()=>{
            // Compare the actual SDK runtime hook immediately before calling the client.
            // An uninstalled/different adapter must not send an unguarded request first.
            if(abstractFetch!==fetch) {call.failure=fail("HOOK_NOT_INSTALLED");throw call.failure;}
            const response=await graphql(query,{variables,tries:1,signal:child});
            if(call.failure)throw call.failure;
            if(call.requests!==1) {call.failure=fail("BOUNDARY_NOT_OBSERVED");throw call.failure;}
            if(!response?.ok||typeof response.json!=="function") {call.failure=fail("RESPONSE_INVALID");throw call.failure;}
            return response;
          });
        }});
      } catch(error) {
        failed=true;
        if(error instanceof IdentityReadDeadlineError)throw error;
        throw call?.failure??fail("REQUEST_FAILED");
      } finally {busy=false;if(call)call.closed=true;}
    }});
    wrappedClients.add(client);
    const close=()=>{failed=true;clientLifetime.abort();};
    clientClosers.set(client,close);
    if(classify===orderReadFamily)orderClients.set(client,close);
    return client;
  }
  // Bind exactly one offline refresh grant to the SDK's own session rotation.
  async function renewOffline({shopify,session,transport,signal,timeoutMs=120000,current}) {
    if(!isQuotaManagedFetchForProvider(transport,"shopify_oauth")||typeof current!=="function"
      ||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>600000
      ||!session?.refreshToken||session.isOnline!==false||lifetime.signal.aborted)throw fail("INPUT_INVALID");
    const external=AbortSignal.any([signal,lifetime.signal].filter(Boolean));
    let call;
    try {
      return await runIdentityReadDeadline({signal:external,timeoutMs,run:child=>{
        call={signal:child,requests:0,closed:false,failure:null,async transport(url,init){
          if(url!=="https://"+session.shop+"/admin/oauth/access_token"
            ||JSON.parse(init.body).refresh_token!==session.refreshToken)throw fail("INPUT_INVALID");
          await current();
          const response=await transport(url,init);
          if(response.ok)await current();
          return response;
        }};
        return context.run(call,async()=>{
          if(abstractFetch!==fetch)throw fail("HOOK_NOT_INSTALLED");
          const sdk=await shopify.unauthenticated.admin(session.shop);
          if(call.failure||call.requests!==1)throw fail("BOUNDARY_NOT_OBSERVED");
          return sdk;
        });
      }});
    } catch(error) {
      if(error instanceof IdentityReadDeadlineError)throw error;
      throw call?.failure??fail("RENEWAL_FAILED");
    } finally {if(call)call.closed=true;}
  }
  // Keep the existing identity entry closed to caller-selected classifiers/modes.
  // Both entries use ONE SDK hook; no competing global adapter installation.
  const bridge=Object.freeze({fetch,renewOffline,wrap:options=>wrap(options),wrapOrders:options=>wrap(options,orderReadFamily)});
  bridges.add(bridge);bridgeClosers.set(bridge,()=>lifetime.abort());return bridge;
}
