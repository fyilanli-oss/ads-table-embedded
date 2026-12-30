import {installDailyProductsFixture} from "./fixtures/daily-products-fixture.js";
import {LOOKUP_GOOGLE_REFRESH_MAPPING_SQL, REGISTER_GOOGLE_REFRESH_PRODUCT_SQL} from "../app/lib/database/google-report-product-registration.server.js";
import {randomUUID} from "node:crypto";
import {verifiedMappingFixture} from "./fixtures/verified-mapping-fixture.js";
import {GOOGLE_DAILY_PRODUCT_MAPPING_SQL} from "../app/lib/database/dataset-rpc.server.js";
import {buildGoogleReportingQueries,buildGoogleCatalogUsageQuery,GOOGLE_CATALOG_USAGE_FAMILY} from "../app/lib/providers/google-reporting.server.js";
import {createGoogleConversionsReportDelivery} from "../app/lib/reporting/shopify-google-conversions-delivery.server.js";
import {summarizeConversions} from "../app/lib/reporting/conversion-metrics.server.js";
import {enqueueDatasetWrite} from "../app/lib/refresh/dataset-write-queue.server.js";
import test from "node:test";
import {readStoredDatasetSources} from "../app/lib/database/dataset-source-reader.server.js";
import {projectGoogleConversionFacts, projectGoogleProductAndChannelConversionSales} from "../app/lib/reporting/google-product-conversions.server.js";
import assert from "node:assert/strict";
import {createGoogleDailyRefreshExecution} from "../app/lib/refresh/google-daily-refresh.server.js";
import {createGoogleRawCaptureExecution} from "../app/lib/refresh/google-raw-server.server.js";
import {GOOGLE_PRODUCT_INTENT_READY_SQL} from "../app/lib/database/google-source-postgres.server.js";
import {sourcePayloadHash} from "../app/lib/database/source-evidence-store.server.js";
import {
  GOOGLE_DAILY_PRODUCT_LINKS_SQL, GOOGLE_DAILY_STAGE_SQL, GOOGLE_DAILY_PUBLISH_SQL,
  GOOGLE_DAILY_INSPECT_SQL, GOOGLE_DAILY_FINISH_SQL,
} from "../app/lib/database/dataset-rpc.server.js";
import {googleRawDatasetsFixture} from "./fixtures/google-raw-datasets-fixture.js";
import {googleDatasetNativeRows} from "./fixtures/dataset-source-binding-fixture.js";
import {buildGoogleProductIntentQueries, buildGooglePmaxProductPurchaseQuery} from "../app/lib/providers/google-reporting.server.js";
import {projectGoogleIntent} from "../app/lib/reporting/channel-intent.server.js";
import {projectShopifyIntentDraft} from "../app/lib/reporting/shopify-intent-draft.server.js";

function fixture({lostClose = false, merchant = false} = {}) {
  const x = googleRawDatasetsFixture({merchant, googleProducts: 1, productIntentReady: true, pmaxPurchaseReady: true});
  Object.assign(x.environment, {
    ADSTABLE_REFRESH_DATASET_DATABASE_URL: "postgresql://adstable_refresh_dataset_runner.podpwkrpmjiksskxhwsu:"
      + "d".repeat(32) + "@aws-0-eu-central-1.pooler.supabase.com:6543/postgres?sslmode=require",
    ADSTABLE_REFRESH_DATASET_DB_TIMEOUT_MS: "5000",
  });
  const steps = [], packages = [], rows = [];
  let receipt;
  x.hooks.dataset = (sql, args) => {
    if (sql === GOOGLE_DAILY_PRODUCT_LINKS_SQL) return {rows: [{result: []}]};
    if (sql === GOOGLE_DAILY_STAGE_SQL) {
      assert.equal(x.f.state.phase, "ready_for_dataset");
      const write = JSON.parse(args[1]), context = JSON.parse(args[2]);
      rows.push(...write.rows);
      const part = {ordinal: args[4], rowCount: write.rows.length, digest: sourcePayloadHash({write, context})};
      packages.push(part);
      steps.push("stage");
      return {rows: [{result: {...part, status: "staged", operationId: write.operationId, packageCount: args[5]}}]};
    }
    if (sql === GOOGLE_DAILY_PUBLISH_SQL) {
      const context = JSON.parse(args[1]), {jobId, fence} = x.writes[0].read;
      receipt = {version: "google-daily-receipt-v1", status: "consumed", operationId: args[3],
        comparison: "matched", consumerReceipt: true, checkpointAdvanced: true, revision: 1,
        rowCount: rows.length, digest: sourcePayloadHash(packages), packages, jobId, fence,
        businessDate: context.businessDate, timeZone: context.timeZone, batchIds: context.batchIds};
      steps.push("publish");
      return {rows: [{result: receipt}]};
    }
    if (sql === GOOGLE_DAILY_INSPECT_SQL) {
      steps.push("readback");
      return {rows: [{result: structuredClone(receipt)}]};
    }
    if (sql === GOOGLE_DAILY_FINISH_SQL) {
      steps.push("close");
      if (lostClose) throw Error("synthetic lost close acknowledgement");
      return {rows: [{result: args[1] === receipt.jobId && args[2] === receipt.fence && args[4] === receipt.digest}]};
    }
  };
  const datasetPoolFactory = () => ({
    on() {},
    async end() {steps.push("disconnect");},
    async connect() {
      return {
        release() {},
        async query(sql, args) {
          if (["begin", "commit", "rollback"].includes(sql) || sql.startsWith("select pg_catalog.set_config")) return {rows: []};
          if (sql.includes("as profile_ready")) return {rows: [{role: "adstable_refresh_dataset_runner", profile_ready: true}]};
          return x.datasetInputs().database.query(sql, args);
        },
      };
    },
  });
  return {x, steps, rows, datasetPoolFactory};
}

