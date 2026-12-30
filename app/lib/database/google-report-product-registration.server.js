import {merchantLanguage} from "./google-merchant-language.server.js";
import {isStoredDatasetSource} from "./dataset-source-reader.server.js";
import {projectStoredGoogleDataset} from "../providers/stored-dataset-projection.server.js";
import {createVerifiedMappingRepository} from "./verified-mapping-store.server.js";
import {sourcePayloadHash} from "./source-evidence-store.server.js";

export const REGISTER_GOOGLE_REPORT_PRODUCT_SQL = "select identity.register_google_report_product_link($1::jsonb,$2::jsonb) as result";
export const LOOKUP_GOOGLE_REFRESH_MAPPING_SQL = "select identity.lookup_google_refresh_product_mapping($1::jsonb,$2::jsonb) as result";
export const REGISTER_GOOGLE_REFRESH_PRODUCT_SQL = "select identity.register_google_refresh_product_link($1::jsonb,$2::jsonb,$3::jsonb) as result";
const roleFields = {
  performance: ["cpd_product_performance_facts", "native_product_id"],
  sold: ["cpd_product_sales_facts", "native_sold_product_id"],
  advertised: ["cpd_product_sales_facts", "native_advertised_product_id"],
};
const id = value => typeof value === "string" && /^[1-9][0-9]{0,18}$/.test(value) && BigInt(value)<=9223372036854775807n;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const fail = code => { throw Error("GOOGLE_REPORT_PRODUCT_" + code); };

// Trusted server operation. The reviewer receives the authenticated proof and
// must explicitly approve its exact fingerprint. There is no default approval.
export async function registerReviewedGoogleReportProduct({source, database, cipher, reviewAuthority, now=Date.now, target, deadlineAt,
  refreshClaim=false, prepareVerifiedMapping, signal}) {
  target=structuredClone(target);
  if (!isStoredDatasetSource(source) || source.owner.provider!=="google_ads" || !target || !Object.hasOwn(roleFields,target.role)
    || !id(target.pageId) || !target.identity || (target.replacesMappingId!==null&&!id(target.replacesMappingId))
    || typeof reviewAuthority!=="function" || typeof now!=="function" || !Number.isSafeInteger(deadlineAt)
    || typeof refreshClaim!=="boolean" || refreshClaim && typeof prepareVerifiedMapping!=="function"
    || signal?.aborted || deadlineAt<=now() || deadlineAt>now()+600000) fail("INPUT_INVALID");
  const owner=source.owner, [table,nativeField]=roleFields[target.role];
  const product=source.datasets.find(dataset=>dataset.dataset==="product_performance");
  const page=product?.pages.find(item=>item.ref.page_id===target.pageId);
  const matches=projectStoredGoogleDataset(source,{googleDailyPackages:refreshClaim}).rows.filter(item=>item.table===table
    && item.row[nativeField]===target.identity.nativeId && item.row.provenance.sources.some(ref=>ref.page_id===target.pageId));
  const merchant=target.identity.context;
  if (!page || !merchant || !merchant.merchant_id || !merchant.feed_label || !merchant.content_language
    || !matches.length || matches.some(({row:{product_context:c}})=>c.merchant_id!==merchant.merchant_id
      || c.feed_label!==merchant.feed_label || merchantLanguage(c.language)!==merchant.content_language)) fail("REPORT_EVIDENCE_REQUIRED");
  const repository=googleMappingReader({refreshClaim,database,cipher,now});
  let mapping;
  try {mapping=await repository.readCurrent({owner,identity:target.identity});}
  catch (error) {
    if (!refreshClaim || error?.message !== "MAPPING_NOT_VERIFIED") throw error;
    if (signal?.aborted || now()>=deadlineAt) fail("STOPPED");
    // Run the existing reviewed Merchant and Shopify candidate flow once.
    // Its response cannot stand in for independently revalidated stored proof.
    const result=await prepareVerifiedMapping({owner,identity:structuredClone(target.identity),deadlineAt,signal});
    if (result?.status!=="verified" || signal?.aborted || now()>=deadlineAt) fail("MAPPING_NOT_VERIFIED");
    mapping=await repository.readCurrent({owner,identity:target.identity});
  }
  if (mapping.mappingId===target.replacesMappingId) fail("REPLACEMENT_INVALID");
  const claim={owner,businessDate:source.scope.window.from,role:target.role,identity:target.identity,
    page:page.ref,mappingId:mapping.mappingId,ruleId:mapping.ruleId,revision:mapping.revision,
    productId:mapping.productId,replacesMappingId:target.replacesMappingId};
  const proposalHash=sourcePayloadHash(claim);
  const approval=structuredClone(await reviewAuthority(structuredClone({claim,proposalHash,expiresAt:mapping.expiresAt})));
  const expiry=Date.parse(approval?.validUntil);
  if (signal?.aborted || now()>=deadlineAt || approval?.status!=="approved" || !uuid.test(approval.decisionId??"")
    || approval.proposalHash!==proposalHash || !Number.isFinite(expiry) || expiry<=now()
    || expiry>Date.parse(mapping.expiresAt) || new Date(expiry).toISOString()!==approval.validUntil) fail("EXPLICIT_REVIEW_REQUIRED");
  const body={businessDate:claim.businessDate,role:claim.role,mappingId:claim.mappingId,ruleId:claim.ruleId,
    revision:claim.revision,productId:claim.productId,replacesMappingId:claim.replacesMappingId,
    sourcePageId:page.ref.page_id,sourceBatchId:page.ref.batch_id,sourceDigest:page.ref.payload_hash,
    decisionId:approval.decisionId,proposalHash,validUntil:approval.validUntil,deadlineAt:new Date(deadlineAt).toISOString()};
  try {
    const args=[JSON.stringify(owner),JSON.stringify(body)];
    if(refreshClaim) args.push(JSON.stringify({businessDate:claim.businessDate,sourceContext:source.datasets[0].sourceContext}));
    const response=await database.query(refreshClaim?REGISTER_GOOGLE_REFRESH_PRODUCT_SQL:REGISTER_GOOGLE_REPORT_PRODUCT_SQL,args);
    const receipt=response.rows?.[0]?.result;
    if (response.rows?.length!==1 || receipt?.status!=="registered" || receipt.mappingId!==body.mappingId
      || receipt.businessDate!==body.businessDate || receipt.role!==body.role || receipt.decisionId!==body.decisionId) fail("RECEIPT_INVALID");
    return Object.freeze(receipt);
  } catch { fail("REGISTRATION_UNCONFIRMED"); }
}

export function googleMappingReader({refreshClaim,database,cipher,now}) {
  const mappingDatabase = refreshClaim ? {async query(_sql, args) {
    const result = await database.query(LOOKUP_GOOGLE_REFRESH_MAPPING_SQL, args);
    if (result.rows?.length === 1 && result.rows[0].result?.status === "not_verified") throw Error("MAPPING_NOT_VERIFIED");
    return result;
  }} : database;
  return createVerifiedMappingRepository({database:mappingDatabase,cipher,now});
}
