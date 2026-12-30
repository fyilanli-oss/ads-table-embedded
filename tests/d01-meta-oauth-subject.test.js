import test from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {OAUTH_CALLBACK_URIS} from "../app/lib/oauth/oauth-transaction.server.js";
import {
  exchangeAndValidateMetaAuthorizationCode, inspectMetaAccessToken,
} from "../app/lib/providers/meta-graph.server.js";

const now = () => new Date("2026-12-29T12:00:00Z");
const scopes = ["ads_read", "catalog_management", "business_management"];
const user = "7788991234567890123";
const config = {appId:"123",appSecret:"synthetic",graphVersion:"v26.0",redirectUri:OAUTH_CALLBACK_URIS.meta};
const grant = {is_valid:true, app_id:config.appId, user_id:user, scopes, expires_at:1893456000};
const json = data => Response.json(data);
async function exchange(app, userId) {
  const calls = [];
  const result = await exchangeAndValidateMetaAuthorizationCode({
    config:app, authorizationCode:"code", permissionProfile:"identity_v1", now,
    fetchFn:async url => {
      calls.push(new URL(url).pathname);
      if (calls.length < 3) return json({access_token:"token"});
      return json({data:{...grant,app_id:app.appId,user_id:userId}});
    },
  });
  assert.equal(calls.length, 3);
  assert.equal(calls[2], "/v26.0/debug_token");
  return result;
}

test("G03.5 Meta OAuth binds the verified app and exact user without extra API calls",async()=>{
  const result = await exchange(config,user);
  const expected = createHmac("sha256",config.appSecret)
    .update(JSON.stringify(["adstable/meta/oauth-subject/v1",config.appId,user])).digest("hex");
  assert.equal(result.metaSubject,expected);
  assert(!JSON.stringify(result).includes(user));
  assert(!JSON.stringify(result.tokenSet).includes(expected));
  assert.notEqual((await exchange(config,"7788991234567890124")).metaSubject,expected);
  assert.notEqual((await exchange({...config,appId:"456"},user)).metaSubject,expected);
});

test("G03.5 routine inspection still returns only safe grant metadata", async()=>{
  const result=await inspectMetaAccessToken({config,accessToken:"token",now,
    permissionProfile:"identity_v1",fetchFn:async()=>json({data:grant})});
  assert.deepEqual(Object.keys(result).sort(),["expiresAt","scopes","verifiedAt"]);
});
