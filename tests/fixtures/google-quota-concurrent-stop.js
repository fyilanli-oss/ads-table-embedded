import {randomBytes,randomUUID} from "node:crypto";
import {readFileSync} from "node:fs";
import {ownerFixture,prepareConversionRoles} from "../../tools/eo05b-dataset-storage-probe.mjs";
import {googleDailyTimingProbe,prepareGoogleTimingLocalRoles} from "../../tools/eo05-google-daily-timing-probe.mjs";
import assert from "node:assert/strict";
import {setTimeout as delay} from "node:timers/promises";

// Opt-in local rehearsal. Only the journal, workspace and pause cross transactions.
// No production function, claim, deadline or provider result is replaced.
async function prepareGoogleQuotaStop(reader, writer) {
 for(const db of [reader,writer]){
  assert.equal(db.connectionParameters.host,"127.0.0.1");
  assert.equal(Number(db.connectionParameters.port),54322);
  const dir=(await db.query("show data_directory")).rows[0].data_directory.replaceAll("\\","/");
  assert.match(dir,/\/adstable-526-local-multipart-[a-z0-9]+\/data$/);
  assert.equal(db.connectionParameters.database,"postgres");
 }
 assert.notEqual(reader.processID,writer.processID);
 return async function verifyGoogleQuotaStop(workspaceId,args){
  assert.equal(args[0],workspaceId);
  assert.equal(args[2],"google_ads");
  assert.equal(args[8],"google_ads");
  const rpc="operations.load_refresh_quota_context($1::uuid,$2::bigint,$3::text,$4::text,$5::text,$6::bigint,$7::date,$8::date,$9::text,$10::timestamptz)";
  const inner=rpc.replace("operations.load_refresh_quota_context","operations.google_bound_quota_context");
  const before=(await reader.query("select "+rpc+" as value",args)).rows[0].value;
  assert.equal(before?.merchant?.targetAccountId,"99");
  assert.equal((await reader.query("select "+inner+" as value",args)).rows[0].value?.accountId,args[3]);
  // Keep the original statement-snapshot check as a separate assertion.
  await pauseWhile(null);
  // A restrictive, SELECT-only policy cannot grant access. It waits on a
  // separate key only when PostgreSQL actually reads the quota row. Roll
  // back the policy, its cached plan and its locks before normal collection.
  await reader.query("savepoint quota_read_probe");
  try{
   await reader.query(`create policy local_526_quota_read on operations.refresh_quota_contexts
    as restrictive for select to adstable_owner using (
     case when provider='google_ads' then
      pg_catalog.pg_advisory_xact_lock(526,pg_catalog.pg_backend_pid()) is not null
     else true end)`);
   for(const fn of [inner,rpc]){
    // The identical instrumented call must succeed without a stop. Release
    // the reader's transaction lock before the writer starts the barrier.
    await reader.query("savepoint quota_control");
    const control=(await reader.query("select "+fn+" as value",args)).rows[0].value;
    assert.equal(control?.accountId,args[3]);
    await reader.query("rollback to savepoint quota_control");
    await reader.query("release savepoint quota_control");
    await reader.query("savepoint quota_during");
    await pauseWhile(fn);
    await reader.query("rollback to savepoint quota_during");
    await reader.query("release savepoint quota_during");
   }
  }finally{
   await reader.query("rollback to savepoint quota_read_probe");
   await reader.query("release savepoint quota_read_probe");
  }
  assert.equal((await reader.query("select "+rpc+" as value",args)).rows[0].value?.accountId,args[3]);
  return {allowedBefore:true,blockedDuring:true,blockedAfter:true,blockedInsidePrivate:true,blockedInsideRpc:true};

  async function pauseWhile(fn){
   let paused=false;
   try{
    await writer.query("begin");
    let pending;
    try{
     await writer.query("set local lock_timeout='3s'");
     await writer.query(fn?"select pg_advisory_xact_lock(526,$1)":"select pg_advisory_xact_lock($1)",[reader.processID]);
     pending=reader.query(fn?"select "+fn+" as value":`with gate as materialized (select pg_advisory_xact_lock(pg_backend_pid()::bigint))
      select operations.refresh_account_is_held($1,$2,$3,$4) as held_at_start, ${inner} as inner_value, ${rpc} as value from gate`,args);
     pending.catch(()=>{});
     const end=Date.now()+5000;
     while(!(await writer.query("select pg_backend_pid()=any(pg_blocking_pids($1)) blocked",[reader.processID])).rows[0].blocked){
      assert.ok(Date.now()<end,"quota statement did not reach the barrier");
      await delay(10);
     }
     if(fn){
      const wait=await writer.query(`select 1 from pg_locks where pid=$1 and locktype='advisory'
        and classid=526 and objid=$1::integer::oid and objsubid=2 and not granted`,[reader.processID]);
      assert.equal(wait.rowCount,1,"reader did not reach the in-function quota lookup");
     }
     // Seed the actual pause row, not a mock of the function that reads it.
     await writer.query(`insert into operations.refresh_work_stops
      (workspace_id,install_generation,provider,account_id,job_id,fence,version,state,reason,call_state,source,action)
      values ($1,$2,$3,$4,$5,$6,1,'paused','stopped_before_call','not_sent','system','investigate')`,args.slice(0,6));
     await writer.query("commit");
     paused=true;
    }catch(error){
     await writer.query("rollback");
     await pending?.catch(()=>{});
     throw error;
    }
    const result=(await pending).rows[0];
    if(!fn){
     assert.equal(result.held_at_start,false);
     assert.equal(result.inner_value,null,"private check ignored pause after snapshot");
    }
    assert.equal(result.value,null,"quota context returned after concurrent pause");
    const after=(await reader.query("select operations.refresh_account_is_held($1,$2,$3,$4) as held, "+rpc+" as value",args)).rows[0];
    assert.deepEqual(after,{held:true,value:null});
   }finally{
    if(paused){
     const cleanup=await writer.query(`delete from operations.refresh_work_stops where workspace_id=$1 and install_generation=$2
       and provider=$3 and account_id=$4 and job_id=$5 and fence=$6 and version=1 and reason='stopped_before_call'
       and state='paused' and source='system'`,args.slice(0,6));
     assert.equal(cleanup.rowCount,1);
    }
   }
  }
 };
}

