import assert from "node:assert/strict";
import test from "node:test";

import {
  createGoogleReportingAuthorityRuntime,
} from "../app/lib/providers/google-reporting-authority.server.js";

const installationAuthority = Object.freeze({
  authority: "shopify_installation_verified",
  workspaceId: "11111111-1111-4111-8111-111111111111",
  installGeneration: 2,
  status: "active",
});

const environment = Object.freeze({
  GOOGLE_ADS_OAUTH_CLIENT_ID: "client.apps.googleusercontent.com",
  GOOGLE_ADS_OAUTH_CLIENT_SECRET: "client-secret",
  GOOGLE_ADS_OAUTH_REDIRECT_URI: "https://embedded.adstable.app/auth/google-ads/callback",
  GOOGLE_ADS_DEVELOPER_TOKEN: "developer-token",
});

function databaseRow(overrides = {}) {
  return {
    connection_id: "22222222-2222-4222-8222-222222222222",
    credential_id: "33333333-3333-4333-8333-333333333333",
    granted_scopes: ["https://www.googleapis.com/auth/adwords"],
    connected_at: "2026-10-13T00:00:00.000Z",
    last_verified_at: "2026-10-13T00:00:00.000Z",
    accounts: [{
      id: "200",
      name: "Advertiser",
      kind: "advertiser",
      reporting_eligible: true,
      currency: "ISK",
      timezone: "Atlantic/Reykjavik",
      login_account_id: "100",
    }],
    reporting_account_id: "200",
    ...overrides,
  };
}

function database(row = databaseRow()) {
  return {
    async query(sql, values) {
      assert.match(sql, /integrations[.]load_provider_account_authority/);
      assert.deepEqual(values, [installationAuthority.workspaceId, 2, "google_ads"]);
      return {rows: row ? [row] : []};
    },
  };
}

const json = (payload, status = 200, headers = {}) => new Response(
  JSON.stringify(payload),
  {status, headers: {"content-type": "application/json", ...headers}},
);

test("PMax product family uses the canonical authority transport without adding an Asset Group link", async () => {
  const requests = [];
  const row = {customer: {id: "200"}, campaign: {id: "201", advertisingChannelType: "PERFORMANCE_MAX"},
    segments: {date: "2026-10-01", productItemId: "native-item"}, metrics: {clicks: "0"}};
  const runtime = createGoogleReportingAuthorityRuntime({database: database(), environment,
    tokenVault: {async loadProviderTokenSet() {return {refresh_token: "synthetic-refresh"};}},
    fetchFn: async (url, options) => {
      requests.push({url: new URL(url), body: JSON.parse(new URL(url).hostname === "googleads.googleapis.com" ? options.body : "{}")});
      if (new URL(url).hostname === "oauth2.googleapis.com") return json({access_token: "synthetic-access", expires_in: 3600, token_type: "Bearer"});
      return json({results: [row]}, 200, {"request-id": "synthetic-pmax-request"});
    }});
  const result = await runtime.readEvidencePage({installationAuthority, queryFamily: "pmax_product_daily",
    dateWindow: {start: "2026-10-01", end: "2026-10-01"}});
  assert.equal(requests.length, 2);
  assert.equal(requests[1].url.pathname, "/v25/customers/200/googleAds:search");
  assert.match(requests[1].body.query, /advertising_channel_type = 'PERFORMANCE_MAX'/);
  assert.doesNotMatch(requests[1].body.query, /ad_group|asset_group/);
  assert.deepEqual(result.page.rows, [row]);
  assert.equal(result.authority.reporting_account_id, "200");
  assert.equal(result.page.provider_request_id, "synthetic-pmax-request");
  assert.equal(Object.hasOwn(result.page, "pd_metric_rows"), false);
  assert.equal(Object.hasOwn(result, "source_links"), false);
});

