import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import test from "node:test";
import {handleMetaDeauthorize, resolveMetaDeauthorization, verifyMetaSignedRequest} from "../app/lib/oauth/meta-deauthorize.server.js";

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

test("G03.7 only a signed Meta user ID can trigger a lookup", async () => {
  let queries = 0;
  const db = {query:async()=>{queries++;return {rows:[]};}};
  for (const user_id of [undefined, null, "", "0", " 123", 123]) {
    const value = signed(encode({...payload,user_id,account_id:"7788991"}));
    assert.deepEqual(await resolveMetaDeauthorization(post(value),config,db),{status:"unresolved"});
  }
  assert.equal((await handleMetaDeauthorize(post("bad"),config,db)).status,401);
  assert.equal(queries,0);
});

test("G03.7 only one current connection is eligible, never the first of several", async () => {
  const digest = createHmac("sha256",config.META_APP_SECRET)
    .update(JSON.stringify(["adstable/meta/oauth-subject/v1",config.META_APP_ID,payload.user_id])).digest();
  for (const rows of [[],[{connection_id:"first"}],[{connection_id:"first"},{connection_id:"other"}]]) {
    const db = {query:async(sql,params)=>{
      assert.match(sql,/integrations\.resolve_meta_deauthorization/);
      assert.deepEqual(params,[digest]);
      return {rows};
    }};
    const result = await resolveMetaDeauthorization(post(signed()),config,db);
    assert.deepEqual(result,rows.length===1 ? {status:"matched",connection:rows[0]} : {status:"unresolved"});
    await checkResponse(db);
  }
  await checkResponse({query:async()=>{throw Error("unavailable");}});
  async function checkResponse(db) {
    const res = await handleMetaDeauthorize(post(signed()),config,db);
    assert.equal(res.status,503);
    assert.equal(await res.text(),"");
  }
});

test("G03.8 rechecks the signed subject under the refresh guard before local erasure", async () => {
  const target = {
    workspace_id:"bdb273f1-8c26-42ed-8a15-89d65f789423", installation_id:"2", install_generation:"1",
    connection_id:"46a91a1e-1031-4f4b-8b12-e70b9214ea04", connection_version:"3",
    credential_id:"7623dece-215b-45d2-8d81-fa24a5b078ae",
  };
  const ops = [];
  let receipt = null, locked = false, transactions = 0, receiptTransaction;
  const database = {
    async withTransaction(work) {
      transactions++;
      try { return await work(); } finally { locked = false; }
    },
    async query(sql,args) {
      const op = sql.match(/integrations\.(\w+)/)[1];
      ops.push(op);
      const one = row => ({rows:[row]});
      switch (op) {
        case "resolve_meta_deauthorization":
          assert.equal(locked,ops.length > 1);
          return one(target);
        case "try_provider_change":
          locked = true;
          return one({allowed:true});
        case "load_provider_connection_lifecycle_by_owner":
          return one({...target,lifecycle_status:"connected",lifecycle_changed_at:"2026-01-01T00:00:00Z"});
        case "transition_provider_connection_lifecycle":
          assert.equal(locked,true);
          assert.equal(args[6],"disconnect_requested");
          return one({...target,lifecycle_status:"disconnect_pending",connection_version:"4"});
        case "disconnect_attempt_state": return one({allowed:true});
        case "disconnect_receipt":
          if (args[5]) {
            assert.equal(args[4],4);
            receiptTransaction = transactions;
            receipt = args[5];
          }
          return one({outcome:receipt});
        case "finalize_provider_disconnect":
          assert.equal(locked,true);
          assert.equal(args[4],"meta");
          assert.equal(args[6],"already_invalid");
          assert.equal(args[7],"meta_deauthorize_callback");
          return one({...target,lifecycle_status:"disconnected",credential_id:null,connection_version:"5"});
        default: throw Error("Unexpected query");
      }
    },
  };
  const body = signed(encode({...payload,issued_at:Math.floor(Date.now()/1000)}));
  const result = await handleMetaDeauthorize(post(body),config,database);
  assert.equal(result.status,200);
  assert.equal(await result.text(),"");
  assert.equal(receipt,"already_invalid");
  assert.equal(receiptTransaction,1);
  assert.equal(ops.filter(op=>op==="resolve_meta_deauthorization").length,2);
  assert.equal(ops.at(-1),"finalize_provider_disconnect");
});

test("G03.9 a repeat without a current subject never starts another disconnect or acknowledges completion", async () => {
  const calls = [];
  const database = {
    async query(sql) {
      calls.push(sql);
      return {rows:[]};
    },
    async withTransaction() {
      calls.push("unexpected transaction");
      throw Error("No matching current connection");
    },
  };
  const body = signed(encode({...payload,issued_at:Math.floor(Date.now()/1000)}));
  const result = await handleMetaDeauthorize(post(body),config,database);
  assert.equal(result.status,503);
  assert.equal(await result.text(),"");
  assert.equal(calls.length,1);
  assert.match(calls[0],/integrations\.resolve_meta_deauthorization/);
});

