import assert from "node:assert/strict";
import test from "node:test";
import {projectGoogleIntent} from "../app/lib/reporting/channel-intent.server.js";
import {projectOtherConversionFacts} from "../app/lib/reporting/meta-klaviyo-conversions.server.js";
import {projectShopifyIntentDraft} from "../app/lib/reporting/shopify-intent-draft.server.js";

const day = "2026-12-15";
const proof = {basis: "google_product_delivery", businessDate: day, usesProductCatalog: true};
const base = {business_date: day, source_currency: "USD", source_timezone: "UTC", source_completeness: "complete"};
const nativeFields = row => [row.click, row.addToCart, row.checkout, row.purchase];
const ratios = row => [row.clickToCartRate, row.cartToCheckoutRate, row.checkoutToPurchaseRate];

function googleProduct(campaignType, id, counts, overrides = {}) {
  const shopping = campaignType === "SHOPPING";
  return {...base, platform: "google_ads", campaign_type: campaignType,
    root_entity_id: shopping ? "1" : "2", root_entity_name: shopping ? "Shopping" : "PMax",
    channel_id: shopping ? "11" : "22", channel_name: shopping ? "Ad Group" : "Asset Group",
    channel_type: shopping ? "ad_group" : "asset_group", channel_resolution: "verified",
    table_name: "cpd_product_performance_facts", native_product_id: id,
    catalog_evidence: proof, product_context: {merchant_id: "10", feed_label: "US", language: "en"},
    intent_counts: counts, ad_click: "10", ...overrides};
}

function draft(google, klaviyo = []) {
  return projectShopifyIntentDraft({
    googleIntent: projectGoogleIntent(google, {resolvePmaxIntentGroup: true}),
    klaviyoProducts: projectOtherConversionFacts("klaviyo", klaviyo).product,
    klaviyoFacts: klaviyo,
  });
}

test("Google mixed Intent excludes both Search paths and keeps Shopping and PMax", () => {
  const counts={add_to_cart:"4",checkout:"2",purchase:"1"};
  const search=[true,false].map((feed,i)=>({...base,table_name:"channel_intent",campaign_type:"SEARCH",
    root_entity_id:String(5+i),channel_type:"ad_group",channel_id:String(50+i),click:"10",...counts,
    catalog_evidence:{basis:feed?"google_search_campaign_feed":"google_ad_product_data",businessDate:day,usesProductCatalog:feed}}));
  const source=[googleProduct("SHOPPING","101",counts),googleProduct("PERFORMANCE_MAX","201",counts),...search];
  const result=draft(source);
  const intent=projectGoogleIntent(source,{resolvePmaxIntentGroup:true});
  const direct=projectShopifyIntentDraft({googleIntent:{...intent,product:{...intent.product,
    rows:[...intent.product.rows,...search.map((ad,i)=>({...intent.product.rows[i],campaignType:"SEARCH",
      campaignId:ad.root_entity_id,channelId:ad.channel_id}))]}},klaviyoProducts:[]});
  assert.deepEqual(direct,result);
  for(const level of ["product","channel"]){
    assert.deepEqual(result[level].map(r=>r.channelId),["11","22"]);
    for(const r of result[level]){
      assert.deepEqual(nativeFields(r),["10","4","2","1"]);
      assert.deepEqual(ratios(r),["0.4","0.5","0.5"]);
      assert.ok(["101","201"].includes(r.productId));
    }
    assert.deepEqual(draft(search)[level],[]);
  }
});