test("Google reporting refreshes once and reuses one token for canonical advertiser pages", async () => {
  const requests = [];
  const vaultLoads = [];
  const runtime = createGoogleReportingAuthorityRuntime({
    database: database(),
    tokenVault: {
      async loadProviderTokenSet(input) {
        vaultLoads.push(input);
        return {access_token: "vault-only-token", refresh_token: "vault-refresh-token"};
      },
    },
    environment,
    fetchFn: async (url, options) => {
      const request = {url: new URL(url), options, body: options.body};
      requests.push(request);
      if (request.url.hostname === "oauth2.googleapis.com") {
        return json({
          access_token: "fresh-access-token",
          expires_in: 3600,
          token_type: "Bearer",
          scope: "https://www.googleapis.com/auth/adwords",
        });
      }
      return json({results: [], totalResultsCount: "0"}, 200, {"request-id": "req-1"});
    },
  });

  const result = await runtime.readEvidencePage({
    installationAuthority,
    queryFamily: "cart_data_product_sales_daily",
    dateWindow: {start: "2026-10-01", end: "2026-10-01"},
  });
  await runtime.readEvidencePage({
    installationAuthority,
    queryFamily: "cart_data_product_sales_daily",
    dateWindow: {start: "2026-10-01", end: "2026-10-01"},
    pageToken: "next-page",
  });

  assert.equal(requests.length, 3);
  assert.equal(requests[0].url.pathname, "/token");
  assert.match(requests[0].body, /grant_type=refresh_token/);
  assert.match(requests[0].body, /refresh_token=vault-refresh-token/);
  assert.equal(requests[1].url.pathname, "/v25/customers/200/googleAds:search");
  assert.equal(requests[1].options.headers.authorization, "Bearer fresh-access-token");
  assert.equal(requests[1].options.headers["developer-token"], "developer-token");
  assert.equal(requests[1].options.headers["login-customer-id"], "100");
  assert.match(JSON.parse(requests[1].body).query, /FROM cart_data_sales_view/);
  assert.equal(requests[2].url.pathname, "/v25/customers/200/googleAds:search");
  assert.equal(requests[2].options.headers.authorization, "Bearer fresh-access-token");
  assert.equal(JSON.parse(requests[2].body).pageToken, "next-page");
  assert.deepEqual(vaultLoads, [{
    credentialId: "33333333-3333-4333-8333-333333333333",
    installationAuthority,
    provider: "google_ads",
  }]);
  assert.deepEqual(result.authority, {
    connection_id: "22222222-2222-4222-8222-222222222222",
    reporting_account_id: "200",
    reporting_account_currency: "ISK",
    reporting_account_timezone: "Atlantic/Reykjavik",
  });
  assert.equal(result.page.observation_state, "not_observed_in_this_execution");
  assert.doesNotMatch(JSON.stringify(result), /vault-only-token|vault-refresh-token|developer-token/);
});

test("Google v25 reporting works without the sunset developer-token header", async () => {
  const requests = [];
  const {GOOGLE_ADS_DEVELOPER_TOKEN: _retired, ...environmentWithoutDeveloperToken} = environment;
  const runtime = createGoogleReportingAuthorityRuntime({
    database: database(),
    tokenVault: {
      async loadProviderTokenSet() {
        return {access_token: "vault-only-token", refresh_token: "vault-refresh-token"};
      },
    },
    environment: environmentWithoutDeveloperToken,
    fetchFn: async (url, options) => {
      const request = {url: new URL(url), options};
      requests.push(request);
      if (request.url.hostname === "oauth2.googleapis.com") {
        return json({
          access_token: "fresh-access-token",
          expires_in: 3600,
          token_type: "Bearer",
          scope: "https://www.googleapis.com/auth/adwords",
        });
      }
      return json({results: [], totalResultsCount: "0"}, 200, {"request-id": "req-no-token"});
    },
  });

  await runtime.readEvidencePage({
    installationAuthority,
    queryFamily: "account_identity",
    dateWindow: {start: "2026-10-01", end: "2026-10-01"},
  });

  assert.equal(requests.length, 2);
  assert.equal(requests[1].url.hostname, "googleads.googleapis.com");
  assert.equal(requests[1].options.headers.authorization, "Bearer fresh-access-token");
  assert.equal(Object.hasOwn(requests[1].options.headers, "developer-token"), false);
  assert.equal(requests[1].options.headers["login-customer-id"], "100");
});

