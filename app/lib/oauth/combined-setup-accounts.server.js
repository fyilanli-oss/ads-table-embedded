import {MetaGraphError} from "../providers/meta-graph.server.js";
import {GooglePendingReauthorizationRequired} from "./google-identity-credential.server.js";
import {validateIdentityOAuthGrantedScopes} from "./oauth-permission-profile.server.js";
import {identityOAuthBindingForCurrent} from "./identity-oauth-authorization.server.js";

function fail(code) {throw new Error(code);}
function sameBinding(left, right) {
  return left && right && left.connectionId === right.connectionId
    && left.version === right.version && left.credentialId === right.credentialId
    && left.status === right.status;
}

// Optional only for the unchanged legacy entries. Combined callers bind the exact
// server-read pending record before any credential discovery or selection write.
export function assertCombinedSetupAccountBinding(expected, pending) {
  if (expected === undefined) {
    if (Array.isArray(pending?.scopes) && pending.scopes.some(scope => scope === "https://www.googleapis.com/auth/content" || scope === "catalog_management")) {
      fail("COMBINED_SETUP_BOUND_ENTRY_REQUIRED");
    }
    return;
  }
  if (!expected || !pending || expected.connectionId !== pending.connectionId
    || expected.version !== pending.version || expected.credentialId !== pending.credentialId) {
    fail("COMBINED_SETUP_CONNECTION_CHANGED");
  }
}

