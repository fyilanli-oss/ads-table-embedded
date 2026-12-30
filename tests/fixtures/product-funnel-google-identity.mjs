import assert from "node:assert/strict";
import { mock } from "node:test";

// Fresh isolated process with --experimental-test-module-mocks. Only the
// synthetic provider input is substituted, before any provider collection.
// Do not cache this test's input module in a shared runner.
export async function proveDailyGoogleTitles(client) {
  assert.equal(client.connectionParameters.host, "127.0.0.1");
  assert.equal(Number(client.connectionParameters.port), 54322);
  assert.equal(client.connectionParameters.database, "postgres");
  const q = client.query.bind(client);
  const fixture = new URL("../../tools/eo07a-conversions-native-fixture.mjs", import.meta.url);
  const native = await import(fixture);
  const impressions = {
    pmax_product_daily: ["600", "400", "200"],
    shopping_product_daily: ["300", "320", "200", "240", "50", "200", "160"],
    pmax_asset_group_channel_daily: ["1200"],
    ad_group_channel_daily: ["1110", "360"],
  };
  const input = mock.module(fixture, {
    exports: {
      ...native,
      googleCostResponses(...args) {
        const { responses, mappings } = native.googleCostResponses(...args);
        const traffic = {};
        for (const [family, counts] of Object.entries(impressions)) {
          assert.equal(responses[family].length, counts.length);
          traffic[family] = responses[family].map((row, i) => ({
            ...row,
            metrics: { ...row.metrics, impressions: counts[i] },
          }));
        }
        return { responses: { ...responses, ...traffic }, mappings };
      },
    },
  });
  await q("savepoint funnel_google_title");
  try {
    const { ownerFixture, prepareConversionRoles } =
      await import("../../tools/eo05b-dataset-storage-probe.mjs");
    const { prepareGoogleTimingLocalRoles, googleDailyTimingProbe } =
      await import("../../tools/eo05-google-daily-timing-probe.mjs");
    const { readProductFunnel } = await import("../../app/lib/reporting/product-funnel.server.js");
    await prepareConversionRoles(client, { googleProductLinks: true });
    await prepareGoogleTimingLocalRoles(client);
    const owner = await ownerFixture(client, "google_ads");
    const date = "2026-12-13",
      series = {};
    try {
      await googleDailyTimingProbe(client, {
        ownerFixture: async () => owner,
        conversions: { date, series },
      });
      await q("set local role adstable_runtime");
      const result = await readProductFunnel(
        client,
        { ...owner, installGeneration: owner.generation },
        { startDate: date, endDate: date },
        ["google_ads"],
      );
      const {productFunnelEventRow} = await import("../../app/lib/reporting/shopify-product-funnel-delivery.server.js");
      const labels = new Map([
        ["1001", "Silver Earring"],
        ["1005", "Silver Earring"],
        ["1002", "Gold Earring"],
        ["1003", "Silver Bracelet"],
      ]);
      assert.equal(result.product.length, 8);
      for (const row of result.product) {
        assert.ok(["SHOPPING", "PERFORMANCE_MAX"].includes(row.campaignType));
        const gid = row.productId.match(/^gid:\/\/shopify\/Product\/(\d+)$/);
        assert.ok(gid && labels.has(gid[1]));
        assert.equal(row.product, labels.get(gid[1]));
        const event = productFunnelEventRow(row);
        assert.equal(event.dimensions.product_id, row.productId);
        assert.equal(event.dimensions.product, labels.get(gid[1]));
      }
      const silver = result.product
        .filter((r) => r.product === "Silver Earring")
        .map((r) => [r.campaignId, r.channelId, r.productId.split("/").at(-1), r.click, r.unitsSold])
        .sort();
      assert.deepEqual(silver, [
        ["1", "11", "1001", "50", "3"],
        ["2", "13", "1001", "31", "3"],
        ["2", "13", "1005", "10", "1"],
        ["5", "17", "1001", "10", "1"],
        ["5", "17", "1005", "8", "1"],
      ]);
      return result.product;
    } finally {
      await series.quota?.database.close();
    }
  } finally {
    input.restore();
    await q("rollback to savepoint funnel_google_title");
  }
}