test("Google reporting fails before token or provider access without canonical authority", async () => {
  for (const [row, code] of [
    [null, "CONNECTED_GOOGLE_CONNECTION_REQUIRED"],
    [databaseRow({reporting_account_id: null}), "GOOGLE_REPORTING_ACCOUNT_REQUIRED"],
    [databaseRow({reporting_account_id: "999"}), "GOOGLE_REPORTING_ACCOUNT_AUTHORITY_INVALID"],
    [databaseRow({accounts: [{
      id: "200",
      kind: "manager",
      reporting_eligible: false,
      login_account_id: null,
    }]}), "GOOGLE_REPORTING_ACCOUNT_AUTHORITY_INVALID"],
    [databaseRow({accounts: [{
      id: "200",
      kind: "advertiser",
      reporting_eligible: true,
      currency: "ISK",
      timezone: null,
      login_account_id: "100",
    }]}), "GOOGLE_REPORTING_ACCOUNT_TIMEZONE_REQUIRED"],
  ]) {
    let vaultCalled = false;
    const runtime = createGoogleReportingAuthorityRuntime({
      database: database(row),
      tokenVault: {
        async loadProviderTokenSet() {
          vaultCalled = true;
          return {access_token: "must-not-load"};
        },
      },
      environment,
      fetchFn: async () => assert.fail("provider must not be called"),
    });
    await assert.rejects(
      runtime.readEvidencePage({
        installationAuthority,
        queryFamily: "account_identity",
        dateWindow: {start: "2026-10-01", end: "2026-10-01"},
      }),
      (error) => error.message === code,
    );
    assert.equal(vaultCalled, false);
  }
});

test("first Google provider error stops without automatic retry", async () => {
  const calls = [];
  const runtime = createGoogleReportingAuthorityRuntime({
    database: database(),
    tokenVault: {
      async loadProviderTokenSet() {
        return {access_token: "vault-only-token", refresh_token: "vault-refresh-token"};
      },
    },
    environment,
    fetchFn: async (url) => {
      calls.push(new URL(url).hostname);
      if (new URL(url).hostname === "oauth2.googleapis.com") {
        return json({
          access_token: "fresh-access-token",
          expires_in: 3600,
          token_type: "Bearer",
        });
      }
      return json({
        error: {
          status: "RESOURCE_EXHAUSTED",
          details: [{errors: [{errorCode: {quotaError: "RESOURCE_EXHAUSTED"}}]}],
        },
      }, 429, {"request-id": "req-429"});
    },
  });
  await assert.rejects(
    runtime.readEvidencePage({
      installationAuthority,
      queryFamily: "shopping_product_daily",
      dateWindow: {start: "2026-10-01", end: "2026-10-01"},
    }),
    (error) => error.code === "GOOGLE_ADS_REST_REQUEST_FAILED",
  );
  assert.deepEqual(calls, ["oauth2.googleapis.com", "googleads.googleapis.com"]);
});

