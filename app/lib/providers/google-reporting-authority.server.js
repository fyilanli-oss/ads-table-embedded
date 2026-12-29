import {createProviderConnectionLifecycle} from "../oauth/provider-connection-lifecycle.server.js";
import {oauthInstallationAuthority} from "../oauth/oauth-transaction.server.js";
import {
  createProviderAccountAuthorityRepository, saveGoogleReportingAccess, resumeReportingAccess,
} from "../database/provider-account-authority-repository.server.js";
import {
  createGoogleAdsRestClient,
  GoogleAdsRestError,
  readGoogleAdsOAuthConfig,
  refreshGoogleAdsAccessToken, isGoogleRefreshGrantRejected, isGoogleReportingAccessDenied,
} from "./google-ads-rest.server.js";
import {buildGoogleReportingQueries, fetchGoogleReportingPage, GOOGLE_REPORTING_QUERY_FAMILIES, GoogleReportingError} from "./google-reporting.server.js";
import {buildGoogleSearchSourceLinks, buildGoogleShoppingSourceLinks} from "./google-source-links.server.js";
import {GOOGLE_PD_FLOW_FAMILIES} from "./google-pd-orchestration.server.js";
import {readGooglePdNativeMetadata} from "./google-pd-native-metadata.server.js";
import {buildGooglePmaxSourceLinks} from "./google-pmax-source-links.server.js";
import {runIdentityReadDeadline} from "./identity-read-deadline.server.js";

const PROVIDER = "google_ads";
// Metadata clients have no report family and cannot confirm reporting access.
const DAILY_REPORTS = new Set(GOOGLE_REPORTING_QUERY_FAMILIES.filter(name => name.endsWith("_daily")));
const CUSTOMER_ID_PATTERN = /^[0-9]+$/;

function owner(value) {
  return oauthInstallationAuthority({
    workspaceId: value?.workspaceId,
    installGeneration: value?.installGeneration,
    status: value?.status,
  });
}

function connectedReportingAccount(connection) {
  if (!connection) throw new Error("CONNECTED_GOOGLE_CONNECTION_REQUIRED");
  if (
    typeof connection.reportingAccountId !== "string"
    || !CUSTOMER_ID_PATTERN.test(connection.reportingAccountId)
  ) throw new Error("GOOGLE_REPORTING_ACCOUNT_REQUIRED");
  const selected = connection.accounts.find(
    (account) => account.id === connection.reportingAccountId,
  );
  if (
    !selected
    || selected.kind !== "advertiser"
    || selected.reporting_eligible !== true
  ) throw new Error("GOOGLE_REPORTING_ACCOUNT_AUTHORITY_INVALID");
  const loginAccountId = selected.login_account_id ?? null;
  if (loginAccountId !== null && !CUSTOMER_ID_PATTERN.test(loginAccountId)) {
    throw new Error("GOOGLE_LOGIN_ACCOUNT_AUTHORITY_INVALID");
  }
  if (typeof selected.timezone !== "string" || selected.timezone.length < 1) {
    throw new Error("GOOGLE_REPORTING_ACCOUNT_TIMEZONE_REQUIRED");
  }
  if (typeof selected.currency !== "string" || !/^[A-Z]{3}$/.test(selected.currency)) {
    throw new Error("GOOGLE_REPORTING_ACCOUNT_CURRENCY_REQUIRED");
  }
  return Object.freeze({
    id: selected.id,
    loginAccountId,
    currency: selected.currency,
    timezone: selected.timezone,
  });
}

