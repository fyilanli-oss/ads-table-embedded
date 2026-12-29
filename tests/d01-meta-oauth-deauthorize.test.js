import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import test from "node:test";
import {handleMetaDeauthorize, verifyMetaSignedRequest} from "../app/lib/oauth/meta-deauthorize.server.js";

const config = {META_APP_ID:"123", META_APP_SECRET:"synthetic-deauthorize-test"};
const url = "https://embedded.adstable.app/webhooks/meta/deauthorize";
const payload = {algorithm:"HMAC-SHA256", user_id:"7788991", issued_at:1798502400};
const encode = data => Buffer.from(JSON.stringify(data)).toString("base64url");
function signed(encoded = encode(payload), secret = config.META_APP_SECRET) {
  return createHmac("sha256", secret).update(encoded).digest("base64url") + "." + encoded;
}
function post(value, target = url) {
  const body = new URLSearchParams();
  for (const token of [].concat(value)) body.append("signed_request", token);
  return new Request(target, {method:"POST", body});
}
async function check(request, status, env = config) {
  const response = await handleMetaDeauthorize(request, env);
  assert.equal(response.status, status);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(await response.text(), "");
}

test("G03.6 verifies the original signed form but never acknowledges an unprocessed event", async () => {
  assert.equal(await verifyMetaSignedRequest(post(signed()),config),true);
  assert.equal(await verifyMetaSignedRequest(post(signed(encode({...payload,app_id:"123"}))),config),true);
  await check(post(signed()),503);
});
test("G03.6 rejects missing, ambiguous or malformed signature data",async()=>{
  for (const input of [[], "", "invalid", "YQ.Yg", signed()+".extra", [signed(),signed()],
    signed().replace(".", "!."), signed("e2JhZA"), signed("%%%")]) {
    await check(post(input),401);
  }
  await check(post(signed(),url+"?signed_request=other"),401);
  await check(new Request(url,{method:"POST",body:"signed_request="+signed()}),401);
});
test("G03.6 rejects a different signing secret, changed user, algorithm or app",async()=>{
  await check(post(signed(encode(payload),"other-app-secret")),401);
  await check(post(signed().split(".")[0]+"."+encode({...payload,user_id:"7788992"})),401);
  await check(post(signed(encode({...payload,algorithm:"other"}))),401);
  await check(post(signed(encode({...payload,app_id:"456"}))),401);
});
test("G03.6 rejects oversized input and does not depend on Content-Length",async()=>{
  const request = post("a".repeat(65536));
  assert.equal(request.headers.has("content-length"),false);
  await check(request,401);
});
test("G03.6 does not accept GET, PUT or an unconfigured endpoint",async()=>{
  await check(new Request(url),405);
  await check(new Request(url,{method:"PUT"}),405);
  await check(post(signed()),503,{});
  assert.equal(await verifyMetaSignedRequest(post(signed()),{}),false);
});
