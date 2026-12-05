import assert from "node:assert/strict";
import test from "node:test";
import {metaRawDatasetsFixture} from "./fixtures/meta-raw-datasets-fixture.js";
import {createConfiguredSourceEvidenceCipher} from "../app/lib/database/source-evidence-config.server.js";
import {sourceDecimal} from "../app/lib/database/dataset-source-values.server.js";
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
}