// Server composition only. Existing reporting entries stay unchanged. This boundary
// does not issue asset evidence or turn an account-selection receipt into setup approval.
export function createCombinedSetupAccounts({provider, enabled, lifecycle, tokenVault, runtime, accountAuthority, selections}) {
  if (!["google_ads", "meta"].includes(provider) || typeof enabled !== "boolean") {
    fail("COMBINED_SETUP_CONFIGURATION_INVALID");
  }
  async function snapshot(installationAuthority) {
    if (!enabled) fail("IDENTITY_OAUTH_START_DISABLED");
    const current = await lifecycle.loadCurrent({installationAuthority, provider});
    if (!current) return null;
    if (current.status === "disconnected") {
      identityOAuthBindingForCurrent(current);
      return current; // Status read only: no old token, discovery or implicit reconnect.
    }
    if (!["connected", "pending_account_selection", "reauthorization_required"].includes(current.status)) {
      fail("COMBINED_SETUP_LIFECYCLE_UNAVAILABLE");
    }
    if (current.status === "reauthorization_required") return current;
    if (!Number.isSafeInteger(current.version) || current.version < 1 || !current.credentialId) {
      fail("COMBINED_SETUP_BINDING_INVALID");
    }
    const stored = await tokenVault.loadProviderTokenSet({installationAuthority, provider, credentialId: current.credentialId});
    if (stored?.permission_profile !== "identity_v1" || !stored.access_token) {
      fail("COMBINED_SETUP_IDENTITY_CREDENTIAL_REQUIRED");
    }
    // These are stored grants, not a fresh asset-access or app-approval observation.
    validateIdentityOAuthGrantedScopes(provider, provider === "google_ads" ? stored.scope : stored.scopes);
    const after = await lifecycle.loadCurrent({installationAuthority, provider});
    if (!sameBinding(current, after)) fail("COMBINED_SETUP_CONNECTION_CHANGED");
    return current;
  }
  function project(current, accounts = [], reportingAccountId = null, selectionState = current?.status ?? "disconnected") {
    const state = selectionState;
    const action = state === "connected" ? "reporting_selected"
      : state === "pending_reporting_account_selection" ? "select_reporting_account"
      : state === "pending_account_selection" ? "select_account" : "request_permissions";
    return Object.freeze({provider, connectionState: current?.status ?? "disconnected", selectionState: state,
      setupState: "resume_setup", setupComplete: false,
      setupReason: action === "reporting_selected" ? "reporting_account_selected"
        : action === "request_permissions" ? "authorization_required" : "account_selection_required",
      setupResumeAction: action, connectionId: current?.connectionId ?? null,
      connectionVersion: current?.version ?? null, reportingAccountId,
      accounts: Object.freeze(accounts.map(account => Object.freeze({id: account.id, name: account.name}))),
    });
  }
  function merchantProject(current,draft) {
    return Object.freeze({...project(current,draft.choices,draft.advertiser_id,"pending_merchant"),
      setupReason:"merchant_verification_required",setupResumeAction:draft.stage});
  }
  // Existing-result reconciliation deliberately has no token-vault or native
  // runtime dependency. A lost acknowledgement must never replay a write,
  // refresh a credential or mark an otherwise connected installation expired.
  async function reconcile({installationAuthority}) {
    if (!enabled) fail("IDENTITY_OAUTH_START_DISABLED");
    const before = await lifecycle.loadCurrent({installationAuthority, provider});
    if (!before || before.status === "disconnected" || before.status === "reauthorization_required") return project(before);
    if (!["connected", "pending_account_selection"].includes(before.status)
      || !Number.isSafeInteger(before.version) || before.version < 1 || !before.credentialId) fail("COMBINED_SETUP_BINDING_INVALID");
    const owner = {workspaceId: installationAuthority.workspaceId, installGeneration: installationAuthority.installGeneration, provider};
    const record = before.status === "connected" ? await accountAuthority.load(owner)
      : await selections.loadPendingReporting(owner) ?? await selections.loadPending(owner);
    if (!record || record.connectionId !== before.connectionId || record.credentialId !== before.credentialId
      || before.status !== "connected" && record.version !== before.version
      || !sameBinding(before, await lifecycle.loadCurrent({installationAuthority, provider}))) fail("COMBINED_SETUP_CONNECTION_CHANGED");
    if (provider === "google_ads" && before.status === "pending_account_selection" && selections.merchantDraft) {
      const draft = await selections.merchantDraft(owner,record);
      if (draft) return merchantProject(before,draft);
    }
    const accounts = record.accounts ?? [];
    if (before.status === "connected" && (accounts.length < 1 || accounts.length > 3
      || !accounts.some(account => account.id === record.reportingAccountId))) fail("COMBINED_SETUP_SELECTION_UNCONFIRMED");
    if (provider === "google_ads" && before.status === "connected" && selections.currentMerchant) {
      const merchant = await selections.currentMerchant(owner,before,record.reportingAccountId);
      return Object.freeze({...project(before,accounts,record.reportingAccountId,"connected"), merchant});
    }
    return project(before, accounts, record.reportingAccountId ?? null,
      before.status === "connected" ? "connected" : record.accounts ? "pending_reporting_account_selection" : "pending_account_selection");
  }
  async function select(installationAuthority, input, operation, expectedStatus, expectedConnection) {
    const expected = expectedConnection === undefined ? null : {
      connectionId: expectedConnection?.connectionId, version: expectedConnection?.version,
    };
    if (expected && (typeof expected.connectionId !== "string" || !expected.connectionId
      || !Number.isSafeInteger(expected.version) || expected.version < 1)) fail("COMBINED_SETUP_BINDING_INVALID");
    const before = await snapshot(installationAuthority);
    if (expected && (before?.connectionId !== expected.connectionId || before?.version !== expected.version)) {
      fail("COMBINED_SETUP_CONNECTION_CHANGED");
    }
    if (before?.status !== expectedStatus) fail("COMBINED_SETUP_SELECTION_STATE_INVALID");
    if (before.version >= Number.MAX_SAFE_INTEGER) fail("COMBINED_SETUP_BINDING_INVALID");
    let receipt;
    try {
      receipt = await operation({installationAuthority, ...input, combinedSetupBinding: {
        connectionId: before.connectionId, version: before.version, credentialId: before.credentialId,
      }});
    } catch (error) {
      if (provider !== "google_ads" || !(error instanceof GooglePendingReauthorizationRequired)) throw error;
      const current = await snapshot(installationAuthority);
      if (!sameBinding(before, current)) fail("COMBINED_SETUP_CONNECTION_CHANGED");
      return project(current, [], null, "reauthorization_required");
    }
    if (provider === "google_ads" && receipt?.merchantStage && receipt.merchantStage !== "verified") {
      const saved = await reconcile({installationAuthority});
      if (receipt.connectionId !== before.connectionId || receipt.version !== before.version+1 ||
        saved.connectionVersion !== receipt.version || saved.connectionId !== receipt.connectionId ||
        saved.setupResumeAction !== receipt.merchantStage || saved.connectionState !== "pending_account_selection")
        fail("COMBINED_SETUP_SELECTION_UNCONFIRMED");
      return saved;
    }
    if (provider === "google_ads" && operation === runtime.finishMerchant) {
      input = receipt.merchantSingle ? {selectedAccountIds:[receipt.merchantAdvertiser]}
        : {reportingAccountId:receipt.merchantAdvertiser};
    }
    const finishing = operation === runtime.finishReporting ||
      (provider === "google_ads" && operation === runtime.finishMerchant && !receipt.merchantSingle);
    const expectedAccount = finishing ? input.reportingAccountId
      : input.selectedAccountIds.length === 1 ? input.selectedAccountIds[0] : null;
    const expectedState = expectedAccount === null ? "pending_account_selection" : "connected";
    // Never retry a lost write acknowledgement or report it as a declined permission.
    if (receipt?.connectionId !== before.connectionId || receipt.version !== before.version + 1
      || receipt.status !== expectedState || receipt.reportingAccountId !== (finishing ? expectedAccount : null)
      || !finishing && receipt.connectedAccountCount !== input.selectedAccountIds.length) {
      fail("COMBINED_SETUP_SELECTION_UNCONFIRMED");
    }
    const after = await snapshot(installationAuthority);
    if (!after || after.connectionId !== receipt.connectionId || after.version !== receipt.version
      || after.status !== receipt.status || after.credentialId !== before.credentialId) {
      fail("COMBINED_SETUP_SELECTION_UNCONFIRMED");
    }
    if (after.status === "pending_account_selection" && !(receipt.connectedAccountCount > 1)) {
      fail("COMBINED_SETUP_SELECTION_UNCONFIRMED");
    }
    let reportingAccountId = null;
    if (after.status === "connected") {
      // Account-selection SQL returns only ID/status/version/count, not the
      // Reporting Account. Verify the durable binding rather than inventing it
      // from the submitted ID or rejecting a successful write's missing field.
      const persisted = await accountAuthority.load({workspaceId: installationAuthority.workspaceId,
        installGeneration: installationAuthority.installGeneration, provider});
      if (!persisted || persisted.connectionId !== after.connectionId
        || persisted.credentialId !== after.credentialId || persisted.reportingAccountId !== expectedAccount
        || !Array.isArray(persisted.accounts) || persisted.accounts.length < 1 || persisted.accounts.length > 3
        || !persisted.accounts.some(account => account.id === expectedAccount)
        || !finishing && (persisted.accounts.length !== 1 || persisted.accounts[0].id !== input.selectedAccountIds[0])) {
        fail("COMBINED_SETUP_SELECTION_UNCONFIRMED");
      }
      if (!sameBinding(after, await lifecycle.loadCurrent({installationAuthority, provider}))) {
        fail("COMBINED_SETUP_SELECTION_UNCONFIRMED");
      }
      reportingAccountId = persisted.reportingAccountId;
    }
    return project(after, [], reportingAccountId,
      after.status === "pending_account_selection" ? "pending_reporting_account_selection" : after.status);
  }
  return Object.freeze({
    reconcile,
    async inspect({installationAuthority}) {
      const before = await snapshot(installationAuthority);
      if (!before || before.status === "reauthorization_required" || before.status === "disconnected") return project(before);
      let result;
      try {
        result = await runtime.inspect({installationAuthority});
      } catch (error) {
        const needsConsent = provider === "meta" && error instanceof MetaGraphError && error.code === "META_REAUTHORIZATION_REQUIRED"
          || provider === "google_ads" && error instanceof GooglePendingReauthorizationRequired;
        if (provider === "meta" && before.status === "connected" && needsConsent) {
          const current = await snapshot(installationAuthority);
          if (current?.status !== "reauthorization_required" || current.connectionId !== before.connectionId
            || current.version !== before.version + 1 || current.credentialId !== before.credentialId) {
            fail("COMBINED_SETUP_CONNECTION_CHANGED");
          }
          return project(current);
        }
        if (before.status !== "pending_account_selection" || !needsConsent) throw error;
        // A newer connection must not inherit the previous credential's failure.
        const current = await snapshot(installationAuthority);
        if (!sameBinding(before, current)) fail("COMBINED_SETUP_CONNECTION_CHANGED");
        return project(current, [], null, "reauthorization_required");
      }
      const after = await snapshot(installationAuthority);
      const record = result?.state === "connected" ? result.connection : result?.pending;
      const phaseMatches = result?.state === before.status || before.status === "pending_account_selection"
        && (result?.state === "pending_reporting_account_selection" ||
          provider === "google_ads" && result?.state === "pending_merchant");
      if (!sameBinding(before, after) || !phaseMatches
        || record?.connectionId !== before.connectionId || record.credentialId !== before.credentialId
        || result.state !== "connected" && record.version !== before.version) {
        fail("COMBINED_SETUP_CONNECTION_CHANGED");
      }
      if (result.state === "pending_merchant") return merchantProject(after,result.draft);
      return project(after, result.accounts ?? record.accounts ?? [], record.reportingAccountId ?? null, result.state);
    },
    async select({installationAuthority, selectedAccountIds, expectedConnection}) {
      return select(installationAuthority, {selectedAccountIds}, runtime.select, "pending_account_selection", expectedConnection);
    },
    async finishMerchant({installationAuthority,merchantChoice,expectedConnection}) {
      if (provider !== "google_ads") fail("COMBINED_SETUP_SELECTION_STATE_INVALID");
      return select(installationAuthority,{merchantChoice},runtime.finishMerchant,"pending_account_selection",expectedConnection);
    },
    async finishReporting({installationAuthority, reportingAccountId, expectedConnection}) {
      return select(installationAuthority, {reportingAccountId}, runtime.finishReporting, "pending_account_selection", expectedConnection);
    },
  });
}