// The workspace must be committed so the second session can reference it.
// Journal its identity in the very same transaction. The session lock keeps
// another local run from reclaiming a workspace that is still in use.
const lockKey = [526, 20261220];
async function lockProbe(db) {
 const result=await db.query("select pg_try_advisory_lock($1,$2) as locked",lockKey);
 assert.equal(result.rows[0].locked,true,"another local quota rehearsal is running");
}
async function unlockProbe(db) {
 const result=await db.query("select pg_advisory_unlock($1,$2) as released",lockKey);
 assert.equal(result.rows[0].released,true);
}

async function workspaceTransaction(db,create,expectedId) {
 await db.query("begin");
 try{
  await db.query("set local role adstable_owner");
  await db.query("set local lock_timeout='3s'");
  const exists=(await db.query("select to_regclass('app.google_quota_probe_526') is not null as present")).rows[0].present;
  if(exists){
   const marker=await db.query("select workspace_id from app.google_quota_probe_526 where tag='quota-stop-526' for update");
   assert.equal(marker.rowCount,1);
   const id=marker.rows[0].workspace_id;
   if(!create && id!==expectedId){
    await db.query("rollback");
    return;
   }
   // A disconnected writer can leave a committed pause behind. Its FK
   // cascades only for this exact disposable workspace after reader rollback.
   const removed=await db.query(`delete from app.workspaces w using app.google_quota_probe_526 m
    where w.id=$1 and m.workspace_id=w.id and m.created_at=w.created_at
      and not exists(select 1 from shopify.installations i where i.workspace_id=w.id)`,[id]);
   assert.equal(removed.rowCount,1);
   assert.equal((await db.query("select 1 from operations.refresh_work_stops where workspace_id=$1",[id])).rowCount,0);
   await db.query("drop table app.google_quota_probe_526");
  }
  let id;
  if(create){
   await db.query("create table app.google_quota_probe_526(tag text primary key,workspace_id uuid not null,created_at timestamptz not null)");
   await db.query("alter table app.google_quota_probe_526 enable row level security");
   await db.query("alter table app.google_quota_probe_526 force row level security");
   await db.query("create policy probe_owner on app.google_quota_probe_526 to adstable_owner using (true) with check (true)");
   const created=await db.query(`with w as (insert into app.workspaces(id) values($1) returning id,created_at)
    insert into app.google_quota_probe_526 select 'quota-stop-526',id,created_at from w returning workspace_id`,[expectedId]);
   id=created.rows[0].workspace_id;
  }
  await db.query("commit");
  return id;
 }catch(error){
  await db.query("rollback");
  throw error;
 }
}

