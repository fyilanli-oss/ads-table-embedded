import assert from "node:assert/strict";
import {createShopifyReportDatasetLoader} from "../../app/lib/reporting/shopify-report-dataset-loader.server.js";
import {projectContributionDraft} from "../../app/lib/reporting/shopify-report-row.server.js";
import {contributionTemplates} from "../../app/lib/reporting/contribution-draft.js";

export async function checkDraft(database, input, now) {
  const load = createShopifyReportDatasetLoader({database, projectReport: projectContributionDraft, now});
  const result = await load(input);
  assert.equal(result?.coverage, "complete");
  assert.equal(result.currency, "USD");
  assert.deepEqual(result.views.map(v => v.level), ["product", "channel"]);
  for (const {level, rows} of result.views) {
    for (const row of rows) {
      assert.deepEqual(Object.keys(row.dimensions), contributionTemplates[level].groupBy);
      assert.deepEqual(Object.keys(row.metrics), contributionTemplates[level].measures);
      assert.ok(row.dimensions.campaign_id);
      assert.ok(!Object.values(row.dimensions).includes(undefined));
    }
  }
  return result.views;
}