test("single Google start carries the original claim through Dataset close and then calls delivery", async () => {
  const {x, steps, rows, datasetPoolFactory} = fixture();
  await installDailyProductsFixture({x,options:x.options});
  const execution = createGoogleDailyRefreshExecution({...x.options, datasetPoolFactory,
    async deliver({owner, receipt}) {
      assert.equal(owner.accountId, x.writes[0].owner.accountId);
      assert.equal(receipt.jobId, x.writes[0].read.jobId);
      assert.equal(receipt.jobCompleted, true);
      assert.deepEqual(steps, ["stage", "publish", "readback", "close", "disconnect"]);
      steps.push("deliver");
      return true;
    },
  });
  const result = await execution.run();
  assert.equal(result.status, "completed", JSON.stringify(result));
  assert.equal(result.delivery, "delivered");
  assert.equal(x.f.state.paused, 0);
  assert.ok(rows.some(({table}) => table === "cpd_product_performance_facts"));
  assert.ok(rows.some(({table}) => table === "cpd_product_sales_facts"));
  await assert.rejects(execution.run(), /EXECUTION_USED/);
  assert.equal(steps.filter(step => step === "deliver").length, 1);
});

test("incomplete raw capture does not enter Dataset or delivery; separate raw command still pauses", async () => {
  const {x} = fixture();
  x.hooks.fetch = (url, init) => {
    if (url.hostname === "googleads.googleapis.com" && JSON.parse(init.body).query.includes("FROM shopping_performance_view")) {
      return Response.json({error: {}}, {status: 403});
    }
  };
  await installDailyProductsFixture({x,options:x.options});
  const result = await createGoogleDailyRefreshExecution({...x.options,
    datasetPoolFactory() {assert.fail("no Dataset connection");}, deliver() {assert.fail("no delivery");},
  }).run();
  assert.equal(result.delivery, "waiting_for_dataset");
  assert.equal(result.status, "unconfirmed");
  const raw = fixture().x;
  assert.equal((await createGoogleRawCaptureExecution(raw.options).run()).jobPaused, true);
});

test("an unconfirmed Shopify delivery leaves the Google job closed", async () => {
  const {x, steps, datasetPoolFactory} = fixture();
  await installDailyProductsFixture({x,options:x.options});
  const result = await createGoogleDailyRefreshExecution({...x.options, datasetPoolFactory, async deliver() {
    steps.push("deliver");
    throw Error("synthetic transport failure");
  }}).run();
  assert.equal(result.status, "completed", JSON.stringify(result));
  assert.equal(result.delivery, "unconfirmed");
  assert.equal(x.f.state.paused, 0);
  assert.deepEqual(steps, ["stage", "publish", "readback", "close", "disconnect", "deliver"]);
});

test("unknown Dataset close is neither delivered nor replayed", async () => {
  const {x, steps, datasetPoolFactory} = fixture({lostClose: true});
  await installDailyProductsFixture({x,options:x.options});
  const result = await createGoogleDailyRefreshExecution({...x.options, datasetPoolFactory, async deliver() {
    steps.push("deliver");
  }}).run();
  assert.equal(result.status, "unconfirmed");
  assert.equal(result.delivery, "waiting_for_dataset");
  assert.deepEqual(steps, ["stage", "publish", "readback", "close", "disconnect"]);
  assert.equal(x.f.state.paused, 0);
});

test("Google raw collection proceeds while a different provider holds the Dataset writer", async () => {
  const {x, steps, datasetPoolFactory} = fixture();
  const ready = Promise.withResolvers(), release = Promise.withResolvers();
  const blocker = enqueueDatasetWrite({claim: {id: "meta-job", provider: "meta", fence: 1},
    deadlineAt: Date.now() + 10_000, write: () => release.promise});
  x.f.hooks.sql = (sql, args) => {
    if (sql.includes("advance_refresh_work_stage") && args[7] === "ready_for_dataset") ready.resolve();
  };
  await installDailyProductsFixture({x,options:x.options});
  const execution = createGoogleDailyRefreshExecution({...x.options, datasetPoolFactory, deliver: async () => true});
  const run = execution.run();
  try {
    await Promise.race([ready.promise, run.then(result => assert.fail(JSON.stringify(result)))]);
    assert.ok(x.writes.some(write => write.read.dataset === "product_performance"));
    assert.deepEqual(steps, [], "the Dataset pool was never opened while Meta was writing");
  } finally {
    release.resolve();
    await blocker;
  }
  assert.equal((await run).delivery, "delivered");
  assert.deepEqual(steps, ["stage", "publish", "readback", "close", "disconnect"]);
});


