import {META_PRODUCT_INTENT_EXTENSION_VERSION} from "../database/dataset-storage.server.js";
import {META_PD_METRIC_SOURCES, META_AD_CHANNEL_INSIGHTS_FIELDS, metaProductQueryFields} from "./meta-reporting.server.js";
import {baseStoredFact, setStoredMetric, storedFieldMap, validateStoredProjectionScope, finalizeStoredProjection} from "./stored-dataset-projection.server.js";
import {META_CATALOG_CONFIGURATION_FAMILY, META_CATALOG_CONFIGURATION_FIELDS, confirmsMetaWithoutCatalog} from "./meta-catalog-configuration.server.js";
import {recordDatasetCatalogEvidence} from "../database/dataset-catalog-evidence.server.js";
import {sourceText, sourceDecimal, addSourceDecimals, positiveSourceDecimal} from "../database/dataset-source-values.server.js";
import {validateCurrentMappingEvidence} from "../database/verified-mapping-store.server.js";

const fail = code => {throw Error("DATASET_PROJECTION_" + code);};
const PRODUCT_PURCHASE = "onsite_web_purchase";
const productIntentActions = {
  product_views: "onsite_web_view_content",
  add_to_cart: "onsite_web_add_to_cart",
  checkout: "onsite_web_initiate_checkout",
  purchase: PRODUCT_PURCHASE,
};
function value(f, spec) {
  const raw = f[spec.field];
  if (!spec.action_type) return sourceDecimal(raw);
  if (raw === null || raw === undefined) return null;
  if (!Array.isArray(raw)) fail("ACTION_SHAPE_INVALID");
  const selected = raw.filter(a => a?.action_type === spec.action_type);
  if (selected.length > 1) fail("ACTION_CONFLICT");
  return selected.length ? sourceDecimal(selected[0].value) : null;
}
const purchaseGroupKey = (ad, day, currency, timezone) => JSON.stringify([ad, day, currency, timezone]);

function comparePurchases(observations, rows) {
  const adRows = new Map(rows.filter(item => item.table === "pd_facts").map(({row}) =>
    [purchaseGroupKey(row.entity_id, row.business_date, row.source_currency, row.source_timezone), row]));
  const groups = new Map();
  for (const observation of observations) {
    const {ad_id, business_date, source_currency, source_timezone} = observation;
    const key = purchaseGroupKey(ad_id, business_date, source_currency, source_timezone);
    if (!groups.has(key)) groups.set(key, {
      ad_id, business_date, source_currency, source_timezone,
      product_event_count_observed: null, product_event_value_observed: null,
      product_rows_missing_count: 0, product_rows_missing_value: 0,
    });
    const group = groups.get(key);
    group.product_event_count_observed = addSourceDecimals(group.product_event_count_observed, observation.purchase_event_count);
    group.product_event_value_observed = addSourceDecimals(group.product_event_value_observed, observation.purchase_event_value);
    if (observation.purchase_event_count === null) group.product_rows_missing_count++;
    if (observation.purchase_event_value === null) group.product_rows_missing_value++;
  }
  const compare = (product, ad) => product === null || ad === null ? "missing" : product === ad ? "match" : "mismatch";
  return [...groups].map(([key, group]) => {
    const ad = adRows.get(key);
    const adCount = ad?.purchase ?? null, adValue = ad?.purchase_value ?? null;
    return {...group, ad_event_count: adCount, ad_event_value: adValue,
      count_comparison: compare(group.product_event_count_observed, adCount),
      value_comparison: compare(group.product_event_value_observed, adValue),
      // Matching observed totals do not establish exhaustive product coverage.
      exhaustive_product_coverage_proven: false};
  });
}

