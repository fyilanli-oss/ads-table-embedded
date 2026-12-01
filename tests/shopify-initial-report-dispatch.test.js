import assert from "node:assert/strict";
import test from "node:test";
import {
  createInitialShopifyReportDispatcher, createShopifyReportDeliveryRepository,
} from "../app/lib/reporting/shopify-initial-report-dispatch.server.js";

const product = "adstable-1.ecosystem_product_sku_probe";
const channel = "adstable-1.ecosystem_channel_sku_probe";
const timestamp = "2026-11-24T04:30:00.000Z";
const expectedDigest = "d".repeat(64);
const claimId = "00000000-0000-4000-8000-000000000001";
const accepted = () => Response.json({success: true}, {status: 202});

function fixture({handle = product, unavailable = false, corrupt = false, rows, send = accepted,
  claimDecision, recordLost = false, stop = () => {}} = {}) {
  const binding = {
    workspaceId: "00000000-0000-4000-8000-000000000002",
    installationId: "12", installationGeneration: "3", shopId: "gid://shopify/Shop/42", sourceBatchId: "27",
    reportScopeKey: "a".repeat(64), businessDate: "2026-11-23", eventHandle: handle,
    currency: "TRY", publicationKey: "b".repeat(64), retainUntil: "2029-11-24T00:00:00.000Z",
  };
  const makeRow = suffix => ({
    rowKey: suffix.repeat(64),
    dimensions: {
      advertised_product: "A", sold_product: "B", campaign: "Campaign", contribution_role: "Contribution From",
      ...(handle === product ? {product_name: "B"} : {
        platform: "Google", channel: "Keywords", interactivity: "Same Channel",
        interacted_channel: "Keywords", sales_role: "Cross Sell",
      }),
    },
    metrics: {sales_delta: 8000, contribution_to_sales_amount: 0, ordered_quantity: 1, contributed_quantity: 0},
  });
  const ledger = new Map();
  const trace = [];
  const database = {
    async query(sql, params) {
      const owner = [binding.workspaceId, binding.installationId, binding.installationGeneration];
      assert.deepEqual(params.slice(0, 3), owner);
      if (sql.includes("claim_shopify_report_delivery")) {
        assert.deepEqual(params.slice(3, 8), [
          binding.shopId, binding.sourceBatchId, binding.businessDate, binding.publicationKey, binding.eventHandle,
        ]);
        assert.notEqual(params[6], expectedDigest);
        const [rowKey, key, payloadHash] = params.slice(8);
        assert.match(rowKey, /^[a-f0-9]{64}$/);
        assert.match(payloadHash, /^[a-f0-9]{64}$/);
        trace.push("claim");
        if (claimDecision) return {rows: [{decision: claimDecision, claimId: null, state: null}]};
        if (ledger.has(key)) {
          assert.equal(payloadHash, ledger.get(key).payloadHash);
          return {rows: [{decision: "already_recorded", claimId: null, state: ledger.get(key).state}]};
        }
        ledger.set(key, {payloadHash, state: "dispatching"});
        return {rows: [{decision: "claimed", claimId, state: "dispatching"}]};
      }
      assert.match(sql, /record_shopify_report_delivery/);
      const [key, id, state, status] = params.slice(3);
      assert.equal(id, claimId);
      assert.equal(ledger.get(key).state, "dispatching");
      if (state === "received") assert.equal(status, 202);
      trace.push("record");
      if (recordLost) throw new Error("record unavailable");
      ledger.get(key).state = state;
      return {rows: [{recorded: true}]};
    },
  };
  const stored = {digest: expectedDigest, pages: []};
  const cipher = {open() {}};
  const dispatcher = createInitialShopifyReportDispatcher({
    snapshots: {
      async load(receivedBinding, digest) {
        assert.deepEqual(receivedBinding, binding);
        assert.equal(digest, expectedDigest);
        trace.push("load");
        return unavailable ? null : stored;
      },
    },
    readSnapshot({publication, expectedDigest: digest, snapshot, cipher: receivedCipher}) {
      assert.deepEqual(publication, {...binding, coverage: "complete"});
      assert.equal(digest, expectedDigest);
      assert.equal(snapshot, stored);
      assert.equal(receivedCipher, cipher);
      trace.push("verify");
      if (corrupt) throw new Error("snapshot digest mismatch");
      return {rows: rows ? rows(makeRow) : [makeRow("1"), makeRow("2")]};
    },
    cipher,
    deliveries: createShopifyReportDeliveryRepository(database),
    async submit(payload) {
      trace.push("send");
      assert.equal(ledger.get(payload.idempotency_key).state, "dispatching");
      assert.equal(payload.shop_id, binding.shopId);
      assert.equal(payload.event_handle, binding.eventHandle);
      assert.equal(payload.timestamp, timestamp);
      assert.equal(payload.attributes.sales_delta, 8000);
      return send();
    },
    now: () => Date.parse("2026-12-01T10:00:00.000Z"),
  });
  return {
    invoke: overrides => dispatcher({binding, expectedDigest, timestamp, shopTimeZone: "America/New_York", stop, ...overrides}),
    trace,
  };
}

