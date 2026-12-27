// Run beside common.mjs in the isolated D01-F-V1 harness. Synthetic HTTP only.
import assert from "node:assert/strict";
import {all, install, test, finish} from "./common.mjs";

let passed = false;
try {
  await test("F02_MetaReportingAccess", async x => {
    await install(x, all, true);
    const m = x.fx.M;
    const [old, next] = m.ids;
    const graph = m.graph;
    let lost = new Set([old]);
    let reads = 0;
    m.graph = async (url, opts) => {
      const response = await graph(url, opts);
      if (!new URL(url).pathname.endsWith("/me/adaccounts") || !response.ok) return response;
      reads++;
      const {data} = await response.json();
      return Response.json({data: data.filter(account => !lost.has(account.id))});
    };
    const list = () => x.a.action({intent:"permission_reconcile", feature:"meta", reportingAccess:"1"});
    const save = async id => x.a.action({intent:"permission_change_reporting", feature:"meta",
      ...await x.owner("M"), reportingAccountId:id});
    const flagged = reply => reply.connection.accounts.filter(a => a.accessLost).map(a => a.id);
    const before = await m.state();
    await x.view();
    await x.a.action({intent:"permission_reconcile",feature:"meta"});
    assert.equal(reads, 0);
    assert.deepEqual(flagged(await list()), [old]);
    assert.equal(reads, 1);
    assert.deepEqual(await m.state(), before);
    assert.equal((await save(next)).connection.reportingAccountId, next);
    assert.deepEqual(flagged(await list()), [old]);
    assert.equal((await save(old)).metaAccessError, "lost");
    assert.deepEqual((await m.state()).reports, [next]);
    lost = new Set(m.ids);
    assert.equal(flagged(await list()).length, 3);
    lost.clear();
    assert.deepEqual(flagged(await list()), []);
    m.settings.fault = {status:403, body:{error:{type:"OAuthException",code:200,message:"access"}}};
    const denied = await list();
    assert.equal(denied.metaAccessError, "unavailable");
    assert.deepEqual(flagged(denied), []);
    const final = await m.state();
    assert.deepEqual(final.reports, [next]);
    assert.deepEqual(final.ids, before.ids);
    passed = true;
  });
  assert(passed);
  console.log("Meta reporting access passed");
} finally {
  await finish();
}
