import {projectGoogleConversionFacts} from "./google-product-conversions.server.js";
import {summarizeConversions} from "./conversion-metrics.server.js";
import {projectShopifyConversionsDraft} from "./shopify-conversions-draft.server.js";
import {conversionsDimensions, conversionsReportEventHandles} from "./shopify-initial-report-schema.server.js";
import {createInitialShopifyReportDispatcher, createShopifyReportDeliveryRepository} from "./shopify-initial-report-dispatch.server.js";
import {createInitialShopifyReportSnapshotWriter} from "./shopify-initial-report-snapshot-writer.server.js";
import {prepareShopifyReportPublicationSnapshot, readShopifyReportPublicationSnapshot} from "./shopify-report-publication-snapshot.server.js";
import {createShopifyReportSnapshotRepository} from "./shopify-report-snapshot-repository.server.js";

// Verify the exact receipt and read the scoped facts in the same SQL statement.
// The receipt reader also verifies that all facts for the account/day belong to it.
const readClosedGoogleConversions = `with publication as materialized (
  select analytics.read_shopify_report_dataset(
    $1::uuid, $2::bigint, $3::bigint, $4::text, 'google_ads', $5::uuid, $6::text,
    $7::date, $8::text, $9::uuid, $10::text, $11::jsonb, 1
  ) as result
)
select result->>'sourceBatchId' as "sourceBatchId",
  case when result is not null and exists (
    select 1 from integrations.load_provider_account_authority($1::uuid, $3::bigint, 'google_ads') selected
    where selected.connection_id=$5::uuid and selected.reporting_account_id=$6::text
  ) and exists (
    select 1 from evidence.source_batches source
    join operations.refresh_runs run on run.workspace_id=source.workspace_id
      and run.install_generation=source.installation_generation and run.provider=source.primary_source
      and run.account_id=source.authority->>'accountId'
      and run.job_id=source.manifest->'googleDatasetRead'->>'jobId'
      and run.fence::text=source.manifest->'googleDatasetRead'->>'fence'
    where source.id=(result->>'sourceBatchId')::bigint and source.workspace_id=$1::uuid
      and source.installation_id=$2::bigint and source.installation_generation=$3::bigint
      and run.status='completed' and run.finished_at is not null
  ) then analytics.read_conversions_facts($1::uuid, $2::bigint, $3::bigint, $7::date, $7::date, 'google_ads')
  end as facts
from publication`;

const endpoint = "https://api.shopify.com/app/2026-10/events";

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

/** Separate Google delivery job. The worker supplies an already closed Dataset receipt and shop authority. */
export function createGoogleConversionsReportDelivery({
  database, cipher, resolveShopTimeZone, now = Date.now, fetchFn = globalThis.fetch,
}) {
  const snapshots = createShopifyReportSnapshotRepository(database);
  const deliveries = createShopifyReportDeliveryRepository(database);

  async function loadReport({owner, receipt}) {
    if (owner?.provider !== "google_ads" || receipt?.jobCompleted !== true) return null;
    const {rows} = await database.query(readClosedGoogleConversions, [
      owner.workspaceId, owner.installationId, owner.generation, owner.shopId, owner.connectionId, owner.accountId,
      receipt.businessDate, receipt.timeZone, receipt.operationId, receipt.digest, JSON.stringify(receipt.batchIds),
    ]);
    const publication = rows?.length === 1 ? rows[0] : null;
    if (!Array.isArray(publication?.facts) || !receipt.batchIds.includes(publication.sourceBatchId)) return null;
    const {product, channel} = projectGoogleConversionFacts(publication.facts);
    const draft = projectShopifyConversionsDraft(summarizeConversions(product, channel), {includeRowKeys: true});
    const views = conversionsReportEventHandles.map((eventHandle, index) => ({
      eventHandle,
      rows: (index === 0 ? draft.product : draft.channel).map(({rowKey, attributes}) => ({
        rowKey,
        dimensions: Object.fromEntries(conversionsDimensions.map(key => [key, attributes[key]])),
        metrics: Object.fromEntries(Object.entries(attributes).filter(([key]) => !conversionsDimensions.includes(key))),
      })),
    }));
    return {views, sourceBatchId: publication.sourceBatchId, publicationKey: receipt.digest,
      businessDate: receipt.businessDate, currency: "USD", coverage: "complete"};
  }

  return async function deliverGoogleConversions({owner, receipt, deadlineAt, accessToken, stop}) {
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
