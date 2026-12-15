const configuredBasis = new Map([
  ["meta_ad_configuration", "meta"],
  ["google_ad_product_data", "google_ads"],
]);
const positiveBasis = new Map([
  ["meta_product_delivery", "meta"],
  ["google_campaign_feed", "google_ads"],
  ["google_search_campaign_feed", "google_ads"],
  ["google_product_delivery", "google_ads"],
]);

export function validDatasetCatalogEvidence(provider, proof, businessDate) {
  return (provider === "meta" || provider === "google_ads") && typeof businessDate === "string" && proof?.businessDate === businessDate
    && (configuredBasis.get(proof.basis) === provider && typeof proof.usesProductCatalog === "boolean"
      || positiveBasis.get(proof.basis) === provider && proof.usesProductCatalog === true);
}

export function validStoredDatasetCatalogEvidence(provider, proof, businessDate) {
  return validDatasetCatalogEvidence(provider, proof, businessDate)
    && (positiveBasis.get(proof.basis) === provider || proof.usesProductCatalog === false);
}

export function recordDatasetCatalogEvidence(row, provider, basis, source, usesProductCatalog = true) {
  const proof = {basis, businessDate: row.business_date, usesProductCatalog, sourcePageId: source.page_id};
  if (!validStoredDatasetCatalogEvidence(provider, proof, row.business_date)) throw new TypeError("DATASET_CATALOG_EVIDENCE_INVALID");
  if (!row.provenance.sources.some(ref => ref.batch_id === source.batch_id && ref.page_id === source.page_id)) {
    row.provenance.sources.push(source);
  }
  row.provenance.catalog_evidence = proof;
}
