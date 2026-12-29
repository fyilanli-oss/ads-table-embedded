import {classifyMetaReportingError} from "../providers/meta-reporting.server.js";
import {createCombinedSetupAssetAccess} from "./combined-setup-assets.server.js";
import {createCombinedSetupAccounts, assertCombinedSetupAccountBinding} from "./combined-setup-accounts.server.js";
import {randomUUID} from "node:crypto";
import {
  createOAuthTransactionBoundary,
  oauthInstallationAuthority,
} from "./oauth-transaction.server.js";
import {
  createOAuthTransactionRepository,
} from "../database/oauth-transaction-repository.server.js";
import {
  createMetaAccountSelectionRepository,
} from "../database/meta-account-selection-repository.server.js";
import {
  createProviderAccountAuthorityRepository,
} from "../database/provider-account-authority-repository.server.js";
import {
  createProviderConnectionLifecycle,
} from "./provider-connection-lifecycle.server.js";
import {
  discoverMetaAdAccounts,
  exchangeAndValidateMetaAuthorizationCode,
  inspectMetaAccessToken,
  MetaGraphError,
  readMetaOAuthConfig,
  revokeMetaAuthorization,
  buildMetaAuthorizationUrl,
} from "../providers/meta-graph.server.js";
import {createIdentityOAuthAuthorization} from "./identity-oauth-authorization.server.js";
import {OAuthPermissionProfileError} from "./oauth-permission-profile.server.js";

const PROVIDER = "meta";
const MAX_SELECTION = 3;

function authority(value) {
  return oauthInstallationAuthority({
    workspaceId: value.workspaceId,
    installGeneration: value.installGeneration,
    status: "active",
  });
}

function nowIso(now) {
  const value = now();
  if (!(value instanceof Date) || Number.isNaN(value.valueOf())) {
    throw new TypeError("now must return a valid Date");
  }
  return value.toISOString();
}

function selectedAdvertisers(accounts, selectedIds) {
  if (
    !Array.isArray(selectedIds)
    || selectedIds.length < 1
    || selectedIds.length > MAX_SELECTION
  ) throw new Error("CONNECTED_ACCOUNT_CARDINALITY_INVALID");
  if (new Set(selectedIds).size !== selectedIds.length) {
    throw new Error("CONNECTED_ACCOUNT_DUPLICATE");
  }
  const available = new Map(accounts.map((account) => [account.id, account]));
  return Object.freeze(selectedIds.map((id) => {
    const account = available.get(id);
    if (!account || account.kind !== "advertiser" || account.reportingEligible !== true) {
      throw new Error("CONNECTED_ACCOUNT_NOT_PROVIDER_VERIFIED");
    }
    return account;
  }));
}

