import assert from "node:assert/strict";
import test from "node:test";
import {metaRawDatasetsFixture} from "./fixtures/meta-raw-datasets-fixture.js";
import {createMetaRawCaptureExecution} from "../app/lib/refresh/meta-raw-server.server.js";

for (const mode of ["paused","throttled","state_changed","claim_not_current","account_held","lost","snapshot","missing","uncertain"]) {
 test("Meta refresh stop receipt: "+mode,async()=>{
  const x=metaRawDatasetsFixture();
  let requests=0,stops=0;
  const status=mode==="throttled"?429:mode==="uncertain"?500:403;
  const reason=status===429?"provider_throttled":status===403?"provider_permission_denied":"request_outcome_unknown";
  let sent;
  x.hooks.fetch=u=>{
   if(!u.pathname.endsWith("/insights"))return;
   requests++;
   return Response.json({error:{message:"PRIVATE_RESPONSE"}},{status});
  };
  x.hooks.coordinator=(sql,args)=>{
   if(mode==="snapshot"&&sql.includes("read_refresh_admission_snapshot"))throw Error("PRIVATE_SNAPSHOT");
   if(!sql.includes("record_refresh_work_stop"))return;
   stops++;
   sent=args[6];
   if(mode==="lost")throw Error("PRIVATE_REPLY");
   const result=mode==="missing"?null:mode==="uncertain"?{recorded:true,state:"uncertain",version:2}:
    ["paused","throttled"].includes(mode)?{recorded:true,state:"paused",version:2}:{recorded:false,reason:mode};
   return {rows:[{result}]};
  };
  const r=await createMetaRawCaptureExecution(x.options).run();
  assert.equal(requests,1);
  assert.equal(stops,mode==="snapshot"?0:1);
  if(stops)assert.equal(sent,reason);
  const paused=["paused","throttled"].includes(mode);
  assert.equal(r.status,paused?"stopped":"unconfirmed");
  if(mode!=="uncertain")assert.equal(r.reason,paused?reason:"closure_unconfirmed");
  assert.equal(r.reservationMayExist,!paused);
  assert.equal(r.DatasetWritePerformed,false);
  assert.equal(x.writes.length,0);
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE_/);
 });
}
