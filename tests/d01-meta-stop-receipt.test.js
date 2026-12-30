import assert from "node:assert/strict";
import test from "node:test";
import {metaRawDatasetsFixture} from "./fixtures/meta-raw-datasets-fixture.js";
import {createMetaRawCaptureExecution} from "../app/lib/refresh/meta-raw-server.server.js";

for (const mode of ["paused","throttled","state_changed","claim_not_current","account_held","lost","snapshot","missing","uncertain"]) {
 test("Meta refresh stop receipt: "+mode,async()=>{
  const x=metaRawDatasetsFixture();
  let requests=0,insightsAttempt;
  const stops=[];
  const status=mode==="throttled"?429:mode==="uncertain"?500:403;
  const reason=status===429?"provider_throttled":status===403?"provider_permission_denied":"request_outcome_unknown";
  x.hooks.fetch=u=>{
   if(!u.pathname.endsWith("/insights"))return;
   requests++;
   insightsAttempt=x.calls.findLast(call=>call.sql.includes("reserve_shared_api_quota"))?.args[1];
   return Response.json({error:{message:"PRIVATE_RESPONSE"}},{status});
  };
  x.hooks.coordinator=(sql,args)=>{
   if(mode==="snapshot"&&sql.includes("read_refresh_admission_snapshot"))throw Error("PRIVATE_SNAPSHOT");
   const operation=sql.match(/operations\.(record_reporting_access_stop|record_refresh_work_stop)\(/)?.[1];
   if(!operation)return;
   stops.push({operation,args});
   if(mode==="lost")throw Error("PRIVATE_REPLY");
   const result=mode==="missing"?null:mode==="uncertain"?{recorded:true,state:"uncertain",version:2}:
    ["paused","throttled"].includes(mode)?{recorded:true,state:"paused",version:2}:{recorded:false,reason:mode};
   return {rows:[{result}]};
  };
  const r=await createMetaRawCaptureExecution(x.options).run();
  assert.equal(requests,1);
  assert.equal(stops.length,mode==="snapshot"?0:1);
  if(stops.length){
   const {operation,args}=stops[0];
   assert.equal(operation,status===403?"record_reporting_access_stop":"record_refresh_work_stop");
   assert.equal(args.length,status===403?9:8);
   assert.equal(args[2],"meta");
   assert.equal(args[6],reason);
   if(status===403){
    assert.ok(insightsAttempt);
    assert.equal(args[8],insightsAttempt);
   }
  }
  const paused=["paused","throttled"].includes(mode);
  assert.equal(r.status,paused?"stopped":"unconfirmed");
  if(mode!=="uncertain")assert.equal(r.reason,paused?reason:"closure_unconfirmed");
  assert.equal(r.reservationMayExist,!paused);
  assert.equal(r.DatasetWritePerformed,false);
  assert.equal(x.writes.length,0);
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE_/);
 });
}

const scopes=["ads_read","business_management","catalog_management"];
for(const missing of scopes){
 test("Meta daily permission stop before Insights: "+missing,async()=>{
  const x=metaRawDatasetsFixture();
  let inspections=0,insights=0;
  const reasons=[];
  x.hooks.fetch=u=>{
   if(u.pathname.endsWith("/insights"))insights++;
   if(!u.pathname.endsWith("/debug_token"))return;
   inspections++;
   return Response.json({data:{is_valid:true,app_id:x.environment.META_APP_ID,
    scopes:scopes.filter(s=>s!==missing),expires_at:Math.floor(x.options.now()/1000)+3600}});
  };
  x.hooks.coordinator=(sql,args)=>{
   if(!sql.includes("record_refresh_work_stop"))return;
   reasons.push(args[6]);
   return {rows:[{result:{recorded:true,state:args[6]==="provider_permission_denied"?"paused":"uncertain",version:2}}]};
  };
  const result=await createMetaRawCaptureExecution(x.options).run();
  assert.equal(inspections,1);
  assert.equal(insights,0);
  assert.deepEqual(reasons,["provider_permission_denied"]);
  assert.equal(result.status,"stopped");
  assert.equal(result.reason,"provider_permission_denied");
  assert.equal(result.reservationMayExist,false);
  assert.equal(result.DatasetWritePerformed,false);
  assert.equal(x.writes.length,0);
 });
}
