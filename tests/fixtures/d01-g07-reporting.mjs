import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";

// Check the isolated D01 audit records. UI feedback is tested separately by
// google-meta-settings-flow.test.js since reloading Settings clears the banner.
export function checkReportingChanges(directory, {klaviyoRunning=false}={}) {
  const busy = reply => reply?.reportingBusy === true || reply?.merchantError === "refresh_in_progress";
  for (const t of ["M","G","T"]) {
    const p=t==="M"?"M":"G";
    const selection = state => [state[p].signature, state[p].report, state.merchants];
    for (let n=2;n<=9;n++) {
      const id="G07."+n;
      const r=JSON.parse(readFileSync(join(directory,id+t+".json"),"utf8"));
      const label=id+t;
      assert.equal(r.id,id);
      assert.equal(r.t,t);
      assert.ok(!r.error && !r.step.err,label);
      assert.equal(r.fixture.length,1,label);
      const provider=n===9 ? (klaviyoRunning?"klaviyo":p==="M"?"google_ads":"meta") : p==="M"?"meta":"google_ads";
      assert.equal(r.fixture[0].provider,provider,label);
      assert.equal(r.fixture[0].status,"running",label);
      assert.equal(busy(r.transition),n!==9,label);
      if (n!==9) assert.deepEqual(selection(r.changed),selection(r.before),label);
      if (n===7) {
        assert.equal(r.fixture[0].aged,true,label);
        assert.equal(busy(r.again),true,label);
      }
      if (n===8) {
        assert.deepEqual(selection(r.completed),selection(r.before),label);
        assert.equal(r.retry.stage,"reporting_selected",label);
        assert.equal(busy(r.retry),false,label);
      }
      if(n<8) assert.deepEqual(selection(r.after),selection(r.before),label);
      else if(t==="T") {
        assert.deepEqual(r.after.G.report,r.before.G.report,label);
        assert.notDeepEqual(r.after.merchants.filter(m=>m[1]),r.before.merchants.filter(m=>m[1]),label);
      } else assert.deepEqual(r.after[p].report,["B"],label);
      for(const z of ["M","G","K"].filter(z=>z!==p)) assert.deepEqual(r.after[z],r.before[z],label);
      for(const key of ["raw","dataset","credentials"]) assert.equal(r.after[key],r.before[key],label);
      if (n===9) assert.deepEqual(r.step.running,[{provider,status:"running"}],label);
    }
  }
  return 24;
}
