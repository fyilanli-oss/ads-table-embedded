import {sourceDecimal} from "../database/dataset-source-values.server.js";
import {sourcePayloadHash} from "../database/source-evidence-store.server.js";
import {channelIdentity} from "./conversion-metrics.server.js";
import {projectProductFunnel} from "./product-funnel.server.js";
import {productFunnelEvent, channelFunnelEvent, channelFunnelDimensions, funnelEventHandles, funnelCounts, validateFunnelFields} from "./shopify-initial-report-schema.server.js";
import {createInitialShopifyReportDispatcher, createShopifyReportDeliveryRepository} from "./shopify-initial-report-dispatch.server.js";
import {createInitialShopifyReportSnapshotWriter} from "./shopify-initial-report-snapshot-writer.server.js";
import {prepareShopifyReportPublicationSnapshot, readShopifyReportPublicationSnapshot} from "./shopify-report-publication-snapshot.server.js";
import {createShopifyReportSnapshotRepository} from "./shopify-report-snapshot-repository.server.js";

// Verify publication ownership and read activity-day facts in the same PostgreSQL statement.
const readFunnel = `with publication as materialized (
  select analytics.read_shopify_report_dataset(
    $1::uuid,$2::bigint,$3::bigint,$4::text,$5::text,$6::uuid,$7::text,$8::date,$9::text,
    $10::uuid,$11::text,$12::jsonb,1) as report
)
select report->>'sourceBatchId' as "sourceBatchId",
  analytics.read_product_funnel_facts($1,$2,$3,$8,$8,$5) as facts
from publication where report->>'publicationKey'=$11 and report->>'businessDate'=$8::date::text
  and report->>'provider'=$5 and report->>'accountId'=$7`;

export function productFunnelEventRow(row) {
  const dimensions = {
    product_id: row.productId, product: row.product ?? row.productId, platform: row.platformLabel,
    campaign_id: row.campaignId, campaign: row.campaign ?? row.campaignId,
    channel_id: row.channelId, channel: row.channel ?? row.channelId,
  };
  const metrics = {};
  for (const [field, attribute] of Object.entries(funnelCounts)) {
    if (row[field] == null) continue;
    const value = sourceDecimal(row[field]);
    if (value === null || sourceDecimal(String(Number(value))) !== value) {
      throw new TypeError("SHOPIFY_FUNNEL_COUNT_INVALID");
    }
    metrics[attribute] = Number(value);
  }
  validateFunnelFields({...dimensions, ...metrics});
  return {rowKey: sourcePayloadHash([channelIdentity(row), row.productId]), dimensions, metrics};
}

// Each Channel event is one product child. Shopify groups these rows by the
// channel dimensions. Sending an extra subtotal row would double the counts.
export function funnelEventViews(rows) {
  const product = rows.map(productFunnelEventRow);
  const channel = product.map(({rowKey, dimensions, metrics}) => ({
    rowKey,
    dimensions: Object.fromEntries(channelFunnelDimensions.map(field => [field, dimensions[field]])),
    metrics: {...metrics},
  }));
  return [
    {eventHandle: productFunnelEvent, rows: product},
    {eventHandle: channelFunnelEvent, rows: channel},
  ];
}

// No live transport or credential acquisition. The caller supplies the bounded submit function.
export function createProductFunnelPublication({database, cipher, submit, resolveShopTimeZone, now = Date.now}) {
  const snapshots = createShopifyReportSnapshotRepository(database);
  const dispatch = createInitialShopifyReportDispatcher({
    snapshots, readSnapshot: readShopifyReportPublicationSnapshot, cipher, now, submit,
    deliveries: createShopifyReportDeliveryRepository(database),
  });

  async function loadReport({owner, receipt}) {
    if (!["google_ads", "klaviyo"].includes(owner.provider)) return null;
    const result = await database.query(readFunnel, [
      owner.workspaceId, owner.installationId, owner.generation, owner.shopId, owner.provider,
      owner.connectionId, owner.accountId, receipt.businessDate, receipt.timeZone,
      receipt.operationId, receipt.digest, JSON.stringify(receipt.batchIds),
    ]);
    const publication = result.rows.length === 1 ? result.rows[0] : null;
    if (!Array.isArray(publication?.facts) || !receipt.batchIds.includes(publication.sourceBatchId)) return null;
    const rows = projectProductFunnel({[owner.provider]: publication.facts});
    if (rows.some(row => row.platform !== owner.provider || row.businessDate !== receipt.businessDate
      || row.currency !== "USD")) return null;
    return {
      coverage: "complete", publicationKey: receipt.digest, sourceBatchId: publication.sourceBatchId,
      businessDate: receipt.businessDate, currency: "USD",
      views: funnelEventViews(rows),
    };
  }

  return createInitialShopifyReportSnapshotWriter({
    handles: funnelEventHandles, loadReport, repository: snapshots, cipher, now,
    prepareSnapshot: prepareShopifyReportPublicationSnapshot, readSnapshot: readShopifyReportPublicationSnapshot,
    delivery: {dispatch, resolveShopTimeZone},
  });
}
