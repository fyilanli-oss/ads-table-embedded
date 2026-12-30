import {sourcePayloadHash, sourceStoreOwner} from "../database/source-evidence-store.server.js";
import {conversionsReportEventHandles} from "../reporting/shopify-initial-report-schema.server.js";

const reports = ["account_performance", "product_performance"];
const required = {meta: reports, google_ads: reports, klaviyo: ["configuration", ...reports]};

// Decisions are observations only. Admission and authority must be checked again before work.
export function classifyDailyProgress(provider, evidence) {
  const review = {stage: "review"};
  if (!Object.hasOwn(required, provider) || !evidence) return review;
  const {state, parts, batchIds, digest, reports: views} = evidence;
  if (state === "not_started") return {stage: "source"};
  if (state === "active" || state === "blocked") return {stage: state};
  if (!["paused", "completed"].includes(state) || !Array.isArray(parts)) return review;

  // Merchant observations are not report batches. Never combine attempts from different reads.
  const inputs = parts.filter(x => provider !== "google_ads" || x.dataset !== "merchant_identity");
  if (!inputs[0]?.operation || inputs.some(x => !required[provider].includes(x.dataset)
    || x.operation !== inputs[0].operation || x.valid !== true)) return review;
  const batches = [];
  for (const name of required[provider]) {
    const group = inputs.filter(x => x.dataset === name).sort((a,b) => a.ordinal - b.ordinal);
    if (!group[0]?.attempt || group.some((x,i) => x.attempt !== group[0].attempt || x.ordinal !== i
      || x.count !== group.length || x.source !== (group.length > 1 ? "partial" : "complete"))) return review;
    for (const x of group) batches.push({attemptId:x.attempt, ordinal:x.ordinal});
  }
  if (state === "paused" && !digest && inputs.every(x => x.handoff === "pending")) {
    return {stage:"dataset", jobId:evidence.jobId, fence:evidence.fence, batches};
  }
  if (!digest || !Array.isArray(batchIds) || batchIds.length !== inputs.length ||
    inputs.some(x => x.handoff !== "consumed" || x.digest !== digest || !batchIds.includes(x.id))) return review;
  if (state !== "completed") return {stage:"closure"};


  const missing = [];
  for (const handle of conversionsReportEventHandles) {
    const matching = (views ?? []).filter(x => x.handle === handle);
    if (!matching.length) { missing.push(handle); continue; }
    const [view] = matching;
    if (matching.length !== 1 || !batchIds.includes(view.anchor) || view.unresolved ||
      !Number.isSafeInteger(view.expected) || view.received > view.expected) return review;
    if (view.received < view.expected) missing.push(handle);
  }
  if (missing.length && provider === "meta") return {stage:"delivery_unavailable"};
  return missing.length ? {stage:"delivery", handles:missing} : {stage:"complete"};
}

export async function inspectDailyProgress(database, owner, businessDate) {
  const bound = sourceStoreOwner(owner);
  if (!Object.hasOwn(required, bound.provider) || !/^\d{4}-\d{2}-\d{2}$/.test(businessDate))
    throw Error("DAILY_PROGRESS_INPUT_INVALID");
  const scope = sourcePayloadHash([bound.provider, bound.connectionId, bound.accountId]);
  const {rows} = await database.query("select operations.inspect_daily_progress($1::jsonb,$2::date,$3::text) as result",
    [JSON.stringify(bound),businessDate,scope]);
  if (rows?.length !== 1 || !rows[0].result) throw Error("DAILY_PROGRESS_UNAVAILABLE");
  return classifyDailyProgress(bound.provider, rows[0].result);
}