test("daily PMax verifies one product and one Asset Group across all four Intent counters", async () => {
  const {x, steps, rows, datasetPoolFactory} = fixture();
  const {accountId, window} = x.plan.target;
  const day = window.from;
  const group = "40", item = "shopify_US_123_456";
  const dateWindow = {start: day, end: day};
  const source = googleDatasetNativeRows("pmax_product_daily", accountId, {shopifyMapping: true, googlePurchase: "1"})[0];
  const actions = [["ADD_TO_CART", "1"], ["BEGIN_CHECKOUT", "1"], ["PURCHASE", "1"]];
  const groupRow = {
    customer: {id: accountId}, campaign: {id: "10", shoppingSetting: {merchantId: "99", feedLabel: "US"}},
    assetGroup: {id: group}, assetGroupListingGroupFilter: {id: group, type: "UNIT_INCLUDED", listingSource: "SHOPPING",
      caseValue: {productItemId: {value: item}}},
    segments: {date: day},
  };
  const fullGroupQuery = buildGooglePmaxProductPurchaseQuery(dateWindow, {includeIntent: true});
  const productQuery = buildGoogleProductIntentQueries(dateWindow).pmax_product_intent_daily;
  x.hooks.source = sql => sql === GOOGLE_PRODUCT_INTENT_READY_SQL
    ? {rows:[{enabled:true, pmax_purchase_enabled:true, pmax_intent_group_enabled:true}]} : undefined;
  let groupQueryRead = false;
  x.hooks.fetch = (url, init) => {
    if (url.hostname !== "googleads.googleapis.com") return;
    const query = JSON.parse(init.body).query;
    const actionRows = row => actions.map(([conversionActionCategory, conversions]) =>
      ({...row, segments: {...row.segments, conversionActionCategory}, metrics: {conversions}}));
    if (query === fullGroupQuery) {
      groupQueryRead = true;
      return Response.json({results: actionRows(groupRow)});
    }
    if (query === productQuery) {
      return Response.json({results: actionRows({customer: source.customer, campaign: source.campaign, segments: source.segments})});
    }
    if (query.includes("FROM asset_group_product_group_view") && query.includes("metrics.clicks")) {
      return Response.json({results: [{...groupRow, metrics: {clicks: "2", costMicros: "1234567", leadUnitsSold: "2", leadRevenueMicros: "12500000"}}]});
    }
    if (query.includes("FROM shopping_performance_view") && query.includes("PERFORMANCE_MAX")) {
      return Response.json({results: [{...source, metrics: {...source.metrics, clicks: "2"}}]});
    }
    if (query.includes("campaign.advertising_channel_type = 'SHOPPING'")
      && /FROM (shopping_performance_view|cart_data_sales_view)/.test(query)) return Response.json({results: []});
  };
  await installDailyProductsFixture({x,options:x.options});
  const execution = createGoogleDailyRefreshExecution({...x.options, datasetPoolFactory, async deliver() {
    assert.ok(steps.includes("close"));
    return true;
  }});
  const result = await execution.run();
  assert.equal(result.status, "completed", JSON.stringify(result));
  assert.equal(groupQueryRead, true);
  assert.deepEqual(steps, ["stage", "publish", "readback", "close", "disconnect"]);
  const performance = rows.filter(({table}) => table === "cpd_product_performance_facts");
  assert.equal(performance.length, 1);
  const [{row}] = performance;
  assert.equal(row.native_product_id, item);
  assert.equal(row.click, "2");
  assert.deepEqual(row.metric_extensions, {add_to_cart:"1", checkout:"1", purchase:"1"});
  assert.equal(row.provenance.pmax_intent_asset_group?.channelId, group);

  // The pending reader returns the recorded group with the same Dataset counters.
  const fact = {...row, table_name:"cpd_product_performance_facts", ad_click:row.click,
    catalog_evidence:row.provenance.catalog_evidence,
    intent_counts:{...row.metric_extensions, asset_group_id:row.provenance.pmax_intent_asset_group.channelId}};
  const draft = projectShopifyIntentDraft({
    googleIntent:projectGoogleIntent([fact], {resolvePmaxIntentGroup:true}),
    klaviyoChannelIntent:{rows:[]}, klaviyoProducts:[],
  });
  for (const grain of ["product","channel"]) {
    assert.deepEqual(draft[grain].map(r=>[r.productId,r.channelId,r.click,r.addToCart,r.checkout,r.purchase,
      r.clickToCartRate,r.cartToCheckoutRate,r.checkoutToPurchaseRate]), [[item,group,"2","1","1","1","0.5","1","1"]]);
  }
});

const offers = {"21":"shopify_US_123_456","22":"shopify_US_124_457"};