test("refresh failure stops before the first Google Ads query and is not retried", async () => {
  const calls = [];
  let transitions = 0;
  const runtime = createGoogleReportingAuthorityRuntime({
    database: {async query(sql, values) {
      const row = databaseRow();
      if (sql.includes("integrations.load_provider_connection_lifecycle(")) {
        assert.deepEqual(values, [row.connection_id, installationAuthority.workspaceId, 2, "google_ads"]);
        return {rows: [{...row, lifecycle_status: "connected", connection_version: 3}]};
      }
      if (sql.includes("integrations.transition_provider_connection_lifecycle(")) {
        assert.deepEqual(values.slice(1,8), [row.connection_id, installationAuthority.workspaceId, 2,
          "google_ads", 3, "reauthorization_required", "google_refresh_grant_rejected"]);
        transitions++;
        return {rows: [{...row, lifecycle_status: "reauthorization_required", connection_version: 4}]};
      }
      return database().query(sql, values);
    }},
    tokenVault: {
      async loadProviderTokenSet() {
        return {access_token: "stale-access-token", refresh_token: "vault-refresh-token"};
      },
    },
    environment,
    fetchFn: async (url) => {
      calls.push(new URL(url).hostname);
      return json({error: "invalid_grant"}, 400);
    },
  });

  await assert.rejects(
    runtime.prepareEvidenceExecution({installationAuthority}),
    (error) => error.code === "GOOGLE_ADS_OAUTH_TOKEN_EXCHANGE_FAILED",
  );
  await assert.rejects(
    runtime.prepareEvidenceExecution({installationAuthority}),
    (error) => error.code === "GOOGLE_ADS_OAUTH_TOKEN_EXCHANGE_FAILED",
  );
  assert.equal(transitions, 1);
  assert.deepEqual(calls, ["oauth2.googleapis.com"]);
});

test("09 complete Shopping snapshot binds authenticated scope and global indexes without a second cart report", async () => {
  const common = {customer: {id: "200"}, campaign: {id: "20", advertisingChannelType: "SHOPPING"},
    adGroup: {id: "30"}, segments: {date: "2026-10-01"}};
  const second = {...common, adGroup: {id: "31"}};
  const product = {...second, segments: {...common.segments, productMerchantId: "50", productFeedLabel: "IS", productItemId: "A"}};
  const sale = {...product, segments: {...product.segments, productSoldItemId: "B"}, metrics: {unitsSold: "1", revenueMicros: "0"}};
  const responses = [{results: [common], nextPageToken: "pd-next"}, {results: [second]},
    {results: [], nextPageToken: "product-next"}, {results: [product]}, {results: [sale]}];
  const bodies = [];
  let refreshes = 0;
  const runtime = createGoogleReportingAuthorityRuntime({database: database(), environment,
    tokenVault: {async loadProviderTokenSet() {return {refresh_token: "fixture-refresh"};}},
    fetchFn: async (url, options) => {
      if (new URL(url).hostname === "oauth2.googleapis.com") {
        refreshes++; return json({access_token: "fixture-access", expires_in: 3600, token_type: "Bearer"});
      }
      bodies.push(JSON.parse(options.body));
      return json(responses.shift());
    },
  });
  const snapshot = await runtime.readShoppingSourceEvidenceSnapshot({installationAuthority,
    dateWindow: {start: "2026-10-01", end: "2026-10-01"}, reportingAccountId: "999", workspaceId: "forged"});
  assert.equal(refreshes, 1);
  assert.equal(bodies.length, 5);
  assert.equal(bodies.filter(body => body.query.includes("FROM cart_data_sales_view")).length, 1);
  assert.match(bodies.at(-1).query, /ad_group[.]id/);
  assert.match(bodies.at(-1).query, /advertising_channel_type = 'SHOPPING'/);
  assert.deepEqual(snapshot.source_links.scope, {workspace_id: installationAuthority.workspaceId, install_generation: 2,
    connection_id: databaseRow().connection_id, reporting_account_id: "200"});
  assert.equal(snapshot.source_links.product_sales_links[0].pd_row_index, 1);
  assert.equal(snapshot.source_links.product_performance_links[0].pd_row_index, 1);
  assert.deepEqual(snapshot.results.ad_group_channel_daily.pd_metric_rows.map(row => row.source_row_index), [0, 1]);
  assert.equal(snapshot.results.shopping_product_daily.observation_state, "present");
  assert.deepEqual(snapshot.results.shopping_cart_data_product_sales_daily.rows, [sale]);
  assert.equal(snapshot.publishable, false);
  assert.doesNotMatch(JSON.stringify(snapshot), /fixture-access|fixture-refresh|forged/);
});

