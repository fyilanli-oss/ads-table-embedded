import assert from "node:assert/strict";

// Isolated D01 Settings and PostgreSQL. Provider HTTP is simulated.
export async function verifyDisconnectTarget(x, h, p) {
  await h.install(x, "MGK");
  const provider = h.provider(p);
  const fields = p === "K" ? {provider, intent:"disconnect"} : {feature:provider, intent:"permission_disconnect"};
  const snapshot = async () => {
    await x.a.open();
    const screen = x.a.loaded();
    const card = p === "G" ? screen : screen[provider];
    assert.equal(card.view, "connected");
    return p === "K" ? {connectionId:card.connectionId,version:card.connectionVersion} : card.connectionBinding;
  };
  const binding = await snapshot();
  const states = async () => Promise.all([..."MGK"].map(async key => {
    const v = await x.fx[key].state();
    return {key, status:v.status, id:v.id, version:v.version, credential:v.credential, accounts:v.ids, reports:v.reports};
  }));
  const before = await states();
  assert.ok(before.every(row=>row.status==="connected" && row.credential));
  assert.equal(binding.connectionId,before.find(row=>row.key===p).id);
  const other = before.find(row=>row.key!==p);
  const calls = [];
  for (const key of "MGK") x.fx[key].settings.during = async () => {calls.push(key);};
  const valid = {...fields,connectionId:binding.connectionId,version:String(binding.version)};
  for (const invalid of [{...valid,connectionId:other.id},{...valid,version:String(binding.version-1)}]) {
    const reply = await x.a.action(invalid);
    assert.ok(reply.status===400 || reply.kind==="unknown" || reply.ok===false);
    assert.deepEqual(calls,[]);
    assert.deepEqual(await states(),before);
  }
  await x.a.action(valid);
  assert.deepEqual(calls,[p]);
  const after = await states();
  const target = after.find(row=>row.key===p);
  assert.equal(target.status,"disconnected");
  assert.equal(target.credential,null);
  assert.deepEqual(after.filter(row=>row.key!==p),before.filter(row=>row.key!==p));
  assert.ok(x.a.grants.has("read_products"));
}
