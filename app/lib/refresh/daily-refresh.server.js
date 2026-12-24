import {createRefreshWorkRepository} from "../database/refresh-work-repository.server.js";
import {createGoogleServerRuntime} from "./google-server-runtime.server.js";
import {createScheduledDatasetPostgresClient} from "../database/dataset-postgres.server.js";
import {createConfiguredSourceEvidenceCipher} from "../database/source-evidence-config.server.js";
import {reconcileStoredDatasetSources} from "../database/dataset-reconciliation.server.js";
import {deliverClosedDataset} from "./closed-dataset-delivery.server.js";
import {datasetWriteQueueReason, enqueueDatasetWrite} from "./dataset-write-queue.server.js";

// Shared continuation for a private provider capture. Transport and authority
// for the Shopify delivery job remain with the caller.
export function createDailyRefreshExecution({
  capture, createCapture, deliver, datasetPoolFactory, prepareDataset,
}) {
  if (typeof deliver !== "function") throw new TypeError("DAILY_REFRESH_DELIVERY_REQUIRED");
  const environment = {...capture.environment}, now = capture.now ?? Date.now;
  const cipher = createConfiguredSourceEvidenceCipher(environment);
  let publication, publicationClient, releasePublication, started = false;

  const raw = createCapture({
    ...capture, environment,
    async dailyDatasetHandoff({owner, batches, claim, window, limits, signal}) {
      const prepared = await prepareDataset?.({owner, batches, claim, window, limits, signal, cipher, now, environment});
      if (prepared?.held) return {closed: false, status: "unconfirmed", reason: prepared.held};
      // The capture closes its own clients before Shopify submission. Keep only a
      // durable reservation between phases, never a transaction across HTTP.
      publicationClient = createGoogleServerRuntime({environment, poolFactory: capture.runtimePoolFactory});
      releasePublication = await createRefreshWorkRepository(publicationClient).reservePublication(claim);
      const googleDailyPackages = owner.provider === "google_ads";
      try {
        return await enqueueDatasetWrite({claim, deadlineAt: limits.deadlineAt, signal, now, async write() {
          const database = createScheduledDatasetPostgresClient({
            environment, deadlineAt: limits.deadlineAt, signal, now, poolFactory: datasetPoolFactory,
            googleDailyPackages,
          });
          try {
            const receipt = await reconcileStoredDatasetSources({
              owner, batches, cipher, database, now, signal, limits, expectedRevision: 0,
              scheduled: true, googleDailyPackages, klaviyoClickIdentity: prepared?.klaviyoClickIdentity,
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
      if (started) throw Error("DAILY_REFRESH_EXECUTION_USED");
      started = true;
      try {
        const refresh = await raw.run();
        const delivery = refresh.status === "completed" && publication
          ? await deliverClosedDataset({...publication, deliver}) : "waiting_for_dataset";
        return {...refresh, delivery};
      } finally {
        try { await releasePublication?.(); }
        finally { await publicationClient?.close(); }
      }
    },
    close: raw.close,
  });
}
