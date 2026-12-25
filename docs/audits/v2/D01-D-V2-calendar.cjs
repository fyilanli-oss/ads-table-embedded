const assert = require("node:assert/strict");
const keys = new Set(["5.4","5.5","7.1","7.4"]);
function shift(day, delta) {
  const d = new Date(day + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0,10);
}
function plan(key,today) {
  if (!keys.has(key)) return null;
  const january = shift(today,-1).slice(0,4)+"-01-01";
  const update = key === "7.1";
  const first = update ? shift(today,-10) : shift(january,-31);
  const target = update ? shift(today,-1) : key === "5.4" ? shift(january,-1) : january;
  assert.ok(first <= target && target < today);
  return {today,first,target,eligible:shift(first,-1)};
}
async function localDay(db,zone) {
  assert.equal(zone,"UTC");
  return (await db.read("select (clock_timestamp() at time zone 'UTC')::date::text as today"))[0].today;
}
function verify(r,check) {
  const {key,calendar:cal,days,calc,final,inputs}=r;
  const p=final.periods;
  check(cal && cal.today === cal.finished && days.length===1 && days[0]===cal.target,"Report / processing day");
  check(p[0].day===cal.first && p[0].amount===90 && p[0].revision===1,"Initial 90 USD period");
  if(key==="7.1"){
    check(p.length===2 && p[1].amount===120 && p[1].day===cal.today &&
      p[1].created_at.slice(0,10)===cal.today && shift(days[0],1)===cal.today,"Actual update today, processing yesterday");
  } else {
    check(p.length===1 && p[0].day.endsWith("-12-01"),"December estimate unchanged");
    check(key==="5.4" ? shift(p[0].day,30)===days[0] : shift(p[0].day,31)===days[0] &&
      days[0].endsWith("-01-01") && days[0].slice(0,4)===shift(cal.today,-1).slice(0,4),"Day 31 or latest completed January 1");
  }
  check(inputs.length===1 && inputs[0].date===days[0] && inputs[0].receipt.consumerReceipt===true,"Dataset day and receipt");
  const email=calc.data.filter(x=>x.klaviyo_monthly_estimate!=null);
  check(["pd_facts","klaviyo_link_clicks"].every(t=>email.some(x=>x.table_name===t)) &&
    email.every(x=>x.business_date===days[0] && x.spend_period_id===p[0].id &&
    String(x.correction_version)==="1" && x.spend_effective_from===p[0].day && Number(x.klaviyo_monthly_estimate)===90),"Read back period, version and amount");
  for(const level of ["product","channel"]) {
    const rows=calc.report[level];
    check(rows.length===2 && ["campaign","flow"].every(type=>rows.some(row=>row.campaignType===type &&
      row.businessDate===days[0] && Number(row.spend)===1.5 && Number(row.click)===10)),level+" Campaign + Flow shares");
  }
}
module.exports={plan,verify,localDay,keys};

 // Prepare a fresh copy of the external D01-D-2821363c-retest harness only.
if (require.main === module) {
  const path = require('node:path');
  const io = require('node:fs');
  for(const name of ['runs','calendar.cjs','../freeze.json','../D01-D-V2.md']) {
    assert.ok(!io.existsSync(name),'Use a clean B3 copy: '+name);
  }
  const fs=require('fs');
  function patch(f,fn){let s=fs.readFileSync(f,'utf8');function sub(a,b){if(!s.includes(a))throw Error(a);s=s.replace(a,b)}fn(sub);fs.writeFileSync(f,s)}
  patch('run.mjs',sub=>{
   sub("D01-D-V1.md","D01-D-V2.md")
   sub("async function scenario(r){","import calendar from './calendar.cjs'\nasync function scenario(r){")
   sub('k.settings.zone=zone',`k.settings.zone=zone
if(calendar.keys.has(key))r.calendar=calendar.plan(key,await calendar.localDay(k.h,zone))`)
   sub('s=await seed(dates.slice(0,1))','s=await seed(r.calendar?[r.calendar.first]:dates.slice(0,1))')
   sub('s=await update(120);s=await seed(dates.slice(0,2))','s=await update(120);if(!r.calendar)s=await seed(dates.slice(0,2))')
   sub("r.unchanged=eq(others,await k.others());assert(r.unchanged)}","r.unchanged=eq(others,await k.others());assert(r.unchanged)}\nif(r.calendar)r.calendar.finished=await calendar.localDay(k.h,zone)")
  })
  patch('reports.mjs',sub=>{
   sub("const options={owner,jobId,", "const options={owner,jobId,eligibleDay:r.calendar?.eligible,")
   sub("const days=({'5.2':[pre],'5.4':[day(31)],'5.5':['2027-01-01'],'6.5':range(25),'7.1':[day(10)],'7.2':[day(10),day(11),day(21)],'7.4':['2027-01-01'],", "const days=r.calendar?[r.calendar.target]:({'5.2':[pre],'6.5':range(25),'7.2':[day(10),day(11),day(21)],")
  })
  patch('native.mjs',sub=>sub('eligibleFromMs: Date.parse("2026-10-31T00:00:00Z")','eligibleFromMs: Date.parse((arguments[1].eligibleDay ?? "2026-10-31")+"T00:00:00Z")'))
  patch('judge.cjs',sub=>{
   sub("D01-D-V1.md","D01-D-V2.md")
   sub("if(k==='7.1'){monthly([90]);expectDaily([3]);if(last.created_at.slice(0,10)!=='2026-12-11')stop('10 Aralık verisi 25 Aralık’ta işlendi. İşin kendisi 11 Aralık’ta çalışmadı.')}","if(require('./calendar.cjs').keys.has(k)){monthly([90]);expectDaily([3]);require('./calendar.cjs').verify(r,check)}")
   sub("const rows=[],missing=[]","if (require.main !== module) { module.exports=judge; return }\nconst rows=[],missing=[]")
  })

  fs.copyFileSync(__filename,'calendar.cjs',fs.constants.COPYFILE_EXCL);
  fs.copyFileSync(path.join(__dirname,'D01-D-V2.md'),'../D01-D-V2.md',fs.constants.COPYFILE_EXCL);
}
