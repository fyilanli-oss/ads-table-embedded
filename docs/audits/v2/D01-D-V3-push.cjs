// Run from a fresh B3 copy after D01-D-V2-calendar.cjs.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
for (const name of ['runs','../freeze.json','../D01-D-V3.md']) assert(!fs.existsSync(name), 'Use a fresh B3 copy');
const read = f => fs.readFileSync(f,'utf8');
const replaceOnce = (s,a,b) => {
  assert.equal(s.split(a).length,2,a);
  return s.replace(a,b);
};
const reports = replaceOnce(read('reports.mjs'),"send_channel:'push'},statistics:{delivered:'50',clicks:'10',","send_channel:'push'},statistics:{delivered:'50',");
const upgrade = f => replaceOnce(read(f),'D01-D-V2.md','D01-D-V3.md');
const run = upgrade('run.mjs');
const judge = replaceOnce(upgrade('judge.cjs'),"if(k==='10.9'){",`if(k==='10.9'){
 testMobile(c,expected,[0,1,2,3,4,5])
 const facts=c.data.filter(x=>x.table_name==='pd_facts'&&x.channel_id==='campaign-push')
 check(facts.length===1 && facts[0].klaviyo_medium==='push' && facts[0].ad_click==null,'Unexpected Push click in Dataset')
 for(const level of ['product','channel']){
   const rows=c.report[level].filter(x=>x.channelId==='campaign-push')
   check(rows.length===1 && rows[0].click===null && rows[0].spend===null && !rows[0].spendBasis,level+' Push must not receive clicks or email spend')
 }`);
fs.copyFileSync(path.join(__dirname,'D01-D-V3.md'),'../D01-D-V3.md',fs.constants.COPYFILE_EXCL);
for(const [file,body] of Object.entries({'reports.mjs':reports,'run.mjs':run,'judge.cjs':judge})) fs.writeFileSync(file,body);
