import assert from "node:assert/strict";
import test from "node:test";
import {datasetSourceBindingFixture} from "./fixtures/dataset-source-binding-fixture.js";
import {readStoredDatasetSources} from "../app/lib/database/dataset-source-reader.server.js";
import {projectMetaNonCatalogConversions} from "../app/lib/reporting/meta-non-catalog-conversions.server.js";

const businessDate = "2026-11-30";
const purchase = {action_type: "offsite_conversion.fb_pixel_purchase", value: "2"};
const sales = {...purchase, value: "90"};
const spend = "40.5";

async function fixture() {
  const nativeMetrics = {spend, actions: [purchase], action_values: [sales]};
  const f = await datasetSourceBindingFixture("meta", {
    metaProductQueryVersion: "2.0.0",
    metaPurchaseReplay: {day: businessDate, currency: "TRY", rows: {
      account_performance: [
        {ad_id: "30", ad_name: "Video to home page", ...nativeMetrics},
        {ad_id: "31", ad_name: "Video to product page", spend: "0", actions: [purchase], action_values: [sales]},
        {ad_id: "32", ad_name: "Catalog", ...nativeMetrics},
        {ad_id: "33", ad_name: "Catalog use unknown", ...nativeMetrics},
        {ad_id: "34", ad_name: "Spend missing", ...nativeMetrics, spend: undefined},
      ],
      product_performance: [{ad_id: "32", product_id: "native-catalog-item", spend: "12"}],
    }},
  });
  const bundle = await readStoredDatasetSources(f);
  return {bundle, cohort: {owner: f.owner, businessDate, nonCatalogAdIds: ["30", "31", "34"]}};
}

test("Meta non-catalog Channel uses native ad spend and Product keeps Unknown with blank spend", async () => {
  const {bundle, cohort} = await fixture();
  const report = projectMetaNonCatalogConversions(bundle, cohort);
  assert.deepEqual(report.channel.map(x => [x.channelId, x.spend, x.purchase, x.sales, x.roas, x.currency]), [
    ["30", "40.5", "2", "90", "2.222222", "TRY"],
    ["31", "0", "2", "90", null, "TRY"],
    ["34", null, "2", "90", null, "TRY"],
  ]);
  assert.deepEqual(report.product.map(x => [x.channelId, x.product, x.spend, x.purchase, x.sales, x.roas]), [
    ["30", "Unknown", null, "2", "90", null],
    ["31", "Unknown", null, "2", "90", null],
    ["34", "Unknown", null, "2", "90", null],
  ]);
});

test("Meta ignores unrelated, unverified and conflicting non-catalog classifications", async () => {
  const {bundle, cohort} = await fixture();
  for (const evidence of [undefined,
    {...cohort, owner: {...cohort.owner, accountId: "act_999"}},
    {...cohort, owner: {...cohort.owner, selectionEpoch: "99"}},
    {...cohort, businessDate: "2026-11-29"}, {...cohort, nonCatalogAdIds: "30"},]) {
    assert.deepEqual(projectMetaNonCatalogConversions(bundle, evidence), {channel: [], product: []});
  }
  const conflict = {...cohort, nonCatalogAdIds: ["32", "32"]};
  assert.deepEqual(projectMetaNonCatalogConversions(bundle, conflict), {channel: [], product: []});
  assert.throws(() => projectMetaNonCatalogConversions(structuredClone(bundle), cohort), /VERIFIED_SOURCE_REQUIRED/);
});