function purchaseSales(bundle, projection, {mappings, cipher, now}) {
  const performance = new Map(projection.rows.filter(({table}) => table === "cpd_product_performance_facts")
    .map(({row}) => [JSON.stringify([row.channel_id, row.native_product_id]), row]));
  const adRows = new Map();
  for (const {table, row} of projection.rows) {
    if (table === "pd_facts") adRows.set(row.entity_id, adRows.has(row.entity_id) ? null : row);
  }
  const observations = new Map();
  for (const observation of projection.purchaseObservations) {
    if (observation.purchase_event_count === "0" && observation.purchase_event_value === "0") continue;
    if (!observations.has(observation.ad_id)) observations.set(observation.ad_id, []);
    observations.get(observation.ad_id).push(observation);
  }
  const sold = bundle.datasets.find(dataset => dataset.dataset === "product_performance");
  const additions = [];
  for (const comparison of projection.purchaseComparisons) {
    if (comparison.count_comparison !== "match" || comparison.value_comparison !== "match"
      || comparison.product_rows_missing_count || comparison.product_rows_missing_value
      || comparison.ad_event_count === "0") continue;
    const ad = adRows.get(comparison.ad_id);
    if (!ad) continue;
    const group = [];
    for (const observation of observations.get(comparison.ad_id) ?? []) {
      const {ad_id, product_id, purchase_event_count, purchase_event_value, source} = observation;
      const key = JSON.stringify([ad_id, product_id]);
      const product = performance.get(key);
      const mapping = mappings.get(key);
      if (!mapping || mapping.mapping?.nativeId !== product_id
        || !product || product.root_entity_id !== ad.root_entity_id || product.parent_entity_id !== ad.parent_entity_id
        || !/^[1-9]\d*$/.test(purchase_event_count) || !Number.isSafeInteger(Number(purchase_event_count))
        || purchase_event_value === null) break;
      const accepted = validateCurrentMappingEvidence(mapping, bundle.owner, cipher, now);
      const productPage = {ref: source};
      const adPages = ad.provenance.sources.map(ref => ({ref}));
      const row = baseStoredFact(bundle, sold, "cpd_product_sales_facts", [productPage, ...adPages],
        product.reporting_scope.native_breakdowns);
      for (const name of ["root_entity_type", "root_entity_id", "root_entity_name", "parent_entity_type",
        "parent_entity_id", "parent_entity_name", "campaign_type", "channel_type", "channel_id", "channel_resolution"]) {
        row[name] = product[name];
      }
      Object.assign(row, {
        source_identity: {kind: "daily", namespace: "product_sales", native: {
          entity_type: "ad", entity_id: ad_id, campaign_id: product.root_entity_id, sold_product_id: product_id,
        }},
        native_sold_product_id: product_id,
        product_context: structuredClone(mapping.mapping.context),
        sold_product_mapping_id: accepted.mappingId,
        native_sales_metrics: {meta_purchase_event_count: purchase_event_count},
      });
      setStoredMetric(row, "sales_value", purchase_event_value);
      group.push({table: "cpd_product_sales_facts", row});
    }
    if (group.length > 0 && group.length === observations.get(comparison.ad_id)?.length) additions.push(...group);
  }
  return additions;
}