test("09 first family/page error, cursor loop and bound stop without retry or partial snapshot", async () => {
  for (const scenario of ["rejection", "loop", "bound", "bad_cursor", "row_bound"]) {
    let adsCalls = 0;
    const runtime = createGoogleReportingAuthorityRuntime({database: database(), environment,
      tokenVault: {async loadProviderTokenSet() {return {refresh_token: "fixture-refresh"};}},
      fetchFn: async url => {
        if (new URL(url).hostname === "oauth2.googleapis.com") return json({access_token: "fixture-access", expires_in: 3600, token_type: "Bearer"});
        adsCalls++;
        if (scenario === "rejection") return adsCalls === 2 ? json({error: {status: "PERMISSION_DENIED"}}, 403) : json({results: []});
        if (scenario === "row_bound") return json({results: Array.from({length: 20_001}, () => ({}))});
        return json({results: [], nextPageToken: scenario === "loop" ? "same" : scenario === "bad_cursor" ? 4 : `next-${adsCalls}`});
      },
    });
    const expected = {rejection: "GOOGLE_ADS_REST_REQUEST_FAILED", loop: "GOOGLE_REPORTING_CURSOR_LOOP",
      bound: "GOOGLE_REPORTING_PAGE_LIMIT_EXCEEDED", bad_cursor: "GOOGLE_ADS_SEARCH_SCHEMA_CHANGED", row_bound: "GOOGLE_REPORTING_ROW_LIMIT_EXCEEDED"}[scenario];
    await assert.rejects(runtime.readShoppingSourceEvidenceSnapshot({installationAuthority,
      dateWindow: {start: "2026-10-01", end: "2026-10-01"}}), error => error.code === expected);
    assert.equal(adsCalls, {rejection: 2, loop: 2, bound: 20, bad_cursor: 1, row_bound: 1}[scenario]);
  }
});

test("09 cached Google execution cannot be reused by a different workspace or install generation", async () => {
  let calls = 0;
  const runtime = createGoogleReportingAuthorityRuntime({database: database(), environment,
    tokenVault: {async loadProviderTokenSet() {return {refresh_token: "fixture-refresh"};}},
    fetchFn: async url => {calls++; return new URL(url).hostname === "oauth2.googleapis.com"
      ? json({access_token: "fixture-access", expires_in: 3600, token_type: "Bearer"}) : json({results: []});},
  });
  await runtime.prepareEvidenceExecution({installationAuthority});
  for (const other of [{...installationAuthority, workspaceId: "99999999-9999-4999-8999-999999999999"},
    {...installationAuthority, installGeneration: 3}]) {
    await assert.rejects(runtime.readShoppingSourceEvidenceSnapshot({installationAuthority: other,
      dateWindow: {start: "2026-10-01", end: "2026-10-01"}}), error => error.code === "GOOGLE_REPORTING_EXECUTION_SCOPE_MISMATCH");
  }
  assert.equal(calls, 1);
});

test("09 invalid successful payloads cannot become empty complete evidence; input dates validate before OAuth", async () => {
  for (const payload of [null, [], {results: null}, {results: [null]}, {results: [4]},
    {results: [[{}]]}, {error: {status: "PERMISSION_DENIED"}, results: []}]) {
    let calls = 0;
    const runtime = createGoogleReportingAuthorityRuntime({database: database(), environment,
      tokenVault: {async loadProviderTokenSet() {return {refresh_token: "fixture-refresh"};}},
      fetchFn: async url => {calls++; return new URL(url).hostname === "oauth2.googleapis.com"
        ? json({access_token: "fixture-access", expires_in: 3600, token_type: "Bearer"}) : json(payload);},
    });
    await assert.rejects(runtime.readShoppingSourceEvidenceSnapshot({installationAuthority,
      dateWindow: {start: "2026-10-01", end: "2026-10-01"}}), error => error.code ===
        (payload?.error ? "GOOGLE_ADS_REST_REQUEST_FAILED" : "GOOGLE_ADS_SEARCH_SCHEMA_CHANGED"));
    assert.equal(calls, 2);
  }
  let calls = 0;
  const runtime = createGoogleReportingAuthorityRuntime({database: database(), environment,
    tokenVault: {async loadProviderTokenSet() {assert.fail("vault must not load");}}, fetchFn: async () => {calls++;},
  });
  await assert.rejects(runtime.readShoppingSourceEvidenceSnapshot({installationAuthority,
    dateWindow: {start: "2026-02-30", end: "2026-03-01"}}), error => error.code === "GOOGLE_REPORTING_DATE_INVALID");
  assert.equal(calls, 0);
});

