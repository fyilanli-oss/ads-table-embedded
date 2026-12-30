import assert from "node:assert/strict";

// Isolated D01 Settings harness, three linked providers and two Merchant choices.
export async function verifyDisconnectPeriods(x, { install, disconnect, pick }) {
  await install(x, "MGK");
  const periods = () => x.h.read(`
    select m.selection_id, m.reporting_binding_id, m.effective_to is null as active,
      m.effective_to = b.effective_to as dates_match
    from integrations.google_merchant_bindings m
    join integrations.reporting_account_bindings b on b.id = m.reporting_binding_id
    order by m.selection_id`);
  const initial = await periods();
  assert.equal(initial.length, 1);
  assert.equal(initial[0].active, true);
  for (const p of "MKG") {
    const before = await x.fx[p].state();
    assert.equal(before.status, "connected");
    assert.ok(before.credential && before.ids.length);
    assert.equal(before.reports.length, p === "K" ? 0 : 1);
    await disconnect(x, p);
    const after = await x.fx[p].state();
    assert.equal(after.status, "disconnected");
    assert.equal(after.credential, null);
    assert.deepEqual(after.ids, []);
    assert.deepEqual(after.reports, []);
    if (p !== "G") assert.deepEqual(await periods(), initial);
  }
  const closed = [{ ...initial[0], active: false, dates_match: true }];
  assert.deepEqual(await periods(), closed);
  await x.cb("G");
  await pick(x, "G");
  await x.report("G");
  assert.equal((await x.fx.G.state()).status, "pending_account_selection");
  assert.deepEqual(await periods(), closed);
  await x.merchant();
  assert.equal((await x.fx.G.state()).status, "connected");
  const rows = await periods();
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], closed[0]);
  assert.equal(rows[1].active, true);
  assert.notEqual(rows[1].reporting_binding_id, rows[0].reporting_binding_id);
}
