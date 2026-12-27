// Run next to common.mjs in the isolated D01-F-V1 harness with synthetic HTTP.
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {test, install, all, source, finish} from "./common.mjs";
import {required} from "./M.mjs";

const passed = [];
try {
  for (const missing of required) {
    await test("F02.7_" + missing, async x => {
      await install(x, all, true);
      const m = x.fx.M;
      const before = await m.state();
      assert.equal(before.status, "connected");
      m.settings.scopes = required.filter(scope => scope !== missing);
      m.settings.fault = {status:403, body:{error:{type:"OAuthException", code:200, message:"Missing scope"}}};
      const failed = await source(x, "M");
      assert.equal(failed.error, "META_PERMISSION_DENIED");
      m.settings.fault = null;
      const screen = await x.run("missing", x.view);
      assert.equal(screen.meta.view, "reauthorization");
      assert(screen.text.includes("Missing Meta permissions: " + missing));
      assert(screen.text.includes("Reconnect Meta"));
      assert.deepEqual(await m.state(), before);
      const reply = await x.a.action({intent:"permission_connect", feature:"meta", rerequest:"1"});
      assert.equal(reply.kind, "authorization");
      const url = new URL(reply.authorizationUrl);
      assert.equal(url.searchParams.get("auth_type"), "rerequest");
      assert.deepEqual(url.searchParams.get("scope").split(",").sort(), [...required].sort());
      m.settings.scopes = [...required];
      const callback = new URL(url.searchParams.get("redirect_uri"));
      callback.searchParams.set("state", url.searchParams.get("state"));
      callback.searchParams.set("code", randomUUID());
      const response = await x.a.compile("auth.meta.callback").loader({request:new Request(callback)});
      assert.equal(response.status, 302);
      const after = await m.state();
      if (after.status === "pending_account_selection") {
        await x.pick("M");
        await x.report("M");
      }
      const restored = await m.state();
      assert.equal(restored.status, "connected");
      assert.notEqual(restored.credential, before.credential);
      assert.deepEqual(restored.reports, before.reports);
      assert.equal((await x.run("restored", x.view)).meta.view, "connected");
      passed.push(missing);
    });
  }
  console.log("Passed", passed);
  assert.equal(passed.length, 3);
} finally {
  await finish();
}
