import {sourcePayloadHash} from "../database/source-evidence-store.server.js";

const handles = [
  "adstable-1.ecosystem_product_sku_probe",
  "adstable-1.ecosystem_channel_sku_probe",
];
const digest = /^[a-f0-9]{64}$/;
const unavailable = () => { throw new Error("SHOPIFY_REREAD_REPORT_DELIVERY_UNCONFIRMED"); };

// The private loader must verify the retained initial snapshot, independent
// report visibility evidence, and the current Dataset bound to this receipt.
// The first publication's timestamp and shop time zone are reused.
export function createShopifyRereadReportDelivery({loadCorrection, diffRevisions, dispatchRows}) {
  if ([loadCorrection, diffRevisions, dispatchRows].some(fn => typeof fn !== "function")) {
    throw new TypeError("SHOPIFY_REREAD_REPORT_DELIVERY_INPUT_INVALID");
  }

  return async function deliver({owner, receipt, deadlineAt, stop}) {
    if (receipt?.revision !== 2 || receipt.status !== "consumed" || receipt.comparison !== "matched"
      || receipt.consumerReceipt !== true || receipt.checkpointAdvanced !== true
      || typeof receipt.digest !== "string" || !digest.test(receipt.digest)
      || !Array.isArray(receipt.batchIds) || receipt.batchIds.length === 0) unavailable();

    stop();
    const correction = await loadCorrection({owner, receipt, deadlineAt});
    stop();
    const {previous, next, timestamp, shopTimeZone} = correction ?? {};
    const scope = {
      workspaceId: owner.workspaceId, installationId: owner.installationId, installationGeneration: owner.generation,
      shopId: owner.shopId, reportScopeKey: sourcePayloadHash([owner.provider, owner.connectionId, owner.accountId]),
      businessDate: receipt.businessDate, currency: "TRY",
    };
    for (const publication of [previous, next]) {
      if (publication?.coverage !== "complete" || Object.entries(scope).some(([field, value]) => publication[field] !== value)
        || !Array.isArray(publication.views) || publication.views.length !== handles.length
        || handles.some(handle => publication.views.filter(view => view?.eventHandle === handle && Array.isArray(view.rows)).length !== 1)) {
        unavailable();
      }
    }
    if (previous.revision !== 1 || previous.reportState !== "confirmed"
      || typeof previous.publicationKey !== "string" || !digest.test(previous.publicationKey)
      || next.revision !== 2 || next.publicationKey !== receipt.digest || next.publicationKey === previous.publicationKey
      || next.previousPublicationKey !== previous.publicationKey || !receipt.batchIds.includes(next.sourceBatchId)) unavailable();

    // Both report diffs must be known before either report can submit a row.
    const plans = handles.map(eventHandle => {
      const {rows: before} = previous.views.find(view => view.eventHandle === eventHandle);
      const {rows: after} = next.views.find(view => view.eventHandle === eventHandle);
      const plan = diffRevisions(
        {...scope, eventHandle, publicationKey: previous.publicationKey, coverage: previous.coverage,
          reportState: previous.reportState, rows: before},
        {...scope, eventHandle, publicationKey: next.publicationKey, previousPublicationKey: next.previousPublicationKey,
          coverage: next.coverage, rows: after},
      );
      if (plan?.state !== "ready" || plan.businessDate !== scope.businessDate || plan.publicationKey !== next.publicationKey
        || !Array.isArray(plan.events)) unavailable();
      return {eventHandle, rows: plan.events};
    });

    for (const {eventHandle, rows} of plans) {
      stop();
      if (rows.length === 0) continue;
      const binding = {...scope, eventHandle, sourceBatchId: next.sourceBatchId, publicationKey: next.publicationKey};
      const outcome = await dispatchRows({binding, timestamp, shopTimeZone, rows, stop});
      if (outcome?.state !== "received"
        || [outcome.received, outcome.alreadyReceived].some(count => !Number.isSafeInteger(count) || count < 0)
        || outcome.received + outcome.alreadyReceived !== rows.length) unavailable();
    }
    return true;
  };
}
