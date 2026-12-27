import {randomUUID} from "node:crypto";
import {setTimeout as delay} from "node:timers/promises";
import {
  createOAuthTransactionBoundary,
  oauthInstallationAuthority,
} from "./oauth-transaction.server.js";
import {createOAuthTransactionRepository} from "../database/oauth-transaction-repository.server.js";
import {createKlaviyoSetupRepository} from "../database/klaviyo-setup-repository.server.js";
import {createProviderAccountAuthorityRepository} from "../database/provider-account-authority-repository.server.js";
import {createKlaviyoSpendRepository} from "../database/klaviyo-spend-repository.server.js";
import {createProviderConnectionLifecycle} from "./provider-connection-lifecycle.server.js";
import {
  discoverKlaviyoAccount,
  exchangeKlaviyoAuthorizationCode,
  KLAVIYO_OAUTH_SCOPES,
  KlaviyoApiError,
  klaviyoTokenRequiresRefresh,
  readKlaviyoOAuthConfig,
  refreshKlaviyoAccessToken,
  revokeKlaviyoAuthorization,
} from "../providers/klaviyo-api.server.js";

const PROVIDER = "klaviyo";

// Accounts: 1/s, 15/min. The account ID is unknown on the first request.
// Keep only request times here. Persisted verification times also cover the
// callback -> Settings -> save handoff between different server instances.
const setupRequests = new Map();
async function paceSetupDiscovery(owner, previousVerification, now) {
  const key = owner.workspaceId;
  const previous = Date.parse(previousVerification);
  const elapsed = now().getTime() - previous;
  if (Number.isFinite(elapsed) && elapsed < 1000) {
    await delay(Math.ceil(1000 - Math.max(0, elapsed)));
  }
  for (;;) {
    const time = performance.now();
    const recent = (setupRequests.get(key) ?? []).filter(at => time - at < 60000);
    const wait = Math.max(0,
      recent.length ? recent.at(-1) + 1000 - time : 0,
      recent.length >= 15 ? recent[0] + 60000 - time : 0);
    if (wait > 0) {
      await delay(Math.ceil(wait));
      continue;
    }
    recent.push(time);
    setupRequests.set(key, recent);
    setTimeout(() => {
      if (setupRequests.get(key) === recent) setupRequests.delete(key);
    }, 60000).unref();
    return;
  }
}

function hasSetupScopes(scopes) {
  return Array.isArray(scopes) && KLAVIYO_OAUTH_SCOPES.every(scope => scopes.includes(scope));
}

function requireSetupScopes(scopes) {
  if (!hasSetupScopes(scopes)) {
    throw new KlaviyoApiError("KLAVIYO_REAUTHORIZATION_REQUIRED", "Klaviyo setup permissions are incomplete");
  }
}

const SPEND_PATTERN = /^(0|[1-9]\d{0,7})(\.\d{1,2})?$/;

function verifiedBillingCurrency(value) {
  if (value !== "USD" && value !== "CAD") throw new Error("KLAVIYO_BILLING_CURRENCY_INVALID");
  return value;
}

export function normalizeKlaviyoEstimatedSpend(value) {
  if (typeof value !== "string" || !SPEND_PATTERN.test(value)) {
    throw new Error("KLAVIYO_ESTIMATED_SPEND_INVALID");
  }
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0 || amount > 99999999.99) {
    throw new Error("KLAVIYO_ESTIMATED_SPEND_INVALID");
  }
  return amount.toFixed(2);
}

export function selectKlaviyoAccount(accounts, accountId) {
  if (!Array.isArray(accounts) || typeof accountId !== "string" || accountId.length < 1) {
    throw new Error("KLAVIYO_ACCOUNT_SELECTION_INVALID");
  }
  const selected = accounts.find((account) => account?.id === accountId);
  if (!selected) throw new Error("KLAVIYO_ACCOUNT_SELECTION_INVALID");
  return selected;
}

function accountForPersistence(account) {
  return Object.freeze({
    id: account.id,
    name: account.name,
    status: account.status,
    currency: account.currency,
    timezone: account.timezone,
  });
}

function authority(value) {
  return oauthInstallationAuthority({
    workspaceId: value.workspaceId,
    installGeneration: value.installGeneration,
    status: "active",
  });
}

