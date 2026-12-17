import {enqueueDatasetWrite} from "../app/lib/refresh/dataset-write-queue.server.js";
import test from "node:test";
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

function fixture({lostClose = false} = {}) {
  const x = googleRawDatasetsFixture({googleProducts: 1, productIntentReady: true, pmaxPurchaseReady: true});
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
