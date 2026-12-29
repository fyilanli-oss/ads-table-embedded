import {usePermissionSettings} from "../components/use-permission-settings";
import {logPermissionFailure} from "../lib/server-error-log.server.js";
import {checkDisconnectRefresh, inspectDisconnect, createPermissionSettings, providerStatus, PERMISSION_SETTINGS_AVAILABILITY} from "../lib/shopify/permission-settings.server.js";
import type {PermissionFeature} from "../lib/ui/permission-explanation-flow.js";
import type {ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs, ShouldRevalidateFunctionArgs} from "react-router";
import {boundary} from "@shopify/shopify-app-react-router/server";
import {readProductPermissionStatus, readShopifyPermissionStatuses, type ProductPermissionStatus} from "../lib/shopify/product-permission-status.server.js";
import {ProductAccessRemoval} from "../components/product-access-removal";
import {OrderAccessRemoval} from "../components/order-access-removal";
import {
  useActionData,
  useFetcher,
  useLoaderData,
  useNavigation,
  useRevalidator,
  useSubmit,
} from "react-router";
import {useEffect, useRef, useState} from "react";
import {createMetaProbeButtonRunner, type MetaProbeButtonResult} from "../lib/providers/meta-probe-button.js";
import {
  authenticate,
  database,
  providerTokenVault,
  permissionSetup,
  permissionRelease,
} from "../shopify.server";
import {
  resolveShopifyRouteAuthority,
} from "../lib/shopify/shopify-route-authority.server.js";
import {createGoogleOAuthRuntime} from "../lib/oauth/google-oauth-runtime.server.js";
import {createMetaOAuthRuntime} from "../lib/oauth/meta-oauth-runtime.server.js";
import {createKlaviyoOAuthRuntime, normalizeKlaviyoEstimatedSpend} from "../lib/oauth/klaviyo-oauth-runtime.server.js";
import {klaviyoSetupAccount, klaviyoSpendError, KLAVIYO_SPEND_ERROR} from "../lib/ui/klaviyo-setup-state.js";
import {
  buildGoogleAdsAuthorizationUrl,
} from "../lib/providers/google-ads-rest.server.js";
import {buildMetaAuthorizationUrl} from "../lib/providers/meta-graph.server.js";
import {buildKlaviyoAuthorizationUrl} from "../lib/providers/klaviyo-api.server.js";
import {AdsTableNavigation} from "../components/adstable-navigation";

type Advertiser = {
  id: string;
  name: string;
  status: string | null;
  currency: string | null;
  timezone: string | null;
};

type DisconnectPending = {view: "disconnect_pending"; retryAvailable: boolean; connectionId: string; version: number};

type State =
  | DisconnectPending
  | {view: "combined"; permission?: import("../lib/shopify/permission-settings.server.js").PermissionSettingsResult}
  | {view: "permissions_incomplete"}
  | {view: "disconnected"; notice: "cancelled" | "disconnected" | null}
  | {view: "pending"; accounts: Advertiser[]}
  | {view: "pending_reporting"; accounts: Advertiser[]}
  | {view: "connected"; googleAccessDenied?: boolean; metaRefresh?: "paused" | "unknown"; accounts: Advertiser[]; reportingAccountId: string; connectionBinding?: {connectionId: string; version: number; merchant?: {id:string;name:string|null;selectionId:string; warning?:"merchant_target_not_linked"|"merchant_quota_missing"|"merchant_products_access_denied"}}}
  | {view: "reauthorization"; missingScopes?: readonly string[]}
  | {view: "error"; code: string; retry: "oauth" | "reload"};

type SpendStatus = {ok: true; intent: "check_klaviyo_spend"; provider: "klaviyo"; snapshot: KlaviyoState};
type ActionData =
  | SpendStatus
  | {ok: true; intent: "begin"; provider: Provider; authorizationUrl: string}
  | {ok: false; provider: Provider; code: string; fieldError?: string; intent?: "update_klaviyo_spend"}
  | undefined;

type Provider = "google_ads" | "meta" | "klaviyo";

type GoogleEvidenceResult = {
  status: "complete";
  observation_state: "present" | "not_observed_in_this_execution";
  account: {
    account_type_state: "test_observed" | "production_observed" | "not_observed";
    production_performance_evidence_eligible: boolean;
    campaign_context_row_count: number;
  };
  cart_data_sales: {
    row_count: number;
    sales_role_counts: Record<"Advertised" | "Cross-sell" | "Assisted" | "Unclassified", number>;
  };
  product_performance: {row_count: number};
  current_listing_tree: {row_count: number};
  pmax_asset_group_performance: {row_count: number};
};

type KlaviyoEvidenceResult = {
  status: "complete";
  observation_state: "present" | "not_observed_in_this_execution";
  business_date: string;
  campaign_messages: {row_count: number};
  flow_messages: {row_count: number};
  ordered_product_events: {row_count: number};
  resolved_product_sales: {
    row_count: number;
    channel_resolution_counts: {exact: number; unclassified: number};
    sales_role_counts: Record<
      "Advertised" | "Cross-sell" | "Assisted" | "Triggered" | "Unclassified",
      number
    >;
  };
};

type KlaviyoAccount = {
  id: string;
  name: string;
  currency: string;
  timezone: string;
};

type KlaviyoSpendPeriod = {
  billingConfirmed: boolean;
  id: string;
  amount: string;
  currency: string;
  effectiveFrom: string;
};

type KlaviyoState =
  | DisconnectPending
  | {view: "disconnected"; notice: "cancelled" | "disconnected" | null}
  | {view: "pending"; accounts: KlaviyoAccount[]}
  | {
      view: "connected";
      connectionId: string;
      connectedAt: string;
      connectionVersion: number;
      account: KlaviyoAccount;
      current: KlaviyoSpendPeriod;
    }
  | {view: "reauthorization"}
  | {view: "error"; code: string; retry: "oauth" | "reload"};

type LoaderData = State & {permissionViewOwner?: string;meta: State; klaviyo: KlaviyoState; permissionAvailability: typeof PERMISSION_SETTINGS_AVAILABILITY;
  shopifyProductAccess: ProductPermissionStatus; shopifyOrderAccess: ProductPermissionStatus; shopifyPermissionOwner: string | null;
  permissionUnavailableReasons?: Partial<Record<PermissionFeature, string>>};

function providerCodeOf(provider: Provider, error: unknown) {
  const prefix = provider === "meta"
    ? "META"
    : provider === "klaviyo" ? "KLAVIYO" : "GOOGLE_ADS";
  const source = error && typeof error === "object"
    ? error as {code?: unknown; message?: unknown; details?: Record<string, unknown>}
    : null;
  const providerCode = source?.details?.provider_error_code;
  if (
    typeof providerCode === "string"
    && /^[A-Z0-9_]{1,80}$/.test(providerCode)
  ) return prefix + "_PROVIDER_" + providerCode;
  const status = source?.details?.provider_status;
  if (status === "invalid_grant") return prefix + "_REAUTHORIZATION_REQUIRED";
  const semanticMessage = source?.message ?? (error instanceof Error ? error.message : "");
  if (
    typeof semanticMessage === "string"
    && /^[A-Z][A-Z0-9_]{2,79}$/.test(semanticMessage)
  ) return semanticMessage;
  const candidate = source?.code;
  return typeof candidate === "string"
    && /^[A-Z0-9_]{1,80}$/.test(candidate)
    && !/^[0-9A-Z]{5}$/.test(candidate)
    ? candidate
    : prefix + "_SETUP_FAILED";
}

function klaviyoAccount(value: Record<string, unknown>): KlaviyoAccount {
  return {
    id: String(value.id),
    name: String(value.name),
    currency: String(value.currency),
    timezone: String(value.timezone),
  };
}

function klaviyoPeriod(value: Record<string, unknown>): KlaviyoSpendPeriod {
  return {
    id: String(value.id),
    amount: String(value.amount),
    currency: String(value.currency),
    billingConfirmed: value.billingConfirmed === true,
    effectiveFrom: String(value.effectiveFrom),
  };
}

function view(account: Record<string, unknown>): Advertiser {
  return {
    id: String(account.id),
    name: String(account.name),
    status: typeof account.status === "string" ? account.status : null,
    currency: typeof account.currency === "string" ? account.currency : null,
    timezone: typeof account.timezone === "string" ? account.timezone : null,
  };
}

function reportingAccountName(state: State) {
  if (state.view !== "connected") return "";
  return state.accounts.find(
    (account) => account.id === state.reportingAccountId,
  )?.name ?? state.reportingAccountId;
}

async function routeAuthority(request: Request, loaderContext?: LoaderFunctionArgs["context"], readOnlyAfterAuthentication?: () => Promise<boolean>) {
  return resolveShopifyRouteAuthority({
    loaderContext,
    readOnlyAfterAuthentication,
    request,
    authenticateAdmin: authenticate.admin,
    database,
  });
}

// Pending broader grants require bound account selection. A connected reporting
// account returns to its existing view without a catalog-selection prerequisite.
function requiresCombinedSelection(inspected: any) {
  if (inspected?.state === "connected") return false;
  const scopes = inspected?.pending?.scopes;
  return Array.isArray(scopes) && scopes.some(scope => scope === "https://www.googleapis.com/auth/content" || scope === "catalog_management");
}

// Public presentation binding is prepared during the existing authenticated
// load, not when the merchant opens Disconnect. Reconciliation cannot read tokens
// or invoke native providers. A changed connection fails closed.
async function managementBinding(runtime: any, verified: Awaited<ReturnType<typeof routeAuthority>>, feature: "google_ads" | "meta", connection: any) {
  if (permissionRelease?.availability[feature] !== true) return undefined;
  const result = await runtime.combinedSetup.reconcile({installationAuthority: verified.installationAuthority});
  const reply = providerStatus(feature, result);
  if (reply.kind !== "status" || !reply.connection || reply.connection.connectionId !== connection.connectionId
    || reply.connection.reportingAccountId !== connection.reportingAccountId
    || reply.connection.accounts.length !== connection.accounts.length
    || !reply.connection.accounts.every(account => connection.accounts.some((other: any) => other.id === account.id))) {
    throw new Error("PERMISSION_SETTINGS_BINDING_INVALID");
  }
  return {connectionId: reply.connection.connectionId, version: reply.connection.version, ...(reply.connection.merchant ? {merchant:reply.connection.merchant} : {})};
}

