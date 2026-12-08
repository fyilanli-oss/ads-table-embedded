// An explicit provider observation belongs to the same report day and scope.
// Product delivery is independent corroboration, and can contradict a negative claim.
export function reportCatalogUsage(provider, evidence, businessDate, observedCatalog = false) {
  const basis = provider === "meta" ? "meta_ad_configuration" :
    provider === "google_ads" ? "google_ad_product_data" : null;
  const observed = basis !== null && evidence?.basis === basis && typeof businessDate === "string"
    && evidence.businessDate === businessDate ? evidence.usesProductCatalog : null;
  if (observed === false) return observedCatalog ? "unknown" : "non_catalog";
  return observed === true || observedCatalog ? "catalog" : "unknown";
}
