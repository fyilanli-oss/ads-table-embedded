import assert from "node:assert/strict";
import test from "node:test";
import {projectChannelIntent, projectGoogleIntent} from "../app/lib/reporting/channel-intent.server.js";
import {handleGoogleConversionsRequest} from "../app/lib/reporting/google-conversions-request.server.js";
import {projectShopifyConversionsDraft} from "../app/lib/reporting/shopify-conversions-draft.server.js";

import {prepareDatasetWrite} from "../app/lib/database/dataset-storage.server.js";
import {readStoredDatasetSources} from "../app/lib/database/dataset-source-reader.server.js";
import {projectStoredKlaviyoDataset} from "../app/lib/providers/stored-klaviyo-dataset.server.js";
import {projectStoredGoogleDataset} from "../app/lib/providers/stored-dataset-projection.server.js";
import {datasetSourceBindingFixture} from "./fixtures/dataset-source-binding-fixture.js";

const channel = (overrides = {}) => ({
  table_name: "channel_intent", business_date: "2026-12-01",
  campaign_type: "SEARCH", root_entity_id: "100", root_entity_name: "Search",
  channel_id: "10", channel_name: "Bracelets", channel_type: "ad_group",
  source_currency: "TRY", source_timezone: "Europe/Istanbul",
  source_completeness: "complete", ...overrides,
});

const googleProof = {basis: "google_product_delivery", businessDate: "2026-12-01", usesProductCatalog: true};

