import {randomUUID,createHash} from "node:crypto";
import {prepareGoogleRawDatasetPackages} from "../../app/lib/database/google-dataset-source-store.server.js";
import {sourceStoreFixture} from "./source-store-fixture.js";
import {datasetStorageFixture} from "./dataset-storage-fixture.js";
import {sourcePayloadHash} from "../../app/lib/database/source-evidence-store.server.js";
import {reportRetentionPolicy} from "../../app/lib/database/report-retention-policy.server.js";
import {buildGooglePmaxProductPurchaseQuery, GOOGLE_DAILY_PRODUCT_PURCHASE_PLAN, GOOGLE_PMAX_PRODUCT_PURCHASE_FAMILY, buildGoogleProductIntentQueries, GOOGLE_PRODUCT_INTENT_QUERY_FAMILIES, GOOGLE_DAILY_PRODUCT_INTENT_PLAN, buildGoogleCatalogUsageQuery, GOOGLE_CATALOG_USAGE_FAMILY, buildGoogleReportingQueries, GOOGLE_REPORTING_QUERY_FAMILIES, GOOGLE_DAILY_PRODUCT_QUERY_FAMILIES, GOOGLE_DAILY_PRODUCT_REPORT_PLAN} from "../../app/lib/providers/google-reporting.server.js";
import {parseGoogleRawJson, projectGoogleRawPage} from "../../app/lib/providers/google-raw-projection.server.js";
import {META_CATALOG_CONFIGURATION_FAMILY, META_CATALOG_CONFIGURATION_FIELDS, projectMetaCatalogConfiguration} from "../../app/lib/providers/meta-catalog-configuration.server.js";
import {parseMetaRawJson, projectMetaRawPage} from "../../app/lib/providers/meta-raw-projection.server.js";
import {createKlaviyoSourceCapture} from "../../app/lib/providers/klaviyo-source-capture.server.js";
import {buildKlaviyoCampaignValuesRequest, buildKlaviyoFlowValuesRequest, buildKlaviyoPdValuesRequest} from "../../app/lib/providers/klaviyo-reporting.server.js";

const day = "2026-11-01", window = {from: day, to: day};
function nativeGoogle(family, account, nonempty, purchase = "2.5", revenueMicros = "12500000") {
  if (family === "account_identity") return [{customer: {id: account, currencyCode: "USD", timeZone: "UTC", descriptiveName: "Synthetic"}}];
  if (!nonempty) return [];
  const base = {customer: {id: account}, campaign: {id: "10", name: "Synthetic Shopping", advertisingChannelType: "SHOPPING"},
    adGroup: {id: "20", name: "Synthetic Group"}, segments: {date: day}};
  if (family === "ad_group_channel_daily") return [{...base, metrics: {impressions: "9007199254740993", clicks: "4", costMicros: "1234567"}}];
  if (family === "shopping_ad_group_conversion_action_daily") return [{...base, segments: {...base.segments, conversionAction: "customers/123/conversionActions/1", conversionActionCategory: "PURCHASE"}, metrics: {conversions: purchase, conversionsValue: "12.250000000000000001"}}];
  if (family === "shopping_product_daily") return [{...base, segments: {...base.segments, productMerchantId: "99", productFeedLabel: "US", productItemId: "product-1"}, metrics: {impressions: "7", clicks: "2", costMicros: "1234567"}}];
  if (["shopping_cart_data_product_sales_daily", "cart_data_product_sales_daily"].includes(family)) return [{...base,
    segments: {...base.segments, productMerchantId: "99", productFeedLabel: "US", productItemId: "product-1", productSoldItemId: "product-1"},
    metrics: {unitsSold: "2", revenueMicros, leadUnitsSold: "2", leadRevenueMicros: revenueMicros, crossSellUnitsSold: "0", crossSellRevenueMicros: "0", allUnitsSold: "2", allRevenueMicros: revenueMicros}}];
  return [];
}
async function nativeKlaviyoPage(path, body, request = null) {
  const c = createKlaviyoSourceCapture({maxBytes: 100000, check() {}, signal: new AbortController().signal});
  // A native JSON number beyond IEEE precision, constructed without Number.
  await c.read(new Response(JSON.stringify(body).replaceAll('"9007199254740993"', '9007199254740993'), {headers: {"content-type": "application/json"}}), "https://a.klaviyo.com" + path);
  const page = c.finish()[0];
  return {family: page.family, ...page.payload, request: request ? {body: JSON.parse(request.body)} : {method: "GET", path}, selectedFields: request ? JSON.parse(request.body).data.attributes.statistics : ["records"]};
}

