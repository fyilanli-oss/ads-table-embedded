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
    async dailyDatasetHandoff({owner, batches, claim, window, limits, signal, markReady, withProducts}) {
      const googleDailyPackages = owner.provider === "google_ads";
      const base = {owner, batches, cipher, now, signal, limits, expectedRevision: 0,
        scheduled: true, googleDailyPackages,
        admittedScope: {jobId: claim.id, fence: String(claim.fence), from: window.from, to: window.to}};
      const openDatabase = () => createScheduledDatasetPostgresClient({
        environment, deadlineAt: limits.deadlineAt, signal, now, poolFactory: datasetPoolFactory, googleDailyPackages,
      });
      let database, commit;
      try {
        if (prepareDataset) {
          database = openDatabase();
          commit = await prepareDataset({...base, database}, withProducts);
          if (typeof commit !== "function") return {closed:false, status:commit.status, reason:commit.holds?.[0]?.reason};
          await markReady();
        }
        publicationClient = createGoogleServerRuntime({environment, poolFactory: capture.runtimePoolFactory});
        releasePublication = await createRefreshWorkRepository(publicationClient).reservePublication(claim);
        return await enqueueDatasetWrite({claim, deadlineAt: limits.deadlineAt, signal, now, async write() {
          database ??= openDatabase();
          const receipt = commit ? await commit() : await reconcileStoredDatasetSources({...base, database});
          if (receipt.jobCompleted === true) publication = {owner, receipt, businessDate: window.from};
          return {closed: receipt.jobCompleted === true, status: receipt.status, reason: receipt.holds?.[0]?.reason};
        }});
      } catch (error) {
        const reason = datasetWriteQueueReason(error);
        if (!reason) throw error;
        return {closed: false, status: "deferred", reason};
      } finally {
        await database?.close();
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
