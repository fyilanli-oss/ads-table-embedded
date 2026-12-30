import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {
  buildGoogleAdsAuthorizationUrl,
  GOOGLE_ADS_OAUTH_SCOPE,
  GOOGLE_ADS_REVOCATION_ENDPOINT,
  revokeGoogleAdsAuthorization,
} from "../app/lib/providers/google-ads-rest.server.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");
const settings = read("app/routes/_admin.settings.tsx");
const callback = read("app/routes/auth.google-ads.callback.ts");
const runtime = read("app/lib/oauth/google-oauth-runtime.server.js");
const migration = read(
  "supabase/migrations/20261011181612_eo04c_canonical_google_account_selection.sql",
);
const ambiguityFix = read(
  "supabase/migrations/20261011183443_eo04c_qualify_account_selection_columns.sql",
);
const reportingMigration = read(
  "supabase/migrations/20261011194721_eo04c_reporting_account_completion.sql",
);
const decision = read(
  "docs/decisions/A6_EO_04_C_GOOGLE_OAUTH_CORRECTIVE_REBUILD.md",
);

test("Google setup has no browser handoff or setup reference", () => {
  for (const source of [settings, callback, runtime]) {
    assert.doesNotMatch(source, /searchParams[.](?:get|set)[(]["']google_setup["']/i);
    assert.doesNotMatch(source, /authorization[_-]handoff/i);
    assert.doesNotMatch(source, /transactionId.*form|form.*transactionId/i);
  }
  assert.match(decision, /Google kurulum başvurusuna.*bağlı OLAMAZ/);
});

test("canonical pending selection is resumable and fails closed", () => {
  assert.match(migration, /pending_account_selection/);
  assert.match(migration, /stage_provider_account_selection/);
  assert.match(migration, /complete_pending_provider_account_selection/);
  assert.match(migration, /Only connected grants reporting authority/);
  assert.match(runtime, /state: "pending_account_selection"/);
});

test("connected accounts and the single Reporting Account stay distinct", () => {
  assert.match(settings, /permissions[.]providerContent\("google_ads"\)/);
  assert.match(runtime, /advertiserAccounts/);
  assert.match(settings, /onConnection\(feature, connection\)/);
  assert.match(settings, /setProviderOverrides/);
  assert.match(settings, /Reporting Account/);
  assert.match(runtime, /reportingAccountId/);
  assert.match(reportingMigration, /p_provider_account_id text/);
  assert.match(decision, /Bağlı hesap kümesi ile tek Reporting Account ayrı yetkilerdir/);
  assert.match(settings, /permissions[.]manageProvider\("google_ads", "disconnect"\)/);
});

test("one account auto-binds; two or three require explicit Reporting Account", () => {
  assert.match(reportingMigration, /if selected_count = 1 then/);
  assert.match(reportingMigration, /'initial_selection'/);
  assert.match(reportingMigration, /reporting_account_selection_required/);
  assert.match(reportingMigration, /complete_pending_reporting_account_selection/);
  assert.match(
    reportingMigration,
    /having count\(account[.]id\) between 2 and 3/,
  );
  assert.match(runtime, /state: "pending_reporting_account_selection"/);
  assert.match(runtime, /async finishReporting\(/);
  assert.match(runtime, /async changeReporting\(/);
});

test("Google setup uses the shared bound selection host and no legacy modal/reload continuation", () => {
  assert.match(settings, /initialProviders: \{google_ads: state, meta: state.meta\}/);
  assert.doesNotMatch(settings, /google-account-modal|google-reporting-modal|resumeAccountSelection/);
  assert.doesNotMatch(runtime, /async cancel\(/);
  // Behavioural afterhide/cancel/no-replay coverage: google-meta-settings-flow.test.js.
});

test("Reporting Account selection is provider-revalidated before binding", () => {
  const finishStart = runtime.indexOf("async finishReporting(");
  const finishEnd = runtime.indexOf("\n    async changeReporting(", finishStart);
  assert.ok(finishStart >= 0 && finishEnd > finishStart);
  const finish = runtime.slice(finishStart, finishEnd);
  assert.ok(
    finish.indexOf("discoverWithCredential") >= 0
      && finish.indexOf("completeReporting") > finish.indexOf("discoverWithCredential"),
  );

  const changeStart = runtime.indexOf("async changeReporting(");
  const changeEnd = runtime.indexOf("\n    async disconnect(", changeStart);
  assert.ok(changeStart >= 0 && changeEnd > changeStart);
  const change = runtime.slice(changeStart, changeEnd);
  assert.ok(
    change.indexOf("discoverWithCredential") >= 0
      && change.indexOf("selectReportingAccount") > change.indexOf("discoverWithCredential"),
  );
});

test("callback errors remain visible and account-loading retry does not restart OAuth", () => {
  assert.match(settings, /google_error/);
  assert.match(settings, /retry: "oauth"/);
  assert.match(settings, /retry: "reload"/);
  assert.match(settings, /revalidator[.]revalidate/);
});

test("Google authorization URL is offline, consented and PKCE-bound", () => {
  const url = new URL(buildGoogleAdsAuthorizationUrl({
    config: {
      clientId: "client.apps.googleusercontent.com",
      redirectUri: "https://embedded.adstable.app/auth/google-ads/callback",
    },
    state: "s".repeat(43),
    pkceChallenge: "p".repeat(43),
  }));
  assert.equal(url.origin, "https://accounts.google.com");
  assert.equal(url.searchParams.get("scope"), GOOGLE_ADS_OAUTH_SCOPE);
  assert.equal(url.searchParams.get("access_type"), "offline");
  assert.equal(url.searchParams.get("prompt"), "consent");
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
});

test("manager accounts are access paths, never selected evidence", () => {
  assert.match(
    read("app/lib/providers/google-account-discovery.server.js"),
    /kind: manager \? "manager" : "advertiser"/,
  );
  assert.match(runtime, /account.kind === "advertiser"/);
  assert.match(migration, /item.value ->> 'kind' <> 'advertiser'/);
  assert.match(reportingMigration, /account_kind = 'advertiser'/);
});

test("provider account selection SQL qualifies output-column collisions", () => {
  assert.match(
    ambiguityFix,
    /connection_version = target_connection[.]connection_version [+] 1/,
  );
  assert.match(
    ambiguityFix,
    /where binding[.]connection_id = p_connection_id/,
  );
  assert.match(
    ambiguityFix,
    /where account[.]connection_id = p_connection_id/,
  );
  assert.match(
    ambiguityFix,
    /on conflict on constraint provider_accounts_connection_account_unique/,
  );
  assert.doesNotMatch(
    ambiguityFix,
    /connection_version = connection_version [+] 1/,
  );
});

test("Google disconnect revokes the provider grant with the refresh token", async () => {
  const requests = [];
  const result = await revokeGoogleAdsAuthorization({
    token: "refresh-secret",
    fetchFn: async (url, options) => {
      requests.push({url, options});
      return {
        ok: true,
        status: 200,
        headers: {get: () => null},
        json: async () => null,
      };
    },
  });
  assert.deepEqual(result, {outcome: "revoked"});
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, GOOGLE_ADS_REVOCATION_ENDPOINT);
  assert.equal(requests[0].options.method, "POST");
  assert.equal(
    requests[0].options.headers["content-type"],
    "application/x-www-form-urlencoded",
  );
  assert.equal(
    new URLSearchParams(requests[0].options.body).get("token"),
    "refresh-secret",
  );
});

test("already invalid Google authorization remains idempotently disconnectable", async () => {
  const result = await revokeGoogleAdsAuthorization({
    token: "already-invalid-secret",
    fetchFn: async () => ({
      ok: false,
      status: 400,
      headers: {get: () => null},
      json: async () => ({error: "invalid_token"}),
    }),
  });
  assert.deepEqual(result, {outcome: "already_invalid"});
});

test("failed Google revoke leaves local disconnect pending", async () => {
  await assert.rejects(
    revokeGoogleAdsAuthorization({
      token: "live-secret",
      fetchFn: async () => ({
        ok: false,
        status: 503,
        headers: {get: () => "provider-request"},
        json: async () => ({error: "temporarily_unavailable"}),
      }),
    }),
    (error) => error.code === "GOOGLE_ADS_OAUTH_REVOKE_FAILED",
  );
  assert.match(runtime, /lifecycle\.disconnectSafely\([\s\S]*return revokeGoogleAdsAuthorization\(/);
  const lifecycle = read("app/lib/oauth/provider-connection-lifecycle.server.js");
  const pending = lifecycle.indexOf("return this.requestDisconnect(");
  const revoke = lifecycle.indexOf("await revoke(current.credentialId)");
  const receipt = lifecycle.indexOf("await receipt(outcome)");
  const finalize = lifecycle.indexOf("return records.finalizeDisconnect(");
  assert.ok(pending >= 0 && revoke > pending && receipt > revoke && finalize > receipt);
  assert.doesNotMatch(runtime, /outcome: "local_authority_removed"/);
});
