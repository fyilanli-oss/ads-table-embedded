import {enqueueDatasetWrite} from "../app/lib/refresh/dataset-write-queue.server.js";
import test from "node:test";
import assert from "node:assert/strict";
import {createGoogleDailyRefreshExecution} from "../app/lib/refresh/google-daily-refresh.server.js";
import {createGoogleRawCaptureExecution} from "../app/lib/refresh/google-raw-server.server.js";
import {sourcePayloadHash} from "../app/lib/database/source-evidence-store.server.js";
import {
  GOOGLE_DAILY_PRODUCT_LINKS_SQL, GOOGLE_DAILY_STAGE_SQL, GOOGLE_DAILY_PUBLISH_SQL,
  GOOGLE_DAILY_INSPECT_SQL, GOOGLE_DAILY_FINISH_SQL,
} from "../app/lib/database/dataset-rpc.server.js";
import {googleRawDatasetsFixture} from "./fixtures/google-raw-datasets-fixture.js";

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
