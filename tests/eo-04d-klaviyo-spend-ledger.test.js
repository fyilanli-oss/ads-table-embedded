import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {createKlaviyoSpendRepository} from "../app/lib/database/klaviyo-spend-repository.server.js";
import {createKlaviyoOAuthRuntime, normalizeKlaviyoEstimatedSpend} from "../app/lib/oauth/klaviyo-oauth-runtime.server.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");
const originalMigration = "supabase/migrations/20261013173301_eo04d_klaviyo_spend_ledger.sql";
const sameDayMigration = "supabase/migrations/20261013195248_eo04d_klaviyo_same_day_spend_updates.sql";
const reconnectMigration = "supabase/migrations/20261013201049_eo04d_klaviyo_reconnect_same_day_spend.sql";
const reconnectTimestampMigration = "supabase/migrations/20261013203128_eo04d_klaviyo_reconnect_timestamp_order.sql";

test("B04.17: Conversions uses the same latest effective period as Settings before checking currency", () => {
  const settings = read("supabase/migrations/20261223203000_d01_klaviyo_billing_currency.sql");
  const conversions = read("supabase/migrations/20261223210000_d01_klaviyo_spend_period_order.sql");
  const order = "order by period.effective_from desc, period.created_at desc, period.id desc";
  assert.ok(settings.slice(settings.indexOf("function integrations.load_klaviyo_spend_configuration")).includes(order));
  const lookup = conversions.match(/select case when period\.source_currency[\s\S]*?\) estimated on true/)?.[0];
  assert.ok(lookup);
  assert.match(lookup, /case when period\.source_currency = f\.source_currency/);
  const filter = lookup.slice(lookup.indexOf("where p_provider"));
  assert.match(filter, /period\.effective_from <= f\.business_date/);
  assert.doesNotMatch(filter, /source_currency/);
  assert.ok(filter.includes(order));
  assert.match(filter, /period\.id desc\s+limit 1/);
});