// Shared synthetic native rows for capture and stored-source tests. Cardinalities
// describe the input; no projected report row is removed to meet a target count.
export function googleDatasetNativeRows(family,account,{nonempty=true,googlePurchase="2.5",googleRevenueMicros,googleProducts=1,googleSalesProducts=googleProducts,shopifyMapping=false,mappedTimingSample=false,googleSharedSoldProduct=false}={}) {
  if(!Number.isInteger(googleProducts)||googleProducts<1||googleProducts>500||shopifyMapping&&googleProducts!==1
    ||!Number.isInteger(googleSalesProducts)||googleSalesProducts<0||googleSalesProducts>googleProducts)throw Error("SYNTHETIC_GOOGLE_PRODUCTS_INVALID");
  if(shopifyMapping&&["shopping_product_daily","shopping_cart_data_product_sales_daily","cart_data_product_sales_daily"].includes(family))return [];
  if((shopifyMapping||mappedTimingSample)&&["pmax_product_daily","pmax_cart_data_product_sales_daily"].includes(family)){
    const sales=family.includes("cart_data");
    const equivalent=sales?"shopping_cart_data_product_sales_daily":"shopping_product_daily";
    return nativeGoogle(equivalent,account,nonempty,googlePurchase,googleRevenueMicros).slice(0,sales?googleSalesProducts:1).map(row=>({
      customer:row.customer,campaign:{...row.campaign,advertisingChannelType:"PERFORMANCE_MAX"},metrics:row.metrics,
      segments:{...row.segments,productLanguage:"en",productItemId:"shopify_US_123_456",
        ...(sales?{productSoldItemId:shopifyMapping==="split_sale"?"shopify_US_124_457":"shopify_US_123_456"}:{})},
    }));
  }
  return nativeGoogle(family,account,nonempty,googlePurchase,googleRevenueMicros).flatMap(row=>{
    if(!["shopping_product_daily","shopping_cart_data_product_sales_daily","cart_data_product_sales_daily"].includes(family))return [row];
    const sales=family.includes("cart_data");
    return Array.from({length:sales?googleSalesProducts:googleProducts},(_,n)=>({...row,segments:{...row.segments,
      productItemId:"product-"+(n+1),...(sales?{productSoldItemId:googleSharedSoldProduct?"product-1":"product-"+(n+1)}:{})}})).slice(mappedTimingSample?1:0);
  });
}

/** All native responses/credentials/owners are synthetic. Real capture projection,
 * AEAD and decrypt paths are used; this fake DB is not SQL/native acceptance. */