export function createGoogleReportingAuthorityRuntime({
  database,
  readOnlyAuthority = false,
  tokenVault,
  environment = process.env,
  fetchFn = fetch,
} = {}) {
  if (!tokenVault || typeof tokenVault.loadProviderTokenSet !== "function") {
    throw new TypeError("tokenVault.loadProviderTokenSet is required");
  }
  if (typeof fetchFn !== "function") throw new TypeError("fetchFn is required");
  const config = readGoogleAdsOAuthConfig(environment);
  const accountAuthority = createProviderAccountAuthorityRepository(database);
  let accessOwner, accessDenied, recovery;
  let preparedAuthorityPromise = null;
  let preparedInstallationKey = null;

  async function prepareEvidenceExecution({installationAuthority}) {
    const installation = owner(installationAuthority);
    const installationKey = JSON.stringify([installation.workspaceId, installation.installGeneration]);
    if (preparedInstallationKey !== null && preparedInstallationKey !== installationKey) {
      throw new GoogleReportingError("GOOGLE_REPORTING_EXECUTION_SCOPE_MISMATCH", "Google execution belongs to another installation");
    }
    if (preparedAuthorityPromise) return preparedAuthorityPromise;
    preparedInstallationKey = installationKey;
    preparedAuthorityPromise = (async () => {
      const connection = await accountAuthority.load({
        googleAccess: !readOnlyAuthority,
        workspaceId: installation.workspaceId,
        installGeneration: installation.installGeneration,
        provider: PROVIDER,
      });
      const reportingAccount = connectedReportingAccount(connection);
      accessOwner = installation;
      accessDenied = connection.googleAccessDenied === true;
      const stored = await tokenVault.loadProviderTokenSet({
        credentialId: connection.credentialId,
        installationAuthority: installation,
        provider: PROVIDER,
      });
      if (
        typeof stored?.refresh_token !== "string"
        || stored.refresh_token.length < 1
        || stored.refresh_token !== stored.refresh_token.trim()
      ) {
        throw new GoogleAdsRestError(
          "GOOGLE_ADS_REFRESH_TOKEN_UNAVAILABLE",
          "Google Ads refresh token is unavailable",
        );
      }

      const refreshed = await refreshGoogleAdsAccessToken({
        config,
        refreshToken: stored.refresh_token,
        fetchFn,
      }).catch(async error => {
        if (!readOnlyAuthority && isGoogleRefreshGrantRejected(error)) {
          const lifecycle = createProviderConnectionLifecycle({database});
          const target = {installationAuthority: installation, provider: PROVIDER, connectionId: connection.connectionId};
          const current = await lifecycle.load(target);
          if (current?.status === "connected" && current.credentialId === connection.credentialId) {
            await lifecycle.markReauthorizationRequired({...target, expectedVersion: current.version,
              reason: "google_refresh_grant_rejected"});
          }
        }
        throw error;
      });
      return Object.freeze({
        connection,
        reportingAccount,
        accessToken: refreshed.access_token,
      });
    })();
    return preparedAuthorityPromise;
  }

  function clientFor(context, queryFamily) {
    const client = createGoogleAdsRestClient({accessToken: context.accessToken, developerToken: config.developerToken,
      loginCustomerId: context.reportingAccount.loginAccountId, fetchFn});
    async function record(denied) {
      if (readOnlyAuthority) return;
      if (!denied && context.connection.reportingPause && !recovery) {
        // Multiple report clients share the same pre-request authority snapshot.
        recovery = resumeReportingAccess(database, accessOwner, PROVIDER, context.connection)
          .then(() => { accessDenied = false; });
      }
      if (recovery) await recovery;
      if (accessDenied === denied || !context.connection.googleBindingId) return;
      if (await saveGoogleReportingAccess(database, accessOwner, context.connection, denied)) accessDenied = denied;
    }
    return Object.freeze({...client, async search(input) {
      let page;
      try {
        page = await client.search(input);
      } catch (error) {
        if (input.customerId === context.reportingAccount.id && isGoogleReportingAccessDenied(error)) await record(true);
        throw error;
      }
      if (input.customerId === context.reportingAccount.id &&
          DAILY_REPORTS.has(queryFamily)) await record(false);
      return page;
    }});
  }

  async function collect(context, queryFamily, dateWindow, bounds = null, nativeMetadata = false, check = () => {}) {
    const client = clientFor(context, queryFamily);
    const rows = [];
    const pdMetricRows = [];
    const requestIds = [];
    const seen = new Set();
    let cursor = null;
    let first = null;
    let bytes = 0;
    const spans = [];
    for (let pageNumber = 0; pageNumber < (bounds?.maxPages ?? 20); pageNumber++) {
      check();
      const page = await fetchGoogleReportingPage({client, customerId: context.reportingAccount.id,
        queryFamily, dateWindow, pageToken: cursor, nativeMetadata});
      check();
      if (!first) first = page;
      const offset = rows.length;
      if (bounds) {
        bytes += Buffer.byteLength(JSON.stringify(page), "utf8");
        if (bytes > bounds.maxBytes || offset + page.rows.length > bounds.maxRows) {
          throw new GoogleReportingError("GOOGLE_PD_READ_BOUND_EXCEEDED", "Google PD read bound exceeded");
        }
        spans.push(Object.freeze({page_index: pageNumber, row_start: offset, row_count: page.rows.length,
          provider_request_id: page.provider_request_id, query_fingerprint: page.evidence.query_fingerprint}));
      }
      pdMetricRows.push(...(page.pd_metric_rows ?? []).map(row => Object.freeze({
        ...row, source_row_index: row.source_row_index + offset,
      })));
      rows.push(...page.rows);
      if (page.provider_request_id) requestIds.push(page.provider_request_id);
      if (rows.length > 20_000) throw new GoogleReportingError("GOOGLE_REPORTING_ROW_LIMIT_EXCEEDED", "Google row limit exceeded");
      if (page.next_cursor === null) return Object.freeze({...first, rows: Object.freeze(rows),
        ...(first.pd_metric_rows ? {pd_metric_rows: Object.freeze(pdMetricRows)} : {}), next_cursor: null,
        observation_state: rows.length ? "present" : "not_observed_in_this_execution",
        evidence: Object.freeze({...first.evidence, page_count: pageNumber + 1,
          provider_request_ids: Object.freeze(requestIds), ...(bounds ? {page_spans: Object.freeze(spans)} : {})})});
      if (typeof page.next_cursor !== "string" || page.next_cursor.length < 1 || page.next_cursor.length > 4096) {
        throw new GoogleReportingError("GOOGLE_REPORTING_CURSOR_INVALID", "Google cursor is invalid");
      }
      if (seen.has(page.next_cursor)) throw new GoogleReportingError("GOOGLE_REPORTING_CURSOR_LOOP", "Google cursor loop detected");
      seen.add(page.next_cursor);
      cursor = page.next_cursor;
    }
    throw new GoogleReportingError("GOOGLE_REPORTING_PAGE_LIMIT_EXCEEDED", "Google page limit exceeded");
  }

  return Object.freeze({
    prepareEvidenceExecution,
    async readPmaxSourceEvidenceSnapshot({installationAuthority, dateWindow, limits, listingEvidence = null,
      signal, maxElapsedMs = 120000, ...extra}) {
      if (Object.keys(extra).length || !limits || !["maxPages", "maxRows", "maxBytes"].every(k => Number.isSafeInteger(limits[k]) && limits[k] > 0)
        || limits.maxPages > 20 || limits.maxRows > 20_000 || dateWindow?.start !== dateWindow?.end) {
        throw new GoogleReportingError("GOOGLE_PMAX_SOURCE_INPUT_INVALID", "Invalid PMax read bounds");
      }
      const installation = owner(installationAuthority), dates = Object.freeze({...dateWindow}), bounds = Object.freeze({...limits});
      const membership = listingEvidence === null ? null : structuredClone(listingEvidence);
      buildGoogleReportingQueries({dateWindow: dates});
      if (membership && Buffer.byteLength(JSON.stringify(membership), "utf8") > bounds.maxBytes)
        throw new GoogleReportingError("GOOGLE_PMAX_SOURCE_BOUND_EXCEEDED", "Membership evidence bound exceeded");
      return runIdentityReadDeadline({signal, timeoutMs: maxElapsedMs, run: async attemptSignal => {
        const check = () => {if (attemptSignal.aborted) throw new GoogleReportingError("GOOGLE_PMAX_SOURCE_ABORTED", "PMax source read stopped");};
        check();
        const context = await prepareEvidenceExecution({installationAuthority: installation});
        check();
        const results = {}; let rows = 0, bytes = 0;
        for (const family of ["pmax_asset_group_channel_daily", "pmax_product_daily", "pmax_cart_data_product_sales_daily", "pmax_listing_tree_current"]) {
          const page = await collect(context, family, dates, {...bounds, maxRows: bounds.maxRows - rows,
            maxBytes: bounds.maxBytes - bytes}, false, check);
          rows += page.rows.length; results[family] = page;
          bytes = Buffer.byteLength(JSON.stringify(results), "utf8");
          if (bytes > bounds.maxBytes) throw new GoogleReportingError("GOOGLE_PMAX_SOURCE_BOUND_EXCEEDED", "PMax source bound exceeded");
        }
        const sourceLinks = buildGooglePmaxSourceLinks({scope: {workspace_id: installation.workspaceId,
          install_generation: installation.installGeneration, connection_id: context.connection.connectionId,
          reporting_account_id: context.reportingAccount.id}, dateWindow: dates, timezone: context.reportingAccount.timezone,
        pdRows: results.pmax_asset_group_channel_daily.rows, productRows: results.pmax_product_daily.rows,
        saleRows: results.pmax_cart_data_product_sales_daily.rows, listingEvidence: membership});
        const snapshot = {provider: PROVIDER, authority: {connection_id: context.connection.connectionId,
          reporting_account_id: context.reportingAccount.id, reporting_account_currency: context.reportingAccount.currency,
          reporting_account_timezone: context.reportingAccount.timezone}, date_window: dates, results, source_links: sourceLinks,
        current_listing_tree_is_historical_evidence: false, publishable: false, persistable: false};
        if (Buffer.byteLength(JSON.stringify(snapshot), "utf8") > bounds.maxBytes)
          throw new GoogleReportingError("GOOGLE_PMAX_SOURCE_BOUND_EXCEEDED", "PMax result bound exceeded");
        check();
        return Object.freeze(snapshot);
      }});
    },
    async readPdEvidenceSnapshot({installationAuthority, dateWindow, flow, limits, nativeMetadata = false}) {
      const pair = Object.hasOwn(GOOGLE_PD_FLOW_FAMILIES, flow ?? "") ? GOOGLE_PD_FLOW_FAMILIES[flow] : null;
      if (typeof nativeMetadata !== "boolean" || !pair || dateWindow?.start !== dateWindow?.end || !limits
        || !["maxPages", "maxRows", "maxBytes"].every(k => Number.isSafeInteger(limits[k]) && limits[k] > 0)
        || limits.maxPages > 20 || limits.maxRows > 20_000) {
        throw new GoogleReportingError("GOOGLE_PD_READ_INPUT_INVALID", "Google PD read input is invalid");
      }
      const dates = Object.freeze({...dateWindow}), bounds = Object.freeze({...limits});
      buildGoogleReportingQueries({dateWindow: dates});
      const context = await prepareEvidenceExecution({installationAuthority});
      const nativeInput = {client: clientFor(context), accountId: context.reportingAccount.id, currency: context.reportingAccount.currency,
        timezone: context.reportingAccount.timezone, limits: bounds};
      const before = nativeMetadata ? await readGooglePdNativeMetadata(nativeInput) : null;
      const sourceBounds = nativeMetadata ? {...bounds, maxRows: bounds.maxRows - before.observed_rows,
        maxBytes: bounds.maxBytes - before.observed_response_bytes} : bounds;
      if (sourceBounds.maxRows < 0 || sourceBounds.maxBytes <= 0) throw new GoogleReportingError("GOOGLE_PD_READ_BOUND_EXCEEDED", "Google PD read bound exceeded");
      const performance = await collect(context, pair[0], dates, sourceBounds, nativeMetadata);
      const remaining = {...sourceBounds, maxRows: sourceBounds.maxRows - performance.rows.length,
        maxBytes: sourceBounds.maxBytes - Buffer.byteLength(JSON.stringify(performance), "utf8")};
      if (remaining.maxBytes <= 0) throw new GoogleReportingError("GOOGLE_PD_READ_BOUND_EXCEEDED", "Google PD read bound exceeded");
      const conversions = await collect(context, pair[1], dates, remaining);
      const afterBounds = {...remaining, maxRows: remaining.maxRows - conversions.rows.length,
        maxBytes: remaining.maxBytes - Buffer.byteLength(JSON.stringify(conversions), "utf8")};
      if (nativeMetadata && (afterBounds.maxRows < 1 || afterBounds.maxBytes <= 0)) throw new GoogleReportingError("GOOGLE_PD_READ_BOUND_EXCEEDED", "Google PD read bound exceeded");
      const after = nativeMetadata ? await readGooglePdNativeMetadata({...nativeInput, limits: afterBounds}) : null;
      if (performance.rows.length + conversions.rows.length > bounds.maxRows
        || Buffer.byteLength(JSON.stringify([performance, conversions]), "utf8") > bounds.maxBytes) {
        throw new GoogleReportingError("GOOGLE_PD_READ_BOUND_EXCEEDED", "Google PD read bound exceeded");
      }
      const result = {provider: PROVIDER, flow, date_window: dates, authority: Object.freeze({
        connection_id: context.connection.connectionId, reporting_account_id: context.reportingAccount.id,
        reporting_account_currency: context.reportingAccount.currency, reporting_account_timezone: context.reportingAccount.timezone,
      }), results: Object.freeze({performance, conversions}), ...(nativeMetadata ? {native_metadata: {before, after}} : {}), publishable: false};
      if (nativeMetadata && ([before, after].reduce((n, m) => n + m.account.rows.length + m.actions.rows.length, performance.rows.length + conversions.rows.length) > bounds.maxRows
        || Buffer.byteLength(JSON.stringify(result), "utf8") > bounds.maxBytes)) throw new GoogleReportingError("GOOGLE_PD_READ_BOUND_EXCEEDED", "Google PD read bound exceeded");
      return Object.freeze(result);
    },
    async readSearchSourceEvidenceSnapshot({installationAuthority, dateWindow, limits = null, signal, maxElapsedMs = 120000}) {
      // Existing caller owner/account overrides remain ignored.
      if (limits !== null && (!limits
        || !["maxPages", "maxRows", "maxBytes"].every(k => Number.isSafeInteger(limits[k]) && limits[k] > 0)
        || limits.maxPages > 20 || limits.maxRows > 20_000 || dateWindow?.start !== dateWindow?.end))
        throw new GoogleReportingError("GOOGLE_SEARCH_SOURCE_INPUT_INVALID", "Invalid Search read bounds");
      const bounds = limits === null ? null : Object.freeze({...limits});
      dateWindow = Object.freeze({...dateWindow});
      return runIdentityReadDeadline({signal, timeoutMs: maxElapsedMs, run: async attemptSignal => {
        const check = () => {if (attemptSignal.aborted) throw new GoogleReportingError("GOOGLE_SEARCH_SOURCE_ABORTED", "Search source read stopped");};
        check();
        const installation = owner(installationAuthority);
        buildGoogleReportingQueries({dateWindow});
        const context = await prepareEvidenceExecution({installationAuthority});
        check();
        const results = {}; let rows = 0, bytes = 0;
        for (const family of ["search_ad_channel_daily", "search_cart_data_product_sales_daily"]) {
          results[family] = await collect(context, family, dateWindow, bounds ? {...bounds,
            maxRows: bounds.maxRows - rows, maxBytes: bounds.maxBytes - bytes} : null, false, check);
          rows += results[family].rows.length; bytes = Buffer.byteLength(JSON.stringify(results), "utf8");
          if (bounds && bytes > bounds.maxBytes) throw new GoogleReportingError("GOOGLE_SEARCH_SOURCE_BOUND_EXCEEDED", "Search result bound exceeded");
        }
        const sourceLinks = buildGoogleSearchSourceLinks({scope: {
          workspace_id: installation.workspaceId, install_generation: installation.installGeneration,
          connection_id: context.connection.connectionId, reporting_account_id: context.reportingAccount.id,
        }, dateWindow, pdRows: results.search_ad_channel_daily.rows,
        saleRows: results.search_cart_data_product_sales_daily.rows});
        const snapshot = {provider: PROVIDER, date_window: dateWindow, authority: Object.freeze({
          connection_id: context.connection.connectionId, reporting_account_id: context.reportingAccount.id,
          reporting_account_currency: context.reportingAccount.currency, reporting_account_timezone: context.reportingAccount.timezone,
        }), results: Object.freeze(results), source_links: sourceLinks, publishable: false};
        if (bounds && Buffer.byteLength(JSON.stringify(snapshot), "utf8") > bounds.maxBytes)
          throw new GoogleReportingError("GOOGLE_SEARCH_SOURCE_BOUND_EXCEEDED", "Search result bound exceeded");
        check();
        return Object.freeze(snapshot);
      }});
    },
    async readShoppingSourceEvidenceSnapshot({installationAuthority, dateWindow, limits = null, signal, maxElapsedMs = 120000}) {
      // Legacy caller owner/account fields remain ignored; authority comes only
      // from the verified installation and server repository, never overrides.
      if (limits !== null && (!limits
        || !["maxPages", "maxRows", "maxBytes"].every(k => Number.isSafeInteger(limits[k]) && limits[k] > 0)
        || limits.maxPages > 20 || limits.maxRows > 20_000 || dateWindow?.start !== dateWindow?.end))
        throw new GoogleReportingError("GOOGLE_SHOPPING_SOURCE_INPUT_INVALID", "Invalid Shopping read bounds");
      const bounds = limits === null ? null : Object.freeze({...limits});
      dateWindow = Object.freeze({...dateWindow});
      return runIdentityReadDeadline({signal, timeoutMs: maxElapsedMs, run: async attemptSignal => {
        const check = () => {if (attemptSignal.aborted) throw new GoogleReportingError("GOOGLE_SHOPPING_SOURCE_ABORTED", "Shopping source read stopped");};
        check();
        const installation = owner(installationAuthority);
        buildGoogleReportingQueries({dateWindow});
        const context = await prepareEvidenceExecution({installationAuthority});
        check();
        const results = {}; let rows = 0, bytes = 0;
        // The scoped cart report replaces, never adds to, the general cart report here.
        for (const family of ["ad_group_channel_daily", "shopping_product_daily", "shopping_cart_data_product_sales_daily"]) {
          results[family] = await collect(context, family, dateWindow, bounds ? {...bounds,
            maxRows: bounds.maxRows - rows, maxBytes: bounds.maxBytes - bytes} : null, false, check);
          rows += results[family].rows.length; bytes = Buffer.byteLength(JSON.stringify(results), "utf8");
          if (bounds && bytes > bounds.maxBytes) throw new GoogleReportingError("GOOGLE_SHOPPING_SOURCE_BOUND_EXCEEDED", "Shopping result bound exceeded");
        }
        const sourceLinks = buildGoogleShoppingSourceLinks({scope: {
          workspace_id: installation.workspaceId, install_generation: installation.installGeneration,
          connection_id: context.connection.connectionId, reporting_account_id: context.reportingAccount.id,
        }, dateWindow, pdRows: results.ad_group_channel_daily.rows,
        productRows: results.shopping_product_daily.rows, saleRows: results.shopping_cart_data_product_sales_daily.rows});
        const snapshot = {provider: PROVIDER, date_window: dateWindow, authority: Object.freeze({
          connection_id: context.connection.connectionId, reporting_account_id: context.reportingAccount.id,
          reporting_account_currency: context.reportingAccount.currency, reporting_account_timezone: context.reportingAccount.timezone,
        }), results: Object.freeze(results), source_links: sourceLinks, publishable: false};
        if (bounds && Buffer.byteLength(JSON.stringify(snapshot), "utf8") > bounds.maxBytes)
          throw new GoogleReportingError("GOOGLE_SHOPPING_SOURCE_BOUND_EXCEEDED", "Shopping result bound exceeded");
        check();
        return Object.freeze(snapshot);
      }});
    },
    async readEvidencePage({
      installationAuthority,
      queryFamily,
      dateWindow,
      pageToken = null,
    }) {
      const context = await prepareEvidenceExecution({installationAuthority});
      const {connection, reportingAccount} = context;
      const client = clientFor(context, queryFamily);
      const page = await fetchGoogleReportingPage({
        client,
        customerId: reportingAccount.id,
        queryFamily,
        dateWindow,
        pageToken,
      });

      return Object.freeze({
        provider: PROVIDER,
        authority: Object.freeze({
          connection_id: connection.connectionId,
          reporting_account_id: reportingAccount.id,
          reporting_account_currency: reportingAccount.currency,
          reporting_account_timezone: reportingAccount.timezone,
        }),
        page,
      });
    },
  });
}
