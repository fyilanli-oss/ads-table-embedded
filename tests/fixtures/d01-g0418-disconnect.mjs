import assert from "node:assert/strict";

// D01 Settings harness with isolated PostgreSQL and simulated provider HTTP.
export async function verifyPendingDisconnect(x, h, p, lostResponse, lostReceipt = false) {
  await h.install(x, "MGK");
  const provider = h.provider(p);
  const f = x.fx[p];
  let calls = 0;
  f.settings.during = async () => {
    calls++;
    if (lostReceipt && calls === 1) x.h.fault = {op:"integrations.disconnect_receipt", mode:"before"};
    if (lostResponse && calls === 1) throw new Error("SIMULATED_RESPONSE_LOSS");
  };
  if (!lostResponse && !lostReceipt) x.h.fault = {op:"integrations.finalize_provider_disconnect", mode:"before"};
  const result = await h.disconnect(x, p);
  assert.equal(calls, 1);
  assert.ok(p === "K" ? result.ok === false : result.kind === "unknown");
  const pending = await f.state();
  assert.equal(pending.status, "disconnect_pending");
  const [record] = await x.h.read("select disconnect_outcome from integrations.provider_connections where provider=$1",[provider]);
  assert.equal(record.disconnect_outcome, lostResponse || lostReceipt ? null : "revoked");
  assert.equal(x.h.fault ?? null, null);
  const queue = await h.queue(x);
  assert.equal(queue.accounts.find(a => a.provider === provider)?.connection_open ?? false, false);
  assert.equal(queue.assessments.find(a => a.provider === provider)?.reason, "disconnect_pending");
  await x.a.open();
  const screen = x.a.loaded();
  const target = p === "G" ? screen : screen[provider];
  assert.equal(target.view, "disconnect_pending");
  assert.match(x.a.render(), /Data collection has been paused/);
  assert.match(x.a.render(), /Retry/);
  const retry = {provider, intent:"retry_disconnect", connectionId:target.connectionId, version:String(target.version)};
  assert.equal((await x.a.action({...retry, version:String(target.version+1)})).ok, false);
  assert.equal(calls, 1);
  const success = await x.a.action(retry);
  assert.match(success, /_status=disconnected/);
  assert.equal(calls, lostResponse || lostReceipt ? 2 : 1);
  const after = await f.state();
  assert.equal(after.status, "disconnected");
  assert.equal(after.credential, null);
  assert.deepEqual(after.ids, []);
  assert.deepEqual(after.reports, []);
  assert.equal((await x.a.action(retry)).ok, false);
  assert.equal(calls, lostResponse || lostReceipt ? 2 : 1);
  for (const other of "MGK") if (other !== p) assert.equal((await x.fx[other].state()).status, "connected");
}
