import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";

// Isolated D01 Settings harness. Keep an actual authorization URL from before
// Disconnect so the callback has a valid state and verifier.
export async function verifyPendingOAuth(x, h, p, legacy) {
  await h.install(x, "MGK");
  const provider = h.provider(p);
  const connect = (code = p) => x.a.action({intent:"permission_connect", feature:h.provider(code)});
  const begin = () => x.a.action({intent:"begin", provider});
  const old = await (legacy ? begin() : connect());
  assert.ok(old.authorizationUrl);
  const start = new URL(old.authorizationUrl);
  const callback = new URL(start.searchParams.get("redirect_uri"));
  callback.searchParams.set("state", start.searchParams.get("state"));
  callback.searchParams.set("code", randomUUID());
  x.h.fault = {op:"integrations.finalize_provider_disconnect", mode:"before"};
  await h.disconnect(x, p);
  const f = x.fx[p];
  const pending = await f.state();
  assert.equal(pending.status, "disconnect_pending");
  const calls = f.http.length;
  const blocked = await connect();
  assert.equal(blocked.disconnectPending, true);
  assert.equal(blocked.authorizationUrl, undefined);
  const formData = new FormData();
  formData.set("intent", "permission_connect");
  assert.equal(x.a.compile("_admin.settings").shouldRevalidate({formData, actionResult:blocked, defaultShouldRevalidate:false}), true);
  const fallback = await begin();
  assert.equal(fallback.ok, false);
  assert.equal(fallback.authorizationUrl, undefined);
  assert.deepEqual((await f.state()).tx, pending.tx);
  const route = x.a.compile("auth." + ({M:"meta",G:"google-ads",K:"klaviyo"})[p] + ".callback");
  const response = await route.loader({request:new Request(callback)});
  const redirect = new URL(response.headers.get("location"));
  assert.match(redirect.pathname, /settings/);
  const after = await f.state();
  assert.equal(after.status, "disconnect_pending");
  assert.equal(after.version, pending.version);
  assert.equal(after.credential, pending.credential);
  assert.equal(after.tx.at(-1).status, "failed");
  assert.equal(f.http.length, calls);
  await x.a.open();
  assert.match(x.a.render(), /Retry/);
  assert.equal((p === "G" ? x.a.loaded() : x.a.loaded()[provider]).view, "disconnect_pending");
  for (const other of "MGK") if (other !== p) assert.ok((await connect(other)).authorizationUrl);
  assert.equal(f.http.length, calls);
  const retry = await x.a.action({intent:"retry_disconnect", provider, connectionId:pending.id, version:String(pending.version)});
  assert.match(retry, /_status=disconnected/);
  assert.equal(f.http.length, calls);
  await h.connect(x, p);
  assert.equal((await f.state()).status, "connected");
}
