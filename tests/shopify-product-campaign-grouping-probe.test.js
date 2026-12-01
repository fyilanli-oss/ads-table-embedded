import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sourcePayloadHash} from "../app/lib/database/source-evidence-store.server.js";
import {prepareShopifyReportEvent} from "../app/lib/reporting/shopify-report-event.server.js";
import {projectShopifyReportDataset} from "../app/lib/reporting/shopify-report-row.server.js";

// Isolated label registry. Each batch restores its saved entries before writing.
function makeLabelRegistry(saved = []) {
  const labels = new Map(saved);
  const issued = new Set(labels.values());
  return {
    label({platform, provider, accountId, campaignId, campaignName}) {
      assert.ok(accountId && campaignId);
      const key = sourcePayloadHash([provider, accountId, campaignId]);
      if (labels.has(key)) return labels.get(key);
      const base = `${platform} · ${campaignName}`;
      const suffix = ` · ${key.slice(0, 16)}`;
      let prefix = "";
      for (const character of base) {
        if (Buffer.byteLength(prefix + character + suffix) > 128) break;
        prefix += character;
      }
      const label = prefix + suffix;
      assert.ok(!issued.has(label), "a label must identify one campaign");
      issued.add(label);
      labels.set(key, label);
      return label;
    },
    saved: () => JSON.stringify([...labels]),
  };
}

const productId = "gid://shopify/Product/21";
const products = new Map([[productId, {productId, state: "verified", title: "Gümüş Küpe", sku: "SKU-21"}]]);
const probeQuery = readFileSync(new URL(
  "../docs/evidence/eo06-shopify-analytics-probe/campaign-to-product-identity.shopifyql", import.meta.url,
), "utf8");

function productEvent({provider, accountId, campaignId, campaignName, salesValue, day}, registry) {
  const rowKey = sourcePayloadHash([provider, accountId, campaignId, day]);
  const sale = {rowKey, campaignId, campaignName, campaignType: "campaign",
    channelId: "KÜPELER", channelType: "ad_group", channelResolution: "verified",
    advertisedProductId: productId, soldProductId: productId, advertisedMappingMissing: false, soldMappingMissing: false,
    salesRole: "Advertised", sourceCompleteness: "complete", salesQuantity: "1", salesValue, currency: "TRY",
    quantitySupport: "supported", quantityObservation: "present", valueSupport: "supported", valueObservation: "present"};
  const {coverage, views: [product, channel]} = projectShopifyReportDataset({provider, accountId, sales: [sale], placements: []}, {products});
  assert.equal(coverage, "complete");
  assert.equal(product.rows.length, 1);
  assert.equal(Object.hasOwn(channel.rows[0].dimensions, "campaign_group"), false);
  const row = product.rows[0];
  const {payload} = prepareShopifyReportEvent({
    shopId: "gid://shopify/Shop/3", eventHandle: product.eventHandle, publicationKey: day, rowKey: row.rowKey,
    timestamp: `${day}T12:00:00.000Z`, attributes: {...row.dimensions, ...row.metrics},
  });
  const campaign_group = registry.label({provider, accountId, campaignId, campaignName, platform: row.dimensions.platform});
  return {...payload.attributes, campaign_group};
}

test("Product's three-level Sales grouping follows campaign IDs through names, accounts and days", () => {
  const fields = [...probeQuery.match(/GROUP BY ([\s\S]+?)WITH GROUP_TOTALS/)[1].matchAll(/\.([a-z_]+)\s*(?:,|$)/g)]
    .map(match => match[1]);
  assert.deepEqual(fields, ["campaign_group", "channel", "sold_product"]);
  assert.match(probeQuery, /TYPE sunburst/);
  const firstDay = "2026-11-28";
  const account = {provider: "google_ads", accountId: "google-a", campaignId: "17",
    campaignName: "Fırsat Kampanyası", day: firstDay};
  const first = makeLabelRegistry();
  const rows = [
    productEvent({...account, salesValue: "1950"}, first),
    productEvent({...account, provider: "meta", salesValue: "1000"}, first),
    productEvent({...account, campaignId: "18", salesValue: "120"}, first),
    productEvent({...account, accountId: "google-b", salesValue: "80"}, first),
  ];
  assert.equal(new Set(rows.map(row => row.campaign_group)).size, 4);
  const next = makeLabelRegistry(JSON.parse(first.saved()));
  rows.push(productEvent({...account, campaignName: "Yeni Fırsat Kampanyası", day: "2026-11-29", salesValue: "50"}, next));
  assert.equal(rows[0].campaign_group, rows[4].campaign_group);
  assert.notEqual(rows[0].campaign, rows[4].campaign);
  assert.ok(rows.every(row => Object.keys(row).length === 15 && Buffer.byteLength(row.campaign_group) <= 128));
  const totals = new Map();
  for (const row of rows) {
    const leaf = JSON.stringify(fields.map(field => row[field]));
    totals.set(leaf, (totals.get(leaf) ?? 0) + row.sales_delta);
  }
  assert.deepEqual([...totals.values()], [200000, 100000, 12000, 8000]);
  assert.equal([...totals.values()].reduce((sum, total) => sum + total, 0), 320000);
});
