import assert from "node:assert/strict";
import test from "node:test";
import {metaRawDatasetsFixture} from "./fixtures/meta-raw-datasets-fixture.js";
import {datasetSourceBindingFixture} from "./fixtures/dataset-source-binding-fixture.js";
import {verifiedMappingFixture} from "./fixtures/verified-mapping-fixture.js";
import {createConfiguredSourceEvidenceCipher} from "../app/lib/database/source-evidence-config.server.js";
import {readStoredDatasetSources} from "../app/lib/database/dataset-source-reader.server.js";
import {sourceDecimal} from "../app/lib/database/dataset-source-values.server.js";
import {projectStoredMetaDataset} from "../app/lib/providers/stored-meta-dataset.server.js";
import {createMetaRawCaptureExecution} from "../app/lib/refresh/meta-raw-server.server.js";

const row = (day, metrics) => ({account_id: "123", campaign_id: "11", adset_id: "12", ad_id: "13",
  date_start: day, date_stop: day, ...metrics});

// Selected Graph Explorer v26 observations with account, ad and product IDs
// replaced by fixture IDs. The other product row had no purchase fields.
const webPixelPurchase = "offsite_conversion.fb_pixel_purchase";
const onsiteWebPurchase = "onsite_web_purchase";
const purchaseTypes = ["web_in_store_purchase", "omni_purchase", webPixelPurchase, "onsite_web_app_purchase", onsiteWebPurchase];
function purchaseFields(counts, values) {
  const entries = amounts => purchaseTypes.map((action_type, index) => ({action_type, value: amounts[index]}));
  return {actions: entries(counts), action_values: entries(values)};
}

for (const {day, product, otherProduct, amount} of [
  {day: "2026-11-23", product: "fixture-square", otherProduct: "fixture-lotus", amount: "1199.9"},
  {day: "2026-11-30", product: "fixture-lotus", otherProduct: "fixture-square", amount: "1299.9"},
]) {
  test(`Meta ${day} purchase evidence survives encrypted readback and matches the ad total`, async t => {
    const fixture = metaRawDatasetsFixture();
    fixture.plan.target.window = {from: day, to: day};
    fixture.setPlan();
    fixture.hooks.fetch = url => {
      if (url.hostname !== "graph.facebook.com" || !url.pathname.endsWith("/insights")) return;
      assert.deepEqual(JSON.parse(url.searchParams.get("time_range")), {since: day, until: day});
      if (!url.searchParams.has("breakdowns")) {
        return Response.json({data: [row(day, {...purchaseFields(["1", "1", "1", "1", "1"],
          [amount, amount, amount, amount, amount])})]});
      }
      assert.equal(url.searchParams.get("breakdowns"), "product_id");
      return Response.json({data: [
        row(day, {product_id: product, ...purchaseFields(["1", "0", "0", "1", "1"],
          [amount, "0", "0", amount, amount])}),
        row(day, {product_id: otherProduct}),
      ]});
    };

    const execution = createMetaRawCaptureExecution(fixture.options);
    t.after(() => execution.close());
    const result = await execution.run();
    assert.equal(result.status, "stored", JSON.stringify(result));
    assert.equal(result.contentVerified, true);
    assert.equal(result.DatasetWritePerformed, false);

    const cipher = createConfiguredSourceEvidenceCipher(fixture.environment);
    const [adRows, productRows] = ["account_performance", "product_performance"].map(dataset => {
      const {owner, attemptId, pages} = fixture.writes.find(write => write.read.dataset === dataset);
      const page = cipher.open({owner, attemptId, ordinal: 0, page: pages[1]});
      return page.records.map(({fields}) => Object.fromEntries(fields.map(({field, value}) => [field, value])));
    });
    const [ad] = adRows;
    const recorded = productRows.find(value => value.product_id === product);
    const other = productRows.find(value => value.product_id === otherProduct);
    assert.equal(recorded.ad_id, ad.ad_id);
    assert.equal(recorded.date_start, ad.date_start);
    const readPurchase = (record, type) => ["actions", "action_values"].map(field =>
      sourceDecimal(record[field]?.find(action => action.action_type === type)?.value));
    assert.deepEqual(readPurchase(ad, webPixelPurchase), ["1", amount]);
    assert.deepEqual(readPurchase(recorded, onsiteWebPurchase), readPurchase(ad, webPixelPurchase));
    assert.deepEqual(readPurchase(recorded, "onsite_web_app_purchase"), ["1", amount]);
    assert.deepEqual(readPurchase(recorded, "omni_purchase"), ["0", "0"]);
    assert.deepEqual(readPurchase(recorded, webPixelPurchase), ["0", "0"]);
    assert.deepEqual(readPurchase(other, onsiteWebPurchase), [null, null]);
    assert.equal(Object.hasOwn(other, "actions"), false);
    assert.equal(Object.hasOwn(other, "action_values"), false);
  });

  test(`Meta ${day} projects only the selected product action and compares it to the same ad and day`, async () => {
    const fixture = await datasetSourceBindingFixture("meta", {
      metaProductQueryVersion: "2.0.0",
      metaPurchaseReplay: {day, currency: "TRY", rows: {
        account_performance: [purchaseFields(["1", "1", "1", "1", "1"], [amount, amount, amount, amount, amount])],
        product_performance: [
          {product_id: product, ...purchaseFields(["1", "0", "0", "1", "1"], [amount, "0", "0", amount, amount])},
          {product_id: otherProduct},
        ],
      }},
    });
    const bundle = await readStoredDatasetSources(fixture);
    const projection = projectStoredMetaDataset(bundle, {observeProductPurchases: true});
    const [purchase, missing] = projection.purchaseObservations;
    assert.deepEqual([purchase.ad_id, purchase.product_id, purchase.business_date, purchase.source_currency, purchase.action_type],
      ["30", product, day, "TRY", onsiteWebPurchase]);
    assert.deepEqual([purchase.purchase_event_count, purchase.purchase_event_value], ["1", amount]);
    assert.equal(missing.product_id, otherProduct);
    assert.deepEqual([missing.purchase_event_count, missing.purchase_event_value], [null, null]);
    assert.ok(purchase.source.payload_hash);
    assert.deepEqual(projection.purchaseComparisons, [{
      ad_id: "30", business_date: day, source_currency: "TRY", source_timezone: "UTC",
      product_event_count_observed: "1", product_event_value_observed: amount,
      product_rows_missing_count: 1, product_rows_missing_value: 1,
      ad_event_count: "1", ad_event_value: amount, count_comparison: "match", value_comparison: "match",
      exhaustive_product_coverage_proven: false,
    }]);
    const defaultProjection = projectStoredMetaDataset(bundle);
    assert.deepEqual(projection.rows, defaultProjection.rows);
    assert.equal(Object.hasOwn(defaultProjection, "purchaseObservations"), false);
    assert.equal(projection.rows.some(item => item.table === "cpd_product_sales_facts"), false);
  });
}