function selectedMerchantLinks(x, links, decisions) {
  const snapshots = new Map(), registrations = new Set();
  function seedMappings() {
    const {owner, cipher, now} = x.datasetInputs();
    for (const [campaign, googleOfferId] of Object.entries(offers)) {
      const [, , parent, variant] = googleOfferId.split("_");
      const productId = "gid://shopify/Product/" + parent;
      const variantId = "gid://shopify/ProductVariant/" + variant;
      const item = verifiedMappingFixture("google_ads", {owner, cipher, now:now(), googleOfferId,
        productTitle: campaign === "21" ? "Silver Necklace" : "Silver Earring"});
      Object.assign(item.proof.request, {productId, variantId});
      Object.assign(item.proof.response.product, {id:productId, legacyResourceId:parent});
      Object.assign(item.proof.response.variant, {id:variantId, legacyResourceId:variant,
        product:{id:productId, legacyResourceId:parent}});
      const snapshot = item.snapshot();
      Object.assign(snapshot.mapping, {id:campaign, state:"verified", productId, variantId});
      snapshots.set(googleOfferId,snapshot);
    }
  }
  x.environment.ADSTABLE_GOOGLE_REPORT_LINK_DATABASE_URL =
    x.environment.ADSTABLE_REFRESH_DATASET_DATABASE_URL.replace("refresh_dataset_runner","google_report_link_runner");
  x.environment.ADSTABLE_GOOGLE_REPORT_LINK_DB_TIMEOUT_MS = "5000";
  const dataset = x.hooks.dataset;
  x.hooks.dataset = (sql,args) => {
    if (sql === GOOGLE_DAILY_PRODUCT_LINKS_SQL) {
      const requests = JSON.parse(args[3]);
      links.push(...requests);
      return {rows:[{result:requests.map(({nativeId,role},index)=>{
        const {id:mappingId,context} = snapshots.get(nativeId).mapping;
        assert.ok(registrations.has(mappingId+":"+role));
        return {index,mappingId,context};
      })}]};
    }
    if (sql === GOOGLE_DAILY_PRODUCT_MAPPING_SQL) return {rows:[{result:snapshots.get(offers[args.at(-1)])}]};
    return dataset(sql,args);
  };
  return {
    poolFactory:()=>({on(){},async end(){},async connect(){return {release(){},async query(sql,args){
      if (["begin","commit","rollback"].includes(sql) || sql.startsWith("select pg_catalog.set_config")) return {rows:[]};
      if (sql.includes("as profile_ready")) return {rows:[{role:"adstable_google_report_link_runner",profile_ready:true}]};
      if (sql === LOOKUP_GOOGLE_REFRESH_MAPPING_SQL) {
        if (!snapshots.size) seedMappings();
        return {rows:[{result:snapshots.get(JSON.parse(args[1]).nativeId)}]};
      }
      if (sql === REGISTER_GOOGLE_REFRESH_PRODUCT_SQL) {
        const {mappingId,businessDate,role,decisionId} = JSON.parse(args[1]);
        decisions.push(JSON.parse(args[1]));
        registrations.add(mappingId+":"+role);
        return {rows:[{result:{status:"registered",mappingId,businessDate,role,decisionId}}]};
      }
      return x.datasetInputs().database.query(sql,args);
    }};}}),
  };
}
async function selectedMerchantDay({crossSell = false, dailyPolicy = false} = {}) {
  const {x, rows, datasetPoolFactory} = fixture({merchant:true});
  const {accountId,window:{from:date}} = x.plan.target;
  const targets=[], seen=new Set(), links=[];
  const decisions=[];
  const productIdentity = selectedMerchantLinks(x,links,decisions);
  const inventory=[
    ["98","PERFORMANCE_MAX","11",40,60,8,400],["98","SHOPPING","12",50,80,10,600],
    ["99","PERFORMANCE_MAX","21",10,20,2,100],["99","SHOPPING","22",15,30,3,150],
  ];
  x.hooks.fetch = (url,init) => {
    if(url.hostname==="merchantapi.googleapis.com"){
      targets.push(url.pathname);
      return Response.json({products:["21","22"].map(id=>({name:"accounts/99/products/en~US~"+offers[id],
        offerId:offers[id],feedLabel:"US",contentLanguage:"en",dataSource:"accounts/99/dataSources/7"}))});
    }
    if(url.hostname!=="googleads.googleapis.com")return;
    const {query}=JSON.parse(init.body);
    if(query.includes("FROM product_link"))return Response.json({results:["98","99"].map(id=>({productLink:{
      resourceName:"customers/"+accountId+"/productLinks/"+id,productLinkId:id,type:"MERCHANT_CENTER",merchantCenter:{merchantCenterId:id}}}))});
    if(query.includes("FROM customer"))return Response.json({results:[{customer:{id:accountId,currencyCode:"USD",timeZone:"UTC"}}]});
    if(query.includes("'SEARCH'")||!query.includes("WHERE"))return Response.json({results:[]});
    const product=/FROM (shopping_performance_view|cart_data_sales_view)/.test(query);
    const filter=product ? /segments\.product_merchant_id = (\d+)$/ : /campaign\.shopping_setting\.merchant_id = (\d+)$/;
    const id=filter.exec(query)?.[1];
    const sale=query.includes("FROM cart_data_sales_view");
    if(query.includes("FROM asset_group_product_group_view") && query.includes("metrics.clicks")){
      seen.add("aux:"+id);
      return Response.json({results:inventory.filter(([m,t])=>t==="PERFORMANCE_MAX"&&(!id||m===id)).map(([m,t,c,clicks,cost,qty,revenue])=>({
        customer:{id:accountId},campaign:{id:c,shoppingSetting:{merchantId:m,feedLabel:"US"}},
        assetGroup:{id:"5"+c,name:"Earrings"},assetGroupListingGroupFilter:{id:"6"+c,type:"UNIT_INCLUDED",
          listingSource:"SHOPPING",caseValue:{productItemId:{value:offers[c]}}},segments:{date},
        metrics:{clicks:String(clicks),costMicros:String(cost*1000000),leadUnitsSold:String(crossSell?qty-1:qty),leadRevenueMicros:String((crossSell?revenue-50:revenue)*1000000)}
      }))});
    }
    if(query.includes("FROM asset_group_listing_group_filter")||query.includes("FROM asset_group_product_group_view")
      || query.includes("segments.conversion_action") || !product && !query.includes("metrics.clicks")){
      seen.add("aux:"+id);return Response.json({results:[]});
    }
    const type=query.includes("'SHOPPING'")?"SHOPPING":"PERFORMANCE_MAX";
    seen.add([type,sale?"sales":product?"product":"channel",id].join(":"));
    const results=inventory.filter(([merchant,t])=>t===type&&(!id||merchant===id)).map(([merchant,t,c,clicks,cost,qty,revenue])=>{
      const item=offers[c], micros=String(revenue*1000000);
      return {customer:{id:accountId},campaign:{id:c,name:"Silver "+t,advertisingChannelType:t,shoppingSetting:{merchantId:merchant,feedLabel:"US"}},
        ...(t==="SHOPPING"?{adGroup:{id:"4"+c,name:"Bracelets"}}:{assetGroup:{id:"5"+c,name:"Earrings"}}),
        segments:{date,...product?{productMerchantId:merchant,productItemId:item,productLanguage:"languageConstants/1000",productFeedLabel:"US"}:{},
          ...sale?{productSoldItemId:item}:{}},
        metrics:sale?{unitsSold:String(qty),revenueMicros:micros,leadUnitsSold:String(qty),leadRevenueMicros:micros,
          allUnitsSold:String(qty),allRevenueMicros:micros,crossSellUnitsSold:"0",crossSellRevenueMicros:"0"}
          :{impressions:"200",clicks:String(clicks),costMicros:String(cost*1000000)}};
    });
    if (sale && crossSell) {
      for (const direct of [...results]) {
        const cross = structuredClone(direct);
        const units = String(Number(direct.metrics.unitsSold) - 1);
        const revenue = String(Number(direct.metrics.revenueMicros) - 50000000);
        Object.assign(direct.metrics, {unitsSold: units, leadUnitsSold: units, allUnitsSold: units,
          revenueMicros: revenue, leadRevenueMicros: revenue, allRevenueMicros: revenue});
        cross.segments.productSoldItemId = direct.campaign.id === "21" ? offers["22"] : offers["21"];
        cross.metrics = {unitsSold: "1", allUnitsSold: "1", revenueMicros: "50000000", allRevenueMicros: "50000000",
          leadUnitsSold: "0", leadRevenueMicros: "0", crossSellUnitsSold: "1", crossSellRevenueMicros: "50000000"};
        results.push(cross);
      }
    }
    return Response.json({results});
  };
  const externalRequests=[];
  const googleIdentity = {
    poolFactory:productIdentity.poolFactory,
    sourceRules:[{state:"verified_source_rule",source_reference:"test-store-reviewed",
      scope:{workspace_id:x.plan.target.workspaceId,installation_generation:Number(x.plan.target.installGeneration),
        provider_connection_id:x.plan.target.connectionId,platform:"google_ads",platform_account_id:accountId},
      product_context:{merchant_id:"99",feed_label:"US",content_language:"en",data_source:"accounts/99/dataSources/7",legacy_local:false},
      shop_id:x.plan.target.shopId,format:"shopify_market_product_variant",market:"US"}],
    limits:{maxBytes:2097152,maxElapsedMs:60000,maxLinkPages:1,maxLinks:100,maxPages:10,maxRows:1000},
    planFor(){assert.fail("Current mappings must be reused");},
    readDecision({kind}){externalRequests.push(kind);assert.fail("Already verified source");},
  };
  await installDailyProductsFixture({x,options:x.options});
  const result=await createGoogleDailyRefreshExecution({...x.options,...dailyPolicy?{googleIdentity}:{productIdentity},
    datasetPoolFactory,async deliver(){return true;}}).run();
  assert.deepEqual(externalRequests,[]);
  assert.equal(new Set(decisions.map(d=>d.decisionId)).size,6);
  for(const d of decisions){
    assert.equal(d.businessDate,date);
    assert.match(d.proposalHash,/^[a-f0-9]{64}$/);
    assert.match(d.decisionId,/^[a-f0-9]{8}-[a-f0-9]{4}-8[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
  }
  assert.equal(result.status,"completed",JSON.stringify({result,seen:[...seen],targets}));
  assert.deepEqual(targets,["/products/v1/accounts/99/products"]);
  assert.deepEqual([...seen].sort(),["aux:99",...["SHOPPING","PERFORMANCE_MAX"].flatMap(type=>
    ["sales","product","channel"].map(kind=>type+":"+kind+":99"))].sort());
  const facts=table=>rows.filter(r=>r.table===table).map(({row})=>row).sort((a,b)=>a.root_entity_id.localeCompare(b.root_entity_id));
  return {x, rows, links, facts};
}

test("E01.5 Google daily reuses verified PMax and Shopping products and registers all six roles before Dataset",async()=>{
  const {facts,links}=await selectedMerchantDay({dailyPolicy:true});
  assert.equal(links.length,6);
  assert.deepEqual(facts("cpd_product_performance_facts").map(r=>[r.click,r.spend_value]),[["10","20"],["15","30"]]);
  assert.deepEqual(facts("cpd_product_sales_facts").map(r=>[r.sales_quantity,r.sales_value]),[["2","100"],["3","150"]]);
});

test("D01 C07.26-29: two linked Merchants, only the selected PMax and Shopping performance and sales reach Dataset", async () => {
  const {x, rows, links, facts} = await selectedMerchantDay();
  const performance=facts("cpd_product_performance_facts"),sales=facts("cpd_product_sales_facts");
  assert.deepEqual(performance.map(r=>[r.root_entity_id,r.product_context.merchant_id,r.click,r.spend_value]),
    [["21","99","10","20"],["22","99","15","30"]]);
  assert.deepEqual(sales.map(r=>[r.root_entity_id,r.product_context.merchant_id,r.sales_quantity,r.sales_value]),
    [["21","99","2","100"],["22","99","3","150"]]);
  assert.equal(sales.reduce((sum,r)=>sum+Number(r.sales_value),0),250);
  assert.equal(sales.reduce((sum,r)=>sum+Number(r.sales_quantity),0),5);
  assert.deepEqual(facts("pd_facts").map(r=>[r.root_entity_id,r.ad_click,r.spend_value]),[["21","10","20"],["22","15","30"]]);
  const report=projectGoogleProductAndChannelConversionSales(await readStoredDatasetSources(x.datasetInputs()));
  for (const id of [offers["21"],offers["22"]]) {
    const requests=links.filter(link=>link.nativeId===id);
    assert.deepEqual(requests.map(link=>link.role).sort(),["advertised","performance","sold"]);
    assert.ok(requests.every(link=>link.language==="en"&&link.merchantId==="99"&&link.feedLabel==="US"));
  }
  const performanceGroup=performance.find(row=>row.campaign_type==="PERFORMANCE_MAX").provenance;
  assert.equal(performanceGroup.pmax_click_asset_group.channelId,"521");
  assert.equal(performanceGroup.pmax_spend_asset_group.channelId,"521");
  // Mirror the SQL reader's metric-specific columns without assigning the sale's group to performance.
  const delivery=projectGoogleConversionFacts(rows.map(({table,row})=>({
    ...row,table_name:table,provenance:undefined,
    pmax_click_asset_group_id:row.provenance.pmax_click_asset_group?.channelId,
    pmax_spend_asset_group_id:row.provenance.pmax_spend_asset_group?.channelId,
  })));
  for(const grain of ["product","channel"]){
    for(const view of [report,delivery]){
      const metrics=view[grain].map(r=>[r.campaignId,r.channelId,r.click,r.spend,r.sales]).sort();
      assert.deepEqual(metrics,[["21","521","10","20","100"],["22","422","15","30","150"]]);
    }
    const pmax=report[grain].find(r=>r.campaignId==="21");
    assert.equal(Object.hasOwn(pmax,"productPurchase"),false);
    const delivered=delivery[grain].find(r=>r.campaignId==="21");
    assert.deepEqual([delivered.quantityOrdered,delivered.cpc,delivered.roas],["2","2","5"]);
    const sold=report[grain].filter(r=>r.sales!=null).sort((a,b)=>a.campaignId.localeCompare(b.campaignId));
    assert.deepEqual(sold.map(r=>[r.campaignId,r.channelId,r.purchase,r.sales]),
      [["21","521","2","100"],["22","422","3","150"]]);
    assert.equal(sold.reduce((sum,r)=>sum+Number(r.sales),0),250);
    assert.equal(sold.reduce((sum,r)=>sum+Number(r.purchase),0),5);
  }
});

test("D01 C07.36: direct and reciprocal sales stay on the advertised product's group", async () => {
  const {facts} = await selectedMerchantDay({crossSell: true});
  const sales = facts("cpd_product_sales_facts");
  assert.deepEqual(sales.map(r => [r.product_context.merchant_id, r.root_entity_id, r.channel_id,
    r.channel_resolution, r.native_advertised_product_id, r.native_sold_product_id, r.sales_role,
    r.sales_quantity, r.sales_value]).sort(), [
    ["99","21","521","verified",offers["21"],offers["21"],"Advertised","1","50"],
    ["99","21","521","verified",offers["21"],offers["22"],"Cross-sell","1","50"],
    ["99","22","422","verified",offers["22"],offers["21"],"Cross-sell","1","50"],
    ["99","22","422","verified",offers["22"],offers["22"],"Advertised","2","100"],
  ]);
});

test("Google normal daily Conversions collect both Search types and deliver only Shopping and PMax after Dataset closure", async t => {
  // The feed attachment is a point-in-time observation on the sales day.
  t.mock.timers.enable({apis:["Date"], now:Date.parse("2026-11-01T15:00:00Z")});
  const {x, steps, rows, datasetPoolFactory} = fixture();
  const {accountId, window} = x.plan.target;
  const date = window.from, dateWindow = {start:date,end:date};
  const item = "shopify_US_123_456";
  const queries = {...buildGoogleReportingQueries({dateWindow,pmaxDatedSales:true,campaignFeedTypes:true}),
    [GOOGLE_CATALOG_USAGE_FAMILY]:buildGoogleCatalogUsageQuery(dateWindow)};
  const customer = {id:accountId}, segments = {date};
  const channel = (id,name,type,leaf,clicks,cost,units) => ({
    row:{customer,campaign:{id,name,advertisingChannelType:type},segments,...leaf},
    clicks:String(clicks),costMicros:String(cost*1000000),units:String(units),sales:String(units*10)});
  const shopping = channel("10","Shopping","SHOPPING",{adGroup:{id:"20",name:"Shopping Group"}},5,10,2);
  const pmax = channel("11","PMax","PERFORMANCE_MAX",{assetGroup:{id:"40",name:"PMax Group"}},10,15,3);
  const searches = ["81","91"].map((id,i)=>channel(i?"90":"80",i?"Search Plain":"Search Feed","SEARCH",
    {adGroup:{id,name:"Group "+id},adGroupAd:{ad:{id:i?"92":"82",name:"Ad "+id}}},i?3:2,i?6:4,i?2:1));
  const shoppingSetting = {merchantId:"99",feedLabel:"US"};
  const performance = c => ({...c.row,metrics:{impressions:"100",clicks:c.clicks,costMicros:c.costMicros}});
  const action = c => ({...c.row,segments:{date,conversionAction:"customers/"+accountId+"/conversionActions/1",
    conversionActionCategory:"PURCHASE"},metrics:{conversions:"1",conversionsValue:c.sales}});
  const offer = (c,sale=false) => {
    const search = c.row.campaign.advertisingChannelType === "SEARCH";
    const revenueMicros = c.sales+"000000";
    return {customer,campaign:c.row.campaign,...(c.row.adGroup ? {adGroup:c.row.adGroup} : {}),
      segments:{date,productMerchantId:"99",productFeedLabel:"US",productLanguage:"languageConstants/1000",
        ...(!search ? {productItemId:item} : {}),...(sale ? {productSoldItemId:item} : {})},
      metrics:sale ? {unitsSold:c.units,revenueMicros,...(!search ? {leadUnitsSold:c.units,leadRevenueMicros:revenueMicros,
        crossSellUnitsSold:"0",crossSellRevenueMicros:"0",allUnitsSold:c.units,allRevenueMicros:revenueMicros} : {})}
        : performance(c).metrics};
  };
  const responses = {
    campaign_context:[shopping,pmax,...searches].map(c=>({customer,campaign:{...c.row.campaign,
      ...(c===searches[1]?{feedTypes:[]}:{shoppingSetting,feedTypes:["MERCHANT_CENTER_FEED"]})}})),
    ad_group_channel_daily:[performance(shopping)],shopping_ad_group_conversion_action_daily:[action(shopping)],
    shopping_product_daily:[offer(shopping)],shopping_cart_data_product_sales_daily:[offer(shopping,true)],
    pmax_asset_group_channel_daily:[performance(pmax)],pmax_asset_group_conversion_action_daily:[action(pmax)],
    pmax_product_daily:[offer(pmax)],pmax_cart_data_product_sales_daily:[offer(pmax,true)],
    pmax_product_group_aggregate_daily:[{...performance(pmax),campaign:{...pmax.row.campaign,shoppingSetting},
      assetGroupListingGroupFilter:{id:"401",type:"UNIT_INCLUDED",listingSource:"SHOPPING",caseValue:{productItemId:{value:item}}},
      metrics:{...performance(pmax).metrics,leadUnitsSold:pmax.units,leadRevenueMicros:pmax.sales+"000000"}}],
    search_ad_channel_daily:searches.map(performance),search_ad_conversion_action_daily:searches.map(action),
    search_cart_data_product_sales_daily:searches.map(c=>offer(c,true)),
    [GOOGLE_CATALOG_USAGE_FAMILY]:searches.map((c,i)=>({customer,campaign:c.row.campaign,
      segments:{date,adUsingProductData:i===0},metrics:{impressions:"100"}})),
  };
  const read = new Set();
  x.hooks.fetch = (url,init) => {
    if(url.hostname!=="googleads.googleapis.com")return;
    const family=Object.keys(queries).find(k=>queries[k]===JSON.parse(init.body).query);
    if(Object.hasOwn(responses,family)){
      read.add(family);
      return Response.json({results:responses[family]});
    }
  };
  const existing = x.hooks.dataset;
  let mapping;
  x.hooks.dataset = (sql,args) => {
    if(sql===GOOGLE_DAILY_PRODUCT_LINKS_SQL){
      const {owner,cipher,now}=x.datasetInputs();
      mapping=verifiedMappingFixture("google_ads",{owner,cipher,now:now(),productTitle:"Lotus Bracelet"}).snapshot();
      Object.assign(mapping.mapping,{state:"verified",productId:"gid://shopify/Product/123",variantId:"gid://shopify/ProductVariant/456"});
      const keys=JSON.parse(args[3]);
      assert.ok(keys.every(k=>k.nativeId===item && k.language==="en"));
      return {rows:[{result:keys.map((_,index)=>({index,mappingId:"1",context:mapping.mapping.context}))}]};
    }
    if(sql===GOOGLE_DAILY_PRODUCT_MAPPING_SQL)return {rows:[{result:mapping}]};
    return existing(sql,args);
  };
  const sent=[], snapshots=new Map(), claims=new Map();
  let deliveryError, summary;
  await installDailyProductsFixture({x,options:x.options});
  const result=await createGoogleDailyRefreshExecution({...x.options,datasetPoolFactory,async deliver({owner,receipt}){
    try {
      assert.deepEqual(steps,["stage","publish","readback","close","disconnect"]);
      assert.equal(receipt.jobCompleted,true);
      // Model the closed SQL read from staged rows. No independently seeded report facts.
      const facts=rows.flatMap(({table,row:r})=>{
        if(table==="pd_facts"){
          // read_conversions_facts returns channel labels from native performance.
          const search=r.campaign_type==="SEARCH";
          const label={table_name:"channel_intent",business_date:r.business_date,campaign_type:r.campaign_type,
            root_entity_id:r.root_entity_id,root_entity_name:r.root_entity_name,
            channel_id:search?r.parent_entity_id:r.entity_id,channel_type:search?r.parent_entity_type:r.entity_type,
            channel_name:search?r.parent_entity_name:r.entity_name,source_currency:r.source_currency,
            source_timezone:r.source_timezone,source_completeness:r.source_completeness,
            add_to_cart:r.add_to_cart,checkout:r.checkout,purchase:r.purchase};
          if(!search)return [label];
          return [label,{...r,table_name:table,channel_id:r.parent_entity_id,channel_type:r.parent_entity_type,
            catalog_evidence:r.provenance.catalog_evidence,sales_quantity:r.purchase,sales_value:r.purchase_value}];
        }
        assert.equal(r.product_mapping_id ?? r.sold_product_mapping_id,"1");
        return [{...r,table_name:table,verified_shopify_product_id:mapping.mapping.productId,
          verified_shopify_product_title:r.provenance.google_product_title,ad_click:r.click,
          pmax_spend_asset_group_id:r.provenance.pmax_spend_asset_group?.channelId,
          pmax_click_asset_group_id:r.provenance.pmax_click_asset_group?.channelId}];
      });
      assert.deepEqual(facts.filter(f=>f.campaign_type==="SEARCH"&&f.table_name==="pd_facts")
        .map(f=>[f.root_entity_id,f.channel_id,f.sales_value]).sort(),[["80","81","10"],["90","91","20"]]);
      assert.deepEqual(facts.filter(f=>f.campaign_type==="SEARCH"&&f.table_name==="cpd_product_sales_facts")
        .map(f=>[f.root_entity_id,f.sales_quantity,f.sales_value]).sort(),[["80","1","10"],["90","2","20"]]);
      const {product,channel}=projectGoogleConversionFacts(facts);
      summary=summarizeConversions(product,channel);
      const database={async query(sql,args){
        if(sql.includes("read_closed_shopify_conversions")){
          assert.equal(args[9],receipt.digest);
          return {rows:[{sourceBatchId:receipt.batchIds[0],facts}]};
        }
        if(sql.includes("store_shopify_report_snapshot")){
          const snapshot=JSON.parse(args[0]); snapshots.set(snapshot.digest,snapshot);
          return {rows:[{result:"stored"}]};
        }
        if(sql.includes("read_shopify_report_snapshot"))return {rows:[{result:snapshots.get(args[1])}]};
        if(sql.includes("claim_shopify_report_delivery")){
          claims.set(args[9],"dispatching");
          return {rows:[{decision:"claimed",state:"dispatching",claimId:randomUUID()}]};
        }
        assert.match(sql,/record_shopify_report_delivery/);
        assert.equal(args[6],202);
        claims.set(args[3],args[5]);
        return {rows:[{recorded:true}]};
      }};
      const deliver=createGoogleConversionsReportDelivery({database,cipher:x.datasetInputs().cipher,now:x.options.now,
        resolveShopTimeZone:async()=>receipt.timeZone,async fetchFn(url,init){
          assert.equal(url,"https://api.shopify.com/app/2026-10/events");
          const body=JSON.parse(init.body);
          assert.equal(claims.get(body.idempotency_key),"dispatching");
          assert.equal(body.shop_id,owner.shopId);
          assert.equal(body.timestamp,date+"T00:00:00.000Z");
          sent.push(body);
          return Response.json({success:true},{status:202});
        }});
      return await deliver({owner,receipt,deadlineAt:x.options.now()+10000,accessToken:"SYNTHETIC",stop(){}});
    } catch(error){deliveryError=error;throw error;}
  }}).run();
  if(deliveryError)throw deliveryError;
  assert.equal(result.status,"completed",JSON.stringify({result,steps,read:[...read]}));
  assert.equal(result.delivery,"delivered");
  assert.deepEqual(read,new Set(Object.keys(responses)));
  assert.equal(snapshots.size,2);
  assert.equal(claims.size,4);
  assert.ok([...claims.values()].every(state=>state==="received"));
  assert.equal(sent.length,4);
  assert.deepEqual(Object.fromEntries(summary.channel.map(row=>[row.campaignId,row.catalogUsage])),
    {"10":"catalog","11":"catalog"});
  const expected = (campaign,channel,units,sales,clicks,spend) => ({
    platform:"Google Ads",product:"Lotus Bracelet",campaign,channel,
    quantity_ordered_count:units,sales_amount:sales,
    ...(spend===undefined ? {} : {click_count:clicks,spend_amount:spend,sales_after_spend_amount:sales-spend}),
  });
  const forLevel = level => sent.filter(event=>event.event_handle==="adstable-1."+level+"_conversions_usd")
    .map(event=>event.attributes).sort((a,b)=>a.campaign.localeCompare(b.campaign));
  const max=expected("PMax","PMax Group",3,3000,10,1500);
  const shop=expected("Shopping","Shopping Group",2,2000,5,1000);
  for(const level of ["product","channel"]) assert.deepEqual(forLevel(level),[max,shop]);
  const totals = level => summary.totals[level].map(({currency,click,spend,quantityOrdered,sales,salesAfterSpend,cpc,roas})=>
    [currency,click,spend,quantityOrdered,sales,salesAfterSpend,cpc,roas]);
  assert.deepEqual(totals("product"),[["USD","15","25","5","50","25","1.666667","2"]]);
  assert.deepEqual(totals("channel"),[["USD","15","25","5","50","25","1.666667","2"]]);
});