test("C07.38: Klaviyo period ordering preserves the installed Google sales and product columns", () => {
  const sql = read("supabase/migrations/20261223210000_d01_klaviyo_spend_period_order.sql");
  assert.doesNotMatch(sql, /create\s+(?:or\s+replace\s+)?function\s+analytics\.read_conversions_facts/i);
  assert.match(sql, /pg_get_functiondef\('analytics\.read_conversions_facts\(/);
  const patches = [...sql.matchAll(/\$old\$([\s\S]*?)\$old\$;\s*updated (?:text )?:= \$new\$([\s\S]*?)\$new\$;/g)];
  assert.equal(patches.length, 2);
  assert.equal(sql.match(/ddl := replace\(ddl, previous, updated\);/g)?.length, patches.length);
  for (const [, before, after] of patches) {
    for (const fragment of [before, after]) {
      assert.match(fragment, /from integrations\.klaviyo_email_spend_periods period/);
      assert.doesNotMatch(fragment, /native_advertised_product_id|verified_shopify_product_id|native_sold_product_id/);
    }
    assert.match(after, /order by period\.effective_from desc, period\.created_at desc, period\.id desc\s+limit 1/);
  }
  assert.match(sql, /execute ddl;/);
});

test("Klaviyo spend accepts explicit zero and exact bounded decimals only", () => {
  assert.equal(normalizeKlaviyoEstimatedSpend("0"), "0.00");
  assert.equal(normalizeKlaviyoEstimatedSpend("24.99"), "24.99");
  assert.equal(normalizeKlaviyoEstimatedSpend("99999999.99"), "99999999.99");
  for (const invalid of [
    "", "-1", "+1", "01", ".5", "1.", "1.001", "1,00", "1e2",
    "999999999", "NaN", "Infinity", " 1",
  ]) {
    assert.throws(
      () => normalizeKlaviyoEstimatedSpend(invalid),
      /KLAVIYO_ESTIMATED_SPEND_INVALID/,
    );
  }
});

test("private spend ledger is forced-RLS and runtime function-only", () => {
  const sql = read(originalMigration);
  const correctiveSql = read(sameDayMigration);
  assert.match(sql, /create table integrations\.klaviyo_email_spend_periods/);
  assert.match(sql, /numeric\(10, 2\)/);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /force row level security/);
  assert.match(sql, /from public, anon, authenticated, service_role, adstable_runtime/);
  assert.match(sql, /grant execute on function integrations\.complete_klaviyo_setup_with_spend/);
  assert.match(sql, /grant execute on function integrations\.append_klaviyo_spend_period/);
  assert.match(sql, /grant execute on function integrations\.correct_klaviyo_spend_period/);
  assert.match(sql, /grant execute on function integrations\.load_klaviyo_spend_configuration/);
  assert.doesNotMatch(sql, /grant (select|insert|update|delete).*adstable_runtime/i);
  assert.doesNotMatch(sql, /grant .*service_role/i);
  assert.match(
    correctiveSql,
    /revoke all on function integrations\.correct_klaviyo_spend_period\(\s*uuid, uuid, bigint, uuid, bigint, numeric/,
  );
  assert.match(
    correctiveSql,
    /grant execute on function integrations\.correct_klaviyo_spend_period\(\s*uuid, uuid, bigint, uuid, bigint, numeric\s*\) to adstable_runtime/,
  );
});

test("Save and connect is one database function with provider-owned account fields", async () => {
  const calls = [];
  const repository = createKlaviyoSpendRepository({
    query: async (sql, values) => {
      calls.push({sql, values});
      return {rows: [{
        connection_id: "00000000-0000-4000-8000-000000000001",
        lifecycle_status: "connected",
        connection_version: 2,
        spend_period_id: "00000000-0000-4000-8000-000000000002",
        effective_from: "2026-10-13",
        correction_version: 1,
      }]};
    },
  });
  const result = await repository.complete({
    connectionId: "00000000-0000-4000-8000-000000000001",
    workspaceId: "00000000-0000-4000-8000-000000000003",
    installGeneration: 1,
    expectedVersion: 1,
    account: {
      id: "account-1",
      name: "AdsTable Demo",
      status: "active",
      currency: "USD",
      timezone: "Europe/Istanbul",
    },
    amount: "24.99",
    billingCurrency: "CAD",
    verifiedAt: "2026-10-13T10:00:00.000Z",
  });
  assert.match(calls[0].sql, /complete_klaviyo_setup_with_spend/);
  assert.equal(calls.length, 1);
  assert.deepEqual(JSON.parse(calls[0].values[4]), {
    id: "account-1",
    name: "AdsTable Demo",
    kind: "account",
    reporting_eligible: true,
    status: "active",
    currency: "USD",
    billing_currency: "CAD",
    timezone: "Europe/Istanbul",
  });
  assert.equal(result.spendPeriod.amount, "24.99");
  assert.equal(result.spendPeriod.currency, "CAD");
});

test("same-day Update spend entries remain separate and Change value targets an immutable id", () => {
  const sql = read(sameDayMigration);
  assert.match(sql, /drop constraint if exists klaviyo_email_spend_periods_effective_start_unique/);
  assert.doesNotMatch(sql, /raise exception 'DUPLICATE_EFFECTIVE_START'/);
  assert.match(sql, /create or replace function integrations\.append_klaviyo_spend_period/);
  assert.match(sql, /create or replace function integrations\.correct_klaviyo_spend_period/);
  assert.match(sql, /p_spend_period_id uuid/);
  assert.match(sql, /where period\.id = p_spend_period_id/);
  assert.match(sql, /order by period\.effective_from desc, period\.created_at desc, period\.id desc/);
  assert.match(sql, /set estimated_30_day_email_spend = p_estimated_spend,/);
  assert.match(sql, /correction_version = period\.correction_version \+ 1/);
  const correction = sql.slice(sql.indexOf("create or replace function integrations.correct_klaviyo_spend_period"));
  assert.doesNotMatch(correction, /set effective_from =/);
  assert.doesNotMatch(correction, /set source_currency =/);
  assert.doesNotMatch(correction, /set account_id =/);
});

test("same-day reconnect completion appends history instead of rejecting it", () => {
  const sql = read(reconnectMigration);
  assert.match(sql, /create or replace function integrations\.complete_klaviyo_setup_with_spend/);
  assert.match(sql, /insert into integrations\.klaviyo_email_spend_periods/);
  assert.doesNotMatch(sql, /DUPLICATE_EFFECTIVE_START/);
  assert.match(sql, /target_effective_from, recorded_at, recorded_at/);
  assert.match(sql, /grant execute on function integrations\.complete_klaviyo_setup_with_spend/);
});

test("reconnect completion preserves provider verification timestamp ordering", () => {
  const sql = read(reconnectTimestampMigration);
  assert.match(sql, /create or replace function integrations\.complete_klaviyo_setup_with_spend/);
  assert.match(sql, /insert into integrations\.klaviyo_email_spend_periods/);
  assert.doesNotMatch(sql, /DUPLICATE_EFFECTIVE_START/);
  assert.match(sql, /lifecycle_changed_at = p_verified_at/);
  assert.match(sql, /connected_at = p_verified_at/);
  assert.match(sql, /last_verified_at = p_verified_at/);
  assert.match(sql, /updated_at = p_verified_at/);
  assert.doesNotMatch(sql, /connected_at = recorded_at/);
  assert.match(sql, /grant execute on function integrations\.complete_klaviyo_setup_with_spend/);
});

test("repository corrects the exact selected spend event instead of a shared date", async () => {
  const calls = [];
  const repository = createKlaviyoSpendRepository({
    query: async (sql, values) => {
      calls.push({sql, values});
      return {rows: [{
        spend_period_id: "00000000-0000-4000-8000-000000000010",
        effective_from: "2026-10-13",
        correction_version: 2,
        amount: "32.00",
        currency: "USD",
      }]};
    },
  });
  await repository.correct({
    connectionId: "00000000-0000-4000-8000-000000000001",
    workspaceId: "00000000-0000-4000-8000-000000000003",
    installGeneration: 1,
    periodId: "00000000-0000-4000-8000-000000000010",
    expectedCorrectionVersion: 1,
    amount: "32.00",
  });
  assert.match(calls[0].sql, /\$4::uuid/);
  assert.equal(calls[0].values[3], "00000000-0000-4000-8000-000000000010");
});

test("Settings uses accepted Shopify components and keeps Resume separate from OAuth", () => {
  const route = read("app/routes/_admin.settings.tsx");
  const klaviyo = route.slice(route.indexOf('<s-section heading="Klaviyo">'));
  assert.match(klaviyo, /permissions[.]open\("klaviyo"\)/);
  assert.match(klaviyo, /id="klaviyo-setup-modal"/);
  assert.match(klaviyo, /ref=\{klaviyoSetupModal\}/);
  assert.match(klaviyo, /<s-choice-list/);
  assert.match(klaviyo, /Select Klaviyo account/);
  assert.match(klaviyo, /Continue/);
  assert.match(klaviyo, /<s-number-field/);
  assert.match(klaviyo, /Save and connect/);
  assert.match(klaviyo, /Update spend/);
  assert.match(klaviyo, /Change value/);
  assert.match(klaviyo, /heading="Update Klaviyo email spend"/);
  assert.match(klaviyo, /Save new value/);
  assert.match(klaviyo, /heading="Change Klaviyo email spend"/);
  assert.match(klaviyo, /label="Saved period"/);
  assert.match(klaviyo, /Updated 30-Day Klaviyo Email Spend/);
  assert.match(klaviyo, /Save change/);
  assert.match(klaviyo, /value=\{period\.id\}/);
  assert.match(klaviyo, /Superseded same day/);
  assert.doesNotMatch(
    klaviyo,
    /Spend history — choose Change value beside the period/,
  );
  assert.doesNotMatch(klaviyo, /<input|<button|<style|style=/i);
  assert.match(klaviyo, /onClick=\{resumeKlaviyoSetup\}/);
  assert.match(klaviyo, /id="klaviyo-initial-spend-modal"/);
  assert.match(route, /addEventListener\("afterhide", afterHide\)/);
  assert.match(route, /form\.set\("accountId", pendingKlaviyoAccount\.id\)/);
  assert.match(
    klaviyo,
    /commandFor="klaviyo-change-value-modal"[\s\S]*onClick=\{prepareKlaviyoCorrection\}/,
  );
  // Owner-approved connected-card copy now calls the existing account
  // "Reporting Account". This must not add an advertiser/reporting selector.
  assert.doesNotMatch(klaviyo, /label="Reporting Account"|name="reportingAccountId"|Ad Account/);
});

test("disconnect revokes before local lifecycle authority is removed", () => {
  const runtime = read("app/lib/oauth/klaviyo-oauth-runtime.server.js");
  const method = runtime.slice(runtime.indexOf("async disconnect"));
  assert.ok(method.indexOf("revokeKlaviyoAuthorization") < method.indexOf("requestDisconnect"));
  assert.ok(method.indexOf("requestDisconnect") < method.indexOf("finalizeDisconnect"));
  assert.doesNotMatch(method, /klaviyo_email_spend_periods/);
});

test("Klaviyo spend slice does not invent reporting facts or Channel behavior", () => {
  const files = [
    "app/lib/oauth/klaviyo-oauth-runtime.server.js",
    "app/lib/database/klaviyo-spend-repository.server.js",
    "supabase/migrations/20261013173301_eo04d_klaviyo_spend_ledger.sql",
  ].map(read).join("\n");
  assert.doesNotMatch(files, /channel_hierarchy|dataset_v2|reporting_fact|allocated_spend/i);
});

test("B10.5 Update spend keeps a submission ID across deliveries, not across user actions", async () => {
  const keys = [];
  const repository = createKlaviyoSpendRepository({
    async query(sql, values) {
      assert.match(sql, /append_klaviyo_spend_period/);
      keys.push(JSON.parse(values[4]).spend_request_id);
      return {rows: [{spend_period_id: "period", effective_from: "2026-12-24", correction_version: 1}]};
    },
  });
  const first = {
    connectionId: "00000000-0000-4000-8000-000000000001",
    workspaceId: "00000000-0000-4000-8000-000000000003",
    installGeneration: 1, expectedVersion: 2,
    account: {id: "AbC123", name: "Silver Jewelry", currency: "USD", timezone: "Europe/Istanbul"},
    billingCurrency: "USD", amount: "120.00", verifiedAt: "2026-12-24T05:00:00Z",
    requestId: "00000000-0000-4000-8000-000000000011",
  };
  const next = {...first, requestId: "00000000-0000-4000-8000-000000000012"};
  await repository.append(first);
  await repository.append({...first, expectedVersion: 3});
  await repository.append({...next, expectedVersion: 3});
  assert.deepEqual(keys, [first.requestId, first.requestId, next.requestId]);
  const route = read("app/routes/_admin.settings.tsx");
  assert.ok(route.includes('form.set("requestId", crypto.randomUUID())'));
  assert.ok(route.split("await runtime.updateSpend({")[1].trimStart().startsWith('requestId: form.get("requestId")'));
  const sql = read("supabase/migrations/20261223212000_d01_klaviyo_spend_request.sql");
  assert.ok(sql.includes("unique index klaviyo_spend_update_request_once"));
  assert.ok(sql.includes("(workspace_id, install_generation, spend_request_id)"));
  let offset = -1;
  for (const statement of ["for update of connection", "period.spend_request_id = request_key",
    "return query select prior_period.id", "PROVIDER_CONNECTION_VERSION_CONFLICT",
    "insert into integrations.klaviyo_email_spend_periods"]) {
    const position = sql.indexOf(statement);
    assert.ok(position > offset, statement);
    offset = position;
  }
});

for (const [scenario, activeAccount] of [["D04.3", "DeF456"], ["D04.5", "AbC123"]]) {
  test(scenario + ": reject the old Settings form before using the new connection", async () => {
    const connectionId = "00000000-0000-4000-8000-000000000011";
    const installationAuthority = {
      authority: "shopify_installation_verified", status: "active",
      workspaceId: "00000000-0000-4000-8000-000000000010", installGeneration: 1,
    };
    const queries = [];
    const runtime = createKlaviyoOAuthRuntime({
      database: {async query(sql) {
        queries.push(sql);
        assert.match(sql, /load_provider_account_authority/);
        return {rows: [{
          connection_id: connectionId, accounts: [{id: activeAccount}],
          connected_at: new Date("2026-12-14T11:00:00Z"),
        }]};
      }},
      environment: {
        KLAVIYO_CLIENT_ID: "klaviyo-client", KLAVIYO_CLIENT_SECRET: "klaviyo-secret",
        KLAVIYO_OAUTH_REDIRECT_URI: "https://embedded.adstable.app/auth/klaviyo/callback",
      },
      tokenVault: {assertReady: async () => {}, store: async () => {}, take: async () => null, remove: async () => {}},
      fetchFn: async () => assert.fail("stale form must not contact Klaviyo"),
    });
    await assert.rejects(runtime.updateSpend({
      installationAuthority, estimatedSpend: "120", billingCurrency: "USD",
      requestId: "00000000-0000-4000-8000-000000000012",
      expected: {accountId: "AbC123", connectionId, connectedAt: "2026-12-14T10:00:00.000Z", version: 2},
    }), /KLAVIYO_SPEND_CONNECTION_CHANGED/);
    assert.equal(queries.length, 1);
  });
}
