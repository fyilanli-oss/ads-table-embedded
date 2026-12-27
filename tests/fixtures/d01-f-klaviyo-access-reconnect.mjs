// D01 isolated PostgreSQL harness. Run against the two snapshots surrounding
// Settings account selection, before a fresh job consumes any further quota.
import assert from "node:assert/strict";

export function verifyKlaviyoAccessRecovery(first, connected) {
  assert.equal(first.card[0], "reauthorization");
  assert.equal(first.receipt.length, 1);
  assert.equal(first.receipt[0].linked, true);
  assert.deepEqual(first.stops, [{reason: "provider_permission_denied", state: "paused"}]);
  assert.equal(first.queue[0].held, true);
  assert.equal(first.quota.filter(row => row.stop_kind === "connection" && row.domain_stop && row.stopped).length, 1);
  assert.equal(connected.card[0], "connected");
  assert.equal(connected.binding[0].same_connection, true);
  assert.deepEqual(connected.receipt, first.receipt);
  assert.deepEqual(connected.stops, [{reason: "provider_permission_denied", state: "resolved"}]);
  assert.equal(connected.queue[0].held, false);
  assert.deepEqual(connected.debits, first.debits);
  assert.equal(connected.quota.some(row => row.stopped || row.domain_stop), false);
  assert.deepEqual(connected.jobs, first.jobs);
  assert.deepEqual(connected.counts, first.counts);
}