async function loadGoogleState(
  verified: Awaited<ReturnType<typeof routeAuthority>>,
  url: URL,
): Promise<State> {
  const runtime = createGoogleOAuthRuntime({
    database,
    tokenVault: providerTokenVault,
    identityAuthorizationEnabled: permissionRelease?.availability.google_ads === true,
  });
  try {
    const inspected = await runtime.inspect({
      installationAuthority: verified.installationAuthority,
    });
    if (inspected.state === "disconnect_pending") return {
      view: "disconnect_pending", connectionId: inspected.connectionId, version: inspected.version,
      retryAvailable: await inspectDisconnect(database, verified.installationAuthority, "google_ads", inspected),
    };
    if (inspected.state === "reauthorization_required") return {view: "reauthorization"};
    if (inspected.state === "pending_merchant") return {view:"combined",permission:providerStatus("google_ads", {
      setupResumeAction:inspected.draft.stage, connectionId:inspected.pending.connectionId,
      connectionVersion:inspected.pending.version, reportingAccountId:inspected.draft.advertiser_id,
      accounts:inspected.draft.choices,
    })};
    if (requiresCombinedSelection(inspected)) return {view: "combined", permission: providerStatus("google_ads", {
      setupResumeAction: inspected.state === "pending_reporting_account_selection" ? "select_reporting_account" : "select_account",
      connectionId: inspected.pending.connectionId, connectionVersion: inspected.pending.version,
      reportingAccountId: null, accounts: inspected.accounts,
    })};
    if (inspected.state === "connected") {
      if (!inspected.connection.reportingAccountId) {
        throw new Error("GOOGLE_REPORTING_ACCOUNT_REQUIRED");
      }
      return {
        view: "connected",
        accounts: inspected.connection.accounts.map(view),
        reportingAccountId: inspected.connection.reportingAccountId,
        googleAccessDenied: inspected.connection.googleAccessDenied === true,
        connectionBinding: await managementBinding(runtime, verified, "google_ads", inspected.connection),
      };
    }
    if (inspected.state === "pending_reporting_account_selection") {
      return {
        view: "pending_reporting",
        accounts: inspected.accounts.map(view),
      };
    }
    if (inspected.state === "pending_account_selection") {
      return {
        view: "pending",
        accounts: inspected.accounts.map(view),
      };
    }
    const status = url.searchParams.get("google_status");
    // This return hint only explains an unfinished setup. Existing server-read
    // connected/account-selection authority above always takes precedence.
    if (status === "permissions_incomplete") return {view: "permissions_incomplete"};
    if (status === "error") {
      const callbackCode = url.searchParams.get("google_error");
      return {
        view: "error",
        code: callbackCode && /^[A-Z0-9_]{1,80}$/.test(callbackCode)
          ? callbackCode
          : "GOOGLE_CALLBACK_FAILED",
        retry: "oauth",
      };
    }
    return {
      view: "disconnected",
      notice: status === "cancelled"
        ? "cancelled"
        : status === "disconnected"
          ? "disconnected"
          : null,
    };
  } catch (error) {
    const code = providerCodeOf("google_ads", error);
    if (code === "GOOGLE_REAUTHORIZATION_REQUIRED" || code === "GOOGLE_IDENTITY_PENDING_REAUTHORIZATION_REQUIRED") {
      return {view: "reauthorization"};
    }
    return {view: "error", code, retry: "reload"};
  }
}

async function metaRefreshStatus(
  verified: Awaited<ReturnType<typeof routeAuthority>>,
  binding: {connectionId: string; version: number},
  account: string,
): Promise<"paused" | "unknown" | undefined> {
  const {workspaceId, installGeneration} = verified.installationAuthority;
  const shop = verified.identity?.shop;
  if (!shop?.shopId || !shop.myshopifyDomain || !database || typeof database !== "object"
    || !("query" in database) || typeof database.query !== "function") return "unknown";
  try {
    // Resolve the selection and its stop in one snapshot. A changed binding
    // must not be interpreted as a successful refresh check.
    const {rows} = await database.query(
      `select integrations.has_meta_permission_stop($1,$2,$3,$4,$5,$6,$7,a.reporting_selection_epoch) as paused
       from integrations.load_provider_identity_authority($1,$2,'meta',$3,$4) a
       where a.connection_id=$5 and a.connection_version=$6 and a.reporting_account_id=$7`,
      [workspaceId, installGeneration, shop.shopId, shop.myshopifyDomain, binding.connectionId, binding.version, account],
    );
    if (!Array.isArray(rows) || rows.length !== 1 || typeof rows[0]?.paused !== "boolean") return "unknown";
    return rows[0].paused ? "paused" : undefined;
  } catch {
    return "unknown";
  }
}

async function loadMetaState(
  verified: Awaited<ReturnType<typeof routeAuthority>>,
  url: URL,
): Promise<State> {
  try {
    const runtime = createMetaOAuthRuntime({
      database,
      tokenVault: providerTokenVault,
    identityAuthorizationEnabled: permissionRelease?.availability.meta === true,
    });
    const inspected = await runtime.inspect({
      settingsDisplayOnly: true,
      installationAuthority: verified.installationAuthority,
    });
    if (inspected.state === "disconnect_pending") return {
      view: "disconnect_pending", connectionId: inspected.connectionId, version: inspected.version,
      retryAvailable: await inspectDisconnect(database, verified.installationAuthority, "meta", inspected),
    };
    if (inspected.state === "reauthorization_required") {
      return {view: "reauthorization", missingScopes: inspected.missingScopes};
    }
    if (requiresCombinedSelection(inspected)) return {view: "combined", permission: providerStatus("meta", {
      setupResumeAction: inspected.state === "pending_reporting_account_selection" ? "select_reporting_account" : "select_account",
      connectionId: inspected.pending.connectionId, connectionVersion: inspected.pending.version,
      reportingAccountId: null, accounts: inspected.accounts,
    })};
    if (inspected.state === "connected") {
      if (!inspected.connection.reportingAccountId) {
        throw new Error("META_REPORTING_ACCOUNT_REQUIRED");
      }
      const connectionBinding = await managementBinding(runtime, verified, "meta", inspected.connection);
      return {
        view: "connected",
        accounts: inspected.connection.accounts.map(view),
        reportingAccountId: inspected.connection.reportingAccountId,
        connectionBinding,
        metaRefresh: connectionBinding ? await metaRefreshStatus(verified, connectionBinding, inspected.connection.reportingAccountId) : undefined,
      };
    }
    if (inspected.state === "pending_reporting_account_selection") {
      return {view: "pending_reporting", accounts: inspected.accounts.map(view)};
    }
    if (inspected.state === "pending_account_selection") {
      return {view: "pending", accounts: inspected.accounts.map(view)};
    }
    const status = url.searchParams.get("meta_status");
    if (status === "error") {
      const callbackCode = url.searchParams.get("meta_error");
      return {
        view: "error",
        code: callbackCode && /^[A-Z0-9_]{1,80}$/.test(callbackCode)
          ? callbackCode
          : "META_CALLBACK_FAILED",
        retry: "oauth",
      };
    }
    return {
      view: "disconnected",
      notice: status === "cancelled"
        ? "cancelled"
        : status === "disconnected"
          ? "disconnected"
          : null,
    };
  } catch (error) {
    const code = providerCodeOf("meta", error);
    if (code === "META_GRAPH_REQUEST_FAILED" && (error as {details?: {status?: number}})?.details?.status === 403) {
      return {view: "error", code: "META_ACCESS_CHECK_DENIED", retry: "reload"};
    }
    if (code === "META_REAUTHORIZATION_REQUIRED") {
      return {view: "reauthorization"};
    }
    return {view: "error", code, retry: "reload"};
  }
}

async function loadKlaviyoState(
  verified: Awaited<ReturnType<typeof routeAuthority>>,
  url: URL,
  connectedOnly = false,
): Promise<KlaviyoState> {
  try {
    const runtime = createKlaviyoOAuthRuntime({
      database,
      tokenVault: providerTokenVault,
    });
    const inspected = await runtime.inspect({
      connectedOnly,
      installationAuthority: verified.installationAuthority,
    });
    if (inspected.state === "disconnect_pending") return {
      view: "disconnect_pending", connectionId: inspected.connectionId, version: inspected.version,
      retryAvailable: await inspectDisconnect(database, verified.installationAuthority, "klaviyo", inspected),
    };
    if (inspected.state === "connected") {
      return {
        view: "connected",
        connectionId: inspected.spend.connectionId,
        connectedAt: inspected.connection.connectedAt,
        connectionVersion: inspected.spend.connectionVersion,
        account: klaviyoAccount(inspected.spend.account),
        current: klaviyoPeriod(inspected.spend.current),
      };
    }
    if (inspected.state === "pending_account_selection") {
      return {
        view: "pending",
        accounts: inspected.accounts.map(klaviyoAccount),
      };
    }
    if (inspected.state === "reauthorization_required") {
      return {view: "reauthorization"};
    }
    const status = url.searchParams.get("klaviyo_status");
    if (status === "error") {
      const callbackCode = url.searchParams.get("klaviyo_error");
      return {
        view: "error",
        code: callbackCode && /^[A-Z0-9_]{1,80}$/.test(callbackCode)
          ? callbackCode
          : "KLAVIYO_CALLBACK_FAILED",
        retry: "oauth",
      };
    }
    return {
      view: "disconnected",
      notice: status === "cancelled"
        ? "cancelled"
        : status === "disconnected" ? "disconnected" : null,
    };
  } catch (error) {
    const code = providerCodeOf("klaviyo", error);
    if (code === "KLAVIYO_REAUTHORIZATION_REQUIRED") {
      return {view: "reauthorization"};
    }
    return {view: "error", code, retry: "reload"};
  }
}

export const loader = async ({request, context}: LoaderFunctionArgs): Promise<LoaderData> => {
  const verified = await routeAuthority(request, context);
  const url = new URL(request.url);
  const [google, meta, klaviyo, shopifyAccess] = await Promise.all([
    loadGoogleState(verified, url),
    loadMetaState(verified, url),
    loadKlaviyoState(verified, url),
    readShopifyPermissionStatuses({verified, setup: permissionSetup,
      productsAvailable: permissionRelease?.availability.shopify_products === true,
      ordersAvailable: permissionRelease?.availability.shopify_orders === true}),
  ]);
  return {...google, meta, klaviyo, shopifyProductAccess: shopifyAccess.products, shopifyOrderAccess: shopifyAccess.orders,
    shopifyPermissionOwner: verified.identity?.shop?.shopId ?? null,
    permissionViewOwner: [verified.identity?.shop?.shopId, verified.installationAuthority.workspaceId, verified.installationAuthority.installGeneration].join(":"),
    permissionAvailability: permissionRelease?.availability ?? PERMISSION_SETTINGS_AVAILABILITY,
    permissionUnavailableReasons: permissionRelease?.unavailableReasons};
};

// Single Fetch aggregates thrown action headers at the leaf route. The layout's
// headers export alone cannot forward the SDK reauthorization header on .data.
export const headers: HeadersFunction = (args) => boundary.headers(args);

const permissionIntents = new Set(["permission_connect", "permission_status", "permission_reconcile", "permission_change_reporting", "permission_check_disconnect", "permission_disconnect", "permission_revoke_products", "permission_revoke_orders", "permission_select_accounts", "permission_select_reporting", "permission_select_merchant", "permission_list_merchants", "permission_change_merchant", "permission_check_merchant_products"]);