for (const handle of [product, channel]) {
  test(`${handle} claims each verified row and skips it on repeat beyond Shopify's window`, async () => {
    const {invoke, trace} = fixture({handle});
    assert.deepEqual(await invoke(), {state: "received", received: 2, alreadyReceived: 0});
    assert.deepEqual(trace.splice(0), ["load", "verify", "claim", "send", "record", "claim", "send", "record"]);
    assert.deepEqual(await invoke(), {state: "received", received: 0, alreadyReceived: 2});
    assert.deepEqual(trace, ["load", "verify", "claim", "claim"]);
  });
}

test("wrong reporting day, unreadable snapshot and invalid later row have no delivery side effects", async () => {
  const wrongDay = fixture();
  await assert.rejects(() => wrongDay.invoke({shopTimeZone: "UTC"}), /DISPATCH_INVALID/);
  assert.deepEqual(wrongDay.trace, []);
  const unavailable = fixture({unavailable: true});
  assert.equal((await unavailable.invoke()).reason, "snapshot_unavailable");
  assert.deepEqual(unavailable.trace, ["load"]);
  const corrupt = fixture({corrupt: true});
  await assert.rejects(corrupt.invoke, /snapshot digest mismatch/);
  assert.deepEqual(corrupt.trace, ["load", "verify"]);
  const incomplete = fixture({rows: makeRow => {
    const later = makeRow("2");
    later.metrics.contributed_quantity = null;
    return [makeRow("1"), later];
  }});
  await assert.rejects(incomplete.invoke, /DISPATCH_INVALID/);
  assert.deepEqual(incomplete.trace, ["load", "verify"]);
});

test("missing source, conflict and empty verified publication do not send", async () => {
  for (const reason of ["source_unavailable", "conflict"]) {
    const {invoke, trace} = fixture({claimDecision: reason});
    assert.deepEqual(await invoke(), {state: "held", received: 0, alreadyReceived: 0, reason});
    assert.deepEqual(trace, ["load", "verify", "claim"]);
  }
  const {invoke, trace} = fixture({rows: () => []});
  assert.deepEqual(await invoke(), {state: "empty", received: 0, alreadyReceived: 0});
  assert.deepEqual(trace, ["load", "verify"]);
});

test("refusal, uncertain Shopify response and lost receipt never cause a second send", async () => {
  for (const [options, state] of [
    [{send: () => new Response(null, {status: 429})}, "refused"],
    [{send: () => { throw new Error("response lost"); }}, "unconfirmed"],
    [{recordLost: true}, "unconfirmed"],
  ]) {
    const {invoke, trace} = fixture(options);
    assert.equal((await invoke()).state, state);
    assert.deepEqual(trace.splice(0), ["load", "verify", "claim", "send", "record"]);
    assert.equal((await invoke()).reason, "prior_delivery_incomplete");
    assert.deepEqual(trace, ["load", "verify", "claim"]);
  }
});

test("cancellation after reservation leaves the claim held and never sends it later", async () => {
  let stops = 0;
  const {invoke, trace} = fixture({stop() {
    if (++stops === 4) throw new Error("deadline reached");
  }});
  await assert.rejects(invoke, /deadline reached/);
  assert.deepEqual(trace.splice(0), ["load", "verify", "claim"]);
  assert.equal((await invoke()).reason, "prior_delivery_incomplete");
  assert.deepEqual(trace, ["load", "verify", "claim"]);
});
