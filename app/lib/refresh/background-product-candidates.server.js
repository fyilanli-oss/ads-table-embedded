import {loadMetaBackgroundOwner} from "./meta-background-owner.server.js";
import {loadGoogleBackgroundOwner} from "./google-background-owner.server.js";
import {loadKlaviyoBackgroundOwner} from "./klaviyo-background-owner.server.js";
import {getShopifyAdminRefreshSdkBridge} from "./shopify-admin-sdk-bootstrap.server.js";
import {
  createRefreshMetaCandidateReader, createRefreshMetaReportCandidateReader,
  createRefreshGoogleCandidateReader, createRefreshKlaviyoCandidateReader,
} from "./quota-authority-binding.server.js";

const jobs = new Map([
  ["meta", [loadMetaBackgroundOwner, createRefreshMetaCandidateReader]],
  ["google_ads", [loadGoogleBackgroundOwner, createRefreshGoogleCandidateReader]],
  ["klaviyo", [loadKlaviyoBackgroundOwner, createRefreshKlaviyoCandidateReader]],
]);

// Private worker entry for an already admitted product identity job. The runtime
// database supplies the installation. Source reads stay on the provider role.
export async function readBackgroundProductCandidates({
  runtimeDatabase, shopify, shopId, shopDomain, metaReport = false, ...options
}) {
  const claim = structuredClone(options.claim);
  const job = jobs.get(claim?.provider);
  if (!job || typeof metaReport !== "boolean" || (metaReport && claim.provider !== "meta")
    || ["verified", "backgroundProducts", "sdkBridge"].some(k => Object.hasOwn(options, k))) {
    throw Error("REFRESH_BACKGROUND_JOB_INVALID");
  }
  const sdkBridge = getShopifyAdminRefreshSdkBridge();
  const [loadOwner, create] = job;
  const owner = {workspaceId: claim.workspaceId, installGeneration: Number(claim.installGeneration), shopId, shopDomain};
  const verified = await loadOwner({database: runtimeDatabase, owner});
  const reader = metaReport ? createRefreshMetaReportCandidateReader : create;
  return reader({...options, claim, verified, sdkBridge,
    backgroundProducts: {database: runtimeDatabase, shopify}}).readEvidence();
}
