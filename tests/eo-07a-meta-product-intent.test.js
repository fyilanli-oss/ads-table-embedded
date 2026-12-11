import assert from "node:assert/strict";
import test from "node:test";
import {prepareDatasetWrite} from "../app/lib/database/dataset-storage.server.js";
import {readStoredDatasetSources} from "../app/lib/database/dataset-source-reader.server.js";
import {projectStoredMetaDataset} from "../app/lib/providers/stored-meta-dataset.server.js";
import {readMetaProductIntent} from "../app/lib/reporting/meta-product-intent.server.js";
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

test("Product Intent reads four counts and computes rates only over available denominators", async () => {
  const db = {query: async () => ({rows: [{intent: {status: "available", rows: [
    {product_id: "fixture-square", business_date: day, counts: expected},
    {product_id: "fixture-missing", business_date: day, counts: {purchase: "1", add_to_cart: "0"}},
  ]}}]})};
  const {rows} = await readMetaProductIntent(db, []);
  assert.deepEqual(rows.map(row => [
    row.productViews, row.addToCart, row.checkout, row.purchase, row.viewToCartRate,
    row.cartToCheckoutRate, row.checkoutToPurchaseRate, row.viewToPurchaseRate,
  ]), [["7", "2", "1", "1", "0.285714", "0.5", "1", "0.142857"], [null, "0", null, "1", null, null, null, null]]);
});
