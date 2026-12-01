import assert from "node:assert/strict";
import test from "node:test";
import {sourcePayloadHash} from "../app/lib/database/source-evidence-store.server.js";
import {createShopifyRereadReportDelivery} from "../app/lib/reporting/shopify-reread-report-delivery.server.js";

const handles = ["product", "channel"].map(kind => `adstable-1.ecosystem_${kind}_sku_probe`);
const timestamp = "2026-11-23T05:00:00.000Z";
const shopTimeZone = "America/New_York";
const owner = {
  workspaceId: "workspace-1", installationId: "11", generation: "3", shopId: "shop-1",
  provider: "google_ads", connectionId: "connection-1", accountId: "account-1",
};
const receipt = {
  revision: 2, status: "consumed", comparison: "matched", consumerReceipt: true, checkpointAdvanced: true,
  digest: "b".repeat(64), batchIds: ["102"], businessDate: "2026-11-23",
};

function fixture({unchanged = false, holdChannel = false, uncertain = false} = {}) {
  const calls = [];
  const scope = {
    workspaceId: owner.workspaceId, installationId: owner.installationId, installationGeneration: owner.generation,
    shopId: owner.shopId, reportScopeKey: sourcePayloadHash([owner.provider, owner.connectionId, owner.accountId]),
    businessDate: receipt.businessDate, currency: "TRY", coverage: "complete",
  };
  const previous = {...scope, revision: 1, reportState: "confirmed", publicationKey: "a".repeat(64),
    views: handles.map(eventHandle => ({eventHandle, rows: [{metrics: {sales_delta: 10000}}]}))};
  const next = {...scope, revision: 2, publicationKey: receipt.digest, previousPublicationKey: previous.publicationKey,
    sourceBatchId: "102", views: handles.map(eventHandle => ({
      eventHandle, rows: [{metrics: {sales_delta: unchanged ? 10000 : 8000}}],
    }))};
  const input = {owner, receipt, deadlineAt: 1796100000000, stop() {}};
  return {calls, previous, next, input, deliver: createShopifyRereadReportDelivery({
    async loadCorrection(request) {
      assert.deepEqual(request, {owner, receipt, deadlineAt: input.deadlineAt});
      return {previous, next, timestamp, shopTimeZone};
    },
    diffRevisions(before, after) {
      assert.equal(after.previousPublicationKey, before.publicationKey);
      assert.equal(after.eventHandle, before.eventHandle);
      calls.push("diff:" + after.eventHandle);
      if (holdChannel && after.eventHandle === handles[1]) return {state: "held"};
      const difference = after.rows[0].metrics.sales_delta - before.rows[0].metrics.sales_delta;
      return {state: "ready", businessDate: after.businessDate, publicationKey: after.publicationKey,
        events: difference ? [{rowKey: "r", attributes: {sales_delta: difference}}] : []};
    },
    async dispatchRows({binding, timestamp: original, shopTimeZone: zone, rows, stop}) {
      assert.equal(original, timestamp);
      assert.equal(zone, shopTimeZone);
      assert.equal(binding.businessDate, receipt.businessDate);
      assert.equal(binding.publicationKey, receipt.digest);
      assert.equal(binding.sourceBatchId, "102");
      assert.equal(stop, input.stop);
      assert.deepEqual(rows.map(row => row.attributes.sales_delta), [-2000]);
      calls.push("send:" + binding.eventHandle);
      return {state: uncertain ? "unconfirmed" : "received", received: 1, alreadyReceived: 0};
    },
  })};
}

test("both corrections are prepared before sending only the differences on the original day", async () => {
  const {deliver, input, calls} = fixture();
  assert.equal(await deliver(input), true);
  assert.deepEqual(calls, [...handles.map(handle => "diff:" + handle), ...handles.map(handle => "send:" + handle)]);
});

test("unchanged reports complete without a send, and an unknown second report stops both", async () => {
  const unchanged = fixture({unchanged: true});
  assert.equal(await unchanged.deliver(unchanged.input), true);
  assert.deepEqual(unchanged.calls, handles.map(handle => "diff:" + handle));
  const held = fixture({holdChannel: true});
  await assert.rejects(held.deliver(held.input), /DELIVERY_UNCONFIRMED/);
  assert.deepEqual(held.calls, handles.map(handle => "diff:" + handle));
});

test("unconfirmed visibility, stale publication, foreign scope and unknown delivery hold the work", async () => {
  for (const [object, field, value] of [
    ["previous", "reportState", "received"], ["next", "previousPublicationKey", "e".repeat(64)],
    ["next", "workspaceId", "foreign"], ["next", "sourceBatchId", "103"],
  ]) {
    const checked = fixture();
    checked[object][field] = value;
    await assert.rejects(checked.deliver(checked.input), /DELIVERY_UNCONFIRMED/);
    assert.deepEqual(checked.calls, []);
  }
  const uncertain = fixture({uncertain: true});
  await assert.rejects(uncertain.deliver(uncertain.input), /DELIVERY_UNCONFIRMED/);
  assert.deepEqual(uncertain.calls, [...handles.map(handle => "diff:" + handle), "send:" + handles[0]]);
});
