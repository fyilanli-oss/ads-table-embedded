// Run beside common.mjs in the isolated D01-F-V1 harness after applying the stop reader.
import assert from "node:assert/strict";
import {all, install, test, finish, change} from "./common.mjs";

let passed=false;
try {
 await test("F02_MetaStopSettings",async x=>{
  await install(x,all,true);

  const c=await x.h.client();
  try {
   const query=async(sql,args)=>(await c.query(sql,args)).rows;
   const owner=[x.base.workspace,x.base.generation,x.h.shop().shop,x.h.shop().domain];
   const identity=async()=>{
    const [a]=await query("select * from integrations.load_provider_identity_authority($1,$2,'meta',$3,$4)",owner);
    return [...owner,a.connection_id,a.connection_version,a.reporting_account_id,a.reporting_selection_epoch];
   };
   const keys=await identity();
   const warning="Meta denied access during refresh.";
   const screen=async(label,held)=>{
    const view=await x.run(label,x.view);
    assert.equal(view.meta.view,"connected");
    assert.equal(view.text.includes(warning),held,label);
    assert(!view.text.includes("Refresh status unavailable"),label);
    return view;
   };
   await screen("before",false);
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
   await stop("provider_permission_denied");
   const denied=await screen("denied",true);
   assert(denied.text.includes("Reporting Account"));
   x.fx.M.settings.fault={status:403,body:{error:{type:"OAuthException",code:200,message:"access"}}};
   const failed=await x.run("deniedCheck",x.view);
   assert(failed.text.includes("Meta denied the access check."));
   assert(!failed.text.includes("Missing Meta permissions:"));
   x.fx.M.settings.fault=null;
   await change(x,"M");
   assert.notEqual((await identity())[6],keys[6]);
   await screen("other",false);
   await x.act("M","change_reporting",{...await x.owner("M"),reportingAccountId:keys[6]});
   const back=await identity();
   assert.equal(back[6],keys[6]);
   assert.notEqual(back[7],keys[7]);
   await screen("back",false);
   await query("revoke execute on function integrations.has_meta_permission_stop(uuid,bigint,text,text,uuid,bigint,text,text) from adstable_runtime");
   const unavailable=await x.run("readUnavailable",x.view);
   assert(unavailable.text.includes("Refresh status unavailable"));
   assert(!unavailable.text.includes(warning));
   passed=true;
  } catch(e){console.error(e.code,e.message);throw e;}
  finally {await c.query("rollback");c.release();}
 });
 assert(passed);
 console.log("Meta Settings checks passed");
} finally {await finish();}
