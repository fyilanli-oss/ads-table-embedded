import {createRuntimePostgresClient} from "../app/lib/database/runtime-postgres.server.js";
import {KLAVIYO_OAUTH_SCOPES, KLAVIYO_TOKEN_ENDPOINT} from "../app/lib/providers/klaviyo-api.server.js";
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createKlaviyoOAuthRuntime} from "../app/lib/oauth/klaviyo-oauth-runtime.server.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const contract = JSON.parse(read("contracts/eo-04d-klaviyo-reauthorization-truth-v1.json"));
const liveDatabaseEvidence = JSON.parse(
  read("docs/evidence/EO_04D_KLAVIYO_REAUTHORIZATION_LIVE_DATABASE_ACCEPTANCE_2026-10-17.json"),
);
const visualEvidence = JSON.parse(
  read("docs/evidence/EO_04D_KLAVIYO_REAUTHORIZATION_VISUAL_ACCEPTANCE_2026-10-17.json"),
);
const migration = read("supabase/migrations/20261017135321_eo04d_klaviyo_reauthorization_state.sql");
const settings = read("app/routes/_admin.settings.tsx");

const installationAuthority = Object.freeze({
  authority: "shopify_installation_verified",
  workspaceId: "00000000-0000-4000-8000-000000000010",
  installGeneration: 1,
  status: "active",
});

const environment = Object.freeze({
  KLAVIYO_CLIENT_ID: "klaviyo-client",
  KLAVIYO_CLIENT_SECRET: "klaviyo-secret",
  KLAVIYO_OAUTH_REDIRECT_URI: "https://embedded.adstable.app/auth/klaviyo/callback",
});

test("reauthorization_required is a local Settings state without provider access", async () => {
  const queries = [];
  let providerCalled = false;
  const database = {
    async query(sql, values) {
      queries.push({sql, values});
      if (!sql.includes("load_provider_connection_lifecycle_by_owner")) {
        throw new Error("UNEXPECTED_DATABASE_QUERY");
      }
      return {rows: [{
        connection_id: "00000000-0000-4000-8000-000000000011",
        lifecycle_status: "reauthorization_required",
        connection_version: "4",
        credential_id: "00000000-0000-4000-8000-000000000012",
        lifecycle_changed_at: "2026-10-17T14:00:00.000Z",
        disconnected_at: null,
        disconnect_reason: null,
      }]};
    },
  };
  const runtime = createKlaviyoOAuthRuntime({
    database,
    tokenVault: {
      assertReady: async () => undefined,
      store: async () => undefined,
      take: async () => null,
      remove: async () => undefined,
    },
    environment,
    fetchFn: async () => {
      providerCalled = true;
      throw new Error("UNEXPECTED_PROVIDER_REQUEST");
    },
  });

  const inspected = await runtime.inspect({installationAuthority});

  assert.deepEqual(inspected, {state: "reauthorization_required"});
  assert.equal(providerCalled, false);
  assert.equal(queries.length, 1);
  assert.deepEqual(queries[0].values, [
    installationAuthority.workspaceId,
    installationAuthority.installGeneration,
    "klaviyo",
  ]);
});

test("owner-scoped lifecycle read cannot grant connected reporting authority", () => {
  assert.match(migration, /load_provider_connection_lifecycle_by_owner/);
  assert.match(migration, /installation\.status = 'active'/);
  assert.match(migration, /connection\.workspace_id = p_workspace_id/);
  assert.match(migration, /connection\.install_generation = p_install_generation/);
  assert.match(migration, /connection\.provider = p_provider/);
  assert.doesNotMatch(migration, /lifecycle_status = 'connected'/);
  assert.match(migration, /revoke all[\s\S]*from public, anon, authenticated, service_role/);
  assert.match(migration, /grant execute[\s\S]*to adstable_runtime/);
});