export function shouldRevalidate({formData, actionResult, defaultShouldRevalidate}: ShouldRevalidateFunctionArgs) {
  const intent = formData?.get("intent");
  if (intent === "permission_connect" && (actionResult as {disconnectPending?: boolean} | undefined)?.disconnectPending === true) return true;
  if (intent === "permission_disconnect" && (actionResult as {kind?: string} | undefined)?.kind === "unknown") return true;
  // Permission status reads are explicit; do not implicitly rerun provider loaders.
  if (typeof intent === "string" && permissionIntents.has(intent)) return false;
  // A field error or unconfirmed save is not permission to reread providers.
  if (intent === "check_klaviyo_spend" ||
      (intent === "update_klaviyo_spend" && actionResult?.ok === false)) return false;
  if (intent === "complete_klaviyo" && actionResult?.ok === false) return false;
  return defaultShouldRevalidate;
}

// Both OAuth entry points must verify the current installation, even for stale Settings tabs.
function providerProductAccess(verified: Awaited<ReturnType<typeof routeAuthority>>) {
  return readProductPermissionStatus({verified, setup: permissionSetup,
    available: permissionRelease?.availability.shopify_products === true});
}

const spendStatusSearch = "?check_klaviyo_spend=1";

export const action = async ({request}: ActionFunctionArgs) => {
  let fields: Promise<FormData> | undefined;
  const readForm = () => fields ??= request.formData();
  const checkingSpend = (input: FormData) =>
    input.get("provider") === "klaviyo" && input.get("intent") === "check_klaviyo_spend";
  let verified: Awaited<ReturnType<typeof routeAuthority>>;
  try {
    verified = await routeAuthority(request, undefined, async () => {
      const input = await readForm();
      return checkingSpend(input) || input.get("intent") === "permission_revoke_products";
    });
  } catch (error) {
    // Never start parsing a form on an authentication failure. The URL hint
    // can only select a data-free failure response, never authorize an action.
    if (error instanceof Response) throw error;
    if (fields) {
      const input = await fields.catch(() => null);
      if (!input || !checkingSpend(input)) throw error;
    } else if (!request.url || new URL(request.url).searchParams.get("check_klaviyo_spend") !== "1") {
      throw error;
    }
    return {ok: false, provider: "klaviyo", code: "KLAVIYO_SPEND_UPDATE_UNCONFIRMED"} satisfies ActionData;
  }
  const form = await readForm();
  const intent = form.get("intent");
  if (intent === "disconnect" || intent === "retry_disconnect" || intent === "permission_disconnect") {
    const permission = intent === "permission_disconnect";
    const field = permission ? "feature" : "provider";
    const selected = form.get(field);
    const id = form.get("connectionId");
    const version = form.get("version");
    const validProvider = selected === "meta" || selected === "google_ads" || (!permission && selected === "klaviyo");
    if (!validProvider || form.has(permission ? "provider" : "feature")
      || ["intent", field, "connectionId", "version"].some(key => form.getAll(key).length !== 1)
      || typeof id !== "string" || !id || id.trim() !== id || id.length > 128
      || typeof version !== "string" || !/^[1-9][0-9]*$/.test(version) || !Number.isSafeInteger(Number(version))) {
      return new Response("Invalid disconnect selection.", {status: 400});
    }
  }
  if (typeof intent === "string" && permissionIntents.has(intent)) {
    const featureValue = form.get("feature");
    const requestId = form.get("requestId");
    if (typeof featureValue !== "string" || !Object.hasOwn(PERMISSION_SETTINGS_AVAILABILITY, featureValue)
      || typeof requestId !== "string" || !/^[a-f0-9-]{36}$/.test(requestId)) {
      return new Response("Invalid permission action.", {status: 400});
    }
    const feature = featureValue as PermissionFeature;
    // A setup modal can outlive the Products grant. Check each submit, including automatic Merchant completion.
    if ((intent === "permission_connect" || intent === "permission_select_accounts" || intent === "permission_select_reporting"
      || intent === "permission_select_merchant" || intent === "permission_list_merchants" || intent === "permission_change_merchant" || intent === "permission_check_merchant_products" || (intent === "permission_change_reporting" && feature === "google_ads")) && feature !== "shopify_products" && feature !== "shopify_orders"
      && (permissionRelease?.availability ?? PERMISSION_SETTINGS_AVAILABILITY)[feature]) {
      const products = await providerProductAccess(verified);
      if (products === "missing") return {kind: "status" as const, feature, stage: "products_required", requestId};
      if (products !== "ready") return {kind: products === "unknown" ? "unknown" as const : "unavailable" as const, feature, requestId};
    }
    const settings = createPermissionSettings({shopify: permissionSetup,
      availability: permissionRelease?.availability ?? PERMISSION_SETTINGS_AVAILABILITY,
      providerRuntime: (provider) => provider === "meta"
        ? createMetaOAuthRuntime({database, tokenVault: providerTokenVault,
          identityAuthorizationEnabled: permissionRelease?.availability.meta === true})
        : provider === "klaviyo" ? createKlaviyoOAuthRuntime({database, tokenVault: providerTokenVault})
        : createGoogleOAuthRuntime({database, tokenVault: providerTokenVault,
          identityAuthorizationEnabled: permissionRelease?.availability.google_ads === true}),
    });
    try {
      let result;
      if (intent === "permission_check_disconnect") {
        if (feature !== "meta" && feature !== "google_ads" && feature !== "klaviyo")
          throw new Error("PERMISSION_SETTINGS_FEATURE_INVALID");
        result = await checkDisconnectRefresh(database, verified.installationAuthority, feature);
      }
      else if (intent === "permission_connect") result = await settings.connect({feature, verified, action: "connect",
        rerequest: feature === "meta" && form.get("rerequest") === "1"});
      else if (intent === "permission_list_merchants") result = await settings.merchant({feature,verified});
      else if (intent === "permission_change_merchant" || intent === "permission_check_merchant_products") {
        if (form.getAll("merchantId").length !== 1 || form.getAll("selectionId").length !== 1)
          throw new Error("PERMISSION_SETTINGS_MERCHANT_INVALID");
        result = await settings.merchant({feature,verified,checkProducts:intent === "permission_check_merchant_products",merchantId:String(form.get("merchantId")),
          selectionId:String(form.get("selectionId")),
          expected:{connectionId:String(form.get("connectionId") ?? ""),version:Number(form.get("version"))}});
      }
      else if (intent === "permission_reconcile") result = await settings.reconcile({feature, verified,
        reportingAccess: feature === "meta" && form.get("reportingAccess") === "1"});
      else if (intent === "permission_change_reporting" || intent === "permission_disconnect") {
        if (intent === "permission_change_reporting" && feature === "google_ads" &&
          (form.getAll("merchantId").length > 1 || form.getAll("selectionId").length > 1 || form.getAll("reportingAccountId").length !== 1))
          throw new Error("PERMISSION_SETTINGS_MERCHANT_INVALID");
        result = await settings.manage({feature, verified,
          ...(feature === "google_ads" && intent === "permission_change_reporting" ? {
            selectionId:String(form.get("selectionId") ?? ""),
            merchantId:form.has("merchantId") ? String(form.get("merchantId")) : undefined} : {}), operation: intent === "permission_disconnect" ? "disconnect" : "reporting",
          expected: {connectionId: String(form.get("connectionId") ?? ""), version: Number(form.get("version"))}, reportingAccountId: String(form.get("reportingAccountId") ?? "")});
      }
      else if (intent === "permission_status") {
        const encoded = form.get("expectedScopeBinding");
        if (encoded !== null && (typeof encoded !== "string" || encoded.length > 512)) throw new Error("PERMISSION_SETTINGS_SCOPE_BINDING_INVALID");
        result = await settings.status({feature, verified, ...(typeof encoded === "string" ? {expectedScopeBinding: JSON.parse(encoded)} : {})});
      }
      else if (intent === "permission_revoke_products") {
        if (feature !== "shopify_products") throw new Error("PERMISSION_SETTINGS_FEATURE_INVALID");
        result = await settings.revokeProducts({feature, verified, action: "revoke"});
      }
      else if (intent === "permission_revoke_orders") {
        if (feature !== "shopify_orders") throw new Error("PERMISSION_SETTINGS_FEATURE_INVALID");
        result = await settings.revokeOrders({feature, verified, action: "revoke"});
      }
      else {
        const expected = {connectionId: String(form.get("connectionId") ?? ""), version: Number(form.get("version"))};
        const encoded = String(form.get("selectedAccountIds") ?? "[]");
        if (encoded.length > 1024) throw new Error("PERMISSION_SETTINGS_ACCOUNTS_INVALID");
        result = await settings.select({feature, verified, expected,
          merchantId: form.getAll("merchantId").length === 1 ? String(form.get("merchantId")) : undefined,
          operation: intent === "permission_select_merchant" ? "merchant" : intent === "permission_select_accounts" ? "accounts" : "reporting",
          selectedAccountIds: JSON.parse(encoded), reportingAccountId: String(form.get("reportingAccountId") ?? "")});
      }
      return {...result, requestId};
    } catch (error) {
      if (error instanceof Response) throw error;
      if (intent === "permission_connect" && error instanceof Error && error.message === "IDENTITY_OAUTH_DISCONNECT_PENDING") {
        return {kind: "unknown" as const, feature, requestId, disconnectPending: true};
      }
      logPermissionFailure({feature, intent, requestId, error});
      return {kind: "unknown" as const, feature, requestId};
    }
  }
  if (typeof intent === "string" && intent.startsWith("permission_")) {
    return new Response("Invalid permission action.", {status: 400});
  }
  const providerValue = form.get("provider");
  const provider: Provider = providerValue === "meta" || providerValue === "klaviyo"
    ? providerValue
    : "google_ads";

  if (provider === "klaviyo" && intent === "check_klaviyo_spend") {
    const snapshot = await loadKlaviyoState(verified, new URL(request.url), true);
    if (snapshot.view === "error") {
      return {ok: false, provider, code: "KLAVIYO_SPEND_UPDATE_UNCONFIRMED"} satisfies ActionData;
    }
    return {ok: true, provider, intent, snapshot} satisfies SpendStatus;
  }

  if ((intent === "begin" || intent === "select" || intent === "finish_reporting"
    || (provider === "klaviyo" && intent === "complete_klaviyo"))
    && await providerProductAccess(verified) !== "ready") {
    return {ok: false, provider, code: "SHOPIFY_PRODUCTS_REQUIRED"} satisfies ActionData;
  }

  if (provider === "klaviyo" && intent === "complete_klaviyo") {
    try {
      normalizeKlaviyoEstimatedSpend(String(form.get("estimatedSpend") ?? ""));
    } catch {
      return {ok: false, provider, code: "KLAVIYO_ESTIMATED_SPEND_INVALID",
        fieldError: KLAVIYO_SPEND_ERROR} satisfies ActionData;
    }
  }

  try {
    const runtime = provider === "meta"
      ? createMetaOAuthRuntime({database, tokenVault: providerTokenVault,
        identityAuthorizationEnabled: permissionRelease?.availability.meta === true})
      : provider === "klaviyo"
        ? createKlaviyoOAuthRuntime({database, tokenVault: providerTokenVault})
        : createGoogleOAuthRuntime({database, tokenVault: providerTokenVault,
          identityAuthorizationEnabled: permissionRelease?.availability.google_ads === true});
    if (intent === "begin") {
      const started = await runtime.oauthBoundary.begin({
        installationAuthority: verified.installationAuthority,
        provider,
      });
      return {
        ok: true,
        intent: "begin",
        provider,
        authorizationUrl: provider === "meta"
          ? buildMetaAuthorizationUrl({
            config: runtime.config,
            state: started.state,
          })
          : provider === "klaviyo"
            ? buildKlaviyoAuthorizationUrl({
              config: runtime.config,
              state: started.state,
              pkceChallenge: started.pkceChallenge,
            })
          : buildGoogleAdsAuthorizationUrl({
            config: runtime.config,
            state: started.state,
            pkceChallenge: started.pkceChallenge,
          }),
      } satisfies ActionData;
    }

    if (provider === "klaviyo" && intent === "complete_klaviyo") {
      await runtime.complete({
        installationAuthority: verified.installationAuthority,
        billingCurrency: String(form.get("billingCurrency") ?? "USD"),
        accountId: String(form.get("accountId") ?? ""),
        estimatedSpend: String(form.get("estimatedSpend") ?? ""),
      });
      return verified.context.redirect("/settings");
    }

    if (provider === "klaviyo" && intent === "update_klaviyo_spend") {
      await runtime.updateSpend({
        requestId: form.get("requestId"),
        expected: {
          accountId: form.get("accountId"),
          connectionId: form.get("connectionId"),
          connectedAt: form.get("connectedAt"),
          version: Number(form.get("connectionVersion")),
        },
        billingCurrency: form.get("billingCurrency"),
        installationAuthority: verified.installationAuthority,
        estimatedSpend: String(form.get("estimatedSpend") ?? ""),
      });
      return verified.context.redirect("/settings");
    }

    if (intent === "select") {
      const selected = form.getAll("accountIds")
        .filter((value): value is string => typeof value === "string");
      await runtime.select({
        installationAuthority: verified.installationAuthority,
        selectedAccountIds: selected,
      });
      return verified.context.redirect("/settings");
    }

    if (intent === "finish_reporting") {
      const reportingAccountId = form.get("reportingAccountId");
      await runtime.finishReporting({
        installationAuthority: verified.installationAuthority,
        reportingAccountId: typeof reportingAccountId === "string"
          ? reportingAccountId
          : "",
      });
      return verified.context.redirect("/settings");
    }

    if (intent === "change_reporting") {
      const reportingAccountId = form.get("reportingAccountId");
      const result = await runtime.changeReporting({
        installationAuthority: verified.installationAuthority,
        reportingAccountId: typeof reportingAccountId === "string"
          ? reportingAccountId
          : "",
      });
      if (result?.status === "refresh_in_progress" || result?.stage === "refresh_in_progress") {
        return {ok:false, provider, code:"REPORTING_REFRESH_IN_PROGRESS"} satisfies ActionData;
      }
      return verified.context.redirect("/settings");
    }

    if (intent === "disconnect" || intent === "retry_disconnect") {
      const binding = {connectionId: String(form.get("connectionId")), version: Number(form.get("version"))};
      const result = await runtime.disconnect({
        ...(intent === "retry_disconnect" ? {retry: binding} : {expected: binding}),
        installationAuthority: verified.installationAuthority,
      });
      if (result?.status === "refresh_in_progress") {
        return {ok: false, provider, code: "DISCONNECT_REFRESH_IN_PROGRESS"} satisfies ActionData;
      }
      if (result?.status !== "disconnected") {
        return {ok:false, provider, code:"DISCONNECT_ERASURE_PENDING"} satisfies ActionData;
      }
      return verified.context.redirect(
        provider === "meta"
          ? "/settings?meta_status=disconnected"
          : provider === "klaviyo"
            ? "/settings?klaviyo_status=disconnected"
          : "/settings?google_status=disconnected",
      );
    }

    return {
      ok: false,
      provider,
      code: provider === "meta"
        ? "META_SETUP_ACTION_INVALID"
        : provider === "klaviyo"
          ? "KLAVIYO_SETUP_ACTION_INVALID"
        : "GOOGLE_SETUP_ACTION_INVALID",
    } satisfies ActionData;
  } catch (error) {
    if (error instanceof Response) throw error;
    const code = providerCodeOf(provider, error);
    return {ok: false, provider, code, ...(provider === "klaviyo" && intent === "update_klaviyo_spend"
      ? {intent: "update_klaviyo_spend" as const} : {})} satisfies ActionData;
  }
};

