import {validDatasetCatalogEvidence} from "../database/dataset-catalog-evidence.server.js";

// Native product delivery can contradict an explicit report-day negative.
export function reportCatalogUsage(provider, evidence, businessDate, observedCatalog = false) {
  const observed = validDatasetCatalogEvidence(provider, evidence, businessDate) ? evidence.usesProductCatalog : null;
  if (observed === false) return observedCatalog ? "unknown" : "non_catalog";
  return observed === true || observedCatalog ? "catalog" : "unknown";
}
