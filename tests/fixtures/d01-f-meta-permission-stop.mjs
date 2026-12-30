// Copy beside common.mjs and the SQL migration in the isolated D01-F-V1 harness.
import assert from "node:assert/strict";
import fs from "node:fs";
import {all, install, test, finish, change} from "./common.mjs";

const migration=fs.readFileSync(new URL("./20261227133000_d01_meta_permission_stop.sql",import.meta.url),"utf8");
let passed=false;
try {
 await test("F02_MetaStop",async x=>{
  await install(x,all,true);
  await x.h.read(migration);
  const c=await x.h.client();
  try {
   const query=async(sql,args)=>(await c.query(sql,args)).rows;
   const owner=[x.base.workspace,x.base.generation,x.h.shop().shop,x.h.shop().domain];
   const identity=async()=>{
    const [a]=await query("select * from integrations.load_provider_identity_authority($1,$2,'meta',$3,$4)",owner);
    return [...owner,a.connection_id,a.connection_version,a.reporting_account_id,a.reporting_selection_epoch];
   };
   const keys=await identity();
   const check=async(expected,args=keys)=>{
    await query("set role adstable_runtime");
    try {
     const [r]=await query("select integrations.has_meta_permission_stop($1,$2,$3,$4,$5,$6,$7,$8) as held",args);
     assert.deepEqual(r,{held:expected});
    } finally {await query("reset role");}
   };
   await check(false);
   const id=[...owner.slice(0,2),keys[6]];
   await query(`insert into operations.refresh_runs(workspace_id,install_generation,provider,account_id,job_id,fence,cost,status)
     values ($1,$2,'meta',$3,'stop-test',1,'{}','running')`,id);
   await query(`insert into operations.refresh_work_bindings(workspace_id,install_generation,provider,account_id,job_id,fence,source,from_date,to_date,partition_id)
     values ($1,$2,'meta',$3,'stop-test',1,operations.refresh_preflight_source($1,$2,'meta',$3),'2026-12-26','2026-12-26','stop-test')`,id);
   const stop=async reason=>{
    const [r]=await query(`select operations.record_refresh_work_stop($1,$2,'meta',$3,'stop-test',1,$4,
      (select revision from operations.refresh_control where singleton)) as receipt`,[...id,reason]);
    assert.equal(r.receipt.recorded,true);
   };
   await query("begin");
   await stop("provider_throttled");
   await check(false);
   await query("rollback");
   await stop("provider_permission_denied");
   await check(true);
   for(const [index,value] of [[0,"00000000-0000-0000-0000-000000000001"],[1,Number(keys[1])+1],[2,"other"],[3,"other.myshopify.com"],[4,"00000000-0000-0000-0000-000000000002"],[5,Number(keys[5])+1],[6,"other"],[7,"other"]]){
    await check(false,keys.with(index,value));
   }
   for(const sql of [
    "update operations.refresh_work_stops set state='resolved',resolved_at=now()",
    "update operations.refresh_work_bindings set fence=2",
    "update integrations.provider_connections set connection_version=connection_version+1 where provider='meta'"
   ]){
    await query("begin");
    await query(sql);
    await check(false,await identity());
    await query("rollback");
   }
   await check(true);
   const roles=await query(`select rolname from pg_roles where rolname in ('anon','authenticated','service_role','adstable_refresh_coordinator','adstable_runtime')
     and has_function_privilege(rolname,'integrations.has_meta_permission_stop(uuid,bigint,text,text,uuid,bigint,text,text)','execute')`);
   assert.deepEqual(roles,[{rolname:"adstable_runtime"}]);
   await change(x,"M");
   const next=await identity();
   assert.notEqual(next[6],keys[6]);
   await check(false,next);
   await check(false);
   await x.act("M","change_reporting",{...await x.owner("M"),reportingAccountId:keys[6]});
   const back=await identity();
   assert.equal(back[6],keys[6]);
   assert.notEqual(back[7],keys[7]);
   await check(false,back);
   await check(false);
   passed=true;
  } catch(e){console.error(e.code,e.message);throw e;}
  finally {await c.query("rollback");c.release();}
 });
 assert(passed);
 console.log("Meta permission stop PostgreSQL checks passed");
} finally {await finish();}
