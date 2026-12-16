import {createGoogleReportLinkPostgresClient} from "../database/dataset-postgres.server.js";
import {registerReviewedGoogleReportProduct} from "../database/google-report-product-registration.server.js";
import {readStoredDatasetSources} from "../database/dataset-source-reader.server.js";
import {canonicalSourceJson} from "../database/source-evidence-store.server.js";
import {createGoogleSourceServerExecution} from "./google-source-server.server.js";

// Reviewed server work only. This runs before admitting the Dataset writer.
// Lookup absence is distinct from a failed read or an unknown mapping write.
export async function prepareGoogleDailyProductIdentity({
  owner, batches, claim, window, limits, signal, cipher, now, environment, options,
}) {
  const {selectTargets, reviewReportLink, loadMappingWork, poolFactory} = options;
  if (typeof selectTargets !== "function" || typeof reviewReportLink !== "function"
    || typeof loadMappingWork !== "function") throw Error("GOOGLE_DAILY_PRODUCT_IDENTITY_CONFIGURATION_REQUIRED");
  const stop = () => {
    if (signal?.aborted || now() >= limits.deadlineAt) throw Error("GOOGLE_DAILY_PRODUCT_IDENTITY_STOPPED");
  };
  stop();
  const database = createGoogleReportLinkPostgresClient({environment, deadlineAt: limits.deadlineAt, signal, now, poolFactory});
  try {
    const source = await readStoredDatasetSources({owner, batches, database, cipher, limits, signal, now});
    if (source.scope.jobId !== claim.id || source.scope.fence !== String(claim.fence)
      || source.scope.window.from !== window.from || source.scope.window.to !== window.to) {
      throw Error("GOOGLE_DAILY_PRODUCT_IDENTITY_CLAIM_MISMATCH");
    }
    const targets = structuredClone(await selectTargets(source));
    if (!Array.isArray(targets) || targets.length > 200
      || targets.some(t => !t?.identity || t.replacesMappingId !== null)) throw Error("GOOGLE_DAILY_PRODUCT_IDENTITY_TARGET_INVALID");
    const keys = new Set(targets.map(({role, identity: {nativeId, context}}) => canonicalSourceJson([
      role, nativeId, context?.merchant_id ?? null, context?.feed_label ?? null, context?.content_language ?? null,
    ])));
    if (keys.size !== targets.length) throw Error("GOOGLE_DAILY_PRODUCT_IDENTITY_DUPLICATE_TARGET");
    for (const target of targets) {
      stop();
      await registerReviewedGoogleReportProduct({
        source, database, cipher, target, now, deadlineAt: limits.deadlineAt, signal,
        reviewAuthority: reviewReportLink, refreshClaim: true,
        async prepareVerifiedMapping(request) {
          const work = await loadMappingWork(request);
          stop();
          const authority = work?.verified?.installationAuthority, shop = work?.verified?.identity?.shop;
          const {claim: candidateClaim, window: candidateWindow} = work?.execution ?? {};
          const plan = work?.configuration?.plan;
          if (!plan || !candidateClaim || authority?.workspaceId !== owner.workspaceId
            || String(authority.installGeneration) !== owner.generation || shop?.shopId !== owner.shopId
            || shop?.myshopifyDomain !== owner.shopDomain || candidateClaim.workspaceId !== owner.workspaceId
            || candidateClaim.installGeneration !== owner.generation || candidateClaim.accountId !== owner.accountId
            || candidateClaim.provider !== "google_ads" || candidateWindow?.from !== window.from || candidateWindow?.to !== window.to
            || canonicalSourceJson(plan.identity) !== canonicalSourceJson(request.identity)
            || !(Date.parse(plan.deadlineAt) <= request.deadlineAt)) throw Error("GOOGLE_DAILY_PRODUCT_IDENTITY_WORK_SCOPE_INVALID");
          const execution = createGoogleSourceServerExecution({...work, environment, now, signal});
          try {return await execution.run();}
          finally {await execution.close();}
        },
      });
    }
  } finally {await database.close();}
}
