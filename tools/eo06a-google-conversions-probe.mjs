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
const metaRow = `'${workspace}',1,1,'${connection}','meta','act_123','act_123','${day}'`;
const klaviyoRow = `'${workspace}',1,1,'${connection}','klaviyo','account-1',null,'${day}'`;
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
      language sql as $mock$select '${connection}'::uuid,
        case $3 when 'google_ads' then '123' when 'meta' then 'act_123' end,
        case $3
          when 'google_ads' then '[{"id":"123","kind":"advertiser","reporting_eligible":true}]'::jsonb
          when 'meta' then '[{"id":"act_123","kind":"advertiser","reporting_eligible":true}]'::jsonb
          else '[{"id":"account-1","kind":"account","status":"active","reporting_eligible":true}]'::jsonb
        end where $1 = '${workspace}' and $2 = 1$mock$;
    create table analytics.pd_facts (${facts},parent_entity_id text,entity_type text,
      parent_entity_type text,spend_value numeric,purchase numeric,purchase_value numeric);
    create table analytics.cpd_product_performance_facts (${facts},channel_id text,channel_type text,
      channel_resolution text,native_product_id text,product_context jsonb,spend_value numeric);
    create table analytics.cpd_product_sales_facts (${facts},channel_id text,channel_type text,
      channel_resolution text,native_sold_product_id text,product_context jsonb,sales_quantity numeric,sales_value numeric,native_sales_metrics jsonb);
    insert into app.workspaces values ('${workspace}','active');
    insert into shopify.installations values (1,'${workspace}',1,'active');
    insert into evidence.source_batches values
      (1,'${workspace}',1,1,'google_ads','{"connectionId":"${connection}","accountId":"123"}','committed','consumed','2099-01-01','{}'),
      (2,'${workspace}',1,1,'meta','{"connectionId":"${connection}","accountId":"act_123"}','committed','consumed','2099-01-01','{}'),
      (3,'${workspace}',1,1,'klaviyo','{"connectionId":"${connection}","accountId":"account-1"}','committed','consumed','2099-01-01','{}');
    insert into analytics.pd_facts values
      (${row},'SEARCH','campaign','100','Search',${scope},'10','ad','ad_group',40,2,90),
      (${metaRow},null,'campaign','400','Meta',${scope.replace("'complete',1","'complete',2")},'30','ad','adset',20,2,80),
      (${klaviyoRow},null,'campaign','500','Klaviyo',${scope.replace("'complete',1","'complete',3")},'50','campaign_message','campaign',null,1,80);
    alter table analytics.pd_facts add column entity_id text;
    update analytics.pd_facts set entity_id = parent_entity_id;
    insert into analytics.cpd_product_performance_facts values
      (${row},'SHOPPING','campaign','200','Shopping',${scope},'20','ad_group','verified','A',${context},30),
      (${row},'PERFORMANCE_MAX','campaign','300','PMax',${scope},null,null,'unresolved','B',${context},20),
      (${metaRow},null,'campaign','400','Meta',${scope.replace("'complete',1","'complete',2")},'30','ad','verified','C','{}',20);
    insert into analytics.cpd_product_sales_facts values
      (${row},'SHOPPING','campaign','200','Shopping',${scope},'20','ad_group','verified','A',${context},3,100,'{}'),
      (${row},'PERFORMANCE_MAX','campaign','300','PMax',${scope},null,null,'unresolved','B',${context},2,60,'{}'),
      (${metaRow},null,'campaign','400','Meta',${scope.replace("'complete',1","'complete',2")},'30','ad','verified','C','{}',null,80,'{"meta_purchase_event_count":"2"}'),
      (${klaviyoRow},null,'campaign','500','Klaviyo',${scope.replace("'complete',1","'complete',3")},'50','campaign_message','verified','D','{}',3,80,'{}');
    alter table analytics.pd_facts add column ad_click numeric, add column impression numeric;
    alter table analytics.cpd_product_performance_facts add column click numeric;
    update analytics.cpd_product_performance_facts set click = 10;
    update analytics.pd_facts set ad_click = 10 where platform = 'meta';
    update analytics.pd_facts set impression = 3000,
      reporting_scope = reporting_scope || '{"native_breakdowns":{"provider_medium":"email"}}' where platform = 'klaviyo';
    insert into analytics.pd_facts select workspace_id, installation_id, installation_generation, provider_connection_id,
      platform, platform_account_id, canonical_reporting_account_id, business_date, campaign_type,
      'flow', '501', 'Flow', source_currency, source_timezone, source_completeness, source_batch_id,
      retain_until, reporting_scope, parent_entity_id, 'flow_message', 'flow', null, 1, 40, '51', null, 1000
      from analytics.pd_facts where platform = 'klaviyo';
    create table integrations.klaviyo_email_spend_periods (
      connection_id uuid, provider_account_id text, workspace_id uuid, install_generation bigint,
      source_currency text, effective_from date, estimated_30_day_email_spend numeric(10,2));
    insert into integrations.klaviyo_email_spend_periods values
      ('${connection}', 'account-1','${workspace}',1,'USD','2026-11-30',3000),
      ('${connection}', 'other','${workspace}',1,'USD','2026-12-01',9000),
      ('${connection}', 'account-1','${workspace}',1,'USD','2026-12-02',6000);
    reset role;
  `);
  await db.exec(await readFile(new URL("../supabase/migrations/20261207170403_eo06a_google_conversions_read.sql", import.meta.url), "utf8"));
  await db.exec(`
    alter table analytics.pd_facts add column provenance jsonb;
    alter table analytics.cpd_product_performance_facts add column provenance jsonb;
    alter table analytics.cpd_product_sales_facts add column provenance jsonb;
  `);
  if (process.argv.includes("--google-development-scope")) {
    const getMigration = name => readFile(new URL("../supabase/migrations/" + name, import.meta.url), "utf8");
    const definition = (sql, name) => {
      const start = sql.indexOf("create or replace function " + name + "(");
      const end = sql.indexOf("$fn$;", sql.indexOf("as $fn$", start) + "as $fn$".length);
      assert.ok(start >= 0 && end > start, name);
      return sql.slice(start, end + "$fn$;".length);
    };
    const raw = await getMigration("20261122095213_eo05_google_daily_query_plan.sql");
    const writing = await getMigration("20261125153035_eo06d_google_daily_report_replacement.sql");
    await db.exec("create schema identity authorization adstable_owner");
    await db.exec("set role adstable_owner");
    await db.exec("create table identity.product_identity_mappings (id bigint); create table analytics.fx_rates (id bigint)");
    await db.exec(definition(raw, "evidence.commit_google_dataset_source"));
    await db.exec(definition(writing, "analytics.validate_dataset_fact"));
    await db.exec("reset role");
    const read = provider => db.query("select analytics.read_conversions_facts($1,1,1,$2,$2,$3) as facts", [workspace, day, provider]);
    const unaffected = await Promise.all(["meta", "klaviyo"].map(read));
    await db.exec("alter table analytics.cpd_product_performance_facts add column extension_schema_version text, add column metric_extensions jsonb");
    const migration = await getMigration("20261215090445_eo07a_google_development_scope.sql");
    await db.exec(migration);
    await db.exec(migration);
    assert.deepEqual(await Promise.all(["meta", "klaviyo"].map(read)), unaffected);
    const proof = JSON.stringify({basis: "google_search_campaign_feed", usesProductCatalog: true, businessDate: day, sourcePageId: "1"});
    await db.query("update analytics.cpd_product_performance_facts set extension_schema_version = $1, metric_extensions = $2 where platform = 'google_ads'", ["eo07a-google-product-intent-v1", {purchase: "2.5"}]);
    await db.query("update analytics.pd_facts set provenance = jsonb_build_object('catalog_evidence', $1::jsonb) where platform = 'google_ads'", [proof]);
    await db.exec(`
      insert into analytics.cpd_product_sales_facts values
        (${row},'SEARCH','campaign','100','Search',${scope},'10','ad_group','verified','verified-product',${context},2,90,'{}',
          jsonb_build_object('catalog_evidence', '${proof}'::jsonb)),
        (${row},'SEARCH','campaign','100','Search',${scope},'10','ad_group','verified','unverified-product',${context},1,15,'{}','{}');
    `);
    await db.exec("set role adstable_runtime");
    const google = (await read("google_ads")).rows[0].facts;
    assert.deepEqual(google.filter(x => x.campaign_type === "SEARCH").map(x => [x.table_name, x.native_sold_product_id, x.sales_quantity, x.sales_value]),
      [["pd_facts", null, "2", "90"], ["cpd_product_sales_facts", "verified-product", "2", "90"]]);
    assert.deepEqual(google.filter(x => x.table_name === "cpd_product_performance_facts").map(x => x.intent_counts.purchase), ["2.5", "2.5"]);
    await db.exec("reset role");
    assert.deepEqual(await Promise.all(["meta", "klaviyo"].map(read)), unaffected);
    console.log("GOOGLE_DEVELOPMENT_SCOPE_PASS");
  } else {
    await db.exec(await readFile(new URL("../supabase/migrations/20261208172000_eo06_report_catalog_evidence.sql", import.meta.url), "utf8"));
    const invoke = async (includeAllProviders = false) => {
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
        {authenticateAdmin, database, includeAllProviders});
    };

    await db.exec("set role adstable_runtime");
    const response = await invoke();
    assert.equal(response.status, 200);
    const report = await response.json();
    const channels = new Map(report.channel.map(x => [x.campaignType, [x.channelId, x.channelLabel, x.spend, x.purchase, x.sales, x.roas]]));
    assert.deepEqual(channels.get("SEARCH"), ["10", null, "40", "2", "90", "2.25"]);
    assert.deepEqual(channels.get("SHOPPING"), ["20", null, "30", null, "100", "3.333333"]);
    assert.deepEqual(channels.get("PERFORMANCE_MAX"), [null, "Asset Group belirsiz", "20", null, "60", null]);
    assert.equal(report.product.some(x => x.campaignType === "SEARCH"), false);
    assert.equal(report.channel.find(x => x.campaignType === "SHOPPING").salesAfterSpend, "70");
    assert.deepEqual(report.metricColumns.slice(-3).map(column => column.label), ["Sales", "Sales After Spend", "ROAS"]);
    assert.deepEqual(report.charts.channel.points, [{businessDate: day, currency: "USD", salesAfterSpend: "160"}]);
    assert.deepEqual(report.product.filter(x => x.productId !== null).map(x => x.productId).sort(), ["A", "B"]);

    const combined = await (await invoke(true)).json();
    assert.deepEqual(combined.providers, {google_ads: "available", meta: "available", klaviyo: "available"});
    assert.equal(combined.channel.find(item => item.campaignId === "100").catalogUsage, "unknown");
    assert.equal(combined.product.find(item => item.platform === "meta").catalogUsage, "catalog");
    for (const [platform, expectedProduct, expectedChannel] of [
      ["meta", ["C", "2", "80", "20"], ["2", "80", "20", "4"]],
      ["klaviyo", ["D", null, "80", null], ["1", "80", "75", "1.066667"]],
    ]) {
      const product = combined.product.find(row => row.platform === platform);
      const channel = combined.channel.find(row => row.platform === platform);
      assert.deepEqual([product.productId, product.purchase, product.sales, product.spend], expectedProduct);
      assert.deepEqual([channel.purchase, channel.sales, channel.spend, channel.roas], expectedChannel);
    }

    assert.equal(combined.dataReadiness.klaviyo.label, "Gerçek veri kabulü bekliyor");
    assert.deepEqual(combined.totals.product[0],
      {currency: "USD", click: "30", spend: "170", purchase: "4", sales: "360", quantityOrdered: "8", salesAfterSpend: null, cpc: null, roas: null});
    assert.deepEqual(combined.totals.channel[0],
      {currency: "USD", click: "30", spend: "210", purchase: "6", sales: "450", quantityOrdered: "8",
        salesAfterSpend: "240", salesAfterSpendEstimated: true, cpc: null, roas: null});
    const flow = combined.channel.find(row => row.campaignType === "flow");
    assert.equal(flow.spend, "25");
    assert.deepEqual(flow.products.map(row => [row.product, row.spend, row.purchase]), [["Unknown", "25", "1"]]);
    assert.equal(combined.channel.find(row => row.campaignType === "SHOPPING").cpc, "3");
    assert.equal(combined.product.find(row => row.productId === "D").quantityOrdered, "3");
    assert.equal(combined.product.find(row => row.productId === "D").salesAfterSpend, null);
    assert.equal(combined.channel.find(row => row.platform === "klaviyo" && row.campaignType === "campaign").salesAfterSpend, "5");
    assert.equal(combined.channel.find(row => row.platform === "meta" && row.catalogUsage === "catalog").salesAfterSpend, "60");
    assert.equal(combined.charts.product.points[0].salesAfterSpend, null);

    await db.exec("reset role; set role anon");
    await assert.rejects(db.query("select analytics.read_conversions_facts($1,1,1,$2,$2,'google_ads')", [workspace, day]), {code: "42501"});
    await db.exec("reset role");
    await db.query("insert into privacy.deletion_runs values ($1,1,'pending')", [workspace]);
    await db.exec("set role adstable_runtime");
    assert.equal((await invoke()).status, 403);
    process.stdout.write("Google Conversions SQL and route verified in isolated PostgreSQL\n");
  }
} finally {
  await db.close();
}