test("12 Search snapshot retains PD Ads and one Ad Group product sale without per-Ad distribution", async () => {
  const common = {customer: {id: "200"}, campaign: {id: "20", advertisingChannelType: "SEARCH"},
    adGroup: {id: "30"}, segments: {date: "2026-10-01"}};
  const ads = [{...common, adGroupAd: {ad: {id: "11"}}, metrics: {costMicros: "10000000"}},
    {...common, adGroupAd: {ad: {id: "12"}}, metrics: {costMicros: "20000000"}}];
  const sale = {...common, segments: {...common.segments, productMerchantId: "50", productFeedLabel: "IS", productSoldItemId: "B"},
    metrics: {unitsSold: "1", revenueMicros: "0"}};
  const responses = [{results: [ads[0]], nextPageToken: "ad-next"}, {results: [ads[1]]},
    {results: [], nextPageToken: "sale-next"}, {results: [sale]}];
  const queries = [];
  const runtime = createGoogleReportingAuthorityRuntime({database: database(), environment,
    tokenVault: {async loadProviderTokenSet() {return {refresh_token: "fixture-refresh"};}},
    fetchFn: async (url, options) => {
      if (new URL(url).hostname === "oauth2.googleapis.com") return json({access_token: "fixture-access", expires_in: 3600, token_type: "Bearer"});
      queries.push(JSON.parse(options.body).query);
      return json(responses.shift());
    },
  });
  const snapshot = await runtime.readSearchSourceEvidenceSnapshot({installationAuthority,
    dateWindow: {start: "2026-10-01", end: "2026-10-01"}, reportingAccountId: "999", workspaceId: "forged"});
  assert.equal(queries.length, 4);
  assert.ok(queries.every(query => query.includes("= 'SEARCH'")));
  assert.match(queries[0], /FROM ad_group_ad/);
  assert.match(queries[2], /FROM cart_data_sales_view/);
  assert.doesNotMatch(queries[2], /ad_group_ad[.]/);
  assert.deepEqual(snapshot.results.search_ad_channel_daily.rows, ads);
  assert.deepEqual(snapshot.results.search_cart_data_product_sales_daily.rows, [sale]);
  assert.deepEqual(snapshot.results.search_ad_channel_daily.pd_metric_rows.map(row => row.source_row_index), [0, 1]);
  assert.equal(snapshot.results.search_cart_data_product_sales_daily.observation_state, "present");
  assert.equal(snapshot.source_links.scope.reporting_account_id, "200");
  assert.equal(snapshot.source_links.scope.workspace_id, installationAuthority.workspaceId);
  assert.deepEqual(snapshot.source_links.product_sales_links[0].pd_parent_context.ad_row_indexes, [0, 1]);
  assert.equal(snapshot.source_links.product_sales_links[0].pd_parent_context.product_sales_attributed_to_these_ads, false);
  assert.equal(snapshot.publishable, false);
  assert.doesNotMatch(JSON.stringify(snapshot), /fixture-refresh|fixture-access|forged/);
});

