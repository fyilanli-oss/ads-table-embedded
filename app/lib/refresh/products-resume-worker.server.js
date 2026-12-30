import {checkRefreshQueueFromAuthority} from "./native-inventory.server.js";
import {classifyDailyProgress} from "./daily-progress.server.js";
import {createRefreshWorkRepository} from "../database/refresh-work-repository.server.js";
import {sourceStoreOwner} from "../database/source-evidence-store.server.js";
import {createMetaDailyRefreshExecution, createMetaRawCaptureExecution, readMetaRawCapturePlan} from "./meta-raw-server.server.js";
import {createGoogleRawCaptureExecution, readGoogleRawCapturePlan} from "./google-raw-server.server.js";
import {createKlaviyoRawCaptureExecution, readKlaviyoRawCapturePlan} from "./klaviyo-raw-server.server.js";
import {createGoogleDailyRefreshExecution} from "./google-daily-refresh.server.js";
import {createKlaviyoDailyRefreshExecution} from "./klaviyo-daily-refresh.server.js";
import {createDatasetServerExecution, readDatasetWritePlan} from "./dataset-server.server.js";

const adapters = {
  meta: [readMetaRawCapturePlan, createMetaRawCaptureExecution, createMetaDailyRefreshExecution],
  google_ads: [readGoogleRawCapturePlan, createGoogleRawCaptureExecution, createGoogleDailyRefreshExecution],
  klaviyo: [readKlaviyoRawCapturePlan, createKlaviyoRawCaptureExecution, createKlaviyoDailyRefreshExecution],
};

function matches(target, owner, day) {
  return target?.workspaceId === owner.workspaceId && target.installGeneration === owner.generation
    && target.shopId === owner.shopId && target.shopDomain === owner.shopDomain
    && target.connectionId === owner.connectionId && String(target.connectionVersion) === owner.connectionVersion
    && target.credentialId === owner.credentialId && target.accountId === owner.accountId
    && target.selectionId === owner.selectionEpoch && target.window.from === day && target.window.to === day;
}

async function executeOnce(execution) {
  try { return await execution.run(); }
  finally { await execution.close(); }
}

// Plans are private, already approved server inputs, never notification or browser payloads.
// Do not turn a closed or interrupted job into a second provider read.
export async function executeProductsResume(ticket, options) {
  const {day, progress, receipt} = ticket;
  const owner = sourceStoreOwner(ticket.owner);
  const decision = classifyDailyProgress(owner.provider, progress);
  if (decision.stage === "closure") return "closure_pending";
  if (!["source","dataset","delivery"].includes(decision.stage)) return decision.stage;
  if (!options) return "not_configured";
  const {environment, now = Date.now} = options;
  if (decision.stage === "delivery") {
    if (!receipt?.jobCompleted || receipt.businessDate !== day || receipt.digest !== progress.digest
      || receipt.revision !== 1 || typeof options.deliver !== "function") return "not_configured";
    return await options.deliver({owner,receipt,handles:decision.handles}) === true ? "delivered" : "unconfirmed";
  }
  if (decision.stage === "dataset") {
    const plan = readDatasetWritePlan(environment,now());
    if (!plan || plan.version !== 2 || plan.expectedRevision !== 0) return "not_configured";
    if (Object.keys(owner).some(key => owner[key] !== plan.owner[key])
      || plan.batches.length !== decision.batches.length || plan.batches.some((batch,i) =>
        batch.attemptId !== decision.batches[i].attemptId || batch.ordinal !== decision.batches[i].ordinal))
      return "authority_changed";
    const result = await executeOnce(createDatasetServerExecution({...options,operationId:plan.operationId}));
    return result.status === "consumed" && result.comparison === "matched" && result.businessDate === day
      && result.consumerReceipt && result.checkpointAdvanced ? "dataset_stored" : "unconfirmed";
  }
  const [readPlan, capture, daily] = adapters[owner.provider];
  const plan = readPlan(environment,now());
  if (!plan || (owner.provider === "google_ads" && plan.version !== 2)) return "not_configured";
  if (!matches(plan.target,owner,day)) return "authority_changed";
  const run = daily && options.deliver ? daily : capture;
  const result = await executeOnce(run({...options,operationId:plan.target.operationId}));
  if (result.status === "completed" && result.delivery === "delivered") return "delivered";
  if (result.status === "stored" && result.jobPaused && result.receiptVerified && result.contentVerified)
    return "source_stored";
  return "unconfirmed";
}

// Dedicated session, never a transaction pool or a Shopify route. Listen before the initial
// scan so a commit cannot fall between startup and registration. Claims survive process exit.
export async function startProductsResumeWorker({client, providers, resolveOptions, onError, onResult = () => {}}) {
  // Single-tenant private hosts can pass their approved plans directly. A shared host
  // resolves per ticket. Neither path can rewrite plan ownership or date.
  if (!resolveOptions && providers) resolveOptions = ({owner}) => providers[owner.provider];
  if (![client?.on,client?.off,client?.query,resolveOptions,onError,onResult].every(x=>typeof x==="function"))
    throw Error("PRODUCTS_WORKER_CONFIGURATION_REQUIRED");
  const store = createRefreshWorkRepository(client);
  let stopped=false, scanning, notified=false;
  async function drain() {
    do {
      notified=false;
      while (!stopped) {
        const {rows} = await client.query("select operations.claim_products_resume() as job");
        if (rows.length!==1) throw Error("PRODUCTS_CLAIM_UNCONFIRMED");
        const job=rows[0].job;
        if (!job) break;
        if (job.superseded) continue;
        const {stage,batches}=classifyDailyProgress(job.owner.provider,job.progress);
        let outcome="unconfirmed";
        try {
          let options;
          if (["source","dataset","delivery"].includes(stage)) {
            options=await resolveOptions({owner:job.owner, day:job.day, stage, id:job.id,
              batches});
          }
          if (stage==="source" && options) {
            const queue=await checkRefreshQueueFromAuthority({store});
            if (queue.status!=="checked") {
              if (queue.status!=="not_configured") throw Error("QUEUE_UNCONFIRMED");
              options=null;
            }
          }
          outcome=await executeProductsResume(job,options);
        } catch { outcome="unconfirmed"; }
        const closed=await client.query("select operations.finish_products_resume($1::uuid,$2::text) as ok",[job.id,outcome]);
        if (closed.rows[0]?.ok!==true) throw Error("PRODUCTS_FINISH_UNCONFIRMED");
        onResult({provider:job.owner.provider,day:job.day,stage,outcome});
      }
    } while (notified && !stopped);
  }
  function wake(event) {
    if (stopped || (event && event.channel!=="adstable_products_resume")) return;
    notified=true;
    if (!scanning) scanning=drain().catch(()=>{stopped=true;onError("PRODUCTS_WORKER_STOPPED");})
      .finally(()=>{scanning=undefined;if(notified&&!stopped)wake();});
  }
  function disconnected() {
    if (!stopped) { stopped=true; onError("PRODUCTS_WORKER_DISCONNECTED"); }
  }
  await client.query("listen adstable_products_resume");
  client.on("error",disconnected);
  client.on("end",disconnected);
  client.on("notification",wake);
  wake();
  return {async stop(){
    stopped=true;
    client.off("notification",wake);
    await scanning;
    try { await client.query("unlisten adstable_products_resume"); }
    finally { client.off("error",disconnected); client.off("end",disconnected); }
  }};
}
