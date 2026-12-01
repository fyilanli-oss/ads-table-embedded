import {createInitialShopifyReportDispatcher, createShopifyReportDeliveryRepository} from "./shopify-initial-report-dispatch.server.js";
import {createInitialShopifyReportSnapshotWriter} from "./shopify-initial-report-snapshot-writer.server.js";
import {createShopifyReportDatasetLoader} from "./shopify-report-dataset-loader.server.js";
import {prepareShopifyReportPublicationSnapshot, readShopifyReportPublicationSnapshot} from "./shopify-report-publication-snapshot.server.js";
import {projectShopifyReportDataset} from "./shopify-report-row.server.js";
import {createShopifyReportSnapshotRepository} from "./shopify-report-snapshot-repository.server.js";
import {createShopifyProductCampaignProjector} from "./shopify-product-campaign-labels.server.js";

// Trusted scheduler composition. The private, autocommit reporting database
// is separate from the existing restricted Dataset writer connection.
export function createInitialShopifyReportPublication({
  database, cipher, submit, resolveShopTimeZone, now = Date.now, productCampaignGrouping = false,
}) {
  const snapshots = createShopifyReportSnapshotRepository(database);
  const projectReport = productCampaignGrouping
    ? createShopifyProductCampaignProjector({database})
    : projectShopifyReportDataset;
  const loadReport = createShopifyReportDatasetLoader({database, projectReport, now});
  const dispatch = createInitialShopifyReportDispatcher({
    snapshots, readSnapshot: readShopifyReportPublicationSnapshot, cipher,
    deliveries: createShopifyReportDeliveryRepository(database), submit, now,
  });
  return createInitialShopifyReportSnapshotWriter({
    loadReport, repository: snapshots, prepareSnapshot: prepareShopifyReportPublicationSnapshot,
    readSnapshot: readShopifyReportPublicationSnapshot, cipher, now, delivery: {dispatch, resolveShopTimeZone},
  });
}