export function projectStoredMetaDataset(bundle, {observeProductPurchases = false, saleEvidence} = {}) {
  validateStoredProjectionScope(bundle); if (bundle.owner.provider !== "meta") fail("PROVIDER_MISMATCH");
  if (!bundle.datasets.some(d => d.dataset === "account_performance") || !bundle.datasets.some(d => d.dataset === "product_performance")) fail("DATASET_MISSING");
  const rows = [], holds = [], auxiliary = [];
  const productDelivery = new Map(), configurations = new Map();
  const adKey = (row, adId) => JSON.stringify([row.business_date, row.source_timezone, row.source_currency,
    row.root_entity_id, row.parent_entity_id, adId]);
  const observations = observeProductPurchases === true || saleEvidence !== undefined ? new Map() : null;
  for (const dataset of bundle.datasets) {
    const product = dataset.dataset === "product_performance", family = product ? "ad_product_breakdown_daily_insights" : "ad_channel_daily_insights";
    if (!["account_performance", "product_performance"].includes(dataset.dataset)) fail("FAMILY_INVALID");
    let found = false, permission = false;
    for (const page of dataset.pages) {
      if (page.family === "meta_permission_check") {permission = true; auxiliary.push(page.family); continue;}
      if (!product && page.family === META_CATALOG_CONFIGURATION_FAMILY) {
        if (page.payload.selectedFields?.join() !== META_CATALOG_CONFIGURATION_FIELDS.join()) fail("QUERY_CHANGED");
        if (dataset.receipt.sourceState === "complete") {
          for (const record of page.payload.records) {
            if (configurations.has(record.adId)) fail("META_CATALOG_CONFIGURATION_DUPLICATE");
            configurations.set(record.adId, {record, source: page.ref});
          }
        }
        continue;
      }
      if (page.family !== family) fail("FAMILY_INVALID"); found = true;
      const version = page.payload.request?.productQueryVersion;
      const productFields = product ? metaProductQueryFields(version) : null;
      if (product ? !productFields : version !== undefined) fail("QUERY_CHANGED");
      const selected = product ? [...productFields, "product_id"] : META_AD_CHANNEL_INSIGHTS_FIELDS;
      if (page.payload.selectedFields?.join() !== selected.join() || page.payload.request?.level !== "ad" || page.payload.request?.timeIncrement !== 1
        || page.payload.request?.window?.from !== bundle.scope.window.from || page.payload.request?.window?.to !== bundle.scope.window.to) fail("QUERY_CHANGED");
      for (const record of page.payload.records) {
        const f = storedFieldMap(record);
        if (Object.keys(f).some(k => !selected.includes(k)) || f.account_id !== bundle.owner.accountId.slice(4)
          || f.date_start !== bundle.scope.window.from || f.date_stop !== bundle.scope.window.to) fail("NATIVE_SCOPE_INVALID");
        const ad = sourceText(f.ad_id), adset = sourceText(f.adset_id), campaign = sourceText(f.campaign_id);
        const table = product ? "cpd_product_performance_facts" : "pd_facts", r = baseStoredFact(bundle, dataset, table, [page], {adset_id: adset});
        Object.assign(r, {root_entity_type: "campaign", root_entity_id: campaign, root_entity_name: sourceText(f.campaign_name, {nullable: true}),
          parent_entity_type: "adset", parent_entity_id: adset, parent_entity_name: sourceText(f.adset_name, {nullable: true}),
          source_identity: {kind: "daily", namespace: product ? "product_performance" : "entity_performance", native: {entity_type: "ad", entity_id: ad, campaign_id: campaign}}});
        if (product) {
          const productId = sourceText(f.product_id);
          r.native_product_id = productId; r.source_identity.native.product_id = productId;
          Object.assign(r, {channel_type: "ad", channel_id: ad, channel_resolution: "verified", product_context: {product_id: productId}});
          setStoredMetric(r, "impression", sourceDecimal(f.impressions)); setStoredMetric(r, "click", sourceDecimal(f.clicks)); setStoredMetric(r, "spend_value", sourceDecimal(f.spend));
          if (r.source_completeness === "complete" && positiveSourceDecimal(f.impressions)) {
            const key = adKey(r, ad);
            if (!productDelivery.has(key)) productDelivery.set(key, page.ref);
          }
          if (version !== undefined) {
            for (const [metric, action_type] of Object.entries(productIntentActions)) {
              const observed = value(f, {field: "actions", action_type});
              if (observed !== null) r.metric_extensions[metric] = observed;
            }
            if (Object.keys(r.metric_extensions).length) r.extension_schema_version = META_PRODUCT_INTENT_EXTENSION_VERSION;
          }
          if (observations && version !== undefined) {
            const key = JSON.stringify([ad, r.business_date, productId]);
            if (observations.has(key)) fail("META_PURCHASE_PRODUCT_ROW_DUPLICATE");
            observations.set(key, {ad_id: ad, product_id: productId, business_date: r.business_date,
              source_currency: r.source_currency, source_timezone: r.source_timezone, action_type: PRODUCT_PURCHASE,
              purchase_event_count: value(f, {field: "actions", action_type: PRODUCT_PURCHASE}),
              purchase_event_value: value(f, {field: "action_values", action_type: PRODUCT_PURCHASE}),
              source: page.ref});
          }
          // The four native conversion fields stay in the encrypted source. Step18
          // has not established their sale/role meaning; no sales fact is invented.
          if (["converted_product_quantity", "converted_product_value", "converted_promoted_product_quantity", "converted_promoted_product_value"].some(k => f[k] !== undefined))
            holds.push({reason: "meta_sales_semantics_unproven", sourcePageId: page.ref.page_id});
        } else {
          Object.assign(r, {entity_type: "ad", entity_id: ad, entity_name: sourceText(f.ad_name, {nullable: true})});
          for (const [name, spec] of Object.entries(META_PD_METRIC_SOURCES)) setStoredMetric(r, name, value(f, spec));
        }
        rows.push({table, row: r});
      }
    }
    if (!found || !permission) fail("FAMILY_MISSING");
  }
  for (const {table, row} of rows) {
    if (table !== "pd_facts" || row.source_completeness !== "complete") continue;
    const source = productDelivery.get(adKey(row, row.entity_id));
    const configuration = configurations.get(row.entity_id);
    const nonCatalog = configuration && confirmsMetaWithoutCatalog(configuration.record,
      {accountId: bundle.owner.accountId, businessDate: row.business_date, timeZone: row.source_timezone, row});
    if (source && !nonCatalog) recordDatasetCatalogEvidence(row, "meta", "meta_product_delivery", source);
    if (!source && nonCatalog && bundle.datasets.every(dataset => dataset.receipt.sourceState === "complete")) {
      recordDatasetCatalogEvidence(row, "meta", "meta_ad_configuration", configuration.source, false);
    }
  }
  const result = finalizeStoredProjection(bundle, {rows, holds, auxiliary: [...new Set(auxiliary)]});
  // Only the explicit, read-only inspection opts in. These observations are
  // separate from the durable Dataset row list and do not enter report writes.
  if (observations) {
    result.purchaseObservations = [...observations.values()];
    result.purchaseComparisons = comparePurchases(result.purchaseObservations, result.rows);
  }
  // The scheduler supplies no mapping until the trusted Meta report-identity link exists.
  if (saleEvidence !== undefined && !result.holds.length && bundle.datasets.every(dataset => dataset.receipt.sourceState === "complete")) {
    result.rows.push(...purchaseSales(bundle, result, saleEvidence));
  }
  return result;
}