export function createKlaviyoCredentialAuthority({
  tokenVault,
  lifecycle,
  setup,
  config,
  fetchFn = fetch,
  now = () => new Date(),
} = {}) {
  async function markConnectedReauthorization({installationAuthority, connected, reason}) {
    const current = await lifecycle.load({
      installationAuthority,
      connectionId: connected.connectionId,
      provider: PROVIDER,
    });
    if (!current || current.status !== "connected") return;
    await lifecycle.markReauthorizationRequired({
      installationAuthority,
      connectionId: connected.connectionId,
      provider: PROVIDER,
      expectedVersion: current.version,
      reason,
    });
  }

  function renewalEvidence(refreshed) {
    const verifiedAt = new Date(refreshed.verifiedAt);
    const tokenExpiry = new Date(refreshed.expiresAt);
    return Object.freeze({
      authority: "provider_credential_renewal_verified",
      provider: PROVIDER,
      scopes: refreshed.scopes,
      verifiedAt: verifiedAt.toISOString(),
      expiresAt: new Date(Math.min(
        tokenExpiry.valueOf(),
        verifiedAt.valueOf() + 10 * 60 * 1000,
      )).toISOString(),
    });
  }

  async function refreshBeforeProviderRequest({
    installationAuthority,
    stored,
    scopes,
    pendingConnectionId = null,
    connected = null,
  }) {
    let refreshed;
    try {
      refreshed = await refreshKlaviyoAccessToken({
        config,
        refreshToken: stored.refresh_token,
        scopes,
        scopeObservedAt: stored.scope_observed_at ?? null,
        fetchFn,
        now,
      });
      requireSetupScopes(refreshed.scopes);
    } catch (error) {
      if (connected && ["KLAVIYO_REAUTHORIZATION_REQUIRED", "KLAVIYO_ACCOUNTS_SCOPE_MISSING"].includes(error?.code)) {
        await markConnectedReauthorization({
          installationAuthority,
          connected,
          reason: "klaviyo_refresh_invalid_before_provider_request",
        });
      }
      throw error;
    }

    const replacement = await tokenVault.storeProviderTokenSet({
      installationAuthority,
      provider: PROVIDER,
      tokenSet: refreshed.tokenSet,
      expiresAt: refreshed.expiresAt,
    });
    let pending = null;
    try {
      if (connected) {
        const current = await lifecycle.load({
          installationAuthority,
          connectionId: connected.connectionId,
          provider: PROVIDER,
        });
        if (!current || current.status !== "connected") {
          throw new Error("CONNECTED_KLAVIYO_CONNECTION_REQUIRED");
        }
        await lifecycle.renewCredential({
          installationAuthority,
          connectionId: connected.connectionId,
          provider: PROVIDER,
          expectedVersion: current.version,
          expectedCredentialId: connected.credentialId,
          newCredentialId: replacement.credentialId,
          providerEvidence: renewalEvidence(refreshed),
        });
      } else if (pendingConnectionId) {
        pending = await setup.stage({
          connectionId: pendingConnectionId,
          workspaceId: installationAuthority.workspaceId,
          installGeneration: installationAuthority.installGeneration,
          credentialId: replacement.credentialId,
          scopes: refreshed.scopes,
          verifiedAt: refreshed.verifiedAt,
        });
      } else {
        throw new Error("KLAVIYO_CREDENTIAL_OWNER_REQUIRED");
      }
    } catch (error) {
      await tokenVault.deleteProviderTokenSet({
        credentialId: replacement.credentialId,
        installationAuthority,
        provider: PROVIDER,
      }).catch(() => undefined);
      throw error;
    }
    return Object.freeze({tokenSet: refreshed.tokenSet, credentialId: replacement.credentialId, pending});
  }

  async function prepareCredential({
    installationAuthority,
    credentialId,
    scopes,
    pendingConnectionId = null,
    connected = null,
  }) {
    const stored = await tokenVault.loadProviderTokenSet({
      credentialId,
      installationAuthority,
      provider: PROVIDER,
    });
    if (!stored?.access_token || !stored?.refresh_token) {
      throw new Error("KLAVIYO_CREDENTIAL_UNAVAILABLE");
    }
    const recordedScopes = scopes ?? connected?.grantedScopes;
    const grantedScopes = stored.scopes ?? recordedScopes ?? stored.scope;
    if (recordedScopes != null) requireSetupScopes(recordedScopes);
    requireSetupScopes(grantedScopes);
    if (!klaviyoTokenRequiresRefresh(stored, now)) {
      return Object.freeze({tokenSet: stored, scopes: grantedScopes, pending: null});
    }
    const refreshed = await refreshBeforeProviderRequest({
      installationAuthority,
      stored,
      scopes: grantedScopes,
      pendingConnectionId,
      connected,
    });
    return Object.freeze({
      tokenSet: refreshed.tokenSet,
      credentialId: refreshed.credentialId,
      scopes: refreshed.tokenSet.scopes ?? grantedScopes ?? refreshed.tokenSet.scope,
      pending: refreshed.pending,
    });
  }

  async function discover({
    installationAuthority,
    credentialId,
    scopes,
    pendingConnectionId = null,
    connected = null,
    setupPurpose = null,
  }) {
    const prepared = await prepareCredential({
      installationAuthority,
      credentialId,
      scopes,
      pendingConnectionId,
      connected,
    });
    try {
      if (setupPurpose) {
        const snapshot = prepared.tokenSet.klaviyo_setup;
        const verified = Date.parse(snapshot?.verifiedAt);
        const current = now().getTime();
        // The pending row selects this encrypted credential. A reconnect can
        // reuse the connection ID but always has a distinct credential.
        if (setupPurpose === "display" && pendingConnectionId && snapshot &&
            verified <= current && current < Date.parse(snapshot.expiresAt)) {
          return Object.freeze({accounts: snapshot.accounts, pending: prepared.pending});
        }
        await paceSetupDiscovery(installationAuthority, connected?.lastVerifiedAt ?? snapshot?.verifiedAt, now);
      }
      const evidence = await discoverKlaviyoAccount({
        accessToken: prepared.tokenSet.access_token,
        scopes: prepared.scopes,
        fetchFn,
        now,
      });
      return Object.freeze({...evidence, pending: prepared.pending});
    } catch (error) {
      if (error?.code === "KLAVIYO_REAUTHORIZATION_REQUIRED" && connected) {
        await markConnectedReauthorization({
          installationAuthority,
          connected,
          reason: "klaviyo_accounts_authorization_invalid",
        });
      }
      throw error;
    }
  }

  return Object.freeze({prepareCredential, discover});
}