test("the scoped report feeds Meta, Google and Klaviyo Intent to the same Shopify draft", async () => {
  const sendDay = "2026-11-30", day = "2026-12-01", domain = "store-a.myshopify.com", shopId = "gid://shopify/Shop/111";
  const workspaceId = "11111111-1111-4111-8111-111111111111";
  const installation = {workspace_id: workspaceId, installation_id: "9007199254740995",
    install_generation: "3", installation_status: "active", shop_id: shopId, shop_domain: domain};
  const scope = [workspaceId, installation.installation_id, 3, sendDay, day];
  const meta = channel({platform: "meta", campaign_type: "OUTCOME_SALES", channel_type: "ad",
    root_entity_name: "Meta", source_currency: "USD"});
  const google = channel({platform: "google_ads", campaign_type: "SHOPPING",
    root_entity_name: "Shopping", source_currency: "USD"});
  const klaviyo = channel({platform: "klaviyo", campaign_type: "campaign", channel_type: "campaign_message",
    business_date: sendDay, root_entity_name: "Campaign", source_currency: "USD"});
  const klaviyoProductId = "721";
  const klaviyoProduct = {campaignType: "campaign", campaignId: klaviyo.root_entity_id,
    channelId: klaviyo.channel_id, productId: klaviyoProductId};
  const reads = [];
  const request = new Request(`https://ads.example/api/reports/conversions?startDate=${sendDay}&endDate=${day}`,
    {headers: {authorization: "Bearer fixture-session"}});
  const authenticateAdmin = async () => ({
    sessionToken: {dest: `https://${domain}`},
    admin: {graphql: async () => Response.json({data: {shop: {id: shopId, myshopifyDomain: domain}}})},
  });
  let migrationReady = true;
  let catalogProofsAvailable = true;
  const database = {async query(sql, values) {
    if (/shopify\.(resolve_active_installation|load_active_installation_owner)\(/.test(sql)) {
      return {rows: [installation]};
    }
    assert.deepEqual(values, scope);
    reads.push(sql);
    if (sql.startsWith("select analytics.read_meta_product_intent_facts(")) {
      assert.equal(migrationReady, true);
      return {rows: [{intent: {status: "available", rows: ["lotus", "zirkon"].map((product_id, index) => ({
        business_date: day, source_timezone: meta.source_timezone, campaign_id: meta.root_entity_id,
        campaign_name: meta.root_entity_name, channel_id: meta.channel_id, product_id,
        counts: index === 0 ? {product_views: "7", add_to_cart: "2", checkout: "1", purchase: "1"}
          : {product_views: "3", add_to_cart: "1", checkout: "0", purchase: "0"},
      }))}}]};
    }
    assert.match(sql, /analytics\.read_conversions_facts.*meta_product_intent_ready/);
    return {rows: [{
      meta_product_intent_ready: migrationReady,
      meta: [
        {...meta, purchase: "99"},
        {...meta, table_name: "pd_facts", catalog_evidence: catalogProofsAvailable ? {basis: "meta_product_delivery", businessDate: day, usesProductCatalog: true} : null},
        ...["lotus", "zirkon"].map(native_product_id => ({...meta, table_name: "cpd_product_performance_facts",
          channel_resolution: "verified", native_product_id, ad_click: "2", spend_value: "10"})),
      ],
      google_ads: [{...google, table_name: "cpd_product_performance_facts", channel_resolution: "verified",
        native_product_id: "lotus", catalog_evidence: catalogProofsAvailable ? googleProof : null, product_context: {merchant_id: "2", feed_label: "US", language: "en"},
        ad_click: "3", spend_value: "12", intent_counts: {add_to_cart: "2", checkout: "1", purchase: "0"}}],
      klaviyo: [
        {...klaviyo, add_to_cart: "4", checkout: "2", purchase: "1"},
        {...klaviyo, table_name: "pd_facts", sales_quantity: "1", sales_value: "90"},
        {...klaviyo, business_date: day, table_name: "cpd_product_sales_facts", channel_resolution: "verified",
          native_sold_product_id: klaviyoProductId, sales_quantity: "1", sales_value: "90", intent_counts: {purchase: "1"}},
        {...klaviyo, business_date: day, table_name: "klaviyo_product_intent_clicks", coverage: "complete",
          rows: [{...klaviyoProduct, messageId: klaviyo.channel_id, clicks: "3"}]},
        ...[["add_to_cart","2"],["checkout","1"]].map(([metric,count]) => ({...klaviyo, business_date: day,
          table_name: "klaviyo_product_intent_events", metric, rows: [{...klaviyoProduct,count}]})),
      ],
    }]};
  }};
  const dependencies = {authenticateAdmin, database, includeAllProviders: true};
  const response = await handleGoogleConversionsRequest(request, dependencies);
  assert.equal(response.status, 200);
  const report = await response.json();
  assert.equal(reads.length, 2);
  assert.deepEqual(Object.keys(report.providers).sort(), ["google_ads", "klaviyo", "meta"]);
  for (const grain of ["product","channel"]) {
    assert.deepEqual(report.shopifyIntentDraft[grain].map(row => [row.platform,row.businessDate,row.productId,row.channelId,
      row.click,row.addToCart,row.checkout,row.purchase]), [
      ["google_ads",day,"lotus",google.channel_id,"3","2","1","0"],
      ["klaviyo",day,klaviyoProductId,klaviyo.channel_id,"3","2","1","1"],
    ]);
  }
  const draft = projectShopifyConversionsDraft(report);
  assert.equal(draft.unmatchedChannelIntent, undefined);
  assert.equal(draft.unmatchedProductIntent, undefined);
  const counts = draft.channel.filter(event => event.attributes.intent_purchase_count !== undefined)
    .map(({attributes: fields}) => [fields.platform,
      [fields.product_view_count, fields.add_to_cart_count, fields.checkout_count, fields.intent_purchase_count]]);
  assert.equal(counts.length, 3);
  assert.deepEqual(Object.fromEntries(counts), {
    Meta: [10, 3, 1, 1], "Google Ads": [undefined, 2, 1, 0], Klaviyo: [undefined, 4, 2, 1],
  });
  const klaviyoConversion = draft.channel.find(event => event.attributes.platform === "Klaviyo"
    && event.attributes.intent_purchase_count !== undefined);
  assert.equal(klaviyoConversion.businessDate, sendDay);
  assert.equal(klaviyoConversion.attributes.intent_purchase_count, 1);
  assert.equal(draft.product.filter(event => event.attributes.purchase_count === 0).length, 2);

  migrationReady = false;
  const oldReport = await (await handleGoogleConversionsRequest(request, dependencies)).json();
  assert.equal(reads.length, 3);
  assert.equal(oldReport.metaProductIntent.status, "pending_migration");
  assert.equal(oldReport.channelIntent.meta.rows[0].purchase, null);
  assert.deepEqual(oldReport.channelIntent.klaviyo, report.channelIntent.klaviyo);

  migrationReady = true;
  catalogProofsAvailable = false;
  const unproven = await (await handleGoogleConversionsRequest(request, dependencies)).json();
  assert.deepEqual(unproven.metaProductIntent, {status: "no_data", rows: []});
  assert.deepEqual(unproven.googleProductIntent, {status: "no_data", rows: []});
  const unprovenDraft = projectShopifyConversionsDraft(unproven);
  const catalogProducts = unprovenDraft.product.filter(event => event.attributes.platform !== "Klaviyo");
  assert.ok(catalogProducts.length > 0 && catalogProducts.every(event => event.attributes.purchase_count === undefined));
  const klaviyoProductEvent = unprovenDraft.product.find(event => event.attributes.platform === "Klaviyo");
  assert.equal(Object.hasOwn(klaviyoProductEvent.attributes, "conversion_purchase_count"), false);
  assert.equal(klaviyoProductEvent.attributes.purchase_count, 1);
});

test("rolls up native Channel event counts before calculating rates", () => {
  const view = projectChannelIntent("google_ads", [
    channel({click:"30", add_to_cart: "8", checkout: "2", purchase: "1.5"}),
    channel({click:"10", add_to_cart: "2", checkout: "2", purchase: "0.5"}),
    channel({table_name: "cpd_product_sales_facts", quantity_ordered: "90"}),
  ]);
  assert.deepEqual(view, {status: "available", rows: [{
    platform: "google_ads", businessDate: "2026-12-01", campaignType: "SEARCH", campaignId: "100",
    channelType: "ad_group", channelId: "10", currency: "TRY", sourceTimezone: "Europe/Istanbul",
    campaign: "Search", channelLabel: "Bracelets",
    click: "40", addToCart: "10", checkout: "4", purchase: "2", productViews: null,
    viewToCartRate: null, cartToCheckoutRate: "0.4", checkoutToPurchaseRate: "0.5", viewToPurchaseRate: null,
  }]});
});

test("preserves observed zero, partial rows and missing rates", () => {
  const {rows} = projectChannelIntent("meta", [
    channel({channel_type: "ad", add_to_cart: "5", checkout: "2", purchase: "1"}),
    channel({channel_type: "ad", add_to_cart: "6", checkout: "4", purchase: "3", source_completeness: "partial"}),
    channel({channel_type: "ad", channel_id: "11", add_to_cart: "0", checkout: "0", purchase: "0"}),
    channel({channel_type: "ad", channel_id: "12", add_to_cart: "2", checkout: null, purchase: null}),
  ]);
  assert.deepEqual(rows.map(row => [row.addToCart, row.checkout, row.purchase, row.cartToCheckoutRate, row.checkoutToPurchaseRate]), [
    [null, null, null, null, null], ["0", "0", "0", null, null], ["2", null, null, null, null],
  ]);
  assert.deepEqual(projectChannelIntent("meta", null), {status: "unavailable", rows: []});
  assert.deepEqual(projectChannelIntent("meta", []), {status: "no_data", rows: []});
  assert.deepEqual(projectChannelIntent("meta", [{table_name: "channel_intent_range_too_wide"}]),
    {status: "range_too_wide", rows: []});
});

test("encrypted Google Shopping and PMax Intent observations reach their product facts without changing performance", async () => {
  for (const shopifyMapping of [false, true]) {
    const fixture = await datasetSourceBindingFixture("google_ads", {googleProductIntent: true, shopifyMapping});
    const bundle = await readStoredDatasetSources(fixture);
    const projection = projectStoredGoogleDataset(bundle);
    const prepared = prepareDatasetWrite({
      owner: bundle.owner, rows: projection.rows, policy: fixture.policy, now: new Date().toISOString(),
    });
    const performance = prepared.body.rows.filter(({table}) => table === "cpd_product_performance_facts");
    assert.equal(performance.length, 1);
    const [{row}] = performance;
    assert.equal(row.campaign_type, shopifyMapping ? "PERFORMANCE_MAX" : "SHOPPING");
    assert.equal(row.channel_id, shopifyMapping ? null : "20");
    assert.equal(row.spend_value, "1.234567");
    assert.equal(row.click, "2");
    assert.equal(row.extension_schema_version, "eo07a-google-product-intent-v1");
    assert.deepEqual(row.metric_extensions, {add_to_cart: "2.5", checkout: "1", purchase: "0"});

    const intentPage = bundle.datasets.find(dataset => dataset.dataset === "product_performance").pages
      .find(page => page.family === (shopifyMapping ? "pmax_product_intent_daily" : "shopping_product_intent_daily"));
    assert.ok(row.provenance.sources.some(source => source.page_id === intentPage.ref.page_id));
    const facts = [{table_name: "cpd_product_performance_facts", ...row, catalog_evidence: row.provenance.catalog_evidence, intent_counts: row.metric_extensions}];
    const report = projectGoogleIntent(facts);
    assert.deepEqual(report.product.rows.map(row => [row.addToCart,row.checkout,row.purchase,row.productViews]), [["2.5","1","0",null]]);
    assert.equal(report.channel.rows.length, shopifyMapping ? 0 : 1);
  }
});

test("Google Channel Intent uses verified product sums, requires complete counts and preserves Search", () => {
  const product = (overrides = {}) => channel({
    table_name: "cpd_product_performance_facts", campaign_type: "SHOPPING", native_product_id: "one",
    channel_resolution: "verified", product_context: {merchant_id: "2", feed_label: "US"},
    catalog_evidence: googleProof, intent_counts: {add_to_cart: "3.5", checkout: "1", purchase: "0"}, ...overrides,
  });
  const shopping = product();
  const pmax = product({campaign_type: "PERFORMANCE_MAX", channel_type: "asset_group", channel_id: "10"});
  const nativeCatalog = channel({campaign_type: "SHOPPING", purchase: "99"});
  const search = channel({purchase: "4"});
  const rows = [shopping, product({native_product_id: "two", intent_counts: {add_to_cart: "2.5", checkout: "3"}}),
    pmax, {...pmax, native_product_id: "two"}, nativeCatalog, search];
  const result = projectGoogleIntent(rows);
  const fields = row => [row.campaignType,row.channelType,row.addToCart,row.checkout,row.purchase,row.coverage];
  assert.deepEqual(result.channel.rows.map(fields), [
    ["SHOPPING","ad_group","6","4",null,"partial"],
    ["PERFORMANCE_MAX","asset_group","7","2","0","complete"],
    ["SEARCH","ad_group",null,null,"4",undefined],
  ]);
  assert.equal(result.channel.rows[0].cartToCheckoutRate,"0.666667");
  assert.equal(result.channel.rows[0].checkoutToPurchaseRate,null);
  const unresolved = {...pmax, native_product_id: "three", channel_id: null, channel_resolution: "unresolved"};
  const partial = projectGoogleIntent([...rows, unresolved]);
  assert.deepEqual(fields(partial.channel.rows[1]), ["PERFORMANCE_MAX","asset_group",null,null,null,"partial"]);
  assert.ok(partial.product.rows.some(row => row.productId === "three" && row.channelId === null));
});

test("Google Product Intent requires current positive catalog evidence and rejects conflicting proof", () => {
  const base = channel({table_name: "cpd_product_performance_facts", campaign_type: "PERFORMANCE_MAX",
    channel_type: "asset_group", channel_resolution: "verified", native_product_id: "sku",
    product_context: {merchant_id: "2", feed_label: "US"}, intent_counts: {purchase: "1"}});
  const negative = {basis: "google_ad_product_data", businessDate: base.business_date, usesProductCatalog: false};
  const positive = {...base, catalog_evidence: googleProof};
  for (const rejected of [base, {...base, catalog_evidence: negative},
    {...base, catalog_evidence: {...googleProof, businessDate: "2026-11-30"}},
    {...positive, source_completeness: "partial"}, {...positive, campaign_type: "SEARCH"}]) {
    assert.deepEqual(projectGoogleIntent([rejected]).product, {status: "no_data", rows: []});
  }
  assert.equal(projectGoogleIntent([positive]).product.rows[0].purchase, "1");
  const contradictory = {...base, table_name: "pd_facts", catalog_evidence: negative};
  assert.deepEqual(projectGoogleIntent([positive, contradictory]).product, {status: "no_data", rows: []});
  const otherCampaign = {...contradictory, root_entity_id: "200"};
  assert.equal(projectGoogleIntent([positive, otherCampaign]).product.rows.length, 1);
});

test("Google Product Intent survives a complete multipart capture and stops on a missing package", async () => {
  const fixture = await datasetSourceBindingFixture("google_ads", {
    googleProductIntent: true, googleProducts: 40, googlePageSize: 5, googleStorageMaxBytes: 140000,
  });
  const bundle = await readStoredDatasetSources(fixture);
  const dataset = bundle.datasets.find(row => row.dataset === "product_performance");
  assert.ok(dataset.packageReceipts.length > 1);
  assert.equal(dataset.receipt.sourceState, "partial");
  const projection = projectStoredGoogleDataset(bundle);
  const {row} = projection.rows.find(({table}) => table === "cpd_product_performance_facts");
  assert.equal(row.source_completeness, "partial");
  assert.equal(row.extension_schema_version, "eo07a-google-product-intent-v1");
  const {product} = projectGoogleIntent([{table_name: "cpd_product_performance_facts", ...row, catalog_evidence: row.provenance.catalog_evidence, intent_counts: row.metric_extensions}]);
  assert.deepEqual(product, {status: "no_data", rows: []});
  await assert.rejects(() => readStoredDatasetSources({...fixture, batches: fixture.batches.slice(0,-1)}), /PACKAGE_INCOMPLETE/);
});

test("Klaviyo Channel Intent reads Message counts from Dataset, including historical Purchase-only rows", async () => {
  for (const purchaseOnly of [false,true]) {
    const fixture = await datasetSourceBindingFixture("klaviyo", {klaviyoDailyPurchaseOnly:purchaseOnly});
    const {rows} = projectStoredKlaviyoDataset(await readStoredDatasetSources(fixture));
    const {row:message} = rows.find(row=>row.table==="pd_facts");
    const fact = {...message, table_name:"channel_intent", campaign_type:message.root_entity_type,
      channel_id:message.entity_id, channel_type:message.entity_type, channel_name:message.entity_name};
    const channel = projectChannelIntent("klaviyo",[fact]);
    const [intent] = channel.rows;
    assert.equal(intent.channelType,"campaign_message");
    assert.equal(intent.purchase,"2.5");
    assert.equal(intent.productViews,null);
    assert.deepEqual([intent.addToCart,intent.checkout,intent.cartToCheckoutRate,intent.checkoutToPurchaseRate],
      purchaseOnly ? [null,null,null,null] : ["2.5","2.5","1","1"]);
    assert.equal(channel.status,purchaseOnly?"partial":"available");
  }
  const {rows} = projectChannelIntent("klaviyo",[channel({campaign_type:"flow",channel_type:"flow_message",
    add_to_cart:"4",checkout:"2",purchase:"1"})]);
  assert.equal(rows[0].checkoutToPurchaseRate,"0.5");
});
