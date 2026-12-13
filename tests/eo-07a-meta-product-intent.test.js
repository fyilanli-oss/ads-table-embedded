import assert from "node:assert/strict";
import test from "node:test";
import {prepareDatasetWrite} from "../app/lib/database/dataset-storage.server.js";
import {readStoredDatasetSources} from "../app/lib/database/dataset-source-reader.server.js";
import {projectStoredMetaDataset} from "../app/lib/providers/stored-meta-dataset.server.js";
import {projectMetaChannelIntent, readMetaProductIntent} from "../app/lib/reporting/meta-product-intent.server.js";
import {datasetSourceBindingFixture} from "./fixtures/dataset-source-binding-fixture.js";

const day = "2026-11-19";
const expected = {product_views: "7", add_to_cart: "2", checkout: "1", purchase: "1"};
const actions = Object.entries({
  onsite_web_view_content: "7", onsite_web_add_to_cart: "2", onsite_web_initiate_checkout: "1",
  onsite_web_purchase: "1", onsite_web_app_purchase: "1", offsite_conversion: "0",
}).map(([action_type, value]) => ({action_type, value}));

test("verified Meta raw replay preserves exact product actions in the Dataset write", async () => {
  const fixture = await datasetSourceBindingFixture("meta", {
    metaProductQueryVersion: "2.0.0",
    metaPurchaseReplay: {day, currency: "TRY", rows: {
      account_performance: [{}],
      product_performance: [
        {product_id: "fixture-square", actions},
        {product_id: "fixture-other", actions: [{action_type: "onsite_web_add_to_cart", value: "0"}]},
        {product_id: "fixture-missing"},
      ],
    }},
  });
  const bundle = await readStoredDatasetSources(fixture);
  const projection = projectStoredMetaDataset(bundle);
  assert.deepEqual(projection.rows.filter(fact => fact.table === "cpd_product_performance_facts")
    .map(({row}) => [row.native_product_id, row.extension_schema_version, row.metric_extensions]), [
    ["fixture-square", "eo07a-meta-product-intent-v1", expected],
    ["fixture-other", "eo07a-meta-product-intent-v1", {add_to_cart: "0"}],
    ["fixture-missing", "eo05b-extensions-v1", {}],
  ]);
  assert.equal(projection.rows.find(fact => fact.table === "pd_facts").row.extension_schema_version, "eo05b-extensions-v1");
  const now = "2026-11-20T00:00:00Z";
  const policy = {version: "fixture", until: "2026-12-01T00:00:00Z"};
  assert.doesNotThrow(() => prepareDatasetWrite({owner: bundle.owner, rows: projection.rows, policy, now}));
  const product = projection.rows.find(fact => fact.table === "cpd_product_performance_facts");
  const forged = {...product, row: {...product.row, metric_extensions: {purchase: "-1"}}};
  assert.throws(() => prepareDatasetWrite({owner: bundle.owner, rows: [forged], policy, now}), /DATASET_DECIMAL_INVALID/);
});

const adScope = {business_date: day, campaign_id: "c1", channel_id: "ad1", source_timezone: "UTC"};
const adFact = {business_date: day, root_entity_id: "c1", channel_id: "ad1", source_timezone: "UTC",
  table_name: "pd_facts", channel_type: "ad", source_completeness: "complete",
  catalog_evidence: {basis: "meta_product_delivery", businessDate: day, usesProductCatalog: true}};

test("Product Intent reads four counts and computes rates only over available denominators", async () => {
  const db = {query: async () => ({rows: [{intent: {status: "available", rows: [
    {product_id: "fixture-square", ...adScope, counts: expected},
    {product_id: "fixture-missing", ...adScope, counts: {purchase: "1", add_to_cart: "0"}},
  ]}}]})};
  const {rows} = await readMetaProductIntent(db, [], [adFact]);
  assert.deepEqual(rows.map(row => [
    row.productViews, row.addToCart, row.checkout, row.purchase, row.viewToCartRate,
    row.cartToCheckoutRate, row.checkoutToPurchaseRate, row.viewToPurchaseRate,
  ]), [["7", "2", "1", "1", "0.285714", "0.5", "1", "0.142857"], [null, "0", null, "1", null, null, null, null]]);
});