export function createKlaviyoOAuthRuntime({
  database,
  tokenVault,
  environment = process.env,
  fetchFn = fetch,
  now = () => new Date(),
  randomUUIDFn = randomUUID,
} = {}) {
  const config = readKlaviyoOAuthConfig(environment);
  const oauthBoundary = createOAuthTransactionBoundary({
    repository: createOAuthTransactionRepository(database),
    verifierVault: tokenVault,
    now,
  });
  const setup = createKlaviyoSetupRepository(database);
  const accountAuthority = createProviderAccountAuthorityRepository(database);
  const spend = createKlaviyoSpendRepository(database);
  const lifecycle = createProviderConnectionLifecycle({database, now, randomUUIDFn});
  const credentialAuthority = createKlaviyoCredentialAuthority({
    tokenVault,
    lifecycle,
    setup,
    config,
    fetchFn,
    now,
  });

  async function discoverWithCredential({
    installationAuthority,
    credentialId,
    connectionId,
    scopes,
    setupPurpose,
  }) {
    return credentialAuthority.discover({
      installationAuthority,
      credentialId,
      scopes,
      pendingConnectionId: connectionId,
      setupPurpose,
    });
  }

  async function discoverConnectedCredential({installationAuthority, connected}) {
    return credentialAuthority.discover({
      installationAuthority,
      credentialId: connected.credentialId,
      scopes: connected.grantedScopes,
      setupPurpose: "update",
      connected,
    });
  }

  return Object.freeze({
    config,
    oauthBoundary,

    async callbackReturn({workspaceId, installGeneration}) {
      return setup.callbackReturn({workspaceId, installGeneration});
    },

    async inspect({installationAuthority, connectedOnly = false}) {
      const current = await lifecycle.loadCurrent({
        installationAuthority,
        provider: PROVIDER,
      });
      if (current?.status === "reauthorization_required") {
        return Object.freeze({state: "reauthorization_required"});
      }
      const connected = await accountAuthority.load({
        workspaceId: installationAuthority.workspaceId,
        installGeneration: installationAuthority.installGeneration,
        provider: PROVIDER,
      });
      if (connected) {
        if (!hasSetupScopes(connected.grantedScopes)) {
          return Object.freeze({state: "reauthorization_required"});
        }
        const configuration = await spend.load({
          workspaceId: installationAuthority.workspaceId,
          installGeneration: installationAuthority.installGeneration,
        });
        if (!configuration) throw new Error("KLAVIYO_SPEND_CONFIGURATION_REQUIRED");
        if (connectedOnly && (current?.status !== "connected" ||
            current.connectionId !== connected.connectionId ||
            configuration.connectionId !== connected.connectionId ||
            configuration.connectionVersion !== current.version ||
            configuration.credentialId !== connected.credentialId ||
            connected.accounts.length !== 1 || configuration.account.id !== connected.accounts[0].id)) {
          throw new Error("KLAVIYO_SPEND_CONNECTION_CHANGED");
        }
        return Object.freeze({
          state: "connected",
          connection: connected,
          spend: configuration,
        });
      }

      // A spend check must never resume setup, discover accounts or renew tokens.
      if (connectedOnly) return Object.freeze({state: "disconnected"});
      if (current?.status === "connected") {
        throw new Error("KLAVIYO_CONNECTED_AUTHORITY_INCONSISTENT");
      }

      const pending = await setup.loadPending({
        workspaceId: installationAuthority.workspaceId,
        installGeneration: installationAuthority.installGeneration,
      });
      if (!pending) return Object.freeze({state: "disconnected"});
      if (!hasSetupScopes(pending.scopes)) return Object.freeze({state: "reauthorization_required"});
      const evidence = await discoverWithCredential({
        setupPurpose: "display",
        installationAuthority,
        credentialId: pending.credentialId,
        connectionId: pending.connectionId,
        scopes: pending.scopes,
      });
      return Object.freeze({
        state: "pending_account_selection",
        pending: evidence.pending ?? pending,
        accounts: evidence.accounts,
      });
    },

    async completeCallback({claimed}) {
      const owner = authority(claimed);
      if (claimed.status === "denied") {
        return Object.freeze({
          outcome: "denied",
          owner,
          callbackReturn: await setup.callbackReturn(owner),
        });
      }

      try {
        const exchanged = await exchangeKlaviyoAuthorizationCode({
          config,
          authorizationCode: claimed.authorizationCode,
          pkceVerifier: claimed.pkceVerifier,
          fetchFn,
          now,
        });
        requireSetupScopes(exchanged.scopes);
        await paceSetupDiscovery(owner, null, now);
        const evidence = await discoverKlaviyoAccount({
          accessToken: exchanged.tokenSet.access_token,
          scopes: exchanged.scopes,
          fetchFn,
          now,
        });
        const callbackReturn = await setup.callbackReturn(owner);
        const pending = await database.withTransaction(async () => {
          const credential = await tokenVault.storeProviderTokenSet({
            installationAuthority: owner,
            provider: PROVIDER,
            tokenSet: {...exchanged.tokenSet, klaviyo_setup: {
              verifiedAt: evidence.verifiedAt, expiresAt: evidence.expiresAt,
              accounts: evidence.accounts,
            }},
            expiresAt: exchanged.expiresAt,
          });
          const staged = await setup.stage({
            connectionId: randomUUIDFn(),
            workspaceId: owner.workspaceId,
            installGeneration: owner.installGeneration,
            credentialId: credential.credentialId,
            scopes: evidence.scopes,
            verifiedAt: evidence.verifiedAt,
          });
          if (staged.status !== "pending_account_selection" || !staged.connectionId) {
            throw new Error("KLAVIYO_ACCOUNT_SELECTION_UNCONFIRMED");
          }
          const completed = await oauthBoundary.finalizeExchange({
            transactionId: claimed.transactionId,
            success: true,
          });
          if (completed.status !== "exchanged" || completed.transactionId !== claimed.transactionId) {
            throw new Error("KLAVIYO_OAUTH_FINALIZATION_UNCONFIRMED");
          }
          return staged;
        });
        return Object.freeze({
          outcome: "pending_account_selection",
          owner,
          pending,
          accounts: evidence.accounts,
          callbackReturn,
        });
      } catch (error) {
        await oauthBoundary.finalizeExchange({
          transactionId: claimed.transactionId,
          success: false,
        }).catch(() => undefined);
        throw error;
      }
    },

    async complete({installationAuthority, accountId, estimatedSpend, billingCurrency = "USD"}) {
      const invoiceCurrency = verifiedBillingCurrency(billingCurrency);
      const pending = await setup.loadPending({
        workspaceId: installationAuthority.workspaceId,
        installGeneration: installationAuthority.installGeneration,
      });
      if (!pending) throw new Error("PENDING_KLAVIYO_SETUP_REQUIRED");
      const evidence = await discoverWithCredential({
        setupPurpose: "complete",
        installationAuthority,
        credentialId: pending.credentialId,
        connectionId: pending.connectionId,
        scopes: pending.scopes,
      });
      const current = evidence.pending ?? pending;
      const selected = selectKlaviyoAccount(evidence.accounts, accountId);
      return spend.complete({
        connectionId: current.connectionId,
        workspaceId: installationAuthority.workspaceId,
        installGeneration: installationAuthority.installGeneration,
        expectedVersion: current.version,
        account: accountForPersistence(selected),
        billingCurrency: invoiceCurrency,
        amount: normalizeKlaviyoEstimatedSpend(estimatedSpend),
        verifiedAt: evidence.verifiedAt,
      });
    },

    async updateSpend({installationAuthority, estimatedSpend, billingCurrency, requestId, expected}) {
      if (typeof requestId !== "string" ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) {
        throw new Error("INVALID_KLAVIYO_SPEND_REQUEST_ID");
      }
      const connected = await accountAuthority.load({
        workspaceId: installationAuthority.workspaceId,
        installGeneration: installationAuthority.installGeneration,
        provider: PROVIDER,
      });
      if (!connected) throw new Error("CONNECTED_KLAVIYO_CONNECTION_REQUIRED");
      const matchesScreen = (value) => Boolean(expected?.connectedAt &&
        value?.connectedAt === expected.connectedAt &&
        value.connectionId === expected.connectionId &&
        value.accounts.length === 1 && value.accounts[0].id === expected.accountId);
      if (!matchesScreen(connected) || !Number.isSafeInteger(expected.version) || expected.version < 1) {
        throw new Error("KLAVIYO_SPEND_CONNECTION_CHANGED");
      }
      const before = await lifecycle.load({
        installationAuthority, connectionId: connected.connectionId, provider: PROVIDER,
      });
      if (before?.status !== "connected" || expected.version > before.version) {
        throw new Error("KLAVIYO_SPEND_CONNECTION_CHANGED");
      }
      const evidence = await discoverConnectedCredential({
        installationAuthority,
        connected,
      });
      const current = await lifecycle.load({
        installationAuthority,
        connectionId: connected.connectionId,
        provider: PROVIDER,
      });
      if (!current || current.status !== "connected") {
        throw new Error("CONNECTED_KLAVIYO_CONNECTION_REQUIRED");
      }
      const configuration = await spend.load({
        workspaceId: installationAuthority.workspaceId,
        installGeneration: installationAuthority.installGeneration,
      });
      if (!configuration || configuration.connectionId !== connected.connectionId ||
          configuration.connectionVersion !== current.version || configuration.account.id !== connected.accounts[0].id) {
        throw new Error("KLAVIYO_SPEND_CONFIGURATION_REQUIRED");
      }
      const verified = await accountAuthority.load({
        workspaceId: installationAuthority.workspaceId,
        installGeneration: installationAuthority.installGeneration,
        provider: PROVIDER,
      });
      if (!matchesScreen(verified) || verified.credentialId !== configuration.credentialId ||
          evidence.accounts[0]?.id !== expected.accountId) {
        throw new Error("KLAVIYO_SPEND_CONNECTION_CHANGED");
      }
      // Only a token rotation during this verification may advance the form's version.
      // Keep stale versions for SQL to recognize an exact retry before rejecting new writes.
      const renewed = expected.version === before.version && current.version === before.version + 1 &&
        connected.credentialId !== verified.credentialId;
      const period = configuration.current;
      return spend.append({
        requestId,
        billingCurrency: verifiedBillingCurrency(period.billingConfirmed ? period.currency : billingCurrency),
        connectionId: connected.connectionId,
        workspaceId: installationAuthority.workspaceId,
        installGeneration: installationAuthority.installGeneration,
        expectedVersion: renewed ? current.version : expected.version,
        account: accountForPersistence(evidence.accounts[0]),
        amount: normalizeKlaviyoEstimatedSpend(estimatedSpend),
        verifiedAt: evidence.verifiedAt,
      }).catch((error) => {
        if (error?.message === "PROVIDER_CONNECTION_VERSION_CONFLICT") {
          throw new Error("KLAVIYO_SPEND_CONNECTION_CHANGED");
        }
        // Only a dispatched append can have a lost acknowledgement. A server
        // rejection has a definite outcome, unlike a connection exception.
        if (error?.severity === "ERROR" && /^[A-Z0-9]{5}$/.test(error.code) &&
            !error.code.startsWith("08") && error.code !== "40003") throw error;
        throw new Error("KLAVIYO_SPEND_UPDATE_UNCONFIRMED", {cause: error});
      });
    },

    async changeValue({
      installationAuthority,
      periodId,
      expectedCorrectionVersion,
      estimatedSpend,
    }) {
      const configuration = await spend.load({
        workspaceId: installationAuthority.workspaceId,
        installGeneration: installationAuthority.installGeneration,
      });
      if (!configuration) throw new Error("CONNECTED_KLAVIYO_CONNECTION_REQUIRED");
      const selected = configuration.periods.find(
        (period) => period.id === periodId,
      );
      if (!selected || selected.correctionVersion !== expectedCorrectionVersion) {
        throw new Error("KLAVIYO_SPEND_PERIOD_SELECTION_INVALID");
      }
      return spend.correct({
        connectionId: configuration.connectionId,
        workspaceId: installationAuthority.workspaceId,
        installGeneration: installationAuthority.installGeneration,
        periodId: selected.id,
        billingCurrency: selected.currency,
        billingConfirmed: selected.billingConfirmed,
        expectedCorrectionVersion: selected.correctionVersion,
        amount: normalizeKlaviyoEstimatedSpend(estimatedSpend),
      });
    },

    async disconnect({installationAuthority}) {
      const connected = await accountAuthority.load({
        workspaceId: installationAuthority.workspaceId,
        installGeneration: installationAuthority.installGeneration,
        provider: PROVIDER,
      });
      if (!connected) return Object.freeze({status: "disconnected"});
      const current = await lifecycle.load({
        installationAuthority,
        connectionId: connected.connectionId,
        provider: PROVIDER,
      });
      if (!current || current.status !== "connected") {
        throw new Error("CONNECTED_KLAVIYO_CONNECTION_REQUIRED");
      }
      const stored = await tokenVault.loadProviderTokenSet({
        credentialId: connected.credentialId,
        installationAuthority,
        provider: PROVIDER,
      });
      if (!stored?.refresh_token) throw new Error("KLAVIYO_REVOCATION_TOKEN_UNAVAILABLE");
      const revoked = await revokeKlaviyoAuthorization({
        config,
        refreshToken: stored.refresh_token,
        fetchFn,
      });
      const requested = await lifecycle.requestDisconnect({
        installationAuthority,
        provider: PROVIDER,
        connectionId: connected.connectionId,
        expectedVersion: current.version,
        reason: "merchant_requested_klaviyo_disconnect",
      });
      const verifiedAt = now().toISOString();
      return lifecycle.finalizeDisconnect({
        installationAuthority,
        provider: PROVIDER,
        connectionId: connected.connectionId,
        expectedVersion: requested.version,
        reason: "merchant_requested_klaviyo_disconnect",
        providerEvidence: {
          authority: "provider_disconnect_verified",
          provider: PROVIDER,
          outcome: revoked.outcome,
          verifiedAt,
          expiresAt: new Date(new Date(verifiedAt).valueOf() + 60_000).toISOString(),
        },
      });
    },
  });
}
