// Run next to common.mjs in the isolated D01-F-V1 harness, with the current Settings route.
import assert from "node:assert/strict";
import {install, pick, disconnect, test, finish, mer} from "./common.mjs";

const passed = [];
try {
  for (const p of "MGK") {
    const id = {M:"F03.5", G:"F03.6", K:"F03.7"}[p];
    await test(id, async x => {
      await install(x);
      await x.cb(p);
      const state = x.fx[p].state;
      const submit = async (label, action) => {
        const before = await state();
        assert(x.a.grants.delete("read_products"));
        const blocked = await action();
        if (p === "K") assert.equal(blocked.code, "SHOPIFY_PRODUCTS_REQUIRED");
        else assert.equal(blocked.stage, "products_required");
        assert.deepEqual(await state(), before);
        await x.grant();
        const restored = await action();
        assert(!restored?.error && !restored?.code && restored?.stage !== "products_required");
        assert.notDeepEqual(await state(), before);
        console.log(id, label, "blocked, unchanged, resumed");
      };
      if (p === "K") {
        await x.pick(p);
        await submit("cost", () => x.cost());
      } else {
        await submit("accounts", () => pick(x, p, 3));
        await submit("reporting", async () => x.act(p, "select_reporting", {
          ...await x.owner(p), reportingAccountId: x.fx[p].ids[0]
        }));
        if (p === "G") await submit("merchant", () => x.merchant());
      }
      assert.equal((await state()).status, "connected");
      assert(x.a.grants.delete("read_products"));
      await disconnect(x, p);
      assert.equal((await state()).status, "disconnected");
      passed.push(p);
    });
    if (p === "K") continue;
    await test(id + "_single", async x => {
      await install(x);
      if (p === "G") x.fx.G.settings.links[x.fx.G.ids[0]] = [mer];
      await x.cb(p);
      const before = await x.fx[p].state();
      assert(x.a.grants.delete("read_products"));
      assert.equal((await pick(x,p,1)).stage, "products_required");
      assert.deepEqual(await x.fx[p].state(), before);
      await x.grant();
      await pick(x,p,1);
      assert.equal((await x.fx[p].state()).status, "connected");
      passed.push(p + "_single");
    });
  }
  console.log("Passed", passed);
  assert.equal(passed.length, 5);
} finally {
  await finish();
}