export function createMetaOAuthRuntime({
  database,
  tokenVault,
  environment = process.env,
  fetchFn = fetch,
  now = () => new Date(),
  randomUUIDFn = randomUUID,
  identityAuthorizationEnabled = false,
} = {}) {
  const config = readMetaOAuthConfig(environment);
  const lifecycle = createProviderConnectionLifecycle({database, now});
  const identityAuthorization = createIdentityOAuthAuthorization({lifecycle, enabled: identityAuthorizationEnabled});
  const oauthBoundary = createOAuthTransactionBoundary({
    repository: createOAuthTransactionRepository(database),
    verifierVault: tokenVault,
    now,
    identityStartGuard: identityAuthorization.beforeStart,
  });
  const selections = createMetaAccountSelectionRepository(database);
  const accountAuthority = createProviderAccountAuthorityRepository(database);

  async function inspectIdentityCredential(stored) {
    if (stored.permission_profile === undefined || stored.permission_profile === "reporting_v1") return null;
    if (stored.permission_profile !== "identity_v1") {
      throw new MetaGraphError("META_IDENTITY_CREDENTIAL_METADATA_REQUIRED", "Meta identity credential purpose is missing");
    }
    return inspectMetaAccessToken({config, accessToken: stored.access_token,
      permissionProfile: "identity_v1", fetchFn, now});
  }

  async function discoverWithCredential({installationAuthority, credentialId}) {
    const stored = await tokenVault.loadProviderTokenSet({
      credentialId,
      installationAuthority,
      provider: PROVIDER,
    });
    if (!stored?.access_token) throw new Error("META_ACCESS_TOKEN_UNAVAILABLE");
    const grant = await inspectIdentityCredential(stored);
    const evidence = await discoverMetaAdAccounts({
      accessToken: stored.access_token,
      appSecret: config.appSecret,
      scopes: grant?.scopes ?? stored.scopes,
      graphVersion: config.graphVersion,
      fetchFn,
      now,
    });
    if (!grant) return evidence;
    const expiresAt = new Date(Math.min(Date.parse(grant.expiresAt), Date.parse(evidence.expiresAt),
      Date.parse(grant.verifiedAt) + 600000)).toISOString();
    if (Date.parse(expiresAt) <= Date.parse(nowIso(now))) {
      throw new MetaGraphError("META_IDENTITY_SCOPE_EVIDENCE_STALE", "Meta identity permission evidence expired during account discovery");
    }
    return Object.freeze({...evidence, expiresAt});
  }

  const runtime = {
    config,
    oauthBoundary,

    // Prepared entry: current routes do not call it; the server gate defaults closed.
    async beginCombinedSetup({installationAuthority, rerequest = false}) {
      const started = await oauthBoundary.begin({installationAuthority, provider: PROVIDER, permissionProfile: "identity_v1"});
      return Object.freeze({permissionProfile: "identity_v1", authorizationUrl: buildMetaAuthorizationUrl({config, state: started.state, rerequest})});
    },

    async callbackReturn({workspaceId, installGeneration}) {
      return selections.callbackReturn({workspaceId, installGeneration});
    },

    async inspect({installationAuthority, settingsDisplayOnly = false}) {
      const connected = await accountAuthority.load({
        workspaceId: installationAuthority.workspaceId,
        installGeneration: installationAuthority.installGeneration,
        provider: PROVIDER,
      });
      if (connected) {
        const stored = await tokenVault.loadProviderTokenSet({
          credentialId: connected.credentialId,
          installationAuthority,
          provider: PROVIDER,
        });
        if (typeof stored?.access_token !== "string" || stored.access_token.length < 1) {
          throw new Error("META_ACCESS_TOKEN_UNAVAILABLE");
        }
        const expiresAt = typeof stored?.expires_at === "string"
          ? Date.parse(stored.expires_at)
          : Number.NaN;
        const requireReauthorization = async reason => {
          const current = await lifecycle.load({
            installationAuthority,
            provider: PROVIDER,
            connectionId: connected.connectionId,
          });
          // A delayed rejection must never disable a replacement credential.
          if (current?.credentialId !== connected.credentialId) throw new Error("META_CONNECTION_CHANGED");
          if (current.status === "reauthorization_required") return;
          if (current.status !== "connected") throw new Error("META_CONNECTION_CHANGED");
          await lifecycle.markReauthorizationRequired({
            installationAuthority, provider: PROVIDER, connectionId: connected.connectionId,
            expectedVersion: current.version, reason,
          });
        };
        if (!Number.isNaN(expiresAt) && expiresAt <= now().valueOf()) {
          await requireReauthorization("meta_token_expired_before_settings_load");
          throw new MetaGraphError(
            "META_REAUTHORIZATION_REQUIRED",
            "Meta authorization is expired",
          );
        }
        try {
          await inspectIdentityCredential(stored);
        } catch (error) {
          if (error instanceof MetaGraphError && error.code === "META_REAUTHORIZATION_REQUIRED") {
            await requireReauthorization("meta_token_rejected_before_settings_load");
            throw error;
          }
          if (settingsDisplayOnly === true && error instanceof OAuthPermissionProfileError
            && error.code === "OAUTH_IDENTITY_SCOPE_NOT_GRANTED" && error.missingScopes?.length) {
            return Object.freeze({state: "reauthorization_required", missingScopes: error.missingScopes});
          }
          // A temporary debug_token failure cannot authorize work. Only the
          // Settings loader may display the existing installation's binding.
          if (settingsDisplayOnly !== true || !(error instanceof MetaGraphError)
            || error.code !== "META_GRAPH_REQUEST_FAILED") throw error;
          const {status, provider_error_code: code} = error.details;
          if (status === 401 || status === 403 || code === 102 || code === 190
            || code === 3 || code === 10 || (code >= 200 && code <= 299)) throw error;
          const category = classifyMetaReportingError(error).class;
          if (category !== "transient_provider_failure" && category !== "rate_limited") throw error;
          return Object.freeze({state: "connected", connection: connected, inspection: category});
        }
        return Object.freeze({state: "connected", connection: connected});
      }

      // An expired connection no longer grants account authority. Keep its
      // durable status visible without reading the old credential.
      if (settingsDisplayOnly && (await lifecycle.loadCurrent({installationAuthority, provider: PROVIDER}))?.status === "reauthorization_required") {
        return Object.freeze({state: "reauthorization_required"});
      }
      const pendingReporting = await selections.loadPendingReporting({
        workspaceId: installationAuthority.workspaceId,
        installGeneration: installationAuthority.installGeneration,
      });
      if (pendingReporting) {
        const stored = await tokenVault.loadProviderTokenSet({installationAuthority,
          provider: PROVIDER, credentialId: pendingReporting.credentialId});
        if (!stored?.access_token) throw new Error("META_ACCESS_TOKEN_UNAVAILABLE");
        await inspectIdentityCredential(stored);
        return Object.freeze({
          state: "pending_reporting_account_selection",
          pending: pendingReporting,
          accounts: pendingReporting.accounts,
        });
      }

      const pending = await selections.loadPending({
        workspaceId: installationAuthority.workspaceId,
        installGeneration: installationAuthority.installGeneration,
      });
      if (!pending) return Object.freeze({state: "disconnected"});
      const evidence = await discoverWithCredential({
        installationAuthority,
        credentialId: pending.credentialId,
      });
      return Object.freeze({
        state: "pending_account_selection",
        pending,
        accounts: evidence.accounts,
      });
    },

    async completeCallback({claimed}) {
      const owner = authority(claimed);
      if (claimed.status === "denied") {
        return Object.freeze({
          outcome: "denied",
          ...(claimed.permissionProfile === "identity_v1" ? {
            setupState: "resume_setup", setupReason: "authorization_not_completed", setupComplete: false,
            setupResumeAction: "request_permissions",
          } : {}),
          owner,
          callbackReturn: await selections.callbackReturn(owner),
        });
      }

      let credential = null;
      let identityWriteAttempted = false;
      try {
        if (claimed.permissionProfile === "identity_v1") {
          await identityAuthorization.beforeCallback({installationAuthority: owner, provider: PROVIDER, binding: claimed.identityBinding});
        }
        const exchanged = await exchangeAndValidateMetaAuthorizationCode({
          config,
          authorizationCode: claimed.authorizationCode,
          permissionProfile: claimed.permissionProfile,
          fetchFn,
          now,
        });
        if (claimed.permissionProfile !== "identity_v1") credential = await tokenVault.storeProviderTokenSet({
          installationAuthority: owner,
          provider: PROVIDER,
          tokenSet: exchanged.tokenSet,
          expiresAt: exchanged.expiresAt,
        });
        const evidence = await discoverMetaAdAccounts({
          accessToken: exchanged.tokenSet.access_token,
          appSecret: config.appSecret,
          scopes: exchanged.scopes,
          graphVersion: config.graphVersion,
          fetchFn,
          now,
        });
        if (claimed.permissionProfile === "identity_v1") {
          await identityAuthorization.beforeCallback({installationAuthority: owner, provider: PROVIDER, binding: claimed.identityBinding});
        }
        if (claimed.permissionProfile === "identity_v1") {
          identityWriteAttempted = true;
          const committed = await tokenVault.commitIdentityOAuthCredential({installationAuthority:owner,
            provider:PROVIDER,transactionId:claimed.transactionId,connectionId:randomUUIDFn(),
            binding:claimed.identityBinding,tokenSet:exchanged.tokenSet,scopes:evidence.scopes,
            accounts:evidence.accounts,verifiedAt:evidence.verifiedAt,expiresAt:exchanged.expiresAt});
          return Object.freeze({outcome:committed.status==="connected"?"reporting_account_selected":committed.status,
            connectionState:committed.status,owner,pending:committed,
            setupState:"resume_setup",setupComplete:false,
            setupReason:committed.status==="connected"?"reporting_account_selected":"account_selection_required",
            setupResumeAction:committed.status==="connected"?"reporting_selected":"select_account",
            callbackReturn:await selections.callbackReturn(owner)});
        }
        const staged = await selections.stage({
          connectionId: randomUUIDFn(),
          workspaceId: owner.workspaceId,
          installGeneration: owner.installGeneration,
          credentialId: credential.credentialId,
          scopes: evidence.scopes,
          verifiedAt: evidence.verifiedAt,
        });
        await oauthBoundary.finalizeExchange({
          transactionId: claimed.transactionId,
          success: true,
        });
        return Object.freeze({
          outcome: "pending_account_selection",
          owner,
          pending: staged,
          callbackReturn: await selections.callbackReturn(owner),
        });
      } catch (error) {
        if (identityWriteAttempted) throw error;
        if (credential?.credentialId) {
          await tokenVault.deleteProviderTokenSet({
            credentialId: credential.credentialId,
            installationAuthority: owner,
            provider: PROVIDER,
          }).catch(() => undefined);
        }
        const finalized = await oauthBoundary.finalizeExchange({
          transactionId: claimed.transactionId,
          success: false,
        }).then(result => result?.transactionId === claimed.transactionId && result.status === "failed", () => false);
        if (claimed.permissionProfile === "identity_v1" && error instanceof OAuthPermissionProfileError
          && error.code === "OAUTH_IDENTITY_SCOPE_NOT_GRANTED") {
          if (!finalized) throw new Error("IDENTITY_OAUTH_FINALIZATION_UNCONFIRMED");
          return Object.freeze({outcome:"pending_permissions",owner,
            setupState:"resume_setup",setupReason:"permissions_incomplete",setupComplete:false,
            setupResumeAction:"request_permissions",
            callbackReturn:await selections.callbackReturn(owner)});
        }
        throw error;
      }
    },

    async select({installationAuthority, selectedAccountIds, combinedSetupBinding}) {
      const pending = await selections.loadPending({
        workspaceId: installationAuthority.workspaceId,
        installGeneration: installationAuthority.installGeneration,
      });
      if (!pending) throw new Error("PENDING_ACCOUNT_SELECTION_REQUIRED");
      assertCombinedSetupAccountBinding(combinedSetupBinding, pending);
      const evidence = await discoverWithCredential({
        installationAuthority,
        credentialId: pending.credentialId,
      });
      const chosen = selectedAdvertisers(evidence.accounts, selectedAccountIds);
      return selections.complete({
        connectionId: pending.connectionId,
        workspaceId: installationAuthority.workspaceId,
        installGeneration: installationAuthority.installGeneration,
        expectedVersion: pending.version,
        accounts: chosen.map((account) => ({
          id: account.id,
          name: account.name,
          kind: "advertiser",
          reporting_eligible: true,
          status: account.status,
          currency: account.currency,
          timezone: account.timezone,
          login_account_id: null,
        })),
        verifiedAt: evidence.verifiedAt,
      });
    },

    async finishReporting({installationAuthority, reportingAccountId, combinedSetupBinding}) {
      const pending = await selections.loadPendingReporting({
        workspaceId: installationAuthority.workspaceId,
        installGeneration: installationAuthority.installGeneration,
      });
      if (!pending) throw new Error("PENDING_REPORTING_ACCOUNT_SELECTION_REQUIRED");
      assertCombinedSetupAccountBinding(combinedSetupBinding, pending);
      if (!pending.accounts.some((account) => account.id === reportingAccountId)) {
        throw new Error("REPORTING_ACCOUNT_NOT_SELECTED");
      }
      const evidence = await discoverWithCredential({
        installationAuthority,
        credentialId: pending.credentialId,
      });
      const verified = evidence.accounts.find((account) => account.id === reportingAccountId);
      if (!verified) throw new Error("REPORTING_ACCOUNT_NOT_PROVIDER_VERIFIED");
      return selections.completeReporting({
        connectionId: pending.connectionId,
        workspaceId: installationAuthority.workspaceId,
        installGeneration: installationAuthority.installGeneration,
        expectedVersion: pending.version,
        providerAccountId: verified.id,
        verifiedAt: evidence.verifiedAt,
      });
    },

    async reportingAccess({installationAuthority, connectionId}) {
      const current = await accountAuthority.load({
        workspaceId: installationAuthority.workspaceId, installGeneration: installationAuthority.installGeneration,
        provider: PROVIDER,
      });
      if (!current || current.connectionId !== connectionId) throw new Error("CONNECTED_META_CONNECTION_REQUIRED");
      try {
        const evidence = await discoverWithCredential({installationAuthority, credentialId: current.credentialId});
        return evidence.accounts.map(account => account.id);
      } catch (error) {
        if (error instanceof MetaGraphError && error.code === "META_AD_ACCOUNTS_EMPTY") return [];
        throw error;
      }
    },

    async changeReporting({installationAuthority, reportingAccountId}) {
      const connected = await accountAuthority.load({
        workspaceId: installationAuthority.workspaceId,
        installGeneration: installationAuthority.installGeneration,
        provider: PROVIDER,
      });
      if (!connected) throw new Error("CONNECTED_META_CONNECTION_REQUIRED");
      if (!connected.accounts.some((account) => account.id === reportingAccountId)) {
        throw new Error("REPORTING_ACCOUNT_NOT_SELECTED");
      }
      if (!await lifecycle.canChangeProvider(installationAuthority, PROVIDER))
        return {status: "refresh_in_progress"};
      const evidence = await discoverWithCredential({
        installationAuthority,
        credentialId: connected.credentialId,
      });
      const verified = evidence.accounts.find((account) => account.id === reportingAccountId);
      if (!verified) throw new Error("REPORTING_ACCOUNT_NOT_PROVIDER_VERIFIED");
      return lifecycle.withRefreshGuard(installationAuthority, PROVIDER, () => accountAuthority.selectReportingAccount({
        connectionId: connected.connectionId,
        workspaceId: installationAuthority.workspaceId,
        installGeneration: installationAuthority.installGeneration,
        provider: PROVIDER,
        providerAccountId: verified.id,
        verifiedAt: evidence.verifiedAt,
      }));
    },

    async disconnect({installationAuthority}) {
      return lifecycle.withRefreshGuard(installationAuthority, PROVIDER, async () => {
        const connected = await accountAuthority.load({
          workspaceId: installationAuthority.workspaceId,
          installGeneration: installationAuthority.installGeneration,
          provider: PROVIDER,
        });
        if (!connected) return Object.freeze({status: "disconnected"});
        const current = await lifecycle.load({
          installationAuthority,
          provider: PROVIDER,
          connectionId: connected.connectionId,
        });
        if (!current || current.status !== "connected") {
          throw new Error("CONNECTED_META_CONNECTION_REQUIRED");
        }
        const stored = await tokenVault.loadProviderTokenSet({
          credentialId: connected.credentialId,
          installationAuthority,
          provider: PROVIDER,
        });
        if (!stored?.access_token) throw new Error("META_REVOCATION_TOKEN_UNAVAILABLE");
        const revoked = await revokeMetaAuthorization({
          accessToken: stored.access_token,
          appSecret: config.appSecret,
          graphVersion: config.graphVersion,
          fetchFn,
        });
        const requested = await lifecycle.requestDisconnect({
          installationAuthority,
          provider: PROVIDER,
          connectionId: connected.connectionId,
          expectedVersion: current.version,
          reason: "merchant_requested_meta_disconnect",
        });
        return lifecycle.finalizeDisconnect({
          installationAuthority,
          provider: PROVIDER,
          connectionId: connected.connectionId,
          expectedVersion: requested.version,
          reason: "merchant_requested_meta_disconnect",
          providerEvidence: {
            authority: "provider_disconnect_verified",
            provider: PROVIDER,
            outcome: revoked.outcome,
            verifiedAt: nowIso(now),
            expiresAt: new Date(now().valueOf() + 60_000).toISOString(),
          },
        });
      });
    },
  };
  return Object.freeze({...runtime, combinedSetup: Object.freeze({
    ...createCombinedSetupAccounts({provider: PROVIDER, enabled: identityAuthorizationEnabled, lifecycle, tokenVault, runtime, accountAuthority, selections}),
    verifyAssets: createCombinedSetupAssetAccess({provider: PROVIDER, enabled: identityAuthorizationEnabled,
      database, tokenVault, config, fetchFn, now}).verify,
  })});
}
