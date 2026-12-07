import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {handleGoogleConversionsRequest} from "../app/lib/reporting/google-conversions-request.server.js";

const {PGlite} = await import(process.argv[2]);
const db = await PGlite.create();
const workspace = "11111111-1111-4111-8111-111111111111";
const shop = "gid://shopify/Shop/123";
const domain = "test.myshopify.com";
const connection = "22222222-2222-4222-8222-222222222222";
const day = "2026-12-01";
const path = "https://ads.example/api/reports/conversions/google?startDate=" + day + "&endDate=" + day;
const facts = `
  workspace_id uuid, installation_id bigint, installation_generation bigint, provider_connection_id uuid,
  platform text, platform_account_id text, canonical_reporting_account_id text, business_date date,
  campaign_type text, root_entity_type text, root_entity_id text, root_entity_name text,
  source_currency text, source_timezone text, source_completeness text, source_batch_id bigint,
  retain_until timestamptz, reporting_scope jsonb
`;
const row = `'${workspace}',1,1,'${connection}','google_ads','123','123','${day}'`;
const scope = `'USD','UTC','complete',1,'2099-01-01','{"conversion_scope":"normal","time_basis":"native_query_business_date"}'`;
const context = `'{"merchant_id":"12","feed_label":"US","language":"en"}'`;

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
    create schema analytics authorization adstable_owner;
    create schema evidence authorization adstable_owner;
    create schema app authorization adstable_owner;
    create schema shopify authorization adstable_owner;
    create schema privacy authorization adstable_owner;
    grant usage on schema analytics to adstable_runtime, anon;
    set role adstable_owner;
    alter default privileges in schema analytics grant execute on functions to adstable_refresh_dataset_runner;
    create table app.workspaces (id uuid,status text);
    create table shopify.installations (id bigint,workspace_id uuid,install_generation bigint,status text);
    create table privacy.deletion_runs (workspace_id uuid,install_generation bigint,status text);
    create table evidence.source_batches (
      id bigint,workspace_id uuid,installation_id bigint,installation_generation bigint,primary_source text,
      authority jsonb,storage_state text,handoff_state text,retain_until timestamptz,manifest jsonb
    );
    create function integrations.load_provider_account_authority(uuid,bigint,text)
      returns table(connection_id uuid,reporting_account_id text,accounts jsonb)
      language sql as $$select '${connection}'::uuid,'123'::text,
        '[{"id":"123","kind":"advertiser","reporting_eligible":true}]'::jsonb where $1 = '${workspace}' and $2 = 1 and $3 = 'google_ads'$$;
    create table analytics.pd_facts (${facts},parent_entity_id text,entity_type text,
      parent_entity_type text,spend_value numeric,purchase numeric,purchase_value numeric);
    create table analytics.cpd_product_performance_facts (${facts},channel_id text,channel_type text,
      channel_resolution text,native_product_id text,product_context jsonb,spend_value numeric);
    create table analytics.cpd_product_sales_facts (${facts},channel_id text,channel_type text,
      channel_resolution text,native_sold_product_id text,product_context jsonb,sales_quantity numeric,sales_value numeric);
    insert into app.workspaces values ('${workspace}','active');
    insert into shopify.installations values (1,'${workspace}',1,'active');
    insert into evidence.source_batches values
      (1,'${workspace}',1,1,'google_ads','{"connectionId":"${connection}","accountId":"123"}','committed','consumed','2099-01-01','{}');
    insert into analytics.pd_facts values (${row},'SEARCH','campaign','100','Search',${scope},'10','ad','ad_group',40,2,90);
    insert into analytics.cpd_product_performance_facts values
      (${row},'SHOPPING','campaign','200','Shopping',${scope},'20','ad_group','verified','A',${context},30),
      (${row},'PERFORMANCE_MAX','campaign','300','PMax',${scope},null,null,'unresolved','B',${context},20);
    insert into analytics.cpd_product_sales_facts values
      (${row},'SHOPPING','campaign','200','Shopping',${scope},'20','ad_group','verified','A',${context},3,100),
      (${row},'PERFORMANCE_MAX','campaign','300','PMax',${scope},null,null,'unresolved','B',${context},2,60);
    reset role;
  `);
  await db.exec(await readFile(new URL("../supabase/migrations/20261207170403_eo06a_google_conversions_read.sql", import.meta.url), "utf8"));
  const invoke = async () => {
    const database = {query: async (sql, args) => {
      if (sql.includes("shopify.resolve_active_installation")) return {rows: [
        {workspace_id: workspace, install_generation: "1", installation_status: "active"},
      ]};
      if (sql.includes("shopify.load_active_installation_owner")) return {rows: [
        {workspace_id: workspace, install_generation: "1", installation_id: "1", installation_status: "active", shop_id: shop, shop_domain: domain},
      ]};
      return db.query(sql, args);
    }};
    const authenticateAdmin = async () => ({sessionToken: {dest: "https://" + domain},
      admin: {graphql: async () => Response.json({data: {shop: {id: shop, myshopifyDomain: domain}}})}});
    return handleGoogleConversionsRequest(new Request(path, {headers: {authorization: "Bearer mock-session"}}),
      {authenticateAdmin, database});
  };

  await db.exec("set role adstable_runtime");
  const response = await invoke();
  assert.equal(response.status, 200);
  const report = await response.json();
  const channels = new Map(report.channel.map(x => [x.campaignType, [x.channelId, x.channelLabel, x.spend, x.purchase, x.sales, x.roas]]));
  assert.deepEqual(channels.get("SEARCH"), ["10", null, "40", "2", "90", "2.25"]);
  assert.deepEqual(channels.get("SHOPPING"), ["20", null, "30", "3", "100", "3.333333"]);
  assert.deepEqual(channels.get("PERFORMANCE_MAX"), [null, "Asset Group belirsiz", "20", "2", "60", null]);
  assert.equal(report.product.find(x => x.campaignType === "SEARCH").product, "Unknown");
  assert.equal(report.product.find(x => x.campaignType === "SEARCH").spend, null);
  assert.deepEqual(report.product.filter(x => x.productId !== null).map(x => x.productId).sort(), ["A", "B"]);

  await db.exec("reset role; set role anon");
  await assert.rejects(db.query("select analytics.read_google_conversions_facts($1,1,1,$2,$2)", [workspace, day]), {code: "42501"});
  await db.exec("reset role");
  await db.query("insert into privacy.deletion_runs values ($1,1,'pending')", [workspace]);
  await db.exec("set role adstable_runtime");
  assert.equal((await invoke()).status, 403);
  process.stdout.write("Google Conversions SQL and route verified in isolated PostgreSQL\n");
} finally {
  await db.close();
}
