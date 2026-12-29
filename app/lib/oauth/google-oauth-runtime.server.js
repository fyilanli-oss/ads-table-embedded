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
  createGoogleAccountSelectionRepository,
} from "../database/google-account-selection-repository.server.js";
import {
  createProviderAccountAuthorityRepository,
} from "../database/provider-account-authority-repository.server.js";
import {
  createProviderConnectionLifecycle,
} from "./provider-connection-lifecycle.server.js";
import {
  exchangeGoogleAdsAuthorizationCode,
  readGoogleAdsOAuthConfig,
  refreshGoogleAdsAccessToken,
  isGoogleRefreshScopeLoss,
  revokeGoogleAdsAuthorization,
  buildGoogleAdsAuthorizationUrl,
} from "../providers/google-ads-rest.server.js";
import {discoverGoogleAdsAccounts} from "../providers/google-account-discovery.server.js";
import {GooglePendingReauthorizationRequired, inspectGoogleIdentityCredential} from "./google-identity-credential.server.js";
import {GOOGLE_MERCHANT_OAUTH_SCOPE, OAuthPermissionProfileError} from "./oauth-permission-profile.server.js";
import {createIdentityOAuthAuthorization} from "./identity-oauth-authorization.server.js";
import {createIdentityRuntimeAuthorityLoader} from "../providers/identity-runtime-authority.server.js";
import {checkGoogleMerchant} from "./google-merchant-setup.server.js";

const selectionRow = (account) => ({
  id: account.id,
  name: account.name,
  kind: "advertiser",
  reporting_eligible: true,
  status: account.status,
  currency: account.currency,
  timezone: account.timezone,
  login_account_id: account.loginAccountId,
});
const PROVIDER = "google_ads";
const MAX_SELECTION = 3;

function nowIso(now) {
  const value = now();
  if (!(value instanceof Date) || Number.isNaN(value.valueOf())) {
    throw new TypeError("now must return a valid Date");
  }
  return value.toISOString();
}

function authority(value) {
  return oauthInstallationAuthority({
    workspaceId: value.workspaceId,
    installGeneration: value.installGeneration,
    status: "active",
  });
}

function advertiserAccounts(evidence) {
  return Object.freeze(
    evidence.accounts
      .filter((account) =>
        account.kind === "advertiser" && account.reportingEligible === true
      )
      .map((account) => Object.freeze({...account})),
  );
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
    if (!account) throw new Error("CONNECTED_ACCOUNT_NOT_PROVIDER_VERIFIED");
    return account;
  }));
}

// Internal metadata in this OAuth grant's encrypted envelope only. Never accept
// exclusions from the browser, transfer them to a new grant or apply them to
// account changes after setup.
function setupTokenSet(tokenSet, evidence) {
  const {setupExcludedRootIds: ignored, ...tokens} = tokenSet;
  return evidence.setupExcludedRootIds
    ? {...tokens, setupExcludedRootIds: evidence.setupExcludedRootIds} : tokens;
}