function ErrorBanner({provider, code}: {provider: Provider; code: string}) {
  if (provider === "klaviyo" && code === "KLAVIYO_SPEND_CONNECTION_CHANGED") {
    return <s-banner tone="critical">Your Klaviyo connection has changed. Please refresh Settings and try again.</s-banner>;
  }
  const label = provider === "meta"
    ? "Meta"
    : provider === "klaviyo" ? "Klaviyo" : "Google Ads";
  return (
    <s-banner tone="critical">
      {label} could not be connected. Try again. If the problem continues,
      share error code {code}.
    </s-banner>
  );
}

export default function Settings() {
  const settingsPage = useRef<HTMLElementTagNameMap["s-page"] | null>(null);
  const externalLock = useRef<string | null>(null);
  const [externalModal, setExternalModal] = useState<string | null>(null);
  const loaded = useLoaderData<typeof loader>();
  const [providerOverrides, setProviderOverrides] = useState<{source: typeof loaded; google_ads?: State; meta?: State} | null>(null);
  const overrides = providerOverrides?.source === loaded ? providerOverrides : null;
  const actionData = useActionData<typeof action>() as ActionData;
  // A fresh loader supersedes an earlier status read, even if actionData persists.
  const [lastAction, setLastAction] = useState<ActionData>(undefined);
  const [spendReview, setSpendReview] = useState<{source: typeof loaded; snapshot: KlaviyoState | null} | null>(null);
  if (lastAction !== actionData) {
    setLastAction(actionData);
    if (actionData?.ok && actionData.intent === "check_klaviyo_spend") {
      setSpendReview({source: loaded, snapshot: actionData.snapshot});
    } else if (actionData?.ok === false && actionData.provider === "klaviyo" &&
        actionData.code === "KLAVIYO_SPEND_UPDATE_UNCONFIRMED") {
      setSpendReview({source: loaded, snapshot: null});
    }
  }
  const review = spendReview?.source === loaded ? spendReview : null;
  const spendUnknown = review?.snapshot === null;
  const state = {...loaded, ...(overrides?.google_ads ?? {}), meta: overrides?.meta ?? loaded.meta,
    klaviyo: review?.snapshot ?? loaded.klaviyo} as typeof loaded;
  const [productOverride, setProductOverride] = useState<{source: LoaderData; value: ProductPermissionStatus} | null>(null);
  const productAccess = productOverride?.source === loaded ? productOverride.value : state.shopifyProductAccess ?? "unknown";
  const providerConnectionStatus = productAccess === "missing" ? (
    <>
      <s-badge tone="warning">Connected · Refresh paused</s-badge>
      <s-paragraph>Connect Shopify Products to resume data refreshes.</s-paragraph>
    </>
  ) : <s-badge tone="success">Connected</s-badge>;
  const [orderOverride, setOrderOverride] = useState<{source: LoaderData; value: ProductPermissionStatus} | null>(null);
  const orderAccess = orderOverride?.source === loaded ? orderOverride.value : state.shopifyOrderAccess ?? "unknown";
  const submit = useSubmit();
  const navigation = useNavigation();
  const revalidator = useRevalidator();
  const [refreshProvider, setRefreshProvider] = useState<Provider | null>(null);
  const initialSpendFetcher = useFetcher<ActionData>();
  const initialSpendInFlight = useRef(false);
  const [billingCurrency, setBillingCurrency] = useState("USD");
  const [initialSpendValue, setInitialSpendValue] = useState("");
  const [initialSpendError, setInitialSpendError] = useState("");
  const [initialSpendUnknown, setInitialSpendUnknown] = useState(false);
  const googleEvidenceAttempted = useRef(false);
  const [googleEvidenceStatus, setGoogleEvidenceStatus] =
    useState<"idle" | "loading" | "complete" | "failed">("idle");
  const [googleEvidenceResult, setGoogleEvidenceResult] =
    useState<GoogleEvidenceResult | null>(null);
  const [googleEvidenceError, setGoogleEvidenceError] = useState<string | null>(null);
  const klaviyoEvidenceAttempted = useRef(false);
  const [klaviyoEvidenceStatus, setKlaviyoEvidenceStatus] =
    useState<"idle" | "loading" | "complete" | "failed">("idle");
  const [klaviyoEvidenceResult, setKlaviyoEvidenceResult] =
    useState<KlaviyoEvidenceResult | null>(null);
  const [klaviyoEvidenceError, setKlaviyoEvidenceError] = useState<string | null>(null);
  const metaProbeRunner = useRef<ReturnType<typeof createMetaProbeButtonRunner> | null>(null);
  if (!metaProbeRunner.current) metaProbeRunner.current = createMetaProbeButtonRunner();
  const [metaProbeStatus, setMetaProbeStatus] = useState<"idle" | "loading" | "complete" | "failed">("idle");
  const [metaProbeResult, setMetaProbeResult] = useState<MetaProbeButtonResult | null>(null);
  const klaviyoInitialSpend = useRef<any>(null);
  const klaviyoAccountChoice = useRef<any>(null);
  const klaviyoDisconnectTarget = useRef<{connectionId: string; version: number} | null>(null);
  const klaviyoDisconnectNext = useRef(false);
  const klaviyoDisconnectFinal = useRef<HTMLElementTagNameMap["s-modal"] | null>(null);
  const klaviyoDisconnectModal = useRef<HTMLElementTagNameMap["s-modal"] | null>(null);
  const klaviyoSetupModal = useRef<any>(null);
  const klaviyoSpendModal = useRef<any>(null);
  const klaviyoAccountTransition = useRef<string | null>(null);
  const klaviyoShowSpend = useRef(false);
  const [klaviyoAccountError, setKlaviyoAccountError] = useState("");
  const openedKlaviyoSetup = useRef(false);
  const klaviyoResumeRequested = useRef(false);
  const [selectedKlaviyoAccountId, setSelectedKlaviyoAccountId] =
    useState<string | null>(null);
  const klaviyoUpdatedSpend = useRef<any>(null);
  const pending = navigation.state !== "idle";
  const actionProvider = navigation.formData?.get("provider");
  const revalidating = revalidator.state !== "idle";
  const googleWorking = (revalidating && refreshProvider === "google_ads") || (pending && actionProvider === "google_ads");
  const metaWorking = (revalidating && refreshProvider === "meta") || (pending && actionProvider === "meta");
  const klaviyoWorking = (revalidating && refreshProvider === "klaviyo") || (pending && actionProvider === "klaviyo");
  const initialSpendSaving = initialSpendFetcher.state !== "idle";
  const klaviyoConnectedModalsVisible = state.klaviyo.view === "connected" && !klaviyoWorking && !spendUnknown;
  const pendingKlaviyoAccount = state.klaviyo.view === "pending"
    ? klaviyoSetupAccount(state.klaviyo.accounts, selectedKlaviyoAccountId) : null;
  const refreshConnection = (provider: Provider) => {
    if (revalidator.state !== "idle") return;
    setRefreshProvider(provider);
    revalidator.revalidate();
  };

  useEffect(() => {
    const first = klaviyoDisconnectModal.current;
    const advance = (event: Event) => {
      if (event.target !== first) return;
      if (!klaviyoDisconnectNext.current) {
        klaviyoDisconnectTarget.current = null;
        return;
      }
      klaviyoDisconnectNext.current = false;
      klaviyoDisconnectFinal.current?.showOverlay();
    };
    first?.addEventListener("afterhide", advance);
    const elements = settingsPage.current?.querySelectorAll?.("s-modal") ?? [];
    const cleanups: (() => void)[] = [];
    for (const element of elements) {
      if (!element.id.startsWith("klaviyo-")) continue;
      const show = (event: Event) => {if (event.target === element) {externalLock.current = element.id; setExternalModal(element.id);}};
      const hidden = (event: Event) => {
        if (event.target !== element) return;
        if (element === klaviyoDisconnectFinal.current) klaviyoDisconnectTarget.current = null;
        if (externalLock.current === element.id) externalLock.current = null;
        setExternalModal(current => current === element.id ? null : current);
      };
      element.addEventListener("show", show); element.addEventListener("afterhide", hidden);
      cleanups.push(() => {element.removeEventListener("show", show); element.removeEventListener("afterhide", hidden);});
    }
    // Removing a conditional modal cannot emit afterhide. Release only the
    // lock owned by this removed modal set; never unlock a different dialog.
    const ownedIds = new Set(Array.from(elements, element => element.id).filter(id => id.startsWith("klaviyo-")));
    return () => {
      first?.removeEventListener("afterhide", advance);
      klaviyoDisconnectNext.current = false;
      klaviyoDisconnectTarget.current = null;
      for (const cleanup of cleanups) cleanup();
      if (externalLock.current && ownedIds.has(externalLock.current)) externalLock.current = null;
      setExternalModal(current => current && ownedIds.has(current) ? null : current);
    };
  }, [state.klaviyo.view, state.permissionViewOwner, klaviyoConnectedModalsVisible]);

  useEffect(() => {
    if (!revalidating) setRefreshProvider(null);
  }, [revalidating]);

  useEffect(() => {
    if (initialSpendFetcher.state !== "idle" || !initialSpendInFlight.current) return;
    initialSpendInFlight.current = false;
    const reply = initialSpendFetcher.data;
    if (reply?.ok === false && reply.fieldError) {
      setInitialSpendError(reply.fieldError);
    } else if (state.klaviyo.view === "pending") {
      setInitialSpendUnknown(true);
    }
  }, [initialSpendFetcher.state, initialSpendFetcher.data, state.klaviyo.view]);

  useEffect(() => {
    const url = new URL(globalThis.location.href);
    const hasMetaCallbackState = url.searchParams.has("meta_status")
      || url.searchParams.has("meta_error");
    const hasMetaCallbackFragment = url.hash === "#_=_";
    if (!hasMetaCallbackState && !hasMetaCallbackFragment) return;

    url.searchParams.delete("meta_status");
    url.searchParams.delete("meta_error");
    if (hasMetaCallbackFragment) url.hash = "";
    globalThis.history.replaceState(
      globalThis.history.state,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
  }, []);

  useEffect(() => {
    const url = new URL(globalThis.location.href);
    const hasKlaviyoCallbackState = url.searchParams.has("klaviyo_status")
      || url.searchParams.has("klaviyo_error");
    if (!hasKlaviyoCallbackState) return;
    url.searchParams.delete("klaviyo_status");
    url.searchParams.delete("klaviyo_error");
    globalThis.history.replaceState(
      globalThis.history.state,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
  }, []);

  useEffect(() => {
    if (actionData?.ok !== true || actionData.intent !== "begin") return;
    const target = new URL(actionData.authorizationUrl);
    const googleTarget =
      target.origin === "https://accounts.google.com"
      && target.pathname === "/o/oauth2/v2/auth";
    const metaTarget =
      target.origin === "https://www.facebook.com"
      && target.pathname === "/v26.0/dialog/oauth";
    const klaviyoTarget =
      target.origin === "https://www.klaviyo.com"
      && target.pathname === "/oauth/authorize";
    if (googleTarget || metaTarget || klaviyoTarget) {
      globalThis.open(target.toString(), "_top");
    }
  }, [actionData]);





  useEffect(() => {
    if (state.klaviyo.view !== "pending") {
      openedKlaviyoSetup.current = false;
      klaviyoResumeRequested.current = false;
      setSelectedKlaviyoAccountId(null);
      setInitialSpendValue("");
      setBillingCurrency("USD");
      setInitialSpendError("");
      setInitialSpendUnknown(false);
      setKlaviyoAccountError("");
      klaviyoAccountTransition.current = null;
      klaviyoShowSpend.current = false;
      return;
    }
    if (klaviyoWorking) return;
    if (openedKlaviyoSetup.current && !klaviyoResumeRequested.current && !klaviyoShowSpend.current) return;
    if (klaviyoResumeRequested.current) setInitialSpendUnknown(false);
    openedKlaviyoSetup.current = true;
    klaviyoResumeRequested.current = false;
    const account = klaviyoSetupAccount(state.klaviyo.accounts, selectedKlaviyoAccountId);
    if (account) {
      setSelectedKlaviyoAccountId(account.id);
    } else {
      setSelectedKlaviyoAccountId(null);
    }
    klaviyoShowSpend.current = false;
    if (account) klaviyoSpendModal.current?.showOverlay?.();
    else klaviyoSetupModal.current?.showOverlay?.();
  }, [state.klaviyo, klaviyoWorking, selectedKlaviyoAccountId]);

  useEffect(() => {
    const element = klaviyoSetupModal.current;
    if (!element || state.klaviyo.view !== "pending") return;
    const accounts = state.klaviyo.accounts;
    const afterHide = (event: Event) => {
      if (event.target !== element) return;
      const id = klaviyoAccountTransition.current;
      klaviyoAccountTransition.current = null;
      if (!id) return; // Cancel/Escape/close never advances the flow.
      const account = klaviyoSetupAccount(accounts, id);
      if (!account) { setKlaviyoAccountError("Select one Klaviyo account to continue."); return; }
      klaviyoShowSpend.current = true;
      setSelectedKlaviyoAccountId(account.id);
    };
    element.addEventListener("afterhide", afterHide);
    return () => element.removeEventListener("afterhide", afterHide);
  }, [state.klaviyo]);

  const permissions = usePermissionSettings({availability: state.permissionAvailability, productsReady: productAccess === "ready",
    unavailableReasons: state.permissionUnavailableReasons,
    externalBusy: pending || initialSpendSaving || externalModal !== null,
    externalLock,
    productOwner: state.permissionViewOwner ?? state.shopifyPermissionOwner,
    shopifyShopId: state.shopifyPermissionOwner,
    initialProviders: {google_ads: state, meta: state.meta},
    onReauthorization(feature) {
      setProviderOverrides(current => ({...(current?.source === loaded ? current : {}), source: loaded,
        [feature]: {view: "reauthorization"}}));
    },
    onDisconnected(feature) {
      setProviderOverrides(current => ({...(current?.source === loaded ? current : {}), source: loaded,
        [feature]: {view: "disconnected", notice: "disconnected"}}));
    },
    onConnection(feature, connection) {
      const value: State = {view: "connected", reportingAccountId: connection.reportingAccountId!,
        // The override is merged on top of the original loader result.
        googleAccessDenied: feature === "google_ads" && state.view === "connected" && state.googleAccessDenied === true
          && state.connectionBinding?.connectionId === connection.connectionId
          && state.reportingAccountId === connection.reportingAccountId,
        connectionBinding: {connectionId: connection.connectionId, version: connection.version, ...(connection.merchant ? {merchant:connection.merchant} : {})},
        accounts: connection.accounts.map(account => ({...account, status: null, currency: null, timezone: null}))};
      setProviderOverrides(current => ({...(current?.source === loaded ? current : {}), source: loaded, [feature]: value}));
    },
    onProductStatus(value) {setProductOverride({source: loaded, value});},
    onOrderStatus(value) {setOrderOverride({source: loaded, value});},
    onResume(feature, stage) {
      if (feature === "klaviyo") {
        klaviyoResumeRequested.current = true;
        refreshConnection("klaviyo");
      }

      // Re-read the normal reporting view after explicit account selection only.
    },
  });

  const prepareKlaviyoDisconnect = () => {
    const current = state.klaviyo;
    if (current.view !== "connected") return;
    const target = {connectionId: current.connectionId, version: current.connectionVersion};
    return permissions.prepareDisconnect("klaviyo", () => {
      klaviyoDisconnectTarget.current = target;
      klaviyoDisconnectModal.current?.showOverlay();
    });
  };

  const confirmKlaviyoDisconnect = () => {
    const target = klaviyoDisconnectTarget.current;
    if (!target) return;
    klaviyoDisconnectTarget.current = null;
    const form = new FormData();
    form.set("intent", "disconnect");
    form.set("provider", "klaviyo");
    form.set("connectionId", target.connectionId);
    form.set("version", String(target.version));
    submit(form, {method: "post"});
  };

  const disconnectStatus = (provider: Provider, target: DisconnectPending) => target.retryAvailable ? (
    <s-stack direction="block" gap="base">
      <s-banner tone="warning" heading="Disconnection incomplete">
        Data collection has been paused. Retry to finish disconnecting.
      </s-banner>
      <s-button disabled={permissions.busy || pending ? true : undefined} onClick={() => {
        const form = new FormData();
        form.set("intent", "retry_disconnect");
        form.set("provider", provider);
        form.set("connectionId", target.connectionId);
        form.set("version", String(target.version));
        submit(form, {method: "post"});
      }}>Retry</s-button>
    </s-stack>
  ) : (
    <s-stack direction="block" gap="base">
      <s-banner tone="info" heading="Disconnecting">
        Data collection has been paused. Check the status again shortly.
      </s-banner>
      <s-button disabled={permissions.busy || pending || revalidating ? true : undefined}
        onClick={() => refreshConnection(provider)}>Check status</s-button>
    </s-stack>
  );

  const runMetaProductProbe = async () => {
    const runner = metaProbeRunner.current;
    if (!runner || runner.attempted) return;
    setMetaProbeStatus("loading");
    const result = await runner.run();
    if (!result) return;
    setMetaProbeResult(result);
    setMetaProbeStatus(result.status);
  };

  const runGoogleEvidence = async () => {
    if (googleEvidenceAttempted.current) return;
    googleEvidenceAttempted.current = true;
    setGoogleEvidenceStatus("loading");
    try {
      const response = await fetch("/settings/google-live-evidence", {
        method: "POST",
        headers: {"content-type": "application/json"},
        body: JSON.stringify({provider: "google_ads"}),
      });
      const result = await response.json();
      if (!response.ok || result?.status !== "complete") {
        setGoogleEvidenceError(
          typeof result?.code === "string" && /^[A-Z0-9_]{1,100}$/.test(result.code)
            ? result.code
            : "GOOGLE_LIVE_EVIDENCE_FAILED",
        );
        setGoogleEvidenceStatus("failed");
        return;
      }
      setGoogleEvidenceResult(result as GoogleEvidenceResult);
      setGoogleEvidenceStatus("complete");
    } catch {
      setGoogleEvidenceError("GOOGLE_LIVE_EVIDENCE_REQUEST_FAILED");
      setGoogleEvidenceStatus("failed");
    }
  };

  const runKlaviyoEvidence = async () => {
    if (klaviyoEvidenceAttempted.current) return;
    klaviyoEvidenceAttempted.current = true;
    setKlaviyoEvidenceStatus("loading");
    try {
      const response = await fetch("/settings/klaviyo-live-evidence", {
        method: "POST",
        headers: {"content-type": "application/json"},
        body: JSON.stringify({provider: "klaviyo"}),
      });
      const result = await response.json();
      if (!response.ok || result?.status !== "complete") {
        setKlaviyoEvidenceError(
          typeof result?.code === "string" && /^KLAVIYO_[A-Z0-9_]{1,100}$/.test(result.code)
            ? result.code
            : "KLAVIYO_LIVE_EVIDENCE_FAILED",
        );
        setKlaviyoEvidenceStatus("failed");
        return;
      }
      setKlaviyoEvidenceResult(result as KlaviyoEvidenceResult);
      setKlaviyoEvidenceStatus("complete");
    } catch {
      setKlaviyoEvidenceError("KLAVIYO_LIVE_EVIDENCE_REQUEST_FAILED");
      setKlaviyoEvidenceStatus("failed");
    }
  };

  const submitKlaviyoSpend = (
    intent: "complete_klaviyo" | "update_klaviyo_spend",
  ) => {
    if (intent === "complete_klaviyo") {
      if (initialSpendInFlight.current || initialSpendSaving || initialSpendUnknown || !pendingKlaviyoAccount) return;
      const error = klaviyoSpendError(initialSpendValue);
      setInitialSpendError(error);
      setInitialSpendUnknown(false);
      if (error) return;
      const form = new FormData();
      form.set("intent", intent);
      form.set("provider", "klaviyo");
      form.set("accountId", pendingKlaviyoAccount.id);
      form.set("estimatedSpend", initialSpendValue);
      form.set("billingCurrency", billingCurrency);
      initialSpendInFlight.current = true;
      initialSpendFetcher.submit(form, {method: "post"});
      return;
    }
    if (spendUnknown || state.klaviyo.view !== "connected") return;
    const input = klaviyoUpdatedSpend.current;
    const form = new FormData();
    form.set("requestId", crypto.randomUUID());
    form.set("accountId", state.klaviyo.account.id);
    form.set("connectionId", state.klaviyo.connectionId);
    form.set("connectionVersion", String(state.klaviyo.connectionVersion));
    form.set("connectedAt", state.klaviyo.connectedAt);
    form.set("intent", intent);
    form.set("provider", "klaviyo");
    form.set("estimatedSpend", String(input?.value ?? ""));
    if (state.klaviyo.view === "connected" && !state.klaviyo.current.billingConfirmed) {
      form.set("billingCurrency", billingCurrency);
    }
    submit(form, {method: "post"});
  };

  const billingCurrencySelect = (
    <s-select
      label="Klaviyo billing currency"
      value={billingCurrency}
      disabled={initialSpendSaving}
      onChange={(event) => setBillingCurrency(event.currentTarget.value)}
    >
      <s-option value="USD">USD</s-option>
      <s-option value="CAD">CAD</s-option>
    </s-select>
  );

  const resumeKlaviyoSetup = () => {
    klaviyoResumeRequested.current = true;
    refreshConnection("klaviyo");
  };

  const continueKlaviyoSetup = () => {
    if (klaviyoAccountTransition.current || state.klaviyo.view !== "pending") return;
    const ids = klaviyoAccountChoice.current?.values ?? [];
    const account = ids.length === 1 ? klaviyoSetupAccount(state.klaviyo.accounts, ids[0]) : null;
    if (!account) { setKlaviyoAccountError("Select one Klaviyo account to continue."); return; }
    setKlaviyoAccountError("");
    klaviyoAccountTransition.current = account.id;
    try { klaviyoSetupModal.current.hideOverlay(); }
    catch {
      klaviyoAccountTransition.current = null;
      setKlaviyoAccountError("Select one Klaviyo account to continue.");
    }
  };

  return (
    <s-page ref={settingsPage} heading="Settings" inlineSize="large">
      <AdsTableNavigation active="Settings" />
      <s-query-container>
        <s-grid gap="base" alignItems="start" gridTemplateColumns="@container (inline-size > 720px) 1fr 1fr, 1fr">
          <s-section heading="Shopify">
            <s-stack direction="block" gap="base">
              <s-stack direction="block" gap="base">
                {permissions.removingProduct ? <s-banner tone="info" heading="Removing product access…" />
                  : permissions.checkingProduct ? <s-banner tone="info" heading="Checking product access…" />
                  : productAccess === "ready" ? <><s-badge tone="success">Connected</s-badge><s-paragraph>Product access approved</s-paragraph></>
                  : productAccess === "unknown" ? <s-banner tone="critical" heading={permissions.productRemovalResult === "unknown" ? "Could not verify that product access was removed. Check status to continue." : "Could not verify product access. Check status to continue."}>{permissions.shopifyFailureCode?.("shopify_products") ? <s-paragraph>Error code: {permissions.shopifyFailureCode("shopify_products")}</s-paragraph> : null}</s-banner>
                  : productAccess === "missing" ? <><s-badge>Not connected</s-badge>{permissions.productRemovalResult === "removed" ? <s-banner tone="success" heading="Product access removed." /> : null}</>
                  : <s-paragraph>Product connection is currently unavailable.</s-paragraph>}
                {permissions.productRemovalResult === "busy" ? <s-banner tone="warning" heading="A data refresh is currently in progress. Please try again in 5 minutes." /> : null}
                <ProductAccessRemoval owner={state.shopifyPermissionOwner} ready={productAccess === "ready"} busy={permissions.busy}
                  onConfirm={() => {void permissions.removeProductAccess();}} onUnknown={permissions.productRemovalUnknown} />
                {productAccess === "missing" || productAccess === "unavailable" ?
                  <s-button disabled={permissions.busy ? true : undefined} onClick={() => permissions.open("shopify_products")}>Connect products</s-button> : null}
                {productAccess === "unknown" ? <s-button disabled={permissions.busy ? true : undefined} onClick={() => permissions.checkStatus("shopify_products")}>Check status</s-button> : null}
              </s-stack>
              <s-stack direction="block" gap="base">
                {permissions.removingOrder ? <s-banner tone="info" heading="Removing order access…" />
                  : permissions.checkingOrder ? <s-banner tone="info" heading="Checking order access…" />
                  : orderAccess === "ready" ? <><s-badge tone="success">Connected</s-badge><s-paragraph>Order access approved</s-paragraph></>
                  : orderAccess === "unknown" ? <s-banner tone="critical" heading={permissions.orderRemovalResult === "unknown" ? "Could not verify that order access was removed. Check status to continue." : "Could not verify order access. Check status to continue."}>{permissions.shopifyFailureCode?.("shopify_orders") ? <s-paragraph>Error code: {permissions.shopifyFailureCode("shopify_orders")}</s-paragraph> : null}</s-banner>
                  : orderAccess === "missing" ? <><s-badge>Not connected</s-badge>{permissions.orderRemovalResult === "removed" ? <s-banner tone="success" heading="Order access removed." /> : null}</>
                  : <s-paragraph>Order connection is currently unavailable.</s-paragraph>}
                <OrderAccessRemoval owner={state.shopifyPermissionOwner} ready={orderAccess === "ready"} busy={permissions.busy}
                  onConfirm={() => {void permissions.removeOrderAccess();}} onUnknown={permissions.orderRemovalUnknown} />
                {orderAccess === "missing" || orderAccess === "unavailable" ? <>
                  {productAccess !== "ready" ? <s-paragraph>Product access is required to connect orders.</s-paragraph> : null}
                  <s-button disabled={permissions.busy || productAccess !== "ready" ? true : undefined} onClick={() => permissions.open("shopify_orders")}>Connect orders</s-button>
                </> : null}
                {orderAccess === "unknown" ? <s-button disabled={permissions.busy ? true : undefined} onClick={() => permissions.checkStatus("shopify_orders")}>Check status</s-button> : null}
              </s-stack>
            </s-stack>
          </s-section>
          {permissions.content}
          <s-section heading="Meta">
            {state.meta.view === "disconnect_pending" ? disconnectStatus("meta", state.meta) : <>
            <s-stack direction="block" gap="base">
              {permissions.providerContent("meta")}
              {actionData?.ok === false && actionData.provider === "meta" && actionData.code === "REPORTING_REFRESH_IN_PROGRESS"
                ? <s-banner tone="warning" heading="A data refresh is currently in progress. Please try again in 5 minutes." /> : null}
              {!metaWorking && state.meta.view === "error" && state.meta.code === "META_ACCESS_CHECK_DENIED" ? (
                <s-paragraph>Meta denied the access check. Check your account access and permissions in Meta, then resume setup.</s-paragraph>
              ) : null}
              {!metaWorking && state.meta.view === "connected" ? (
                <>
                  {state.meta.metaRefresh === "paused" ? (
                    <>
                      <s-badge tone="warning">Refresh paused</s-badge>
                      <s-paragraph>Meta denied access during refresh. Check your Reporting Account and permissions in Meta.</s-paragraph>
                    </>
                  ) : state.meta.metaRefresh === "unknown" ? (
                    <>
                      <s-badge tone="warning">Refresh status unavailable</s-badge>
                      <s-paragraph>Reload Settings to check the Meta refresh status.</s-paragraph>
                    </>
                  ) : providerConnectionStatus}
                  {state.meta.metaRefresh && productAccess === "missing" ? <s-paragraph>Connect Shopify Products to resume data refreshes.</s-paragraph> : null}
                  <s-paragraph>
                    {state.meta.accounts.length} Meta advertiser account(s) saved.
                  </s-paragraph>
                  <s-paragraph>
                    Reporting Account: {reportingAccountName(state.meta)}
                  </s-paragraph>
                  <s-button
                    variant="secondary"
                    loading={metaProbeStatus === "loading"}
                    disabled={metaProbeStatus !== "idle"}
                    onClick={runMetaProductProbe}
                  >
                    {metaProbeStatus === "loading"
                      ? "Reading Meta product evidence…"
                      : metaProbeStatus === "complete"
                        ? "Meta product evidence received"
                        : metaProbeStatus === "failed"
                          ? "Meta product test stopped"
                          : "Run Meta product test (2026-10-01)"}
                  </s-button>
                  {metaProbeResult?.status === "complete" ? (
                    <s-paragraph>
                      Meta product evidence received for 2026-10-01.
                      {" Channel rows: "}{metaProbeResult.channelRows}
                      {"; product rows: "}{metaProbeResult.productRows}
                      {". No Dataset write was performed."}
                      {metaProbeResult.productRows === 0
                        ? " Meta returned no product rows. This is not evidence of zero sales or global lack of support."
                        : " Product semantics remain pending review."}
                    </s-paragraph>
                  ) : null}
                  {metaProbeResult?.status === "failed" ? (
                    <s-paragraph>
                      Meta product test stopped. No retry was performed. Error code: {metaProbeResult.code}.
                    </s-paragraph>
                  ) : null}
                  <s-stack direction="inline" gap="base">
                    <s-button tone="critical" disabled={!permissions.canManage("meta") ? true : undefined} onClick={() => permissions.manageProvider("meta", "disconnect")}>Disconnect</s-button>
                    <s-button disabled={!permissions.canManage("meta") ? true : undefined} onClick={() => permissions.manageProvider("meta", "reporting")}>Reporting Account</s-button>
                  </s-stack>
                </>
              ) : null}
            </s-stack>


            </>}
          </s-section>
          <s-section heading="Google Ads">
            {state.view === "disconnect_pending" ? disconnectStatus("google_ads", state) : <>
            <s-stack direction="block" gap="base">
              {permissions.providerContent("google_ads")}
              {actionData?.ok === false && actionData.provider === "google_ads" && actionData.code === "REPORTING_REFRESH_IN_PROGRESS"
                ? <s-banner tone="warning" heading="A data refresh is currently in progress. Please try again in 5 minutes." /> : null}
              {!googleWorking && state.view === "connected" ? (
                <>
                  {state.googleAccessDenied ? (
                    <>
                      <s-badge tone="warning">Refresh paused</s-badge>
                      {productAccess === "missing" ? <s-paragraph>Connect Shopify Products to resume data refreshes.</s-paragraph> : null}
                    </>
                  ) : providerConnectionStatus}
                  <s-paragraph>
                    {state.accounts.length} Google Ads advertiser account(s) {state.googleAccessDenied ? "saved" : "connected"}.
                  </s-paragraph>
                  <s-paragraph>
                    Reporting Account: {state.accounts.find(
                      (account) => account.id === state.reportingAccountId,
                    )?.name ?? state.reportingAccountId}
                  </s-paragraph>
                  {state.googleAccessDenied ? (
                    <s-banner tone="warning" heading="Google Ads access denied">
                      Check access to your Reporting Account in Google Ads or select another account under Reporting Account.
                    </s-banner>
                  ) : null}
                  {state.connectionBinding?.merchant ? <s-paragraph>
                    Merchant Center: {state.connectionBinding.merchant.name} ({state.connectionBinding.merchant.id})
                  </s-paragraph> : null}
                  {state.connectionBinding?.merchant?.warning ? (
                    <s-banner tone="warning" heading="Google refresh paused">
                      {state.connectionBinding.merchant.warning === "merchant_target_not_linked"
                        ? "The selected Merchant Center is no longer linked. Check your Merchant Center selection."
                        : state.connectionBinding.merchant.warning === "merchant_products_access_denied"
                          ? "Google denied access to products. Check product access in the selected Merchant Center."
                          : "The quota account for this Merchant Center has not been verified."}
                    </s-banner>
                  ) : null}
                  {state.connectionBinding?.merchant?.warning === "merchant_products_access_denied" ? (
                    <s-button disabled={permissions.busy || productAccess !== "ready" ? true : undefined}
                      onClick={() => {
                        const binding = state.connectionBinding;
                        if (binding?.merchant) void permissions.checkStatus("google_ads", false, {
                          connectionId:binding.connectionId,version:String(binding.version),
                          merchantId:binding.merchant.id,selectionId:binding.merchant.selectionId,
                        });
                      }}>Check status</s-button>
                  ) : null}
                  <s-button
                    loading={googleEvidenceStatus === "loading"}
                    disabled={googleEvidenceStatus === "complete" || googleEvidenceStatus === "failed"}
                    onClick={runGoogleEvidence}
                  >
                    {googleEvidenceStatus === "loading"
                      ? "Reading Google evidence…"
                      : googleEvidenceStatus === "complete"
                        ? googleEvidenceResult?.account.account_type_state === "test_observed"
                          ? "Google test account checked"
                          : "Google evidence received"
                        : googleEvidenceStatus === "failed"
                          ? "Google evidence stopped"
                          : "Run Google evidence"}
                  </s-button>
                  {googleEvidenceStatus === "complete" && googleEvidenceResult ? (
                    googleEvidenceResult.account.account_type_state === "test_observed" ? (
                      <s-banner tone="info">
                        Google test account verified. Read-only reporting queries completed:
                        {" campaign context "}{googleEvidenceResult.account.campaign_context_row_count}
                        {" rows; Cart Data "}{googleEvidenceResult.cart_data_sales.row_count}
                        {" rows; product performance "}{googleEvidenceResult.product_performance.row_count}
                        {" rows; current listing tree "}{googleEvidenceResult.current_listing_tree.row_count}
                        {" rows; PMax Asset Group performance "}
                        {googleEvidenceResult.pmax_asset_group_performance.row_count}
                        {" rows. Test accounts do not serve ads, so these results are not production performance evidence. Production validation remains pending Google Ads API Explorer access."}
                      </s-banner>
                    ) : googleEvidenceResult.observation_state === "present" ? (
                      <s-banner tone="success">
                        Google evidence received. Cart Data: {googleEvidenceResult.cart_data_sales.row_count}
                        {" rows; product performance: "}{googleEvidenceResult.product_performance.row_count}
                        {" rows; current listing tree: "}{googleEvidenceResult.current_listing_tree.row_count}
                        {" rows; PMax Asset Group performance: "}
                        {googleEvidenceResult.pmax_asset_group_performance.row_count}{" rows. Sales Role: Advertised "}
                        {googleEvidenceResult.cart_data_sales.sales_role_counts.Advertised}
                        {", Cross-sell "}{googleEvidenceResult.cart_data_sales.sales_role_counts["Cross-sell"]}
                        {", Assisted "}{googleEvidenceResult.cart_data_sales.sales_role_counts.Assisted}
                        {", Unclassified "}{googleEvidenceResult.cart_data_sales.sales_role_counts.Unclassified}
                        {". Historical PMax Channel was not resolved from the current listing tree."}
                      </s-banner>
                    ) : (
                      <s-banner tone="warning">
                        Google returned no product or PMax evidence in this execution.
                        This is not zero or unsupported.
                      </s-banner>
                    )
                  ) : null}
                  {googleEvidenceStatus === "failed" ? (
                    <s-banner tone="critical">
                      Google evidence stopped. No retry was performed. Error code: {googleEvidenceError}.
                    </s-banner>
                  ) : null}
                  <s-stack direction="inline" gap="base">
                    <s-button tone="critical" disabled={!permissions.canManage("google_ads") ? true : undefined} onClick={() => permissions.manageProvider("google_ads", "disconnect")}>Disconnect</s-button>
                    <s-button disabled={!permissions.canManage("google_ads") ? true : undefined} onClick={() => permissions.manageProvider("google_ads", "reporting")}>Reporting Account</s-button>
                    {state.connectionBinding?.merchant ? <s-button
                      disabled={!permissions.canManage("google_ads") || productAccess !== "ready" ? true : undefined}
                      onClick={() => permissions.manageProvider("google_ads","merchant")}>Merchant Center</s-button> : null}
                  </s-stack>
                </>
              ) : null}
            </s-stack>


            </>}
          </s-section>
          <s-section heading="Klaviyo">
            {state.klaviyo.view === "disconnect_pending" ? disconnectStatus("klaviyo", state.klaviyo) : <>
            <s-stack direction="block" gap="base">
              {!klaviyoWorking && !initialSpendSaving ? permissions.providerContent("klaviyo") : null}
              {actionData?.ok === false && actionData.provider === "klaviyo" &&
                  actionData.code !== "KLAVIYO_SPEND_UPDATE_UNCONFIRMED"
                ? actionData.intent === "update_klaviyo_spend" && actionData.code !== "KLAVIYO_SPEND_CONNECTION_CHANGED"
                  ? <s-banner tone="critical">{actionData.code === "KLAVIYO_ESTIMATED_SPEND_INVALID"
                    ? KLAVIYO_SPEND_ERROR : "Unable to update estimated email spend."}</s-banner>
                  : actionData.code === "DISCONNECT_REFRESH_IN_PROGRESS"
                    ? <s-banner tone="warning" heading="A data refresh is currently in progress. Please try again in 5 minutes." />
                    : <ErrorBanner provider="klaviyo" code={actionData.code} />
                : null}
              {spendUnknown && !klaviyoWorking ? (
                <>
                  {state.klaviyo.view === "connected" ? providerConnectionStatus : null}
                  <s-banner tone="warning">We couldn't verify the current email spend. Check status before making another update.</s-banner>
                  <s-button disabled={permissions.busy} onClick={() => {
                    const form = new FormData();
                    form.set("provider", "klaviyo");
                    form.set("intent", "check_klaviyo_spend");
                    submit(form, {method: "post", action: spendStatusSearch, replace: true});
                  }}>Check status</s-button>
                </>
              ) : null}

              {klaviyoWorking || initialSpendSaving ? (
                <s-banner tone="info" heading={initialSpendSaving ? "Saving estimated spend…"
                  : pending && navigation.formData?.get("intent") === "disconnect" ? "Disconnecting…" : "Verifying access…"} />
              ) : null}

              {!klaviyoWorking && state.klaviyo.view === "error" ? (
                <>
                  <ErrorBanner provider="klaviyo" code={state.klaviyo.code} />
                  <s-button
                    variant="primary"
                    onClick={() => {
                      permissions.checkStatus("klaviyo");
                    }}
                  >
                    Check status
                  </s-button>
                </>
              ) : null}

              {!klaviyoWorking && state.klaviyo.view === "reauthorization" ? (
                <>
                  <s-badge tone="warning">Reauthorization required</s-badge>
                  <s-paragraph>
                    Klaviyo authorization is no longer valid. Reconnect to continue.
                  </s-paragraph>
                  <s-button variant="primary" disabled={productAccess !== "ready" || permissions.busy ? true : undefined} onClick={() => permissions.open("klaviyo")}>
                    Reconnect Klaviyo
                  </s-button>
                </>
              ) : null}

              {!klaviyoWorking && state.klaviyo.view === "disconnected" ? (
                <>
                  <s-badge>Not connected</s-badge>
                  {state.klaviyo.notice === "cancelled" ? (
                    <s-banner tone="warning">
                      Setup was not completed. Review the connection status before continuing.
                    </s-banner>
                  ) : null}
                  {state.klaviyo.notice === "disconnected" ? (
                    <s-banner tone="success">Klaviyo was disconnected.</s-banner>
                  ) : null}
                  <s-button
                    disabled={productAccess !== "ready" || permissions.busy ? true : undefined}
                    onClick={() => permissions.open("klaviyo")}
                  >
                    Connect Klaviyo
                  </s-button>
                </>
              ) : null}

              {state.klaviyo.view === "pending" ? (
                <>
                  <s-badge tone="warning">Resume setup</s-badge>
                  <s-paragraph>
                    {pendingKlaviyoAccount
                      ? "Enter your estimated spend to finish setup."
                      : "Select your account to finish setup."}
                  </s-paragraph>
                  <s-button disabled={permissions.busy || klaviyoWorking || initialSpendSaving} onClick={resumeKlaviyoSetup}>
                    Resume setup
                  </s-button>
                  <s-modal
                    ref={klaviyoSetupModal}
                    id="klaviyo-setup-modal"
                    heading="Select Klaviyo account"
                  >
                      <s-stack direction="block" gap="base">
                        <s-paragraph>
                          Select the Klaviyo account to connect.
                        </s-paragraph>
                        <s-choice-list
                          ref={klaviyoAccountChoice}
                          error={klaviyoAccountError}
                          label="Klaviyo accounts"
                          name="klaviyoAccountId"
                        >
                          {state.klaviyo.accounts.map((account) => (
                            <s-choice key={account.id} value={account.id}>
                              {account.name} ({account.id})
                            </s-choice>
                          ))}
                        </s-choice-list>
                      </s-stack>
                    <s-button slot="primary-action" variant="primary" onClick={continueKlaviyoSetup}>
                      Continue
                    </s-button>
                    <s-button slot="secondary-actions" commandFor="klaviyo-setup-modal" command="--hide">
                      Cancel
                    </s-button>
                  </s-modal>
                  <s-modal
                    ref={klaviyoSpendModal}
                    id="klaviyo-initial-spend-modal"
                    heading="Add estimated email spend"
                  >
                    {(() => {
                      const account = state.klaviyo.accounts.find(
                        (candidate) => candidate.id === selectedKlaviyoAccountId,
                      );
                      return account ? (
                        <s-stack direction="block" gap="base">
                          <s-paragraph>
                            Account: {account.name} ({account.id})
                          </s-paragraph>
                          <s-paragraph>
                            Analytics currency: {account.currency} · Timezone: {account.timezone}
                          </s-paragraph>
                          {billingCurrencySelect}
                          <s-number-field
                            ref={klaviyoInitialSpend}
                            value={initialSpendValue}
                            error={initialSpendError}
                            disabled={initialSpendSaving}
                            onInput={(event) => {
                              setInitialSpendValue(event.currentTarget.value);
                              setInitialSpendError("");
                            }}
                            label="Estimated 30-day Klaviyo email spend"
                            min={0}
                            max={99999999.99}
                            step={0.01}
                            suffix={billingCurrency}
                            required
                          />
                        </s-stack>
                      ) : null;
                    })()}
                    {initialSpendUnknown ? (
                      <s-banner tone="critical">
                        The save could not be confirmed. Check the connection status before continuing.
                        <s-button disabled={klaviyoWorking} onClick={resumeKlaviyoSetup}>
                          Check status
                        </s-button>
                      </s-banner>
                    ) : null}
                      <s-button
                        slot="primary-action"
                        variant="primary"
                        loading={initialSpendSaving}
                        disabled={initialSpendUnknown || !pendingKlaviyoAccount}
                        onClick={() => submitKlaviyoSpend("complete_klaviyo")}
                      >
                        Save and connect
                      </s-button>
                    <s-button
                      slot="secondary-actions"
                      commandFor="klaviyo-initial-spend-modal"
                      command="--hide"
                      disabled={initialSpendSaving}
                    >
                      Cancel
                    </s-button>
                  </s-modal>
                </>
              ) : null}

              {!klaviyoWorking && !spendUnknown && state.klaviyo.view === "connected" ? (
                <>
                  {providerConnectionStatus}
                  <s-paragraph>1 Klaviyo advertiser account(s) connected.</s-paragraph>
                  <s-paragraph>
                    Reporting Account: {state.klaviyo.account.name} ({state.klaviyo.account.id})
                  </s-paragraph>
                  <s-paragraph>
                    Current estimated 30-day email spend: {state.klaviyo.current.amount}
                    {" "}{state.klaviyo.current.currency} · Effective {state.klaviyo.current.effectiveFrom}
                  </s-paragraph>
                  <s-button
                    loading={klaviyoEvidenceStatus === "loading"}
                    disabled={klaviyoEvidenceStatus === "complete" || klaviyoEvidenceStatus === "failed"}
                    onClick={runKlaviyoEvidence}
                  >
                    {klaviyoEvidenceStatus === "loading"
                      ? "Reading Klaviyo evidence…"
                      : klaviyoEvidenceStatus === "complete"
                        ? "Klaviyo evidence received"
                        : klaviyoEvidenceStatus === "failed"
                          ? "Klaviyo evidence stopped"
                          : "Run Klaviyo evidence"}
                  </s-button>
                  {klaviyoEvidenceStatus === "complete" && klaviyoEvidenceResult ? (
                    klaviyoEvidenceResult.observation_state === "present" ? (
                      <s-banner tone="success">
                        Klaviyo evidence received for {klaviyoEvidenceResult.business_date}.
                        {" Campaign Message "}{klaviyoEvidenceResult.campaign_messages.row_count}
                        {" rows; Flow Message "}{klaviyoEvidenceResult.flow_messages.row_count}
                        {" rows; Ordered Product "}{klaviyoEvidenceResult.ordered_product_events.row_count}
                        {" rows; resolved product sales "}{klaviyoEvidenceResult.resolved_product_sales.row_count}
                        {" rows; exact Channel "}
                        {klaviyoEvidenceResult.resolved_product_sales.channel_resolution_counts.exact}
                        {"; Unclassified Channel "}
                        {klaviyoEvidenceResult.resolved_product_sales.channel_resolution_counts.unclassified}
                        {". No raw rows, profiles, identifiers or commercial values were retained."}
                      </s-banner>
                    ) : (
                      <s-banner tone="warning">
                        Klaviyo completed the read-only evidence run but returned no Campaign,
                        Flow or Ordered Product rows for {klaviyoEvidenceResult.business_date}.
                        This is not zero or unsupported.
                      </s-banner>
                    )
                  ) : null}
                  {klaviyoEvidenceStatus === "failed" ? (
                    <s-banner tone="critical">
                      Klaviyo evidence stopped. No retry was performed. Error code: {klaviyoEvidenceError}.
                    </s-banner>
                  ) : null}
                  <s-stack direction="inline" gap="base">
                    <s-button disabled={permissions.busy ? true : undefined}
                      variant="secondary"
                      tone="critical"
                      onClick={prepareKlaviyoDisconnect}
                    >
                      Disconnect
                    </s-button>
                    <s-button disabled={permissions.busy ? true : undefined}
                      variant="secondary"
                      commandFor="klaviyo-update-spend-modal"
                      command="--show"
                    >
                      Update spend
                    </s-button>
                  </s-stack>

                  <s-modal
                    key={JSON.stringify([state.klaviyo.connectionId, state.klaviyo.account.id, state.klaviyo.connectedAt, state.klaviyo.connectionVersion])}
                    id="klaviyo-update-spend-modal"
                    heading="Update Klaviyo email spend"
                    size="small-100"
                  >
                    <s-stack direction="block" gap="base">
                      <s-paragraph>
                        Enter your estimated monthly Klaviyo email cost. Daily cost is
                        calculated by dividing this amount by 30. It remains in effect
                        until you update it. Mobile messaging costs are excluded.
                        Changes apply from today. Previous reporting periods remain unchanged.
                      </s-paragraph>
                      {!state.klaviyo.current.billingConfirmed && billingCurrencySelect}
                      <s-number-field
                        ref={klaviyoUpdatedSpend}
                        suffix={state.klaviyo.current.billingConfirmed ? state.klaviyo.current.currency : billingCurrency}
                        label="Estimated 30-Day Klaviyo Email Spend"
                        min={0}
                        max={99999999.99}
                        step={0.01}
                        required
                      />
                    </s-stack>
                    <s-button
                      slot="primary-action"
                      variant="primary"
                      onClick={() => submitKlaviyoSpend("update_klaviyo_spend")}
                    >
                      Save new value
                    </s-button>
                    <s-button
                      slot="secondary-actions"
                      commandFor="klaviyo-update-spend-modal"
                      command="--hide"
                    >
                      Cancel
                    </s-button>
                  </s-modal>

                  <s-modal ref={klaviyoDisconnectModal} id="klaviyo-disconnect-modal" heading="Disconnect Klaviyo?">
                    <s-paragraph>Review the changes before disconnecting Klaviyo.</s-paragraph>
                    <s-button slot="primary-action" variant="primary" onClick={() => {
                      if (klaviyoDisconnectNext.current || !klaviyoDisconnectModal.current) return;
                      klaviyoDisconnectNext.current = true;
                      try { klaviyoDisconnectModal.current.hideOverlay(); }
                      catch { klaviyoDisconnectNext.current = false; }
                    }}>Continue</s-button>
                    <s-button slot="secondary-actions" commandFor="klaviyo-disconnect-modal" command="--hide">Keep connected</s-button>
                  </s-modal>
                  <s-modal ref={klaviyoDisconnectFinal} id="klaviyo-disconnect-final" heading="Disconnect Klaviyo and delete data?">
                    <s-paragraph>All Klaviyo data stored by AdsTable, including your Email Plan Cost history, will be permanently deleted. This action cannot be undone. Your other connections will not be affected.</s-paragraph>
                    <s-paragraph>Data previously sent to Shopify Analytics may remain in your reports. Reconnecting may cause previously reported data to be counted twice.</s-paragraph>
                    <s-button
                      slot="primary-action"
                      tone="critical"
                      onClick={confirmKlaviyoDisconnect}
                    >
                      Disconnect and delete
                    </s-button>
                    <s-button
                      slot="secondary-actions"
                      commandFor="klaviyo-disconnect-final"
                      command="--hide"
                    >
                      Keep connected
                    </s-button>
                  </s-modal>
                </>
              ) : null}
            </s-stack>


            </>}
          </s-section>
        </s-grid>
      </s-query-container>
    </s-page>
  );
}

