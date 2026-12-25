import {sourcePayloadHash} from "../database/source-evidence-store.server.js";
import {resolveReportRetentionPolicy} from "../database/report-retention-policy.server.js";
import {klaviyoBusinessDayTimeframe} from "../providers/klaviyo-reporting.server.js";
import {initialReportEventHandles, reportEventCurrency} from "./shopify-initial-report-schema.server.js";
const digest = /^[a-f0-9]{64}$/;
const unavailable = () => { throw new Error("SHOPIFY_INITIAL_REPORT_SNAPSHOT_UNCONFIRMED"); };

// The trusted loader reads the approved report projection for this receipt.
// Storage and crypto are supplied by the worker composition.
export function createInitialShopifyReportSnapshotWriter({
  loadReport, repository, prepareSnapshot, readSnapshot, cipher, now = Date.now, delivery, handles = initialReportEventHandles,
}) {
  if ([loadReport, repository?.store, repository?.load, prepareSnapshot, readSnapshot, cipher?.seal, cipher?.open, now]
    .some(fn => typeof fn !== "function")) throw new TypeError("SHOPIFY_INITIAL_REPORT_SNAPSHOT_INPUT_INVALID");
  if (delivery !== undefined && [delivery?.dispatch, delivery?.resolveShopTimeZone].some(fn => typeof fn !== "function")) {
    throw new TypeError("SHOPIFY_INITIAL_REPORT_DELIVERY_INPUT_INVALID");
  }

  const currency = reportEventCurrency(handles[0]);
  if (!currency || handles.some(handle => reportEventCurrency(handle) !== currency)) unavailable();

  return async function saveInitialShopifyReport({owner, receipt, deadlineAt, stop}) {
    if (receipt?.revision !== 1 || receipt.status !== "consumed" || receipt.comparison !== "matched"
      || receipt.consumerReceipt !== true || receipt.checkpointAdvanced !== true
      || typeof receipt.digest !== "string" || !digest.test(receipt.digest)
      || !Array.isArray(receipt.batchIds) || receipt.batchIds.length === 0) unavailable();

    stop();
    const report = await loadReport({owner, receipt, deadlineAt});
    stop();
    if (report?.coverage !== "complete" || report.publicationKey !== receipt.digest
      || report.businessDate !== receipt.businessDate || !receipt.batchIds.includes(report.sourceBatchId)
      || report.currency !== currency || !Array.isArray(report.views) || report.views.length !== handles.length
      || handles.some(handle => report.views.filter(view => view?.eventHandle === handle && Array.isArray(view.rows)).length !== 1)) {
      unavailable();
    }

    const {until: retainUntil} = resolveReportRetentionPolicy(receipt);
    const reportScopeKey = sourcePayloadHash([owner.provider, owner.connectionId, owner.accountId]);
    const snapshots = handles.map(eventHandle => {
      const {rows} = report.views.find(view => view.eventHandle === eventHandle);
      const publication = {
        workspaceId: owner.workspaceId, installationId: owner.installationId, installationGeneration: owner.generation,
        shopId: owner.shopId, reportScopeKey, sourceBatchId: report.sourceBatchId, businessDate: receipt.businessDate,
        eventHandle, currency: report.currency, publicationKey: receipt.digest, retainUntil, coverage: "complete",
      };
      return {publication, snapshot: prepareSnapshot({publication, rows, cipher, ...(report.spendBasis ? {spendBasis: report.spendBasis} : {}), now: new Date(now()).toISOString()})};
    });

    for (const {publication, snapshot} of snapshots) {
      stop();
      const stored = await repository.store(snapshot);
      if (stored !== "stored" && stored !== "already_stored") unavailable();
      stop();
      const persisted = await repository.load(snapshot.binding, snapshot.digest);
      if (!persisted) unavailable();
      readSnapshot({publication, expectedDigest: snapshot.digest, snapshot: persisted, cipher, now: new Date(now()).toISOString()});
    }
    if (delivery) {
      try {
        stop();
        const shopTimeZone = await delivery.resolveShopTimeZone({owner, deadlineAt});
        stop();
        // Anchor each event to the Dataset's date in the shop's reporting calendar.
        // Provider account time zones and execution time may differ.
        const timestamp = new Date(klaviyoBusinessDayTimeframe({businessDate: receipt.businessDate, timeZone: shopTimeZone}).start).toISOString();
        for (const {snapshot} of snapshots) {
          stop();
          const outcome = await delivery.dispatch({
            binding: snapshot.binding, expectedDigest: snapshot.digest, timestamp, shopTimeZone, stop,
          });
          if (outcome?.state !== (snapshot.rowCount === 0 ? "empty" : "received")
            || [outcome.received, outcome.alreadyReceived].some(count => !Number.isSafeInteger(count) || count < 0)
            || outcome.received + outcome.alreadyReceived !== snapshot.rowCount) unavailable();
        }
      } catch {
        throw new Error("SHOPIFY_INITIAL_REPORT_DELIVERY_UNCONFIRMED");
      }
    }
    return true;
  };
}