test("G03.10 a matching user cannot authorize removal without a strictly later signed time", async () => {
  const target = {
    workspace_id:"bdb273f1-8c26-42ed-8a15-89d65f789423", install_generation:"1",
    connection_id:"46a91a1e-1031-4f4b-8b12-e70b9214ea04", connection_version:"7",
    credential_id:"7623dece-215b-45d2-8d81-fa24a5b078ae",
  };
  const changed = Math.floor(Date.now()/1000)-10;
  for (const issued_at of [changed-60,changed,undefined]) {
    const ops = [];
    const database = {
      withTransaction: work => work(),
      async query(sql) {
        const op = sql.match(/integrations\.(\w+)/)[1];
        ops.push(op);
        if (op==="resolve_meta_deauthorization") return {rows:[target]};
        if (op==="try_provider_change") return {rows:[{allowed:true}]};
        if (op==="load_provider_connection_lifecycle_by_owner") {
          return {rows:[{...target,lifecycle_status:"connected",lifecycle_changed_at:new Date(changed*1000)}]};
        }
        throw Error("Unexpected operation");
      },
    };
    const request = post(signed(encode({...payload,issued_at})));
    const result = await handleMetaDeauthorize(request,config,database);
    assert.equal(result.status,503);
    assert.deepEqual(ops,issued_at === undefined ? [] : [
      "resolve_meta_deauthorization","try_provider_change","load_provider_connection_lifecycle_by_owner",
    ]);
  }
});

test("G03.11 accepts an active refresh notice only after a durable, version-bound receipt", async () => {
  const target = {
    workspace_id:"bdb273f1-8c26-42ed-8a15-89d65f789423", install_generation:"1",
    connection_id:"46a91a1e-1031-4f4b-8b12-e70b9214ea04", connection_version:"7",
    credential_id:"7623dece-215b-45d2-8d81-fa24a5b078ae",
  };
  const issued_at = Math.floor(Date.now()/1000);
  const digest = createHmac("sha256",config.META_APP_SECRET)
    .update(JSON.stringify(["adstable/meta/oauth-subject/v1",config.META_APP_ID,payload.user_id])).digest();
  for (const [outcome,status,resumed] of [
    ["pending",202],["disconnected",200],["rejected",503],[null,503],
    ["contended",200,"disconnected"],["contended",202,"pending"],
    ["contended",503,"rejected"],["contended",503,null],
  ]) {
    const ops = [];
    let bound;
    const db = {
      withTransaction: work => work(),
      async query(sql,args) {
        const op = sql.match(/integrations\.(\w+)/)[1];
        ops.push(op);
        if (op==="resolve_meta_deauthorization") return {rows:[target]};
        if (op==="try_provider_change") return {rows:[{allowed:false}]};
        if (op==="defer_meta_removal") {
          bound=args;
          if (!outcome) throw Error("LOCAL_COMMIT_FAILED");
          return {rows:[{outcome}]};
        }
        if (op==="resume_meta_removal") {
          assert.deepEqual(args,bound);
          if (!resumed) throw Error("LOCAL_RESUME_FAILED");
          return {rows:[{outcome:resumed}]};
        }
        throw Error("Unexpected operation");
      },
    };
    const result = await handleMetaDeauthorize(post(signed(encode({...payload,issued_at}))),config,db);
    assert.deepEqual(ops,["resolve_meta_deauthorization","try_provider_change","defer_meta_removal",
      ...(outcome==="contended" ? ["resume_meta_removal"] : [])]);
    assert.deepEqual(bound,[digest,target.connection_id,target.connection_version,target.credential_id,issued_at]);
    assert.equal(result.status,status);
    assert.equal(await result.text(),"");
  }
});

test("G03.12 Settings retry only finalizes the pending Meta version with a saved receipt", async () => {
  const {createProviderConnectionLifecycle} = await import("../app/lib/oauth/provider-connection-lifecycle.server.js");
  const installationAuthority = {authority:"shopify_installation_verified",status:"active",
    workspaceId:"bdb273f1-8c26-42ed-8a15-89d65f789423",installGeneration:1};
  const retry = {connectionId:"46a91a1e-1031-4f4b-8b12-e70b9214ea04",version:8};
  const finalized = [];
  let revokes = 0;
  const lifecycle = createProviderConnectionLifecycle({
    database:{
      withTransaction: work => work(),
      async query(sql,args) {
        if (sql.includes("disconnect_receipt(")) {
          assert.deepEqual(args,[installationAuthority.workspaceId,1,"meta",retry.connectionId,8,null]);
          return {rows:[{outcome:"already_invalid"}]};
        }
        assert.match(sql,/try_provider_change|disconnect_attempt_state/);
        return {rows:[{allowed:true}]};
      },
    },
    repository:{
      loadCurrent:async()=>({...retry,status:"disconnect_pending"}),
      async finalizeDisconnect(value) {
        finalized.push(value);
        return {status:"disconnected"};
      },
    },
  });
  const input = {installationAuthority,provider:"meta",reason:"merchant_requested_meta_disconnect",
    revoke:async()=>{revokes++;throw Error("unexpected revocation");}};
  await assert.rejects(lifecycle.disconnectSafely({...input,retry:{...retry,version:7}}),/DISCONNECT_RETRY_STALE/);
  assert.equal(finalized.length,0);
  assert.equal((await lifecycle.disconnectSafely({...input,retry})).status,"disconnected");
  assert.equal(revokes,0);
  assert.equal(finalized.length,1);
  assert.equal(finalized[0].connectionId,retry.connectionId);
  assert.equal(finalized[0].expectedVersion,8);
  assert.equal(finalized[0].outcome,"already_invalid");
});