test("Google Shopping and PMax Intent keep products with no sales or spend and sum product counts by channel", () => {
  const rows = [
    googleProduct("SHOPPING", "101", {add_to_cart: "5", checkout: "2", purchase: "0"}),
    googleProduct("SHOPPING", "102", {add_to_cart: "7", checkout: "4", purchase: "2"}),
    googleProduct("PERFORMANCE_MAX", "201", {add_to_cart: "3.5", checkout: "1", purchase: "1"}),
    googleProduct("PERFORMANCE_MAX", "202", {add_to_cart: "1.5", checkout: "1", purchase: "0"}),
    {...base, table_name: "channel_intent", campaign_type: "SEARCH", root_entity_id: "3", root_entity_name: "Search",
      channel_id: "33", channel_name: "Search Group", channel_type: "ad_group", click: "30", add_to_cart: "9", checkout: "3", purchase: "1"},
  ];
  const result = draft(rows);
  assert.deepEqual(result.product.map(row => [row.productId, nativeFields(row), ratios(row)]), [
    ["101", ["10", "5", "2", "0"], ["0.5", "0.4", "0"]],
    ["102", ["10", "7", "4", "2"], ["0.7", "0.571429", "0.5"]],
    ["201", ["10", "3.5", "1", "1"], ["0.35", "0.285714", "1"]],
    ["202", ["10", "1.5", "1", "0"], ["0.15", "0.666667", "0"]],
  ]);
  assert.deepEqual(result.channel.map(row => [row.channelId, row.productId, nativeFields(row)]), [
    ["11", "101", ["10", "5", "2", "0"]], ["11", "102", ["10", "7", "4", "2"]],
    ["22", "201", ["10", "3.5", "1", "1"]], ["22", "202", ["10", "1.5", "1", "0"]],
  ]);
  assert.equal(result.channel.filter(row => row.channelId === "11").reduce((n, row) => n + Number(row.addToCart), 0), 12);
  assert.ok(result.product.every(row => row.sku === null && !Object.hasOwn(row, "sales") && !Object.hasOwn(row, "productViews")));
  assert.ok(result.channel.every(row => row.channelId !== "33"));
  assert.deepEqual(result.channel.map(row => row.clickToCartRate), ["0.5", "0.7", "0.35", "0.15"]);
  assert.deepEqual(result.channel.map(row => row.channel), ["Ad Group", "Ad Group", "Asset Group", "Asset Group"]);
});

test("incomplete or conflicting Google evidence cannot create misleading Channel totals", () => {
  const good = googleProduct("SHOPPING", "101", {add_to_cart: "5", checkout: "2", purchase: "1"});
  const missingPurchase = googleProduct("SHOPPING", "102", {add_to_cart: "3", checkout: "1"});
  const result = draft([good, missingPurchase]);
  assert.equal(result.product[0].purchase, "1");
  assert.deepEqual(result.channel.map(row => nativeFields(row)), [["10", "5", "2", null], ["10", "3", "1", null]]);
  const unproven = googleProduct("SHOPPING", "103", {add_to_cart: "5", checkout: "2", purchase: "1"}, {catalog_evidence: null});
  assert.deepEqual(draft([good, missingPurchase, unproven]).channel, []);
  const conflict = {...good, table_name: "pd_facts", catalog_evidence: {
    basis: "google_ad_product_data", businessDate: day, usesProductCatalog: false,
  }};
  const contradictory = draft([good, missingPurchase, conflict]);
  assert.deepEqual(contradictory, {product: [], channel: []});
});

test("Klaviyo Campaign and Flow group the same verified product purchases on the action day", () => {
  const campaign = {...base, platform: "klaviyo", campaign_type: "campaign", channel_type: "campaign_message",
    root_entity_id: "10", root_entity_name: "Campaign", channel_id: "100"};
  const flow = {...campaign, campaign_type: "flow", channel_type: "flow_message", root_entity_id: "20", root_entity_name: "Flow", channel_id: "200"};
  const sale = (context, id, count) => ({...context, table_name: "cpd_product_sales_facts", channel_resolution: "verified",
    native_sold_product_id: id, quantity_ordered: "3", intent_counts: {purchase: count}});
  const facts = [
    {...campaign, table_name: "channel_intent", click: "8", add_to_cart: "4", checkout: "2", purchase: "1"},
    {...flow, table_name: "channel_intent", click: "0", add_to_cart: "0", checkout: "0", purchase: "0"},
    sale(campaign, "201", "1"), sale(campaign, "202", "1"), sale(flow, "203", "0"), sale(flow, "204", undefined),
  ];
  const result = draft([], facts);
  assert.deepEqual(result.product.map(row => [row.productId, nativeFields(row)]), [
    ["201", [null, null, null, "1"]], ["202", [null, null, null, "1"]], ["203", [null, null, null, "0"]],
  ]);
  assert.deepEqual(result.channel,result.product);
});