test("12 Search first rejection or cursor loop returns no partial snapshot and no retry", async () => {
  for (const loop of [false, true]) {
    let calls = 0;
    const runtime = createGoogleReportingAuthorityRuntime({database: database(), environment,
      tokenVault: {async loadProviderTokenSet() {return {refresh_token: "fixture-refresh"};}},
      fetchFn: async url => {
        if (new URL(url).hostname === "oauth2.googleapis.com") return json({access_token: "fixture-access", expires_in: 3600, token_type: "Bearer"});
        calls++;
        return loop ? json({results: [], nextPageToken: "repeat"})
          : calls === 2 ? json({error: {status: "PERMISSION_DENIED"}}, 403) : json({results: []});
      },
    });
    await assert.rejects(runtime.readSearchSourceEvidenceSnapshot({installationAuthority,
      dateWindow: {start: "2026-10-01", end: "2026-10-01"}}), error => error.code ===
        (loop ? "GOOGLE_REPORTING_CURSOR_LOOP" : "GOOGLE_ADS_REST_REQUEST_FAILED"));
    assert.equal(calls, 2);
  }
});

test("F02.27 google_ads: confirm only the captured reporting stop after report access", async () => {
  const account = databaseRow({reporting_pause: "42", binding_id: "8", denied: true,});
  const steps = [];
  const runtime = createGoogleReportingAuthorityRuntime({
    environment,
    database: {async query(sql, values) {
      if (sql.includes("load_provider_account_authority")) {
        assert.match(sql, /integrations[.]reporting_pause/);
        return database(account).query(sql, values);
      }
      assert.match(sql, /integrations[.]resume_reporting_access/);
      assert.deepEqual(values, [installationAuthority.workspaceId, 2, "google_ads",
        account.connection_id, account.credential_id, account.reporting_account_id, "42"]);
      steps.push("resume");
      return {rows: [{resumed: true}]};
    }},
    tokenVault: {async loadProviderTokenSet() {return {refresh_token: "synthetic-token"};}},
    async fetchFn(url) {
      if (new URL(url).hostname === "oauth2.googleapis.com") return json({access_token: "synthetic", expires_in: 3600, token_type: "Bearer"});
      steps.push("report");
      return json({results: []}, 200, {"request-id": "synthetic-request"});
    },
  });
  const dateWindow = {start: "2026-10-15", end: "2026-10-15"};
  for (const queryFamily of ["account_identity", "campaign_context", "pmax_product_daily", "cart_data_product_sales_daily"]) {
    await runtime.readEvidencePage({installationAuthority, dateWindow, queryFamily});
  }
  assert.deepEqual(steps, ["report", "report", "report", "resume", "report"]);
});

for (const flow of ["search", "shopping", "retail_pmax"]) {
  test("F02.27 " + flow + ": metadata cannot resume a paused report", async () => {
    const account = databaseRow({reporting_pause: "42", binding_id: "8", denied: true});
    const steps = [];
    const runtime = createGoogleReportingAuthorityRuntime({
      environment,
      database: {async query(sql, values) {
        if (sql.includes("load_provider_account_authority")) return database(account).query(sql, values);
        assert.match(sql, /integrations[.]resume_reporting_access/);
        steps.push("resume");
        return {rows: [{resumed: true}]};
      }},
      tokenVault: {async loadProviderTokenSet() {return {refresh_token: "synthetic-token"};}},
      async fetchFn(url, init) {
        if (new URL(url).hostname === "oauth2.googleapis.com") {
          return json({access_token: "synthetic", expires_in: 3600, token_type: "Bearer"});
        }
        const {query} = JSON.parse(init.body);
        const resource = /FROM (\w+)/.exec(query)[1];
        steps.push(resource);
        const results = resource === "customer" ?
          [{customer: {id: "200", currencyCode: "ISK", timeZone: "Atlantic/Reykjavik"}}] : [];
        return json({results}, 200, {"request-id": "synthetic-request"});
      },
    });
    await runtime.readPdEvidenceSnapshot({
      installationAuthority, flow, nativeMetadata: true,
      dateWindow: {start: "2026-10-15", end: "2026-10-15"},
      limits: {maxPages: 10, maxRows: 200, maxBytes: 1000000},
    });
    const report = {search: "ad_group_ad", shopping: "ad_group", retail_pmax: "asset_group"}[flow];
    assert.deepEqual(steps, ["customer", "conversion_action", report, "resume", report, "customer", "conversion_action"]);
  });
}