test("Meta Product Intent requires unambiguous catalog evidence for the same ad and day", async () => {
  const db = {query: async () => ({rows: [{intent: {status: "available", rows: [
    {...adScope, product_id: "sku", counts: expected},
  ]}}]})};
  const negative = {...adFact, catalog_evidence: {basis: "meta_ad_configuration", businessDate: day, usesProductCatalog: false}};
  for (const facts of [[], [negative], [adFact, negative], [negative, adFact],
    [{...adFact, business_date: "2026-11-20"}], [{...adFact, channel_id: "another-ad"}],
    [{...adFact, source_completeness: "partial"}]]) {
    assert.deepEqual(await readMetaProductIntent(db, [], facts), {status: "no_data", rows: []});
  }
  assert.equal((await readMetaProductIntent(db, [], [adFact])).rows.length, 1);
});

test("Meta Channel Intent totals complete products and uses the native count for verified non-catalog ads", () => {
  const ad = {platform: "meta", businessDate: day, campaignId: "c1", channelId: "ad1",
    channelType: "ad", currency: "USD", sourceTimezone: "UTC", campaignType: "CATALOG"};
  const product = (productId, counts, overrides = {}) => ({...ad, productId, ...counts, ...overrides});
  const catalog = {...ad, catalogUsage: "catalog", products: [{productId: "lotus"}, {productId: "zirkon"}]};
  const nonCatalog = {...ad, channelId: "ad2", catalogUsage: "non_catalog", products: []};
  const unknown = {...ad, channelId: "ad3", catalogUsage: "unknown", products: []};
  const facts = ["ad1","ad2","ad3"].map(channel_id => ({
    table_name: "channel_intent", business_date: day, root_entity_id: "c1", channel_id, channel_type: "ad",
    source_timezone: "UTC", source_currency: "USD", source_completeness: "complete",
    add_to_cart: "54", checkout: "16", purchase: "4",
  }));
  const full = [
    product("lotus", {productViews: "7", addToCart: "2", checkout: "1", purchase: "1"}),
    product("zirkon", {productViews: "3", addToCart: "1", checkout: "0", purchase: "0"}),
    product("lotus", {productViews: "9", purchase: "4"}, {businessDate: "2026-11-20"}),
  ];
  const metrics = ({productViews, addToCart, checkout, purchase, coverage}) => [productViews, addToCart, checkout, purchase, coverage];
  const result = projectMetaChannelIntent([catalog, nonCatalog, unknown], {rows: full}, facts);
  assert.deepEqual(result.rows.map(metrics), [
    ["10", "3", "1", "1", "complete"],
    [null, "54", "16", "4", "complete"],
    [null, null, null, null, "partial"],
  ]);
  assert.equal(result.rows[0].viewToCartRate, "0.3");
  assert.equal(result.rows[0].cartToCheckoutRate, "0.333333");

  const partial = projectMetaChannelIntent([catalog], {rows: [full[0], {...full[1], checkout: null}]}, facts);
  assert.equal(partial.status, "partial");
  assert.deepEqual(metrics(partial.rows[0]), ["10", "3", null, "1", "partial"]);
  assert.equal(partial.rows[0].checkoutToPurchaseRate, null);

  for (const rows of [[full[0]], [full[0], full[0], full[1]], [...full, product("extra", {purchase: "1"})]]) {
    const incomplete = projectMetaChannelIntent([catalog], {rows}, facts);
    assert.deepEqual(metrics(incomplete.rows[0]), [null, null, null, null, "partial"]);
  }
});
