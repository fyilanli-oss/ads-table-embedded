import assert from "node:assert/strict";
import {all, install, test, finish} from "./common.mjs";
let passed=false;
try {
 await test("F02_11_reporting",async x=>{
   await install(x,all,true);
   const before=await x.view();
   assert.equal(before.google.view,"connected");
   const g=x.fx.G, count=g.http.length;
   g.settings.valid=false;
   await assert.rejects(g.ads(), {code:"GOOGLE_ADS_OAUTH_TOKEN_EXCHANGE_FAILED"});
   assert.deepEqual(g.http.slice(count).map(r=>r.error),["invalid_grant"]);
   const after=await x.run("after",x.view);
   console.log(after.google,after.text.slice(180,420));
   assert.equal(after.google.view,"reauthorization");
   assert.match(after.text,/Reconnect Google Ads/);
   assert.equal(after.meta.view,"connected");
   assert.equal(after.klaviyo.view,"connected");
   passed=true;
 });
 assert(passed);
} finally {await finish()}