test("Klaviyo reauthorization can resume setup without deleting historical authority", () => {
  const setupRepository = read("app/lib/database/klaviyo-setup-repository.server.js");
  assert.match(migration, /load_pending_klaviyo_account_selection/);
  assert.match(migration, /connection\.lifecycle_status = 'pending_account_selection'/);
  assert.match(migration, /connection\.provider = 'klaviyo'/);
  assert.doesNotMatch(
    migration,
    /load_pending_klaviyo_account_selection[\s\S]*not exists \([\s\S]*provider_accounts/,
  );
  assert.match(setupRepository, /load_pending_klaviyo_account_selection/);
  assert.doesNotMatch(setupRepository, /load_pending_provider_account_selection/);
  assert.equal(
    contract.invariants.reauthorization_pending_setup_resumable_with_historical_account,
    true,
  );
});

test("Settings maps canonical reauthorization to the existing reconnect surface", () => {
  assert.match(settings, /inspected\.state === "reauthorization_required"/);
  assert.match(settings, /return \{view: "reauthorization"\}/);
  assert.match(settings, /<s-badge tone="warning">Reauthorization required<\/s-badge>/);
  assert.match(settings, /Reconnect Klaviyo/);
  assert.doesNotMatch(settings, /<button[\s>]/i);
});

test("accepted contract preserves truth now and defers recovery semantics to EO-05", () => {
  assert.equal(contract.invariants.connected_only_reporting_authority, true);
  assert.equal(contract.invariants.settings_inspection_provider_call, false);
  assert.equal(contract.invariants.reauthorization_required_visible_as_disconnected, false);
  assert.equal(contract.invariants.reauthorization_required_visible_as_reconnect, true);
  assert.equal(contract.eo05_follow_up.mandatory, true);
  assert.equal(contract.eo05_follow_up.invented_zero_for_missing_interval, false);
  assert.equal(contract.authority.live_database_apply, true);
  assert.equal(contract.verification.live_database_apply, true);
  assert.equal(liveDatabaseEvidence.migration.applied, true);
  assert.equal(liveDatabaseEvidence.advisors.security_findings_after, 0);
  assert.equal(liveDatabaseEvidence.structural_verification.runtime_execute_granted, true);
  assert.equal(
    liveDatabaseEvidence.structural_verification.public_anon_authenticated_service_role_execute_revoked,
    true,
  );
  assert.equal(contract.authority.provider_call, false);
  assert.equal(contract.authority.deployment, true);
  assert.equal(contract.authority.merge, false);
  assert.equal(contract.verification.deployment, true);
  assert.equal(contract.verification.visual_acceptance, "PASS_DESKTOP_AND_MOBILE");
  assert.equal(visualEvidence.vercel.deployment_state, "READY");
  assert.equal(visualEvidence.visual_acceptance.desktop_shopify_admin, "PASS");
  assert.equal(visualEvidence.visual_acceptance.mobile_shopify_admin, "PASS");
  assert.equal(visualEvidence.closure.merge_authorized, false);
});

for (const cut of [null, "stage", "exchange"]) {
  test("B09.12 Klaviyo callback transaction: " + (cut ?? "success"), async () => {
    const calls = [];
    const transactionId = "00000000-0000-4000-8000-000000000033";
    const client = {
      async query(request) {
        if (typeof request === "string") {
          calls.push(request);
          return {command: request};
        }
        const {text, values} = request;
        if (text === "credential") return calls.push("credential");
        if (text.includes("stage_provider_account_selection")) {
          calls.push("stage");
          if (cut === "stage") throw new Error("stage");
          return {rows: [{connection_id: values[0], connection_version: 1,
            lifecycle_status: "pending_account_selection"}]};
        }
        assert.match(text, /complete_oauth_transaction/);
        assert.equal(values[1], "exchanged");
        calls.push("exchange");
        if (cut === "exchange") throw new Error("exchange");
        return {rows: [{transaction_id: transactionId, transaction_status: "exchanged"}]};
      },
      release(discard) {
        assert.equal(discard, false);
        calls.push("release");
      },
    };
    const database = createRuntimePostgresClient({
      environment: {ADSTABLE_RUNTIME_DATABASE_URL:
        "postgres://adstable_runtime.podpwkrpmjiksskxhwsu:test-only-password-long-enough@aws-0-eu-central-1.pooler.supabase.com:6543/postgres?sslmode=require"},
      poolFactory: () => ({
        connect: async () => client,
        async query({text, values}) {
          if (text.includes("integrations.load_provider_connection_lifecycle_by_owner(")) {
            assert.deepEqual(values, [installationAuthority.workspaceId, installationAuthority.installGeneration, "klaviyo"]);
            calls.push("check_reporting");
            return {rows: []}; // First connection, no existing lifecycle record.
          }
          if (text.includes("resolve_active_installation_callback_return")) {
            return {rows: [{shop_domain: "silver-jewelry.myshopify.com"}]};
          }
          assert.match(text, /complete_oauth_transaction/);
          assert.equal(values[1], "failed");
          calls.push("failed");
          return {rows: [{transaction_id: transactionId, transaction_status: "failed"}]};
        },
      }),
    });
    const runtime = createKlaviyoOAuthRuntime({
      database, environment,
      tokenVault: {
        assertReady: async () => {}, store: async () => {}, take: async () => null, remove: async () => {},
        async storeProviderTokenSet() {
          await database.query("credential");
          return {credentialId: "00000000-0000-4000-8000-000000000012"};
        },
      },
      fetchFn: async (url) => Response.json(String(url) === KLAVIYO_TOKEN_ENDPOINT
        ? {access_token: "local-access", refresh_token: "local-refresh", token_type: "Bearer",
          expires_in: 3600, scope: KLAVIYO_OAUTH_SCOPES.join(" ")}
        : {data: [{type: "account", id: "AbC123", attributes: {
          name: "Silver Jewelry", preferred_currency: "USD", timezone: "Europe/Istanbul",
        }}]}),
    });
    const callback = runtime.completeCallback({claimed: {...installationAuthority,
      transactionId, authorizationCode: "local-code", pkceVerifier: "v".repeat(43)}});
    if (cut) await assert.rejects(callback, {message: cut});
    else assert.equal((await callback).outcome, "pending_account_selection");
    assert.deepEqual(calls, ["check_reporting", "BEGIN", "credential", "stage", ...(cut === "stage" ? [] : ["exchange"]),
      ...(cut ? ["ROLLBACK", "release", "failed"] : ["COMMIT", "release"])]);
  });
}
