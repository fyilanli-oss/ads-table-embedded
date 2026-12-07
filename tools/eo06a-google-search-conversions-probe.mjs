import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {handleGoogleSearchConversionsRequest} from "../app/lib/reporting/google-search-conversions-request.server.js";

const {PGlite} = await import(process.argv[2]);
const db = await PGlite.create();
const workspace = "11111111-1111-4111-8111-111111111111";
const otherWorkspace = "22222222-2222-4222-8222-222222222222";
const connection = "33333333-3333-4333-8333-333333333333";
const otherConnection = "44444444-4444-4444-8444-444444444444";
const args = [workspace, 1, 1, connection, "123", "2026-12-01", "2026-12-02"];
const sql = "select * from analytics.read_google_search_conversions($1,$2,$3,$4,$5,$6,$7)";
const migration = "../supabase/migrations/20261207135150_eo06a_google_search_conversions_read.sql";

try {
  await db.exec(`
    create role adstable_owner;
    create role adstable_runtime;
    create role adstable_refresh_coordinator;
    create role adstable_refresh_dataset_runner;
    create role anon;
    create role authenticated;
    create role service_role;
    create schema integrations authorization adstable_owner;
    grant usage on schema integrations to adstable_runtime;
    create schema analytics authorization adstable_owner;
    create schema evidence authorization adstable_owner;
    create schema app authorization adstable_owner;
    create schema shopify authorization adstable_owner;
    create schema privacy authorization adstable_owner;
    grant usage on schema analytics to adstable_runtime, anon, authenticated,
      service_role, adstable_refresh_coordinator, adstable_refresh_dataset_runner;
    set role adstable_owner;
    alter default privileges in schema analytics grant execute on functions to adstable_refresh_dataset_runner;
    create table app.workspaces (id uuid, status text);
    create table shopify.installations (id bigint, workspace_id uuid, install_generation bigint, status text);
    create table privacy.deletion_runs (workspace_id uuid, install_generation bigint, status text);
    create table evidence.source_batches (
      id bigint, workspace_id uuid, installation_id bigint, installation_generation bigint,
      primary_source text, storage_state text, handoff_state text, source_state text, retain_until timestamptz, manifest jsonb
    );
    create table analytics.pd_facts (
      workspace_id uuid, installation_id bigint, installation_generation bigint, provider_connection_id uuid,
      platform text, platform_account_id text, canonical_reporting_account_id text, business_date date,
      root_entity_type text, root_entity_id text, root_entity_name text, parent_entity_type text,
      parent_entity_id text, parent_entity_name text, entity_type text, campaign_type text, reporting_scope jsonb,
      source_currency text, source_timezone text, source_completeness text, spend_value numeric,
      purchase numeric, purchase_value numeric, source_batch_id bigint, retain_until timestamptz
    );
    alter table analytics.pd_facts enable row level security;
    alter table analytics.pd_facts force row level security;
    create policy owner_only on analytics.pd_facts to adstable_owner using (true);
    insert into app.workspaces values ('${workspace}', 'active'), ('${otherWorkspace}', 'active');
    insert into shopify.installations values (1, '${workspace}', 1, 'active'), (2, '${otherWorkspace}', 1, 'active');
    insert into evidence.source_batches values
      (10, '${workspace}', 1, 1, 'google_ads', 'committed', 'consumed', 'complete', '2099-01-01', '{}'),
      (11, '${workspace}', 1, 1, 'google_ads', 'committed', 'pending', 'complete', '2099-01-01', '{}'),
      (12, '${workspace}', 1, 1, 'google_ads', 'committed', 'consumed', 'complete', '2099-01-01', '{"privacyRedacted":true}'),
      (13, '${workspace}', 1, 1, 'google_ads', 'committed', 'consumed', 'complete', '2099-01-01', '{"datasetReconciliationMismatch":true}'),
      (14, '${workspace}', 1, 1, 'google_ads', 'committed', 'consumed', 'complete', '2000-01-01', '{}'),
      (10, '${otherWorkspace}', 2, 1, 'google_ads', 'committed', 'consumed', 'complete', '2099-01-01', '{}');
    insert into analytics.pd_facts
    select w::uuid, installation, 1, conn::uuid, 'google_ads', account, account,
      d::date, 'campaign', '2', 'Search', 'ad_group', ad_group, 'Bracelets', 'ad', campaign_type,
      '{"conversion_scope":"normal","time_basis":"native_query_business_date"}', currency, 'UTC',
      completeness, spend, purchase, sales, batch, '2099-01-01'
    from (values
      ('${workspace}',1,'${connection}','123','2026-12-01','3','SEARCH','USD','complete',30,1,25,10),
      ('${workspace}',1,'${connection}','123','2026-12-01','3','SEARCH','USD','complete',20,0,0,10),
      ('${workspace}',1,'${connection}','123','2026-12-02','3','SEARCH','USD','complete',30,1,75,10),
      ('${workspace}',1,'${connection}','123','2026-12-01','3','SEARCH','EUR','complete',10,1,20,10),
      ('${workspace}',1,'${connection}','123','2026-12-01','4','SEARCH','USD','complete',15,0,0,10),
      ('${workspace}',1,'${connection}','123','2026-12-01','5','SEARCH','USD','complete',15,null,null,10),
      ('${workspace}',1,'${connection}','123','2026-12-01','6','SEARCH','USD','partial',15,1,25,10),
      ('${workspace}',1,'${connection}','123','2026-12-01','7','SEARCH','USD','complete',0,1,25,10),
      ('${workspace}',1,'${connection}','123','2026-12-01','3','SHOPPING','USD','complete',999,9,999,10),
      ('${workspace}',1,'${connection}','456','2026-12-01','3','SEARCH','USD','complete',999,9,999,10),
      ('${workspace}',1,'${otherConnection}','123','2026-12-01','3','SEARCH','USD','complete',999,9,999,10),
      ('${otherWorkspace}',2,'${connection}','123','2026-12-01','3','SEARCH','USD','complete',999,9,999,10),
      ('${workspace}',1,'${connection}','123','2026-12-01','3','SEARCH','USD','complete',999,9,999,11),
      ('${workspace}',1,'${connection}','123','2026-12-01','3','SEARCH','USD','complete',999,9,999,12),
      ('${workspace}',1,'${connection}','123','2026-12-01','3','SEARCH','USD','complete',999,9,999,13),
      ('${workspace}',1,'${connection}','123','2026-12-01','3','SEARCH','USD','complete',999,9,999,14),
      ('${workspace}',1,'${connection}','123','2026-11-30','3','SEARCH','USD','complete',999,9,999,10)
    ) v(w,installation,conn,account,d,ad_group,campaign_type,currency,completeness,spend,purchase,sales,batch);
    create table integrations.fixture_binding (workspace_id uuid, connection_id uuid, account_id text, accounts jsonb);
    insert into integrations.fixture_binding values
      ('${workspace}', '${connection}', '123', '[{"id":"123","kind":"advertiser","reporting_eligible":true}]'),
      ('${otherWorkspace}', '${connection}', '123', '[{"id":"123","kind":"manager","reporting_eligible":true}]');
    create function integrations.load_provider_account_authority(uuid,bigint,text)
      returns table (connection_id uuid, reporting_account_id text, accounts jsonb)
      language sql stable security definer set search_path = '' as $fixture$
        select b.connection_id, b.account_id, b.accounts from integrations.fixture_binding b
        where b.workspace_id = $1 and $2 = 1 and $3 = 'google_ads'
      $fixture$
    reset role;
  `);
  await db.exec(await readFile(new URL(migration, import.meta.url), "utf8"));

  for (const role of ["anon", "authenticated", "service_role", "adstable_refresh_coordinator", "adstable_refresh_dataset_runner"]) {
    await db.exec("set role " + role);
    await assert.rejects(db.query(sql, args), {code: "42501"});
  }
  await db.exec("set role adstable_runtime");
  await assert.rejects(db.query("select * from analytics.pd_facts"), {code: "42501"});
  const {rows} = await db.query(sql, args);
  function metrics(group, currency = "USD", level = "channel") {
    const row = rows.find(candidate => candidate.ad_group_id === group && candidate.currency === currency
      && candidate.row_level === level);
    assert.ok(row);
    return [row.spend, row.purchase, row.sales, row.roas, row.coverage, row.product, row.counts_toward_total];
  }
  assert.equal(rows.length, 12);
  assert.deepEqual(metrics("3"), ["80", "2", "100", "1.250000", "complete", null, true]);
  assert.deepEqual(metrics("3", "USD", "product"), [null, "2", "100", null, "complete", "Unknown", false]);
  assert.deepEqual(metrics("3", "EUR"), ["10", "1", "20", "2.000000", "complete", null, true]);
  assert.deepEqual(metrics("4"), ["15", "0", "0", "0.000000", "complete", null, true]);
  assert.deepEqual(metrics("5"), ["15", null, null, null, "partial", null, true]);
  assert.deepEqual(metrics("6"), ["15", "1", "25", null, "partial", null, true]);
  assert.deepEqual(metrics("7"), ["0", "1", "25", null, "complete", null, true]);
  await assert.rejects(db.query(sql, [otherWorkspace, ...args.slice(1)]), /SCOPE_UNAVAILABLE/);
  await assert.rejects(db.query(sql, [...args.slice(0, 6), "2027-05-01"]), /RANGE_INVALID/);
  async function reportThroughApi(other = false) {
    const domain = other ? "shop-b.myshopify.com" : "shop-a.myshopify.com";
    const shopId = other ? "gid://shopify/Shop/222" : "gid://shopify/Shop/111";
    const tenant = other ? otherWorkspace : workspace;
    const dependencies = {
      authenticateAdmin: async () => ({sessionToken: {dest: "https://" + domain},
        admin: {graphql: async () => Response.json({data: {shop: {id: shopId, myshopifyDomain: domain}}})}}),
      database: {query(sql, parameters) {
        if (sql.includes("shopify.resolve_active_installation(")) {
          assert.deepEqual(parameters, [shopId, domain]);
          return {rows: [{workspace_id: tenant, install_generation: "1", installation_status: "active"}]};
        }
        if (sql.includes("shopify.load_active_installation_owner(")) {
          assert.deepEqual(parameters, [tenant, 1, shopId, domain]);
          return {rows: [{workspace_id: tenant, installation_id: other ? "2" : "1", install_generation: "1",
            installation_status: "active", shop_id: shopId, shop_domain: domain}]};
        }
        return db.query(sql, parameters);
      }},
    };
    return handleGoogleSearchConversionsRequest(new Request(
      "https://ads.example/api/reports/conversions/google-search?startDate=2026-12-01&endDate=2026-12-02",
      {headers: {authorization: "Bearer mock-session"}},
    ), dependencies);
  }
  const response = await reportThroughApi();
  assert.equal(response.status, 200);
  const apiRows = (await response.json()).rows;
  assert.equal(apiRows.length, 12);
  assert.deepEqual(apiRows.filter(row => row.adGroupId === "3" && row.currency === "USD")
    .map(row => [row.level, row.purchase, row.sales, row.roas, row.countsTowardTotal]),
  [["channel", "2", "100", "1.250000", true], ["product", "2", "100", null, false]]);
  assert.equal((await reportThroughApi(true)).status, 409);
  await db.exec("reset role");
  await db.query("insert into privacy.deletion_runs values ($1,1,'running')", [workspace]);
  await db.exec("set role adstable_runtime");
  await assert.rejects(db.query(sql, args), /SCOPE_UNAVAILABLE/);
  process.stdout.write("Google Search Conversions SQL probe passed.\n");
} finally {
  await db.close();
}