test("Meta purchase inspection keeps zero, a missing amount, and an observed-total mismatch distinct", async () => {
  const fixture = await datasetSourceBindingFixture("meta", {
    metaProductQueryVersion: "2.0.0",
    metaPurchaseReplay: {day: "2026-11-23", currency: "TRY", rows: {
      account_performance: [
        {actions: [{action_type: webPixelPurchase, value: "2"}], action_values: [{action_type: webPixelPurchase, value: "0.30"}]},
        {ad_id: "31", actions: [{action_type: webPixelPurchase, value: "0"}]},
      ],
      product_performance: [
        {product_id: "a", actions: [{action_type: onsiteWebPurchase, value: "1"}], action_values: [{action_type: onsiteWebPurchase, value: "0.1"}]},
        {product_id: "b", action_values: [{action_type: onsiteWebPurchase, value: "0.2"}]},
        {ad_id: "31", product_id: "c", actions: [{action_type: onsiteWebPurchase, value: "0"}]},
      ],
    }},
  });
  const {purchaseComparisons, purchaseObservations} = projectStoredMetaDataset(await readStoredDatasetSources(fixture), {observeProductPurchases: true});
  const [first, second] = purchaseComparisons;
  assert.deepEqual([first.product_event_count_observed, first.count_comparison, first.value_comparison], ["1", "mismatch", "match"]);
  assert.equal(first.product_event_value_observed, "0.3");
  assert.equal(first.product_rows_missing_count, 1);
  assert.deepEqual([second.product_event_count_observed, second.count_comparison, second.value_comparison], ["0", "match", "missing"]);
  assert.deepEqual([purchaseObservations[2].purchase_event_count, purchaseObservations[2].purchase_event_value], ["0", null]);
});

test("a mapped Meta purchase keeps its event count separate from ordered units and requires reconciled evidence", async () => {
  const day = "2026-11-23";
  const action = (action_type, count, value) => ({actions: [{action_type, value: count}], action_values: [{action_type, value}]});
  for (const [adCount, expectedSales] of [["1", 1], ["2", 0]]) {
    const fixture = await datasetSourceBindingFixture("meta", {
      metaProductQueryVersion: "2.0.0",
      metaPurchaseReplay: {day, currency: "TRY", rows: {
        account_performance: [action(webPixelPurchase, adCount, "1199.9")],
        product_performance: [{product_id: "900", ...action(onsiteWebPurchase, "1", "1199.9")}],
      }},
    });
    const proof = verifiedMappingFixture("meta", {owner: fixture.owner, cipher: fixture.cipher});
    const mapping = proof.snapshot();
    Object.assign(mapping.mapping, {state: "verified", revision: "2",
      productId: "gid://shopify/Product/123", variantId: "gid://shopify/ProductVariant/456"});
    const bundle = await readStoredDatasetSources(fixture);
    const mapped = (mappings) => projectStoredMetaDataset(bundle, {saleEvidence: {mappings, cipher: fixture.cipher, now: proof.now}})
      .rows.filter(({table}) => table === "cpd_product_sales_facts");
    assert.deepEqual(mapped(new Map([[JSON.stringify(["unmatched-ad", "900"]), mapping]])), []);
    const rows = mapped(new Map([[JSON.stringify(["30", "900"]), mapping]]));
    assert.equal(rows.length, expectedSales);
    if (expectedSales) {
      const [{row}] = rows;
      assert.equal(row.sales_quantity, null);
      assert.equal(row.sales_value, "1199.9");
      assert.equal(row.native_sales_metrics.meta_purchase_event_count, "1");
      assert.equal(row.native_advertised_product_id, null);
    }
  }
});
