import {projectGoogleConversionFacts} from "./google-product-conversions.server.js";
import {projectOtherConversionFacts} from "./meta-klaviyo-conversions.server.js";
import {summarizeConversions} from "./conversion-metrics.server.js";
import {projectShopifyConversionsDraft} from "./shopify-conversions-draft.server.js";
import {conversionsDimensions, conversionsReportEventHandles} from "./shopify-initial-report-schema.server.js";
import {createInitialShopifyReportDispatcher, createShopifyReportDeliveryRepository} from "./shopify-initial-report-dispatch.server.js";
import {createInitialShopifyReportSnapshotWriter} from "./shopify-initial-report-snapshot-writer.server.js";
import {prepareShopifyReportPublicationSnapshot, readShopifyReportPublicationSnapshot} from "./shopify-report-publication-snapshot.server.js";
import {createShopifyReportSnapshotRepository} from "./shopify-report-snapshot-repository.server.js";

const deliveryProviders = Object.freeze({
  google_ads: projectGoogleConversionFacts,
  klaviyo: facts => projectOtherConversionFacts("klaviyo", facts),
});
const readClosedConversions = `select "sourceBatchId", facts from analytics.read_closed_shopify_conversions(
  $1::uuid, $2::bigint, $3::bigint, $4::text, $5::uuid, $6::text, $7::date,
  $8::text, $9::uuid, $10::text, $11::jsonb, $12::text
)`;

const endpoint = "https://api.shopify.com/app/2026-10/events";

// One closed daily publication can use only one account's email plan.
// Capture the exact reader result. Never look up a newer period during delivery.
function emailSpendBasis(facts, businessDate) {
  let selected;
  for (const fact of facts) {
    if (fact.klaviyo_monthly_estimate == null) continue;
    const basis = {
      periodId: fact.spend_period_id, version: fact.correction_version, effectiveFrom: fact.spend_effective_from,
      amount: fact.klaviyo_monthly_estimate, currency: fact.source_currency,
    };
    if (fact.business_date !== businessDate ||
        (selected && (basis.periodId !== selected.periodId || basis.version !== selected.version ||
          basis.amount !== selected.amount || basis.effectiveFrom !== selected.effectiveFrom ||
          basis.currency !== selected.currency))) {
      throw new Error("KLAVIYO_SPEND_BASIS_INVALID");
    }
    selected = basis;
  }
  return selected;
}

// Token acquisition and live worker configuration are owned by the caller.
function appEventsSubmit({accessToken, deadlineAt, now, fetchFn}) {
  if (typeof accessToken !== "string" || !accessToken || /[\s\u0000-\u001f]/u.test(accessToken)
    || !Number.isSafeInteger(deadlineAt) || typeof fetchFn !== "function") {
    throw new TypeError("SHOPIFY_CONVERSIONS_TRANSPORT_INPUT_INVALID");
  }
  return payload => {
    const remaining = deadlineAt - now();
    if (remaining <= 0) throw new Error("SHOPIFY_CONVERSIONS_DELIVERY_STOPPED");
    return fetchFn(endpoint, {
      method: "POST",
      headers: {"Content-Type": "application/json", "User-Agent": "AdsTable/1.0", Authorization: "Bearer " + accessToken},
      body: JSON.stringify(payload),
      redirect: "error",
      signal: AbortSignal.timeout(Math.min(remaining, 15_000)),
    });
  };
}

/** Separate delivery job. The worker supplies an already closed Dataset receipt and shop authority. */
function createConversionsReportDelivery(provider, {
  database, cipher, resolveShopTimeZone, now = Date.now, fetchFn = globalThis.fetch,
}) {
  const project = deliveryProviders[provider];
  const snapshots = createShopifyReportSnapshotRepository(database, {conversions: true});
  const deliveries = createShopifyReportDeliveryRepository(database, {conversions: true});

  async function loadReport({owner, receipt}) {
    if (owner?.provider !== provider || receipt?.jobCompleted !== true) return null;
    const {rows} = await database.query(readClosedConversions, [
      owner.workspaceId, owner.installationId, owner.generation, owner.shopId, owner.connectionId, owner.accountId,
      receipt.businessDate, receipt.timeZone, receipt.operationId, receipt.digest, JSON.stringify(receipt.batchIds), provider,
    ]);
    const publication = rows?.length === 1 ? rows[0] : null;
    if (!Array.isArray(publication?.facts) || !receipt.batchIds.includes(publication.sourceBatchId)) return null;
    const {product, channel} = project(publication.facts);
    const draft = projectShopifyConversionsDraft(summarizeConversions(product, channel), {
      includeRowKeys: true, ...(provider === "klaviyo" ? {includeIntent: false} : {}),
    });
    const views = conversionsReportEventHandles.map((eventHandle, index) => ({
      eventHandle,
      rows: (index === 0 ? draft.product : draft.channel).map(({rowKey, attributes}) => ({
        rowKey,
        dimensions: Object.fromEntries(conversionsDimensions.map(key => [key, attributes[key]])),
        metrics: Object.fromEntries(Object.entries(attributes).filter(([key]) => !conversionsDimensions.includes(key))),
      })),
    }));
    const spendBasis = provider === "klaviyo" ? emailSpendBasis(publication.facts, receipt.businessDate) : undefined;
    return {views, ...(spendBasis ? {spendBasis} : {}), sourceBatchId: publication.sourceBatchId, publicationKey: receipt.digest,
      businessDate: receipt.businessDate, currency: "USD", coverage: "complete"};
  }

  return async function deliverConversions({owner, receipt, deadlineAt, accessToken, stop}) {
    const submit = appEventsSubmit({accessToken, deadlineAt, now, fetchFn});
    const dispatch = createInitialShopifyReportDispatcher({
      snapshots, readSnapshot: readShopifyReportPublicationSnapshot, cipher, deliveries, submit, now,
    });
    const saveAndDeliver = createInitialShopifyReportSnapshotWriter({
      loadReport, repository: snapshots, prepareSnapshot: prepareShopifyReportPublicationSnapshot,
      readSnapshot: readShopifyReportPublicationSnapshot, cipher, now, handles: conversionsReportEventHandles,
      delivery: {dispatch, resolveShopTimeZone},
    });
    return saveAndDeliver({owner, receipt, deadlineAt, stop() {
      if (now() >= deadlineAt) throw new Error("SHOPIFY_CONVERSIONS_DELIVERY_STOPPED");
      stop();
    }});
  };
}

export const createGoogleConversionsReportDelivery = options => createConversionsReportDelivery("google_ads", options);
export const createKlaviyoConversionsReportDelivery = options => createConversionsReportDelivery("klaviyo", options);
