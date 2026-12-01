import assert from "node:assert/strict";
import test from "node:test";
import {createInitialShopifyReportSnapshotWriter} from "../app/lib/reporting/shopify-initial-report-snapshot-writer.server.js";

const owner = {
  workspaceId: "workspace-1", installationId: "11", generation: "3", shopId: "shop-1",
  provider: "google_ads", connectionId: "connection-1", accountId: "account-1",
};
const receipt = {
  status: "consumed", comparison: "matched", consumerReceipt: true, checkpointAdvanced: true, revision: 1,
  digest: "a".repeat(64), batchIds: ["101", "102"], businessDate: "2026-11-23", timeZone: "America/New_York",
};
const eventHandles = ["product", "channel"].map(report => `adstable-1.ecosystem_${report}_sku_probe`);

function fixture() {
  const calls = [];
  const rows = new Map();
  const cipher = {seal() {}, open() {}};
  const report = {coverage: "complete", publicationKey: receipt.digest,
    businessDate: receipt.businessDate, sourceBatchId: "102", currency: "TRY",
    views: eventHandles.toReversed().map(eventHandle => ({eventHandle, rows: []}))};
  const options = {
    loadReport: async input => {
      assert.deepEqual(input, {owner, receipt, deadlineAt: 1795700000000});
      calls.push("project");
      return report;
    },
    prepareSnapshot: ({publication, rows, cipher: receivedCipher}) => {
      assert.equal(receivedCipher, cipher);
      assert.equal(publication.workspaceId, owner.workspaceId);
      assert.equal(publication.installationGeneration, owner.generation);
      assert.equal(publication.retainUntil, "2029-11-24T05:00:00.000Z");
      assert.equal(publication.publicationKey, receipt.digest);
      assert.deepEqual(rows, []);
      calls.push("prepare:" + publication.eventHandle);
      return {binding: publication, digest: publication.eventHandle, rowCount: rows.length, rows};
    },
    readSnapshot: ({snapshot, publication, expectedDigest}) => {
      assert.equal(snapshot.binding, publication);
      assert.equal(snapshot.digest, expectedDigest);
      calls.push("verify:" + expectedDigest);
    },
    repository: {
      async store(snapshot) {
        calls.push("store:" + snapshot.digest);
        rows.set(snapshot.digest, snapshot);
        return "stored";
      },
      async load(binding, digest) {
        calls.push("load:" + digest);
        assert.equal(binding, rows.get(digest).binding);
        return rows.get(digest);
      },
    },
    cipher,
    now: () => Date.parse("2026-11-24T05:00:00.000Z"),
  };
  const input = {owner, receipt, deadlineAt: 1795700000000, stop() {}};
  return {options, input, report, calls};
}

test("the approved report projections are prepared and each stored snapshot is read back", async () => {
  const {options, input, calls} = fixture();
  const save = createInitialShopifyReportSnapshotWriter(options);
  assert.equal(await save(input), true);
  assert.deepEqual(calls, ["project", ...eventHandles.map(handle => "prepare:" + handle),
    ...eventHandles.flatMap(handle => ["store:" + handle, "load:" + handle, "verify:" + handle])]);
});

test("a later revision, incomplete coverage or a foreign source batch cannot be saved", async () => {
  const {options, input, report, calls} = fixture();
  const save = createInitialShopifyReportSnapshotWriter(options);
  await assert.rejects(save({...input, receipt: {...receipt, revision: 2}}), /SNAPSHOT_UNCONFIRMED/);
  assert.deepEqual(calls, []);
  report.coverage = "partial";
  await assert.rejects(save(input), /SNAPSHOT_UNCONFIRMED/);
  report.coverage = "complete";
  report.sourceBatchId = "103";
  await assert.rejects(save(input), /SNAPSHOT_UNCONFIRMED/);
  assert.deepEqual(calls, ["project", "project"]);
});

test("a lost write response stops before any readback or second write", async () => {
  const {options, input, calls} = fixture();
  options.repository.store = async () => { calls.push("lost"); throw new Error("storage result lost"); };
  await assert.rejects(createInitialShopifyReportSnapshotWriter(options)(input), /storage result lost/);
  assert.deepEqual(calls, ["project", ...eventHandles.map(handle => "prepare:" + handle), "lost"]);
});

test("delivery uses the shop calendar only after both snapshots verify", async () => {
  const {options, input, calls} = fixture();
  const save = createInitialShopifyReportSnapshotWriter({...options, delivery: {
    async resolveShopTimeZone(scope) {
      assert.deepEqual(scope, {owner, deadlineAt: input.deadlineAt});
      calls.push("shop-zone");
      return "Pacific/Kiritimati";
    },
    async dispatch({binding, expectedDigest, timestamp, shopTimeZone, stop}) {
      assert.equal(binding.publicationKey, receipt.digest);
      assert.equal(expectedDigest, binding.eventHandle);
      assert.equal(timestamp, "2026-11-22T10:00:00.000Z");
      assert.equal(shopTimeZone, "Pacific/Kiritimati");
      assert.equal(stop, input.stop);
      calls.push("dispatch:" + binding.eventHandle);
      return {state: "empty", received: 0, alreadyReceived: 0};
    },
  }});
  assert.equal(await save(input), true);
  assert.deepEqual(calls.slice(-4), ["verify:" + eventHandles[1], "shop-zone",
    ...eventHandles.map(handle => "dispatch:" + handle)]);
});

test("an incomplete first delivery holds the job and never starts the second report", async () => {
  const {options, input, calls} = fixture();
  const save = createInitialShopifyReportSnapshotWriter({...options, delivery: {
    resolveShopTimeZone: async () => "UTC",
    async dispatch({binding}) {
      calls.push("dispatch:" + binding.eventHandle);
      return {state: "unconfirmed", received: 0, alreadyReceived: 0};
    },
  }});
  await assert.rejects(save(input), /DELIVERY_UNCONFIRMED/);
  assert.deepEqual(calls.filter(call => call.startsWith("dispatch:")), ["dispatch:" + eventHandles[0]]);
});
