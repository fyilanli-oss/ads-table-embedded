import {createScheduledDatasetPostgresClient} from "../database/dataset-postgres.server.js";
import {createConfiguredSourceEvidenceCipher} from "../database/source-evidence-config.server.js";
import {reconcileStoredDatasetSources} from "../database/dataset-reconciliation.server.js";
import {createGoogleRawCaptureExecution} from "./google-raw-server.server.js";
import {prepareGoogleDailyProductIdentity} from "./google-daily-product-identity.server.js";
import {deliverClosedDataset} from "./closed-dataset-delivery.server.js";
import {datasetWriteQueueReason, enqueueDatasetWrite} from "./dataset-write-queue.server.js";

// Internal single-run composition. The caller owns the separately authorized
// Shopify delivery adapter and its own deadline. No token is acquired here.
export function createGoogleDailyRefreshExecution({
  deliver, datasetPoolFactory, productIdentity, ...capture
} = {}) {
  if (typeof deliver !== "function") throw new TypeError("GOOGLE_DAILY_DELIVERY_REQUIRED");
  const environment = {...capture.environment}, now = capture.now ?? Date.now;
  const cipher = createConfiguredSourceEvidenceCipher(environment);
  let publication;
  const raw = createGoogleRawCaptureExecution({
    ...capture, environment, collectCatalogUsage: true,
    async dailyDatasetHandoff({owner, batches, claim, window, limits, signal}) {
      if (productIdentity) {
        try {
          await prepareGoogleDailyProductIdentity({
            owner, batches, claim, window, limits, signal, cipher, now, environment, options: productIdentity,
          });
        } catch {
          return {closed: false, status: "unconfirmed", reason: "google_product_identity_unconfirmed"};
        }
      }
      try {
        return await enqueueDatasetWrite({claim, deadlineAt: limits.deadlineAt, signal, now, async write() {
          const database = createScheduledDatasetPostgresClient({
            environment, deadlineAt: limits.deadlineAt, signal, now, poolFactory: datasetPoolFactory, googleDailyPackages: true,
          });
          try {
            const receipt = await reconcileStoredDatasetSources({
              owner, batches, cipher, database, now, signal, limits, expectedRevision: 0,
              scheduled: true, googleDailyPackages: true,
              admittedScope: {jobId: claim.id, fence: String(claim.fence), from: window.from, to: window.to},
            });
            if (receipt.jobCompleted === true) publication = {owner, receipt, businessDate: window.from};
            return {closed: receipt.jobCompleted === true, status: receipt.status, reason: receipt.holds?.[0]?.reason};
          } finally {
            await database.close();
          }
        }});
      } catch (error) {
        const reason = datasetWriteQueueReason(error);
        if (!reason) throw error;
        return {closed: false, status: "deferred", reason};
      }
    },
  });
  return Object.freeze({
    async run() {
      const refresh = await raw.run();
      const delivery = refresh.status === "completed" && publication
        ? await deliverClosedDataset({...publication, deliver}) : "waiting_for_dataset";
      publication = undefined;
      return {...refresh, delivery};
    },
    close: raw.close,
  });
}
