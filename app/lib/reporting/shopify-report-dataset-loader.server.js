import {allowsUnmappedContribution} from "./shopify-report-row.server.js";

const readPublicationSql = `select analytics.read_shopify_report_dataset(
  $1::uuid,$2::bigint,$3::bigint,$4::text,$5::text,$6::uuid,$7::text,$8::date,$9::text,$10::uuid,$11::text,$12::jsonb,$13::integer
) as result`;

// An approved report projector supplies the Product and Channel grains. The SQL
// query pins its input to the committed publication that triggered this worker.
export function createShopifyReportDatasetLoader({database, projectReport, now = Date.now, revision = 1}) {
  if ([database?.query, projectReport, now].some(fn => typeof fn !== "function") || ![1, 2].includes(revision)) {
    throw new TypeError("SHOPIFY_REPORT_DATASET_LOADER_REQUIRED");
  }

  return async function loadReport({owner, receipt, deadlineAt}) {
    const stop = () => {
      if (!Number.isSafeInteger(deadlineAt) || now() >= deadlineAt) throw new Error("SHOPIFY_REPORT_DATASET_READ_STOPPED");
    };
    stop();
    if (receipt?.revision !== revision || receipt.status !== "consumed" || receipt.comparison !== "matched"
      || receipt.consumerReceipt !== true || receipt.checkpointAdvanced !== true
      || !Array.isArray(receipt.batchIds) || receipt.batchIds.length === 0) {
      return null;
    }

    const result = await database.query(readPublicationSql, [
      owner.workspaceId, owner.installationId, owner.generation, owner.shopId,
      owner.provider, owner.connectionId, owner.accountId, receipt.businessDate, receipt.timeZone,
      receipt.operationId, receipt.digest, JSON.stringify(receipt.batchIds), revision,
    ]);
    stop();
    if (result?.rows?.length !== 1 || !Object.hasOwn(result.rows[0], "result")) throw new Error("SHOPIFY_REPORT_DATASET_READ_INVALID");
    const publication = result.rows[0].result;
    if (publication === null) return null;
    if (publication?.publicationKey !== receipt.digest || publication.businessDate !== receipt.businessDate
      || publication.provider !== owner.provider || publication.accountId !== owner.accountId
      || !receipt.batchIds.includes(publication.sourceBatchId)
      || !Array.isArray(publication.sales) || !Array.isArray(publication.placements)
      || (publication.channelSales !== undefined && !Array.isArray(publication.channelSales))
      || (publication.searchChannelSales !== undefined && !Array.isArray(publication.searchChannelSales))) {
      throw new Error("SHOPIFY_REPORT_DATASET_READ_INVALID");
    }

    const salesOnlyChannels = new Set((publication.channelSales ?? []).map(sale =>
      JSON.stringify([sale.campaignType, sale.campaignId, sale.channelType, sale.channelId])));
    if (publication.sales.some(sale => !salesOnlyChannels.has(
      JSON.stringify([sale.campaignType, sale.campaignId, sale.channelType, sale.channelId]))
      && !allowsUnmappedContribution(owner.provider, sale)
      && (sale.sourceCompleteness !== "complete" || sale.soldMappingMissing === true
        || sale.advertisedMappingMissing === true))) return null;
    const report = await projectReport(publication);
    stop();
    if (report?.coverage !== "complete") return null;
    return {
      coverage: "complete", publicationKey: publication.publicationKey, businessDate: publication.businessDate,
      sourceBatchId: publication.sourceBatchId, currency: report.currency, views: report.views,
    };
  };
}
