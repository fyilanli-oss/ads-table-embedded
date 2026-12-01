import {prepareShopifyReportEvent, sendShopifyReportEvent} from "./shopify-report-event.server.js";

const commonFields = ["advertised_product", "sold_product", "campaign", "sales_delta", "contribution_role"];
const requiredFields = new Map([
  ["adstable-1.ecosystem_product_sku_probe", [...commonFields, "ordered_quantity", "contributed_quantity"]],
  ["adstable-1.ecosystem_channel_sku_probe", [
    ...commonFields, "platform", "channel", "interactivity", "interacted_channel", "sales_role", "contribution_to_sales_amount",
  ]],
]);
const digest = /^[a-f0-9]{64}$/;
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const invalid = () => { throw new Error("SHOPIFY_INITIAL_REPORT_DISPATCH_INVALID"); };

function reportDate(timestamp, shopTimeZone) {
  const date = new Date(timestamp);
  if (typeof timestamp !== "string" || !Number.isFinite(date.getTime()) || timestamp !== date.toISOString()
    || typeof shopTimeZone !== "string" || shopTimeZone === "") invalid();
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: shopTimeZone, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(date);
  const fields = Object.fromEntries(parts.map(({type, value}) => [type, value]));
  return `${fields.year}-${fields.month}-${fields.day}`;
}

// Use the trusted private database in autocommit. The claim must commit
// before submit is called; an uncommitted transaction cannot own a send.
export function createShopifyReportDeliveryRepository(database) {
  if (typeof database?.query !== "function") invalid();

  async function single(sql, params) {
    const {rows} = await database.query(sql, params);
    if (rows?.length !== 1) invalid();
    return rows[0];
  }

  return {
    claim(binding, rowKey, {payload, payloadHash}) {
      return single(`select decision, new_claim_id as "claimId", send_state as state
        from operations.claim_shopify_report_delivery(
          $1::uuid, $2::bigint, $3::bigint, $4::text, $5::bigint, $6::date, $7::text, $8::text, $9::text, $10::text, $11::text
        )`, [
        binding.workspaceId, binding.installationId, binding.installationGeneration, binding.shopId, binding.sourceBatchId,
        binding.businessDate, binding.publicationKey, binding.eventHandle, rowKey, payload.idempotency_key, payloadHash,
      ]);
    },
    async record(binding, claimId, outcome) {
      const {recorded} = await single(`select operations.record_shopify_report_delivery(
        $1::uuid, $2::bigint, $3::bigint, $4::text, $5::uuid, $6::text, $7::integer
      ) as recorded`, [
        binding.workspaceId, binding.installationId, binding.installationGeneration, outcome.idempotencyKey,
        claimId, outcome.state, outcome.status,
      ]);
      return recorded === true;
    },
  };
}

function validateDispatch({binding, timestamp, shopTimeZone, stop}, now) {
  if (typeof stop !== "function" || !requiredFields.has(binding?.eventHandle) || binding.currency !== "TRY"
    || typeof binding.publicationKey !== "string" || !digest.test(binding.publicationKey)
    || reportDate(timestamp, shopTimeZone) !== binding.businessDate || Date.parse(timestamp) > now()) invalid();
}

// Only report jobs with verified Dataset evidence supply rows to this sender.
// The delivery repository rechecks the current publication before each claim.
export function createShopifyReportRowDispatcher({deliveries, submit, now = Date.now}) {
  if ([deliveries?.claim, deliveries?.record, submit, now].some(fn => typeof fn !== "function")) invalid();

  return async function dispatch({binding, timestamp, shopTimeZone, stop, rows}) {
    validateDispatch({binding, timestamp, shopTimeZone, stop}, now);
    if (!Array.isArray(rows) || new Set(rows.map(row => row?.rowKey)).size !== rows.length) invalid();
    let received = 0;
    let alreadyReceived = 0;
    const result = (state, reason) => ({state, received, alreadyReceived, ...(reason ? {reason} : {})});
    const events = rows.map(({rowKey, attributes}) => {
      const event = {
        shopId: binding.shopId, eventHandle: binding.eventHandle, timestamp, publicationKey: binding.publicationKey,
        rowKey, attributes,
      };
      const request = prepareShopifyReportEvent(event);
      if (typeof rowKey !== "string" || !digest.test(rowKey) || requiredFields.get(binding.eventHandle)
        .some(field => !Object.hasOwn(request.payload.attributes, field))) invalid();
      return {event, request};
    });

    for (const {event, request} of events) {
      stop();
      const claim = await deliveries.claim(binding, event.rowKey, request);
      if (claim?.decision === "already_recorded" && claim.state === "received") {
        alreadyReceived++;
        continue;
      }
      if (claim?.decision === "already_recorded") return result("held", "prior_delivery_incomplete");
      if (claim?.decision === "source_unavailable" || claim?.decision === "conflict") return result("held", claim.decision);
      if (claim?.decision !== "claimed" || claim.state !== "dispatching"
        || typeof claim.claimId !== "string" || !uuid.test(claim.claimId)) invalid();

      stop();
      const outcome = await sendShopifyReportEvent(event, submit);
      try {
        if (await deliveries.record(binding, claim.claimId, outcome) !== true) {
          return result("unconfirmed", "receipt_not_recorded");
        }
      } catch {
        return result("unconfirmed", "receipt_not_recorded");
      }
      if (outcome.state !== "received") return result(outcome.state);
      received++;
    }

    return result(events.length === 0 ? "empty" : "received");
  };
}

// binding and expectedDigest come from the trusted initial publication reference,
// independently of the stored envelope. submit must be bounded by the worker.
export function createInitialShopifyReportDispatcher({
  snapshots, readSnapshot, cipher, deliveries, submit, now = Date.now,
}) {
  if ([snapshots?.load, readSnapshot, cipher?.open].some(fn => typeof fn !== "function")) invalid();
  const dispatchRows = createShopifyReportRowDispatcher({deliveries, submit, now});

  return async function dispatch({binding, expectedDigest, timestamp, shopTimeZone, stop}) {
    validateDispatch({binding, timestamp, shopTimeZone, stop}, now);
    if (typeof expectedDigest !== "string" || !digest.test(expectedDigest)) invalid();
    stop();
    const stored = await snapshots.load(binding, expectedDigest);
    stop();
    if (stored === null) return {state: "held", received: 0, alreadyReceived: 0, reason: "snapshot_unavailable"};
    const verified = readSnapshot({
      publication: {...binding, coverage: "complete"}, expectedDigest, snapshot: stored, cipher,
      now: new Date(now()).toISOString(),
    });
    const rows = verified.rows.map(({rowKey, dimensions, metrics}) => ({rowKey, attributes: {...dimensions, ...metrics}}));
    return dispatchRows({binding, timestamp, shopTimeZone, stop, rows});
  };
}