export async function datasetSourceBindingFixture(provider = "google_ads", {nativeCapture, nonempty = true, missingMetric = false, mixedMetrics = false, eventOrderId = null, googlePurchase = "2.5", googleRevenueMicros, googleProducts=1, googleSalesProducts=googleProducts, googleSharedSoldProduct=false, googlePmaxChannel=false, googlePmaxMerchantId, googlePmaxDatedGroups, googlePmaxPurchaseGroups, googleProductPurchase = "0", googleProductCarts = "2.5", googlePageSize=25, googleStorageMaxBytes=1048576, googleDailyReport=false, googleProductIntent=false, googleCurrency="USD", klaviyoCurrency="USD", klaviyoDailyPurchaseOnly=false, klaviyoEvents=null, klaviyoReportRows=null, klaviyoClickPages=[], shopifyMapping=false, metaPackedImpressions=null, metaProductQueryVersion, metaPurchaseReplay, metaAdConfiguration, googleExtraRows, googleSearchCatalogUsage, googleSearchFeeds, googleSearchCartSale=false, googleSearchOrderCount, googleSearchSalesValue, googleProductLanguage, googleOfferId, googleProductLanguages=true, owner: givenOwner = null, cipher: givenCipher = null, jobId = "synthetic-binding-job"} = {}) {
  const owner = givenOwner ? structuredClone(givenOwner) : datasetStorageFixture().owner;
  if (!givenOwner) {owner.installationId = "1"; owner.provider = provider; owner.accountId = provider === "meta" ? "act_123" : provider === "klaviyo" ? "account-1" : "123";}
  if (provider === "klaviyo") owner.selectionEpoch = null;
  const captureWindow = nativeCapture?.window ?? (metaPurchaseReplay ? {from: metaPurchaseReplay.day, to: metaPurchaseReplay.day} : window);
  const operationId = randomUUID(), fence = "1", source = {workspaceId: owner.workspaceId, installGeneration: owner.generation,
    provider, accountId: owner.accountId, connectionId: owner.connectionId, connectionVersion: owner.connectionVersion, accountRowId: "1", selectionId: owner.selectionEpoch,
    eligibleFromMs: Date.parse("2026-10-31T00:00:00Z"), timezone: "UTC", currency: provider === "google_ads" ? googleCurrency : provider === "klaviyo" ? klaviyoCurrency : metaPurchaseReplay?.currency ?? "USD"};
  const spec = provider === "google_ads" ? {read: "googleDatasetRead", digest: "googleDatasetInputDigest", schema: "google-raw-datasets-v2", sanitizer: "google-query-fields-v1"}
    : provider === "meta" ? {read: "metaDatasetRead", digest: "metaDatasetInputDigest", schema: "meta-raw-datasets-v1", sanitizer: "meta-query-fields-v1"}
      : {read: "klaviyoDatasetRead", digest: "klaviyoDatasetInputDigest", schema: "klaviyo-raw-datasets-v1", sanitizer: "klaviyo-native-fields-v1"};
  const observation = nativeCapture?.observation ?? {};
  const native = [];
  if (nativeCapture) {
    native.push(...await nativeCapture.read(owner));
  } else if (provider === "google_ads") {
    if(!Number.isInteger(googlePageSize)||googlePageSize<1||googlePageSize>10000)throw Error("SYNTHETIC_GOOGLE_PAGE_SIZE_INVALID");
    const dateWindow = {start: day, end: day};
    const queries = {...buildGoogleReportingQueries({dateWindow, pmaxDatedSales: googlePmaxDatedGroups !== undefined, campaignFeedTypes: googleSearchFeeds !== undefined, productLanguages:googleProductLanguages}), ...buildGoogleProductIntentQueries(dateWindow,{productLanguages:googleProductLanguages}), [GOOGLE_PMAX_PRODUCT_PURCHASE_FAMILY]: buildGooglePmaxProductPurchaseQuery(dateWindow), [GOOGLE_CATALOG_USAGE_FAMILY]: buildGoogleCatalogUsageQuery(dateWindow)};
    const accountFamilies = GOOGLE_REPORTING_QUERY_FAMILIES.slice(0, 9);
    if (googleSearchCatalogUsage) accountFamilies.push(GOOGLE_CATALOG_USAGE_FAMILY);
    const pmaxPurchaseEnabled = googlePmaxPurchaseGroups !== undefined;
    const productFamilies = googleProductIntent || pmaxPurchaseEnabled
      ? [...GOOGLE_DAILY_PRODUCT_QUERY_FAMILIES, ...GOOGLE_PRODUCT_INTENT_QUERY_FAMILIES,
        ...(pmaxPurchaseEnabled ? [GOOGLE_PMAX_PRODUCT_PURCHASE_FAMILY] : [])]
      : googleDailyReport ? GOOGLE_DAILY_PRODUCT_QUERY_FAMILIES : GOOGLE_REPORTING_QUERY_FAMILIES.slice(9);
    for (const [dataset, families] of [["account_performance", accountFamilies], ["product_performance", productFamilies]]) {
      native.push({dataset, pages: families.flatMap(family => {
       const rows=googleDatasetNativeRows(family,owner.accountId,{nonempty,googlePurchase,googleRevenueMicros,googleProducts,googleSalesProducts,shopifyMapping,googleSharedSoldProduct});
       if (GOOGLE_PRODUCT_INTENT_QUERY_FAMILIES.includes(family)) {
         const baseFamily = family === "shopping_product_intent_daily" ? "shopping_product_daily" : "pmax_product_daily";
         const products = googleDatasetNativeRows(baseFamily, owner.accountId, {nonempty, googleProducts, shopifyMapping});
         for (const product of products) for (const [conversionActionCategory, conversions] of [
           ["ADD_TO_CART", googleProductCarts], ["BEGIN_CHECKOUT", "1"], ["PURCHASE", googleProductPurchase],
         ]) rows.push({...product, segments: {...product.segments, conversionActionCategory}, metrics: {conversions}});
       }
       if (googleSearchCatalogUsage || googleSearchFeeds !== undefined || googleSearchCartSale) {
         const base = {customer: {id: owner.accountId}, campaign: {id: "80", name: "Synthetic Search", advertisingChannelType: "SEARCH"}, segments: {date: day}};
         if (family === "campaign_context") for (const feedTypes of googleSearchFeeds ?? []) {
           rows.push({...base, campaign: {...base.campaign, feedTypes, shoppingSetting: {merchantId: "99", feedLabel: "US"}}});
         }
         if (googleSearchCartSale && family === "search_cart_data_product_sales_daily") {
           rows.push({...base, adGroup: {id: "81", name: "Synthetic Ad Group"},
             segments: {...base.segments, productMerchantId: "99", productFeedLabel: "US", productSoldItemId: "search-sold"},
             metrics: {unitsSold: "2", revenueMicros: "20000000"}});
         }
         if (["search_ad_channel_daily", "search_ad_conversion_action_daily", GOOGLE_CATALOG_USAGE_FAMILY].includes(family)) {
         if (family === GOOGLE_CATALOG_USAGE_FAMILY) {
           for (const [flag, impressions] of googleSearchCatalogUsage) rows.push({...base, segments: {...base.segments, adUsingProductData: flag}, metrics: {impressions}});
         } else {
           const leaf = {...base, adGroup: {id: "81", name: "Synthetic Ad Group"}, adGroupAd: {ad: {id: "82", name: "Synthetic Ad"}}};
           rows.push(family === "search_ad_channel_daily" ? {...leaf, metrics: {impressions: "20", clicks: "1", costMicros: "2000000"}}
             : {...leaf, segments: {...leaf.segments, conversionAction: "customers/123/conversionActions/1", conversionActionCategory: "PURCHASE"},
               metrics: {conversions: googleSearchOrderCount ?? (googleSearchCartSale ? "3" : "1"), conversionsValue: googleSearchSalesValue ?? "30"}});
         }
         }
       }
       if (family === GOOGLE_PMAX_PRODUCT_PURCHASE_FAMILY) {
         for (const {group, item, conversions = "1.5"} of googlePmaxPurchaseGroups) {
           rows.push({customer: {id: owner.accountId}, campaign: {id: "10", shoppingSetting: {merchantId: "99", feedLabel: "US"}},
             assetGroup: {id: group}, assetGroupListingGroupFilter: {id: group, type: "UNIT_INCLUDED", listingSource: "SHOPPING",
               ...(item ? {caseValue: {productItemId: {value: item}}} : {})}, segments: {date: day, conversionActionCategory: "PURCHASE"},
             metrics: {conversions}});
         }
       }
       if (family === "pmax_product_group_aggregate_daily") {
         for (const {group, item, units = "2", value = "12500000", costMicros, clicks} of googlePmaxDatedGroups ?? []) {
           rows.push({customer: {id: owner.accountId}, campaign: {id: "10", shoppingSetting: {merchantId: "99", feedLabel: "US"}},
             assetGroup: {id: group}, assetGroupListingGroupFilter: {id: group, type: "UNIT_INCLUDED", listingSource: "SHOPPING",
               ...(item ? {caseValue: {productItemId: {value: item}}} : {})}, segments: {date: day},
             metrics: {leadUnitsSold: units, leadRevenueMicros: value, costMicros, clicks}});
         }
       }
       if (googleExtraRows) rows.push(...googleExtraRows(family,owner.accountId,day));
       if (googleProductLanguage || googleOfferId) for (const row of rows) {
         if (row.segments?.productItemId || row.segments?.productSoldItemId) {
           if (googleProductLanguage) row.segments.productLanguage=googleProductLanguage;
           if (googleOfferId && row.segments.productItemId) row.segments.productItemId=googleOfferId;
           if (googleOfferId && row.segments.productSoldItemId) row.segments.productSoldItemId=googleOfferId;
         }
       }
       if (family === "account_identity") rows[0].customer.currencyCode = googleCurrency;
       if (googlePmaxChannel && family === "pmax_asset_group_channel_daily") rows.push({
         customer: {id: owner.accountId}, campaign: {id: "10", advertisingChannelType: "PERFORMANCE_MAX",
           ...(googlePmaxMerchantId === undefined ? {} : {shoppingSetting: {merchantId: googlePmaxMerchantId}})},
         assetGroup: {id: "40", name: "Synthetic Asset Group"}, segments: {date: day}, metrics: {costMicros: "5000000"},
       });
       return Array.from({length:Math.max(1,Math.ceil(rows.length/googlePageSize))},(_,ordinal)=>projectGoogleRawPage(
        parseGoogleRawJson(JSON.stringify({results:rows.slice(ordinal*googlePageSize,(ordinal+1)*googlePageSize),...((ordinal+1)*googlePageSize<rows.length)?{nextPageToken:"synthetic-"+(ordinal+1)}:{}})),
        {family,query:queries[family],ordinal,accountId:owner.accountId,requestId:"synthetic"}));
      })});
    }
  } else if (provider === "meta") {
    for (const [dataset, family] of [["account_performance", "ad_channel_daily_insights"], ["product_performance", "ad_product_breakdown_daily_insights"]]) {
      const baseRecord = {account_id: owner.accountId.slice(4), campaign_id: "10", adset_id: "20", ad_id: "30", campaign_name: "Campaign", adset_name: "Group", ad_name: "Ad",
        date_start: captureWindow.from, date_stop: captureWindow.to,
        impressions: "9007199254740993", spend: "1.234567890123456789", clicks: "5", outbound_clicks: [{action_type: "outbound_click", value: "4"}]};
      const record = {...baseRecord,
        actions: [{action_type: "offsite_conversion.fb_pixel_purchase", value: "2.5"}], action_values: [{action_type: "offsite_conversion.fb_pixel_purchase", value: "12.5"}],
        product_id: "product-1", converted_product_quantity: "2", converted_product_value: "12.5"};
      let pages = [nonempty ? [record] : []];
      if (metaPurchaseReplay) pages = [metaPurchaseReplay.rows[dataset].map(row => ({...baseRecord, ...row}))];
      if (metaPackedImpressions !== null) {
        const base = {account_id: record.account_id, campaign_id: "10", adset_id: "20", date_start: day, date_stop: day,
          impressions: metaPackedImpressions, spend: "1.23", clicks: "2"};
        pages = dataset === "account_performance"
          ? [Array.from({length:20}, (_, i) => ({...base, ad_id:String(100+i),
            actions:[{action_type:"offsite_conversion.fb_pixel_purchase", value:"0"}]}))]
          : Array.from({length:10}, (_, ordinal) => Array.from({length:98}, (_, i) => ({
            ...base, ad_id:String(100+ordinal), product_id:String(20000+ordinal*98+i),
          })));
      }
      const projected = pages.map((data, ordinal) => projectMetaRawPage(parseMetaRawJson(JSON.stringify({data})),
        {family, ordinal, accountId: owner.accountId, window: captureWindow, requestId: "synthetic",
          productQueryVersion: dataset === "product_performance" ? metaProductQueryVersion : undefined}).page);
      if (metaAdConfiguration && dataset === "account_performance") {
        const configuration = projectMetaCatalogConfiguration(parseMetaRawJson(JSON.stringify(metaAdConfiguration)),
          {adId: "30", accountId: owner.accountId, businessDate: captureWindow.from, capturedAt: "2026-11-02T00:01:00Z"});
        if (configuration) projected.push({family: META_CATALOG_CONFIGURATION_FAMILY, ordinal: 0,
          records: [configuration], selectedFields: META_CATALOG_CONFIGURATION_FIELDS});
      }
      native.push({dataset, pages: [{family: "meta_permission_check", records: [], selectedFields: ["scopes"]}, ...projected]});
    }
  } else {
    const metrics = [["order", "Placed Order"], ["cart", "Added to Cart"], ...missingMetric ? [] : [["checkout", "Checkout Started"]], ["product", "Ordered Product"]]
      .map(([id, name]) => ({type: "metric", id, attributes: {name, integration: {name: "Shopify"}}}));
    if (mixedMetrics) metrics.push({type: "metric", id: "other-order", attributes: {name: "Ordered Product", integration: {name: "Other"}}},
      {type: "metric", id: "other-purchase", attributes: {name: "Placed Order", integration: {name: "Other"}}});
    const account = await nativeKlaviyoPage("/api/accounts/", {data: [{type: "account", id: owner.accountId, attributes: {timezone: "UTC", preferred_currency: klaviyoCurrency}}]});
    const m = await nativeKlaviyoPage("/api/metrics", {data: metrics, links: {next: null}}), proof = [account, m], reports = [], coverage = [];
    const reportMetrics = klaviyoDailyPurchaseOnly ? [["Placed Order", "order"]] : [["Placed Order", "order"], ["Added to Cart", "cart"], ["Checkout Started", "checkout"]];
    for (const [name, id] of reportMetrics) for (const kind of ["campaign", "flow"]) {
      if (missingMetric && id === "checkout") {coverage.push({family: kind + ":" + name, metricId: null, state: "account_configuration_missing", pageCount: 0, recordCount: 0}); continue;}
      const input = {accessToken: "synthetic", businessDate: day, timeZone: "UTC", conversionMetricId: id};
      const request = name === "Placed Order" ? (kind === "campaign" ? buildKlaviyoCampaignValuesRequest : buildKlaviyoFlowValuesRequest)(input)
        : buildKlaviyoPdValuesRequest({...input, kind, conversionMetricName: name});
      const records = klaviyoReportRows?.[kind]?.[name] ?? (nonempty && (kind === "campaign" || klaviyoEvents?.some(event => event.kind === "flow")) ? [{groupings: {
        [kind + "_id"]: kind + "-1", [kind + "_name"]: kind === "campaign" ? "Campaign" : "Flow",
        [kind + "_message_id"]: kind === "campaign" ? "message-1" : "flow-message-1",
        [kind + "_message_name"]: "Message", send_channel: "email"},
        statistics: {delivered: "9007199254740993", clicks: "4", conversions: "2.5", conversion_value: "12.500000000000000001"}}] : []);
      reports.push(await nativeKlaviyoPage("/api/" + kind + "-values-reports", {data: {type: kind + "-values-report", attributes: {results: records}}, links: {next: null}}, request));
      coverage.push({family: kind + ":" + name, metricId: id, state: "present", pageCount: 1, recordCount: records.length});
    }
    const specs = klaviyoEvents ?? [{id: "event-1", orderId: eventOrderId, kind: "campaign",
      productId: shopifyMapping ? "123" : "product-1", quantity: "2.5"}];
    const data = nonempty ? specs.map(({id, orderId, productId, quantity}, i) => ({type: "event", id,
      attributes: {datetime: day + "T12:00:00Z", event_properties: {ProductID: productId,
        ...(shopifyMapping ? {"Variant ID": "456"} : {}), Quantity: quantity, $value: klaviyoEvents ? "12.50" : "12.500000000000000001",
        ...(orderId != null ? {OrderId: orderId} : {})}},
      relationships: {metric: {data: {type: "metric", id: "product"}},
        attributions: {data: [{type: "attribution", id: "attribution-" + (i + 1)}]}}})) : [];
    const included = nonempty ? specs.map(({id, kind}, i) => ({type: "attribution", id: "attribution-" + (i + 1), relationships: {
      [kind]: {data: {type: kind, id: kind + "-1"}},
      [kind + "-message"]: {data: {type: kind + "-message", id: kind === "campaign" ? "message-1" : "flow-message-1"}},
      event: {data: {type: "event", id}},
    }})) : [];
    const events = await nativeKlaviyoPage("/api/events", {data, included, links: {next: null}});
    native.push({dataset: "configuration", pages: proof, coverage: [{family: "accounts", state: "present"}, {family: "metrics", state: "present"}]},
      {dataset: "account_performance", pages: [...proof, ...reports, ...klaviyoClickPages], partial: missingMetric && !klaviyoDailyPurchaseOnly, coverage},
      {dataset: "product_performance", pages: [...proof, events], coverage: [{family: "ordered_product_events", metricId: "product", state: "present", pageCount: 1, recordCount: data.length}]});
  }
  const seed = sourceStoreFixture({owner, ...givenCipher ? {cipher: givenCipher} : {}}), cipher = seed.input.cipher, batches = [], envelopes = new Map(); let nextId = 100;
  for (const item of native) {
    const reportPlan = provider === "google_ads" && (googleDailyReport || googleProductIntent || googlePmaxPurchaseGroups !== undefined) && item.dataset === "product_performance"
      ? {reportPlan: googlePmaxPurchaseGroups !== undefined ? GOOGLE_DAILY_PRODUCT_PURCHASE_PLAN : googleProductIntent ? GOOGLE_DAILY_PRODUCT_INTENT_PLAN : GOOGLE_DAILY_PRODUCT_REPORT_PLAN} : {};
    if(provider==="google_ads"&&(googleProducts>1||googleStorageMaxBytes<1048576)){
      const attemptId=randomUUID(),writes=prepareGoogleRawDatasetPackages({owner,attemptId,dataset:item.dataset,pages:item.pages,complete:true,
        cipher,policy:seed.input.policy,limits:{maxRows:1000,maxBytes:googleStorageMaxBytes},now:new Date().toISOString()});
      const read={...observation,jobId,fence,window:captureWindow,operationId,dataset:item.dataset,...reportPlan,...writes.length>1?{packageCount:writes.length,pageCount:item.pages.length,
        recordCount:item.pages.reduce((n,p)=>n+p.records.length,0),families:[...new Set(item.pages.map(p=>p.family))].sort()}: {}};
      // prepareSourceWrite already emitted canonical JSON. Hash those exact
      // bytes, as the source client does; don't feed ciphertext back through
      // the public plain-string validator's 65,536-character limit.
      for(const write of writes){const batchId=String(++nextId),digest=createHash("sha256").update(JSON.stringify(write.body)).digest("hex"),
        receipt={status:"committed",batchId,commitId:randomUUID(),digest,sourceState:write.body.sourceState,
        manifest:{counts:{pages:write.body.pages.length},[spec.read]:read,[spec.digest]:digest}};
       const storedPages=write.body.pages.map(p=>({...p,id:String(++nextId),available:true,expired:false,retentionPruned:false}));
       envelopes.set(attemptId+(write.ordinal?":"+write.ordinal:""),{receipt,pages:storedPages,dataset:item.dataset,sourceWrite:write});batches.push({attemptId,ordinal:write.ordinal});
      }
      continue;
    }
    const attemptId = randomUUID(), pages = item.pages.map((page, ordinal) => ({key: "p" + ordinal, family: page.family, ordinal, origin: provider,
      captureLayer: "native_response_projection", numericFidelity: "lossless_token", fieldCoverage: page.selectedFields ?? ["records"], schemaVersion: spec.schema, sanitizerVersion: spec.sanitizer, payload: page}));
    const records = Object.fromEntries(["references", "rules", "mappings", "orders", "lines", "journeys", "claims", "links"].map(k => [k, []]));
    const f = sourceStoreFixture({owner, cipher, attemptId, sourceState: item.partial ? "partial" : "complete", pages, records,
      ...metaPackedImpressions!==null||nativeCapture?{limits:{maxRows:1000,maxBytes:1048576}}:{}});
    const write = f.prepare(), batchId = String(++nextId), read = {...observation,jobId, fence, window: captureWindow, operationId, dataset: item.dataset, ...reportPlan, ...(item.coverage ? {coverage: item.coverage} : {})};
    const digest = metaPackedImpressions !== null || nativeCapture ? createHash("sha256").update(JSON.stringify(write.body)).digest("hex") : sourcePayloadHash(write.body);
    const receipt = {status: "committed", batchId, commitId: randomUUID(), digest, sourceState: write.body.sourceState,
      manifest: {counts: {pages: pages.length}, [spec.read]: read, [spec.digest]: digest}};
    const storedPages = write.body.pages.map(p => ({...p, id: String(++nextId), available: true, expired: false, retentionPruned: false}));
    envelopes.set(attemptId, {receipt, pages: storedPages, dataset: item.dataset, sourceWrite: write}); batches.push({attemptId, ordinal: 0});
  }
  const writes = [], queries = [], storageReceipts = new Map(), hooks = {};
  const database = {async query(sql, args) {
    queries.push(sql); const custom = await hooks.query?.(sql, args); if (custom) return custom;
    if (sql.includes("assert_source_owner")) return {rows: [{result: null}]};
    if (sql.includes("evidence.read_dataset_source_context")) return {rows: [{source: structuredClone(source), snapshot_hash: "a".repeat(64)}]};
    if (sql.includes("read_source_receipt")) return {rows: [{result: structuredClone(envelopes.get(args[1]+(args[2]?":"+args[2]:""))?.receipt)}]};
    if (sql.includes("read_source_pages")) return {rows: [{result: structuredClone(envelopes.get(args[1]+(args[2]?":"+args[2]:""))?.pages.filter(p => BigInt(p.id) > BigInt(args[3])).slice(0, args[4]) ?? [])}]};
    if (sql.includes("commit_dataset_empty_retention")) {
      const body = JSON.parse(args[1]), receipt = {status: "retained_empty", operationId: body.operationId, digest: sourcePayloadHash(body), sources: body.sources, until: body.policy.until, consumerReceipt: false};
      storageReceipts.set(body.operationId, receipt); return {rows: [{result: structuredClone(receipt)}]};
    }
    if (sql.includes("inspect_dataset_empty_retention")) return {rows: [{result: structuredClone(storageReceipts.get(args[2]) ?? null)}]};
    if (sql.includes("commit_dataset_storage")) {
      const body = JSON.parse(args[1]); writes.push(body);
      const receipt = {status: "stored", operationId: body.operationId, digest: sourcePayloadHash(body), consumerReceipt: false,
        rows: body.rows.map(r => ({table: r.table, id: String(++nextId), nativeKeyHash: r.row.native_key_hash}))};
      storageReceipts.set(body.operationId, receipt); return {rows: [{result: structuredClone(receipt)}]};
    }
    if (sql.includes("inspect_dataset_storage")) return {rows: [{result: structuredClone(storageReceipts.get(args[2]) ?? null)}]};
    throw Error("UNEXPECTED_SYNTHETIC_DATABASE_QUERY");
  }};
  return {database, cipher, owner, batches, envelopes, native, source, hooks, writes, queries,
    limits: {maxPages: 100, maxRows: 1000, maxBytes: 1000000, deadlineAt: Date.now() + 60000},
    policy: reportRetentionPolicy()};
}