// Explicit local call only. Supply two dedicated, idle connections to the
// disposable rehearsal cluster. Never invoked by the normal F01 matrix.
export async function rehearseGoogleQuotaStop(reader,writer){
 const verify=await prepareGoogleQuotaStop(reader,writer);
 const lineage=JSON.parse(readFileSync(new URL("../../contracts/a6-tech-01-f01-migration-lineage-v1.json",import.meta.url),"utf8"));
 const workspaceId=randomUUID();
 let proof;
 await lockProbe(writer);
 try{
  await writer.query("set role adstable_owner");
  await workspaceTransaction(writer,true,workspaceId);
  await reader.query("begin");
  try{
   await reader.query("set local role adstable_owner");
   for(const entry of lineage.prepared_migrations){
    assert.equal(entry.replay_scope,"isolated_rollback_only");
    const sql=readFileSync(new URL("../../"+entry.file,import.meta.url),"utf8").trim();
    await reader.query(sql.replace(/^begin;/," ").replace(/commit;$/," "));
   }
   await reader.query("set local role adstable_owner");
   await prepareConversionRoles(reader,{googleProductLinks:true});
   await prepareGoogleTimingLocalRoles(reader);
   const shopId="gid://shopify/Shop/"+BigInt("0x"+randomBytes(6).toString("hex"));
   const shopDomain="dataset-"+randomBytes(6).toString("hex")+".myshopify.com";
   const installationId=(await reader.query("insert into shopify.installations(workspace_id,shop_id,shop_domain) values($1,$2,$3) returning id",[workspaceId,shopId,shopDomain])).rows[0].id;
   const owner=await ownerFixture(reader,"google_ads",{workspaceId,generation:1,shopId,shopDomain,installationId});
   const conversions={date:"2026-12-12",series:{},async verifyConcurrentStop(args){
    assert.equal(proof,undefined);
    proof=await verify(workspaceId,args);
   }};
   // The separate stop is removed before the normal reader starts.
   // The complete daily capture and delivery checks must still pass.
   await googleDailyTimingProbe(reader,{ownerFixture:async()=>owner,conversions});
   assert.ok(proof?.blockedDuring);
  }finally{await reader.query("rollback");}
 }finally{
  try{
   try{
    await workspaceTransaction(writer,false,workspaceId);
   }finally{
    try{await writer.query("reset role");}finally{await unlockProbe(writer);}
   }
  }catch(error){
   // A lost writer releases its session lock. Reacquire before recovery;
   // never remove the next run's workspace or suppress the original error.
   await lockProbe(reader);
   try{await workspaceTransaction(reader,false,workspaceId);}
   finally{await unlockProbe(reader);}
   throw error;
  }
 }
 return proof;
}
