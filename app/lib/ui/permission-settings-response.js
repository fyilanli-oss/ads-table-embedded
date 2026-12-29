const nativeTargets = Object.freeze({
  google_ads: ["https://accounts.google.com", "/o/oauth2/v2/auth"],
  meta: ["https://www.facebook.com", "/v26.0/dialog/oauth"],
  klaviyo: ["https://www.klaviyo.com", "/oauth/authorize"],
});

export function permissionAuthorizationTarget(feature, value) {
  if (!Object.hasOwn(nativeTargets, feature) || typeof value !== "string") return null;
  try {
    const target = new URL(value);
    const [origin, pathname] = nativeTargets[feature];
    return target.origin === origin && target.pathname === pathname && !target.username && !target.password
      ? target.toString() : null;
  } catch { return null; }
}

export function permissionResponseMatches(reply, pending) {
  if (pending?.intent === "permission_check_disconnect") {
    return reply?.requestId === pending.requestId && reply?.feature === pending.feature
      && ["meta","google_ads","klaviyo"].includes(pending.feature)
      && reply.kind === "status" && ["disconnect_ready","refresh_in_progress"].includes(reply.stage)
      && Object.keys(reply).every(key => ["requestId","feature","kind","stage"].includes(key));
  }
  if (reply?.kind === "status" && (reply.stage === "change_merchant" || reply.stage === "switch_merchant")) {
    const current = reply.selection?.merchant;
    return pending?.feature === "google_ads" && reply.feature === pending.feature && reply.requestId === pending.requestId
      && reply.connection === undefined && reply.expiresAt === undefined && validSelection(reply.selection)
      && !!reply.selection.reportingAccountId && reply.selection.accounts.length > (reply.stage === "switch_merchant" ? 1 : 0)
      && /^[1-9][0-9]*$/.test(current?.selectionId) && /^[1-9][0-9]*$/.test(current?.id);
  }
  if (reply?.kind === "status" && ["select_merchant","merchant_missing","merchant_denied"].includes(reply.stage)) {
    return reply.feature === "google_ads" && pending?.feature === reply.feature && reply.requestId === pending.requestId
      && reply.connection === undefined && reply.expiresAt === undefined && validSelection(reply.selection)
      && !!reply.selection.reportingAccountId
      && (reply.stage === "select_merchant" ? reply.selection.accounts.length > 1 : reply.selection.accounts.length === 0);
  }
  return !!pending && reply?.requestId === pending.requestId && reply?.feature === pending.feature
    && ["unavailable", "unknown", "authorization", "status", "scope_request"].includes(reply?.kind)
    && (reply.kind !== "scope_request" || validShopifyScopeRequest(reply))
    && (reply.kind !== "authorization" || permissionAuthorizationTarget(reply.feature, reply.authorizationUrl) !== null)
    && (reply.kind !== "status" || (reply.feature === "shopify_products" && reply.stage === "refresh_in_progress") || ["request_permissions", "select_account", "select_reporting_account",
      "reporting_selected", "review_setup", "klaviyo_cost_missing", "existing_reporting_connection", "products_required"].includes(reply.stage))
    && (reply?.selection === undefined || reply.kind === "status"
      && ["select_account", "select_reporting_account"].includes(reply.stage) && validSelection(reply.selection))
    && (reply?.connection === undefined || reply.kind === "status" && reply.stage === "reporting_selected"
      && validSelection(reply.connection) && reply.connection.accounts.length >= 1 && reply.connection.accounts.length <= 3
      && reply.connection.accounts.some(account => account.id === reply.connection.reportingAccountId))
    && (!(reply.kind === "status" && ["google_ads", "meta"].includes(reply.feature))
      || (reply.stage === "reporting_selected" ? reply.connection !== undefined
        : !["select_account", "select_reporting_account"].includes(reply.stage) || reply.selection !== undefined))
    && reply?.expiresAt === undefined;
}

export function validShopifyScopeRequest(value) {
  const target = value?.feature === "shopify_products" ? "read_products" : value?.feature === "shopify_orders" ? "read_orders" : null;
  const b = value?.binding;
  return target !== null && value?.kind === "scope_request" && value.scope === target
    && /^gid:\/\/shopify\/Shop\/[1-9][0-9]*$/.test(b?.shopId ?? "")
    && /^gid:\/\/shopify\/AppInstallation\/[1-9][0-9]*$/.test(b?.appInstallationId ?? "")
    && Number.isSafeInteger(b?.installGeneration) && b.installGeneration >= 1
    && Object.keys(b).length === 3 && value.authorizationUrl === undefined;
}

function validSelection(value) {
  if (value?.assetOptions !== undefined) return false;
  if (typeof value?.connectionId !== "string" || !value.connectionId || value.connectionId.length > 128
    || !Number.isSafeInteger(value.version) || value.version < 1 || !Array.isArray(value.accounts) || value.accounts.length > 10000
    || value.reportingAccountId !== null && (typeof value.reportingAccountId !== "string" || !value.reportingAccountId || value.reportingAccountId.length > 128)) return false;
  const ids = new Set();
  return value.accounts.every(account => {
    if (typeof account?.id !== "string" || !account.id || account.id.length > 128 || ids.has(account.id)
      || typeof account.name !== "string" || account.name.length > 512) return false;
    ids.add(account.id); return true;
  });
}
