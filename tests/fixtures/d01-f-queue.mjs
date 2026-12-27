// Run from the isolated D01-F-V1 harness with the pre-migration template.
// Copy this file and the migration next to common.mjs. Never use a shared database.
import assert from "node:assert/strict";
import fs from "node:fs";
import {all, feature, install, queue, test, finish} from "./common.mjs";

const sql = fs.readFileSync(new URL("./20261227121000_d01_refresh_pending_account_selection.sql", import.meta.url), "utf8");
const ready = "ready_for_entitlement_check";
const ids = {"F06.7": all, "F07.26": all, "F08.13": all, "F09.3": "G", "F09.5": "K"};
const passed = [];
try {
  for (const [id, providers] of Object.entries(ids)) {
    for (const p of providers) {
      const name = id + "_" + p;
      await test(name, async x => {
        const peers = id === "F08.13" ? all.replace(p, "") : "";
        await install(x, peers);
        await x.cb(p);
        if (id.startsWith("F09.")) await x.pick(p);
        if (id === "F09.3") await x.report(p);

        await queue(x, "before");
        assert(x.h.trace.some(t => t.error === "23514"));
        assert.deepEqual(await x.h.read("select provider from operations.refresh_inventory_status"), []);
        await x.h.read(sql);
        const pending = await queue(x, "waiting");
        const reason = (result, key) => result.assessments.find(a => a.provider === feature[key])?.reason;
        assert.equal(pending.checked.committed, true);
        assert.equal(reason(pending, p), "pending_account_selection");
        assert(!pending.accounts.some(a => a.provider === feature[p]));
        for (const other of peers) {
          assert.equal(reason(pending, other), ready);
          assert(pending.accounts.some(a => a.provider === feature[other] && a.connection_open));
        }
        assert.deepEqual(await x.h.read("select provider from operations.refresh_runs"), []);
        assert.deepEqual(await x.h.read("select 1 from evidence.source_batches"), []);

        if (!id.startsWith("F09.")) {
          await x.pick(p);
          if (p !== "K") await x.report(p);
        }
        if (p === "G") await x.merchant();
        if (p === "K") await x.cost("complete", 90);
        const after = await queue(x, "completed");
        assert.equal(after.checked.committed, true);
        for (const key of peers + p) {
          assert.equal(reason(after, key), ready);
          assert.equal(after.accounts.filter(a => a.provider === feature[key] && a.connection_open).length, 1);
        }
        passed.push(name);
      });
    }
  }
  console.log("Passed", passed);
  assert.equal(passed.length, 11);
} finally {
  await finish();
}