test("Klaviyo Product and Channel Intent both use the click and activity day", () => {
  const clickDay = "2026-12-16";
  const campaign = {campaignType: "campaign", campaignId: "10", messageId: "100"};
  const flow = {campaignType: "flow", campaignId: "20", messageId: "200"};
  const sent = (message, click) => ({...base, table_name: "channel_intent", campaign_type: message.campaignType,
    root_entity_id: message.campaignId, channel_type: message.campaignType + "_message", channel_id: message.messageId,
    click, add_to_cart: "2", checkout: "1", purchase: "1"});
  const product = (message, productId, clicks) => ({...message, productId, clicks});
  const intentClicks = {...base, business_date: clickDay, table_name: "klaviyo_product_intent_clicks", coverage: "complete",
    rows: [product(campaign, "201", "4"), product(campaign, "201", "4"), product(flow, "202", "3")]};
  const activity = (metric, count) => ({...base, business_date: clickDay, table_name: "klaviyo_product_intent_events",
    metric, rows: [{campaignType: "campaign", campaignId: "10", channelId: "100", productId: "201", count}]});
  const result = draft([], [sent(campaign, "11"), sent(flow, "5"), intentClicks,
    activity("product_views", "30"), activity("add_to_cart", "2"), activity("checkout", "1")]);
  assert.deepEqual(result.product.map(row => [row.businessDate, row.campaignType, row.productId, nativeFields(row), ratios(row)]), [
    [clickDay, "campaign", "201", ["8", "2", "1", null], ["0.25", "0.5", null]],
    [clickDay, "flow", "202", ["3", null, null, null], [null, null, null]],
  ]);
  assert.deepEqual(result.channel,result.product);
  assert.equal(draft([], [{...intentClicks, coverage: "partial"}]).product.length, 0);
});


test("Klaviyo Product Intent keeps Click across two complete Dataset packages on the same day", () => {
  const campaign = {campaignType: "campaign", campaignId: "10", messageId: "100"};
  const flow = {campaignType: "flow", campaignId: "20", messageId: "200"};
  const rows = Array.from({length: 50}, (_, index) => ({...campaign, productId: String(201 + index), clicks: "1"}));
  const finalGroup = {...flow, productId: "201", clicks: "2"};
  const batch = (...groups) => ({...base, table_name: "klaviyo_product_intent_clicks", coverage: "complete", rows: groups});
  const result = draft([], [batch(...rows), batch(finalGroup)]);

  assert.equal(result.product.length, 51);
  assert.deepEqual(result.product.filter(row => row.productId === "201").map(row => [row.channelId, row.click]),
    [["100", "1"], ["200", "2"]]);
});
test("PMax click evidence can assign Click to an Asset Group without relocating cart or purchase counts", () => {
  const product = googleProduct("PERFORMANCE_MAX", "201", {add_to_cart: "2", checkout: "1", purchase: "1"}, {
    channel_resolution: "unresolved", channel_id: null, pmax_click_asset_group_id: "22",
  });
  const legacy = projectGoogleIntent([product]);
  assert.deepEqual(legacy.product.rows.map(row => [row.channelId, row.addToCart, row.purchase]), [[null, "2", "1"]]);
  const result = draft([product]);
  assert.deepEqual(result.product.map(row => [row.channelId, nativeFields(row)]), [
    ["22", ["10", null, null, null]], [null, [null, "2", "1", "1"]],
  ]);
  assert.deepEqual(result.channel.map(row => [row.channelId, nativeFields(row)]), [["22", ["10", null, null, null]]]);
});

test("Google Intent distinguishes a zero cart rate from a missing rate at Product and Channel", () => {
  const product = (id, ad_click, add_to_cart) => googleProduct("SHOPPING", id,
    {add_to_cart, checkout: "0", purchase: "0"}, {ad_click, channel_id: id});
  const result = draft([
    product("101", "10", "0"),
    product("102", "0", "0"),
    product("103", null, "2"),
    product("104", "10", null),
  ]);
  assert.deepEqual(result.product.map(row => row.clickToCartRate), ["0", null, null, null]);
  assert.deepEqual(result.channel.map(row => row.clickToCartRate), ["0", null, null, null]);
});
