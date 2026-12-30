export const GOOGLE_REPORTING_SCOPE = "https://www.googleapis.com/auth/adwords";
export const GOOGLE_MERCHANT_OAUTH_SCOPE = "https://www.googleapis.com/auth/content";
export const META_REPORTING_SCOPE = "ads_read";
export const META_CATALOG_PERMISSION_DEPENDENCIES = Object.freeze({
  catalog_management: Object.freeze(["business_management"]),
  business_management: Object.freeze([]),
});
const IDENTITY_SUFFIX = ".identity-v1";

export class OAuthPermissionProfileError extends Error {
  constructor(code) {
    super(code);
    this.name = "OAuthPermissionProfileError";
    this.code = code;
  }
}

export function oauthPermissionProfile(provider, profile = "reporting_v1") {
  if (!["google_ads", "meta", "klaviyo"].includes(provider)
    || !["reporting_v1", "identity_v1"].includes(profile)
    || (profile === "identity_v1" && provider === "klaviyo")) {
    throw new OAuthPermissionProfileError("OAUTH_PERMISSION_PROFILE_INVALID");
  }
  return profile;
}

export function identityOAuthBinding(value) {
  if (value?.connectionId === null && value?.version === null) {
    return Object.freeze({connectionId: null, version: null});
  }
  if (!value || typeof value.connectionId !== "string"
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value.connectionId)
    || !Number.isSafeInteger(value.version) || value.version < 1) {
    throw new OAuthPermissionProfileError("OAUTH_IDENTITY_BINDING_INVALID");
  }
  return Object.freeze({connectionId: value.connectionId, version: value.version});
}

export function bindOAuthPermissionProfile(provider, entropy, profile = "reporting_v1", binding) {
  oauthPermissionProfile(provider, profile);
  if (typeof entropy !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(entropy)) {
    throw new OAuthPermissionProfileError("OAUTH_STATE_ENTROPY_INVALID");
  }
  if (profile !== "identity_v1") return entropy;
  if (binding === undefined) return entropy + IDENTITY_SUFFIX;
  const checked = identityOAuthBinding(binding);
  return entropy + IDENTITY_SUFFIX + (checked.connectionId === null ? ".initial" : `.${checked.connectionId}.${checked.version}`);
}

// Parsing does not prove a valid transaction. Callback must claim the full state digest.
export function oauthPermissionProfileFromState(provider, state) {
  if (typeof state !== "string" || state.length < 1 || state.length > 128) throw new OAuthPermissionProfileError("OAUTH_STATE_INVALID");
  if (/^[A-Za-z0-9_-]{43}$/.test(state)) return oauthPermissionProfile(provider);
  if (!/^[A-Za-z0-9_-]{43}\.identity-v1(?:\.initial|\.[0-9a-f-]{36}\.[1-9][0-9]{0,15})?$/.test(state)) throw new OAuthPermissionProfileError("OAUTH_STATE_PROFILE_INVALID");
  if (state.length > 55) identityOAuthBindingFromState(provider, state);
  return oauthPermissionProfile(provider, "identity_v1");
}

export function identityOAuthBindingFromState(provider, state) {
  oauthPermissionProfile(provider, "identity_v1");
  if (typeof state !== "string" || state.length > 128) throw new OAuthPermissionProfileError("OAUTH_IDENTITY_BINDING_INVALID");
  if (/^[A-Za-z0-9_-]{43}\.identity-v1\.initial$/.test(state)) return identityOAuthBinding({connectionId: null, version: null});
  const match = state.match(/^[A-Za-z0-9_-]{43}\.identity-v1\.([0-9a-f-]{36})\.([1-9][0-9]{0,15})$/);
  if (!match) throw new OAuthPermissionProfileError("OAUTH_IDENTITY_BINDING_REQUIRED");
  return identityOAuthBinding({connectionId: match[1], version: Number(match[2])});
}

export function oauthPermissionScopes(provider, profile = "reporting_v1") {
  oauthPermissionProfile(provider, profile);
  if (!["google_ads", "meta"].includes(provider)) throw new OAuthPermissionProfileError("OAUTH_SCOPE_PROFILE_PROVIDER_INVALID");
  const base = provider === "google_ads" ? GOOGLE_REPORTING_SCOPE : META_REPORTING_SCOPE;
  const extra = provider === "google_ads" ? [GOOGLE_MERCHANT_OAUTH_SCOPE] : Object.keys(META_CATALOG_PERMISSION_DEPENDENCIES);
  return Object.freeze(profile === "identity_v1" ? [base, ...extra] : [base]);
}

export function validateIdentityOAuthGrantedScopes(provider, nativeScopes) {
  const values = provider === "google_ads" && typeof nativeScopes === "string" && nativeScopes.trim()
    ? nativeScopes.trim().split(/\s+/) : provider === "meta" && Array.isArray(nativeScopes) ? [...nativeScopes] : null;
  if (!values || values.length < 1 || values.length > 100
    || values.some(value => typeof value !== "string" || !value || value.length > 200 || /\s/.test(value))
    || new Set(values).size !== values.length) throw new OAuthPermissionProfileError("OAUTH_IDENTITY_SCOPE_RESPONSE_INVALID");
  const missing = oauthPermissionScopes(provider, "identity_v1").filter(scope => !values.includes(scope));
  if (missing.length) {
    const error = new OAuthPermissionProfileError("OAUTH_IDENTITY_SCOPE_NOT_GRANTED");
    // Only names from our own required list can reach Settings.
    if (provider === "meta") error.missingScopes = Object.freeze(missing);
    throw error;
  }
  return Object.freeze(values);
}