export function createGoogleOAuthRuntime({
  database,
  tokenVault,
  environment = process.env,
  fetchFn = fetch,
  now = () => new Date(),
  randomUUIDFn = randomUUID,
  identityAuthorizationEnabled = false,
} = {}) {
  const config = readGoogleAdsOAuthConfig(environment);
  const lifecycle = createProviderConnectionLifecycle({database, now});
  const identityAuthorization = createIdentityOAuthAuthorization({lifecycle, enabled: identityAuthorizationEnabled});
  const oauthBoundary = createOAuthTransactionBoundary({
    repository: createOAuthTransactionRepository(database),
    verifierVault: tokenVault,
    now,
    identityStartGuard: identityAuthorization.beforeStart,
  });
  const selections = createGoogleAccountSelectionRepository(database);
  const accountAuthority = createProviderAccountAuthorityRepository(database);

  async function discoverWithCredential({
    installationAuthority,
    credentialId,
    connectionId = null,
    scopes = null,
    connected = false,
  }) {
    const stored = await tokenVault.loadProviderTokenSet({
      credentialId,
      installationAuthority,
      provider: PROVIDER,
    });
    if (!stored?.access_token || !stored?.refresh_token) {
      throw new Error("GOOGLE_ADS_REFRESH_TOKEN_UNAVAILABLE");
    }

    const setupExcludedRootIds = connected ? [] : stored.setupExcludedRootIds ?? [];
    if (stored.permission_profile === "identity_v1" || scopes?.includes(GOOGLE_MERCHANT_OAUTH_SCOPE)) {
      const timing = inspectGoogleIdentityCredential(stored, now);
      let tokenSet = stored, verifiedCredentialId = credentialId;
      if (timing.needsRefresh) {
        if (!connected) throw new GooglePendingReauthorizationRequired();
        const current = await lifecycle.load({installationAuthority, connectionId, provider: PROVIDER});
        if (!current || current.status !== "connected" || current.credentialId !== credentialId
          || current.connectionId!==connectionId || !Number.isSafeInteger(current.version)
          || current.version<1 || current.version>=Number.MAX_SAFE_INTEGER) {
          throw new Error("GOOGLE_IDENTITY_CONNECTION_CHANGED");
        }
        tokenSet = await refreshGoogleAdsAccessToken({config, refreshToken: stored.refresh_token,
          permissionProfile: "identity_v1", fetchFn, now}).catch(async error => {
            if (isGoogleRefreshScopeLoss(error)) {
              await lifecycle.markReauthorizationRequired({installationAuthority, provider: PROVIDER,
                connectionId, expectedVersion: current.version, reason: "google_refresh_scope_missing"});
            }
            throw error;
          });
        const renewalId=randomUUIDFn();
        const renewed=await tokenVault.renewGoogleIdentityCredential({installationAuthority,renewalId,
          connectionId,expectedVersion:current.version,expectedCredentialId:credentialId,tokenSet});
        if (renewed.status!=="connected" || renewed.version!==current.version+1
          || renewed.connectionId!==connectionId || renewed.renewalId!==renewalId
          || typeof renewed.credentialId!=="string" || renewed.credentialId===credentialId) {
          const error=new Error("GOOGLE_IDENTITY_RENEWAL_WRITE_UNCONFIRMED");
          error.renewalId=renewalId;throw error;
        }
        verifiedCredentialId = renewed.credentialId;
      }
      const evidence = await discoverGoogleAdsAccounts({accessToken: tokenSet.access_token,
        developerToken: config.developerToken, fetchFn, now, setupExcludedRootIds, stopOnFirstError: true});
      const advertisers = advertiserAccounts(evidence);
      if (advertisers.length < 1) throw new Error("GOOGLE_ADS_ENABLED_CUSTOMERS_EMPTY");
      return Object.freeze({evidence, advertisers, pending: null, verifiedCredentialId,
        verifyMerchant: (account,choice) => checkGoogleMerchant({account,choice,
          accessToken:tokenSet.access_token,developerToken:config.developerToken,fetchFn}),
      });
    }

    let evidence;
    let pending = null;
    try {
      evidence = await discoverGoogleAdsAccounts({
        accessToken: stored.access_token,
        setupExcludedRootIds,
        developerToken: config.developerToken,
        fetchFn,
        now,
      });
    } catch (error) {
      const status = error && typeof error === "object" && "details" in error
        ? error.details?.status
        : null;
      if (status !== 401) throw error;

      const refreshed = await refreshGoogleAdsAccessToken({
        config,
        refreshToken: stored.refresh_token,
        fetchFn,
      });
      evidence = await discoverGoogleAdsAccounts({
        accessToken: refreshed.access_token,
        setupExcludedRootIds,
        developerToken: config.developerToken,
        fetchFn,
        now,
      });
      if (connectionId && scopes && !connected) {
        const replacement = await tokenVault.storeProviderTokenSet({
          installationAuthority,
          provider: PROVIDER,
          tokenSet: setupTokenSet(refreshed, evidence),
        });
        try {
          pending = await selections.stage({
            connectionId,
            workspaceId: installationAuthority.workspaceId,
            installGeneration: installationAuthority.installGeneration,
            credentialId: replacement.credentialId,
            scopes,
            verifiedAt: evidence.verifiedAt,
          });
        } catch (stageError) {
          await tokenVault.deleteProviderTokenSet({
            credentialId: replacement.credentialId,
            installationAuthority,
            provider: PROVIDER,
          }).catch(() => undefined);
          throw stageError;
        }
      }
    }

    const advertisers = advertiserAccounts(evidence);
    if (advertisers.length < 1) {
      throw new Error("GOOGLE_ADS_ENABLED_CUSTOMERS_EMPTY");
    }
    return Object.freeze({evidence, advertisers, pending});
  }

  async function completeGoogleSetup(owner,pending,discovery,account,single,merchantChoice) {
    const draft = await selections.merchantDraft(owner,pending);
    if (draft && (draft.advertiser_id !== account.id || merchantChoice === undefined))
      throw new Error("GOOGLE_MERCHANT_SETUP_CHANGED");
    if (merchantChoice !== undefined && (!draft || (draft.stage === "select_merchant"
      ? !draft.choices.some(item=>item.id===merchantChoice) : merchantChoice !== null)))
      throw new Error("GOOGLE_MERCHANT_CHOICE_INVALID");
    const result = await discovery.verifyMerchant(account,merchantChoice);
    return selections.saveMerchant(owner,pending,account.id,single ? selectionRow(account) : null,result,nowIso(now));
  }

  async function manageMerchant({verified,connection,choice,checkProducts=false}) {
    if (!identityAuthorizationEnabled || !connection.merchant) throw new Error("GOOGLE_MERCHANT_SETUP_REQUIRED");
    if (choice !== undefined && await selections.merchantRefreshBusy(verified.installationAuthority,connection))
      return {stage:"refresh_in_progress"};
    const authority = createIdentityRuntimeAuthorityLoader({verified,database,tokenVault,provider:PROVIDER,now});
    const current = await authority.loadCurrent();
    if (current.connectionId !== connection.connectionId || current.connectionVersion !== connection.connectionVersion
      || current.account.id !== connection.reportingAccountId) throw new Error("GOOGLE_MERCHANT_SETUP_CHANGED");
    const owner=verified.installationAuthority;
    const pause=checkProducts ? await selections.productPause(owner,connection) : null;
    if (checkProducts && (!pause || choice !== connection.merchant.id))
      throw new Error("GOOGLE_MERCHANT_SETUP_CHANGED");
    const result = await checkGoogleMerchant({
      account:{id:current.account.id,loginAccountId:current.account.login_account_id},
      accessToken:current.tokenSet.access_token,developerToken:config.developerToken,
      fetchFn, choice, listOnly: choice === undefined,
    });
    await authority.loadCurrent();
    if (choice === undefined || result.stage !== "verified") return result;
    if (checkProducts) {
      if (result.id !== choice || !await selections.resumeProducts(owner,connection,pause))
        throw new Error("GOOGLE_MERCHANT_SETUP_CHANGED");
      return {stage:"verified",selectionId:connection.merchant.selectionId};
    }
    const selectionId = await selections.changeMerchant(verified.installationAuthority,connection,result);
    if (selectionId === "refresh_in_progress") return {stage:selectionId};
    return {stage:"verified",selectionId};
  }

  const runtime = {
    manageMerchant,
    async finishMerchant({installationAuthority,combinedSetupBinding,merchantChoice}) {
      const reporting = await selections.loadPendingReporting(installationAuthority);
      const pending = reporting ?? await selections.loadPending(installationAuthority);
      assertCombinedSetupAccountBinding(combinedSetupBinding,pending);
      const draft = await selections.merchantDraft(installationAuthority,pending);
      if (!draft) throw new Error("GOOGLE_MERCHANT_SETUP_REQUIRED");
      const discovery = await discoverWithCredential({installationAuthority,credentialId:pending.credentialId,
        scopes:pending.scopes,connectionId:pending.connectionId});
      const account = discovery.advertisers.find(a=>a.id===draft.advertiser_id);
      if (!account) throw new Error("REPORTING_ACCOUNT_NOT_PROVIDER_VERIFIED");
      const receipt = await completeGoogleSetup(installationAuthority,pending,discovery,account,!reporting,merchantChoice);
      return {...receipt,merchantAdvertiser:account.id,merchantSingle:!reporting};
    },
    config,
    oauthBoundary,

    // Prepared entry: current routes do not call it; the server gate defaults closed.
    async beginCombinedSetup({installationAuthority}) {
      const started = await oauthBoundary.begin({installationAuthority, provider: PROVIDER, permissionProfile: "identity_v1"});
      return Object.freeze({permissionProfile: "identity_v1", authorizationUrl: buildGoogleAdsAuthorizationUrl({
        config, state: started.state, pkceChallenge: started.pkceChallenge,
      })});
    },

    async callbackReturn({workspaceId, installGeneration}) {
      return selections.callbackReturn({workspaceId, installGeneration});
    },

    async inspect({installationAuthority}) {
      const connected = await accountAuthority.load({
        googleAccess: true,
        workspaceId: installationAuthority.workspaceId,
        installGeneration: installationAuthority.installGeneration,
        provider: PROVIDER,
      });
      if (connected) {
        return Object.freeze({state: "connected", connection: connected});
      }
      const pendingReporting = await selections.loadPendingReporting({
        workspaceId: installationAuthority.workspaceId,
        installGeneration: installationAuthority.installGeneration,
      });
      if (pendingReporting) {
        const draft = await selections.merchantDraft(installationAuthority,pendingReporting);
        if (draft) return {state:"pending_merchant",pending:pendingReporting,draft,accounts:draft.choices};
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
      if (!pending) {
        const current = await lifecycle.loadCurrent({installationAuthority, provider: PROVIDER});
        return Object.freeze({state: current?.status === "reauthorization_required" ? "reauthorization_required" : "disconnected"});
      }
      const draft = await selections.merchantDraft(installationAuthority,pending);
      if (draft) return {state:"pending_merchant",pending,draft,accounts:draft.choices};

      const discovered = await discoverWithCredential({
        installationAuthority,
        credentialId: pending.credentialId,
        connectionId: pending.connectionId,
        scopes: pending.scopes,
      });
      return Object.freeze({
        state: "pending_account_selection",
        pending: discovered.pending ?? pending,
        accounts: discovered.advertisers,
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
        const tokenSet = await exchangeGoogleAdsAuthorizationCode({
          config,
          authorizationCode: claimed.authorizationCode,
          pkceVerifier: claimed.pkceVerifier,
          permissionProfile: claimed.permissionProfile,
          fetchFn,
          now,
        });
        const evidence = await discoverGoogleAdsAccounts({
          accessToken: tokenSet.access_token,
          developerToken: config.developerToken,
          fetchFn,
          now,
          stopOnFirstError: claimed.permissionProfile === "identity_v1",
        });
        const advertisers = advertiserAccounts(evidence);
        if (advertisers.length < 1) {
          throw new Error("GOOGLE_ADS_ENABLED_CUSTOMERS_EMPTY");
        }
        if (claimed.permissionProfile === "identity_v1") {
          await identityAuthorization.beforeCallback({installationAuthority: owner, provider: PROVIDER, binding: claimed.identityBinding});
        }
        if (claimed.permissionProfile === "identity_v1") {
          identityWriteAttempted = true;
          const committed = await tokenVault.commitIdentityOAuthCredential({installationAuthority:owner,
            provider:PROVIDER,transactionId:claimed.transactionId,connectionId:randomUUIDFn(),
            binding:claimed.identityBinding,tokenSet:setupTokenSet(tokenSet,evidence),scopes:tokenSet.scope.trim().split(/\s+/),
            accounts:advertisers,verifiedAt:evidence.verifiedAt,expiresAt:tokenSet.expires_at});
          return Object.freeze({outcome:committed.status==="connected"?"reporting_account_selected":committed.status,
            connectionState:committed.status,owner,pending:committed,
            setupState:"resume_setup",setupComplete:false,
            setupReason:committed.status==="connected"?"reporting_account_selected":"account_selection_required",
            setupResumeAction:committed.status==="connected"?"reporting_selected":"select_account",
            callbackReturn:await selections.callbackReturn(owner)});
        }
        credential = await tokenVault.storeProviderTokenSet({
          installationAuthority: owner,
          provider: PROVIDER,
          tokenSet: setupTokenSet(tokenSet, evidence),
        });
        const staged = await selections.stage({
          connectionId: randomUUIDFn(),
          workspaceId: owner.workspaceId,
          installGeneration: owner.installGeneration,
          credentialId: credential.credentialId,
          scopes: claimed.permissionProfile === "identity_v1"
            ? tokenSet.scope.trim().split(/\s+/) : evidence.scopes,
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
      const discovered = await discoverWithCredential({
        installationAuthority,
        credentialId: pending.credentialId,
        connectionId: pending.connectionId,
        scopes: pending.scopes,
      });
      const chosen = selectedAdvertisers(
        discovered.advertisers,
        selectedAccountIds,
      );
      if (combinedSetupBinding && chosen.length===1)
        return completeGoogleSetup(installationAuthority,pending,discovered,chosen[0],true);
      return selections.complete({
        connectionId: (discovered.pending ?? pending).connectionId,
        workspaceId: installationAuthority.workspaceId,
        installGeneration: installationAuthority.installGeneration,
        expectedVersion: (discovered.pending ?? pending).version,
        accounts: chosen.map(selectionRow),
        verifiedAt: discovered.evidence.verifiedAt,
      });
    },

    async finishReporting({installationAuthority, reportingAccountId, combinedSetupBinding}) {
      const pending = await selections.loadPendingReporting({
        workspaceId: installationAuthority.workspaceId,
        installGeneration: installationAuthority.installGeneration,
      });
      if (!pending) {
        throw new Error("PENDING_REPORTING_ACCOUNT_SELECTION_REQUIRED");
      }
      assertCombinedSetupAccountBinding(combinedSetupBinding, pending);
      const stagedIds = new Set(pending.accounts.map((account) => account.id));
      if (!stagedIds.has(reportingAccountId)) {
        throw new Error("REPORTING_ACCOUNT_NOT_SELECTED");
      }
      const discovered = await discoverWithCredential({
        installationAuthority,
        credentialId: pending.credentialId,
        connectionId: pending.connectionId,
        scopes: pending.scopes,
      });
      const verified = discovered.advertisers.find(
        (account) => account.id === reportingAccountId,
      );
      if (!verified) {
        throw new Error("REPORTING_ACCOUNT_NOT_PROVIDER_VERIFIED");
      }
      const current = discovered.pending ?? pending;
      if (combinedSetupBinding)
        return completeGoogleSetup(installationAuthority,pending,discovered,verified,false);
      return selections.completeReporting({
        connectionId: current.connectionId,
        workspaceId: installationAuthority.workspaceId,
        installGeneration: installationAuthority.installGeneration,
        expectedVersion: current.version,
        providerAccountId: verified.id,
        verifiedAt: discovered.evidence.verifiedAt,
      });
    },

    async changeReporting({installationAuthority, reportingAccountId, previous, merchantId}) {
      if (previous?.merchant && await selections.merchantRefreshBusy(installationAuthority,previous))
        return {stage:"refresh_in_progress"};
      const connected = await accountAuthority.load({
        workspaceId: installationAuthority.workspaceId,
        installGeneration: installationAuthority.installGeneration,
        provider: PROVIDER,
      });
      if (!connected) throw new Error("CONNECTED_GOOGLE_CONNECTION_REQUIRED");
      const selectedIds = new Set(connected.accounts.map((account) => account.id));
      if (!selectedIds.has(reportingAccountId)) {
        throw new Error("REPORTING_ACCOUNT_NOT_SELECTED");
      }
      if (!previous?.merchant && !await lifecycle.canChangeProvider(installationAuthority, PROVIDER))
        return {status: "refresh_in_progress"};
      const discovered = await discoverWithCredential({
        installationAuthority,
        credentialId: connected.credentialId,
        connectionId: connected.connectionId,
        scopes: connected.grantedScopes,
        connected: true,
      });
      const verified = discovered.advertisers.find(
        (account) => account.id === reportingAccountId,
      );
      if (!verified) {
        throw new Error("REPORTING_ACCOUNT_NOT_PROVIDER_VERIFIED");
      }
      if (identityAuthorizationEnabled || previous?.merchant) {
        if (!previous?.merchant || previous.connectionId !== connected.connectionId
          || previous.reportingAccountId !== connected.reportingAccountId || !discovered.verifyMerchant)
          throw new Error("GOOGLE_MERCHANT_SETUP_CHANGED");
        const result = await discovered.verifyMerchant(verified,merchantId);
        const current = await lifecycle.load({installationAuthority,connectionId:connected.connectionId,provider:PROVIDER});
        if (!current || current.status !== "connected" || current.credentialId !== discovered.verifiedCredentialId)
          throw new Error("GOOGLE_MERCHANT_SETUP_CHANGED");
        if (result.stage !== "verified") return result;
        const selectionId = await selections.switchReportingPair(installationAuthority,
          {...previous,connectionVersion:current.version},verified.id,result,nowIso(now));
        if (selectionId === "refresh_in_progress") return {stage:selectionId};
        return {connectionId:connected.connectionId,reportingAccountId:verified.id,selectionId,merchantId:result.id};
      }
      return lifecycle.withRefreshGuard(installationAuthority, PROVIDER, () => accountAuthority.selectReportingAccount({
        connectionId: connected.connectionId,
        workspaceId: installationAuthority.workspaceId,
        installGeneration: installationAuthority.installGeneration,
        provider: PROVIDER,
        providerAccountId: verified.id,
        verifiedAt: discovered.evidence.verifiedAt,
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
          throw new Error("CONNECTED_GOOGLE_CONNECTION_REQUIRED");
        }
        const stored = await tokenVault.loadProviderTokenSet({
          credentialId: connected.credentialId,
          installationAuthority,
          provider: PROVIDER,
        });
        const revocationToken = stored?.refresh_token ?? stored?.access_token ?? null;
        if (!revocationToken) {
          throw new Error("GOOGLE_ADS_OAUTH_REVOCATION_TOKEN_UNAVAILABLE");
        }
        const revoked = await revokeGoogleAdsAuthorization({
          token: revocationToken,
          fetchFn,
        });
        const requested = await lifecycle.requestDisconnect({
          installationAuthority,
          provider: PROVIDER,
          connectionId: connected.connectionId,
          expectedVersion: current.version,
          reason: "merchant_requested_google_disconnect",
        });
        return lifecycle.finalizeDisconnect({
          installationAuthority,
          provider: PROVIDER,
          connectionId: connected.connectionId,
          expectedVersion: requested.version,
          reason: "merchant_requested_google_disconnect",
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
