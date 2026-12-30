import {createInitialShopifyReportDispatcher, createShopifyReportDeliveryRepository} from "./shopify-initial-report-dispatch.server.js";
import {createInitialShopifyReportSnapshotWriter} from "./shopify-initial-report-snapshot-writer.server.js";
import {createShopifyReportDatasetLoader} from "./shopify-report-dataset-loader.server.js";
import {prepareShopifyReportPublicationSnapshot, readShopifyReportPublicationSnapshot} from "./shopify-report-publication-snapshot.server.js";
import {usdContributionHandles} from "./shopify-initial-report-schema.server.js";
import {projectShopifyReportDataset, projectUsdContributionDataset} from "./shopify-report-row.server.js";
import {createShopifyReportSnapshotRepository} from "./shopify-report-snapshot-repository.server.js";

// Trusted scheduler composition. The private, autocommit reporting database
// is separate from the existing restricted Dataset writer connection.
export function createInitialShopifyReportPublication({
  database, cipher, submit, resolveShopTimeZone, now = Date.now, currency = "TRY",
}) {
  if (currency !== "TRY" && currency !== "USD") throw new TypeError("SHOPIFY_REPORT_CURRENCY_INVALID");
  const projectReport = currency === "USD" ? projectUsdContributionDataset : projectShopifyReportDataset;
  const snapshots = createShopifyReportSnapshotRepository(database);
  const loadReport = createShopifyReportDatasetLoader({database, projectReport, now});
  const dispatch = createInitialShopifyReportDispatcher({
    snapshots, readSnapshot: readShopifyReportPublicationSnapshot, cipher,
    deliveries: createShopifyReportDeliveryRepository(database), submit, now,
  });
  return createInitialShopifyReportSnapshotWriter({
    handles: currency === "USD" ? usdContributionHandles : undefined,
    loadReport, repository: snapshots, prepareSnapshot: prepareShopifyReportPublicationSnapshot,
    readSnapshot: readShopifyReportPublicationSnapshot, cipher, now, delivery: {dispatch, resolveShopTimeZone},
  });
}
