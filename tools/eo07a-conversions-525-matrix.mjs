import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {projectGoogleConversionFacts} from "../app/lib/reporting/google-product-conversions.server.js";
import {projectOtherConversionFacts} from "../app/lib/reporting/meta-klaviyo-conversions.server.js";
import {summarizeConversions} from "../app/lib/reporting/conversion-metrics.server.js";
import {verifyItems} from "./eo07a-conversions-postgres-proof.mjs";
import {projectUsdSample} from "../tests/fixtures/conversions-usd-projection.js";

const bytes=readFileSync(new URL("../tests/fixtures/Conversions-525-USD-01.json",import.meta.url));
assert.equal(createHash("sha256").update(bytes).digest("hex"),"cb01899e02fd87094f18a12bb8f91fa5f403f0b27a08e2239fbea3c6896986ae");
const sample=JSON.parse(bytes);
const levels=["product","channel"];
const day=n=>"2026-12-"+n;
const dateRows=(rows,n)=>rows.filter(r=>r.businessDate===day(n));
const idOf=p=>p.productId?.split("/").at(-1)??null;
const fields=["click","spend","quantityOrdered","sales","salesAfterSpend"];
const attrs=["click_count","spend_amount","quantity_ordered_count","sales_amount","sales_after_spend_amount"];
const metrics=r=>fields.map(k=>r[k]??null);
const sumEvents=rows=>attrs.map(k=>rows.reduce((s,r)=>s+(r[k]??0),0));
function one(rows){
  assert.equal(rows.length,1,"expected one row for this identity");
  return rows[0];
}
function channel(view,n,id){
  return one(dateRows(view.summary.channel,n).filter(c=>c.channelId===id));
}
function child(c,id){
  return one(c.products.filter(p=>idOf(p)===id));
}
function check(row,...numbers){
  assert.deepEqual(metrics(row),numbers.map(x=>x===null?null:String(x)));
}
function canonical(rows){
  return rows.map(a=>Object.fromEntries(Object.keys(a).sort().map(k=>[k,a[k]])))
    .sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
}
// Source-derived USD expectations in cents. Match by day, IDs and level;
// no report projector or Shopify draft builder computes expected outcomes.
function expectedItems(provider,n,level){
  const google=provider==="google_ads", channel=level==="channel";
  const result=[];
  function row(id,ref,...numbers){
    const src=google?one(sample.googleChannels.filter(c=>c.date===day(n)&&c.channelId===id)):
      one(sample.messages.filter(m=>m.sendDate===day(n)&&m.messageId===id));
    const a={platform:google?"Google Ads":"Klaviyo",campaign:src.campaign,
      channel:id==="40"?(channel?"Asset Group belirsiz":"Unknown"):src.channel,
      product:ref==="extra"?"Channel only":ref==null?"Unknown":one(sample.products.filter(p=>p.ref===ref)).title};
    numbers.forEach((value,i)=>{if(value!=null)a[attrs[i]]=value;});
    result.push(a);
  }
  if(google){
    if(n===12){
      row("11","A",100,3000,4,16000,13000);row("11","B",80,2000,2,12000,10000);
      row("12","C",60,1500,3,15000,13500);row("12","D",40,1000,1,8000,7000);
      row("13","A",50,1500,2,8000,6500);row("13","B",30,1200,1,6000,4800);
      row("14","C",40,1000,2,10000,9000);row("14","D",20,800,1,8000,7200);
      row("15","A",null,null,2,8000);row("15","B",null,null,1,6000);
      row("16","C",null,null,2,10000);row("16","D",null,null,1,8000);
      if(channel){
        row("15","extra",70,2100,null,null,11900);
        row("16","extra",50,1500,null,null,16500);
      }
    }else if(n===13){
      row("11","A",50,1500,3,12000,10500);row("11","B",10,300);
      row("13","A",31,1100,4,16000,14900);row("13","E",10,4600,1,4500,-100);
      row("13","B",12,400);row("13","C",0,0);
      row("17","A",10,400,1,4000,3600);row("17","E",8,300,1,4500,4200);
      if(channel){
        row("11","extra",null,null,null,null,-300);row("13","extra",null,null,null,null,-400);
        row("15","B",12,600,1,6000,5400);row("16",null,10,1000,null,0,-1000);
        row("18",null,20,800,null,8000,7200);
      }else row("15","B",null,null,1,6000);
    }else{
      assert.equal(n,14);
      row("40","L",2,247,2,2000,1753);
      row("81","L",...(channel?[3,200,2,2000,1800]:[null,null,2,2000]));
      row("91","L",...(channel?[5,300,3,3000,2700]:[null,null,3,3000]));
    }
  }else if(n===13){
    row("mail13","A",12,360,3,12000,11640);row("mail13","B",4,120,1,6000,5880);
    row("mail13",null,4,120,null,0,-120);
    row("msg1","A",20,200,1,4000,3800);row("msg1","E",10,100,1,4500,4400);
    row("msg1","C",10,100,null,0,-100);
    for(const id of ["sms13","msg3"]){
      row(id,"A",10,400,1,4000,3600);row(id,"B",5,200,1,6000,5800);
    }
    row("mail13b","L",6,1200,1,1000,-200);row("msg7","C",6,400,1,5000,4600);
  }else if(n===14){
    row("msg1","A",10,667,1,4000,3333);row("msg1","B",5,333,null,0,-333);
  }else if(n===15){
    row("msg1","C",8,667,1,5000,4333);row("msg1","D",4,333,null,0,-333);
  }else if(n===16){
    row("mail16","A",10,334,0,0,-334);row("mail16","B",10,333,0,0,-333);row("mail16","C",10,333,0,0,-333);
    row("msg3","A",4,267,0,0,-267);row("msg3","C",2,133,0,0,-133);row("msg7","D",4,600,0,0,-600);
  }else assert.equal(n,17);
  return result;
}
function compareDelivery(provider,n,level,items){
  if(provider==="klaviyo"&&(n===12||n===18)){
    verifyItems([...items],level,provider,n===18?"pages":"routes");
  }else assert.deepEqual(canonical(items),canonical(expectedItems(provider,n,level)),provider+" "+n+" "+level);
}
function verifyDaily(dayRecord,reference) {
  const {provider,day:date,events,facts}=dayRecord;
  const {product,channel}=provider==="google_ads"?projectGoogleConversionFacts(facts):projectOtherConversionFacts("klaviyo",facts);
  const summary=summarizeConversions(product,channel);
  // Compare every delivered field to the pinned sample, then test totals
  // independently. Never feed projected fixture rows to the SQL sender.
  for(const level of levels){
    compareDelivery(provider,Number(date.slice(-2)),level,events[level]);
    const identities=rows=>rows.map(r=>[r.businessDate,r.campaignId,r.channelId,idOf(r),...metrics(r),r.cpc,r.roas])
      .sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
    assert.deepEqual(identities(summary[level]),identities(reference.summary[level].filter(r=>r.businessDate===date)));
  }
  assert.equal(dayRecord.received,events.product.length+events.channel.length);
  return {product,channel};
}

// Only the staged replay calls this function. One actual closed SQL read
// and its delivery ledger are required for every provider day.
export function verifyConversionMatrix(records,periods){
  assert.equal(records.length,10);
  assert.equal(new Set(records.map(r=>r.workspace)).size,1);
  assert.equal(new Set(records.map(r=>r.job)).size,10);
  const reference=projectUsdSample(sample);
  function period(provider,dates,expected){
    const daily=dates.map(n=>one(records.filter(r=>r.provider===provider&&r.day===day(n))));
    const reads=daily.map(r=>verifyDaily(r,expected));
    const joined=summarizeConversions(reads.flatMap(v=>v.product),reads.flatMap(v=>v.channel));
    const facts=periods[provider];
    assert.ok(Array.isArray(facts)&&facts.length>0);
    const full=provider==="google_ads"?projectGoogleConversionFacts(facts):projectOtherConversionFacts("klaviyo",facts);
    const summary=summarizeConversions(full.product,full.channel);
    for(const level of levels){
      const shape=rows=>rows.map(r=>[r.businessDate,r.campaignId,r.channelId,idOf(r),...metrics(r),r.cpc,r.roas])
        .sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
      assert.deepEqual(shape(summary[level]),shape(joined[level]),provider+" daily versus SQL period "+level);
      assert.deepEqual(metrics(one(summary.totals[level])),metrics(one(joined.totals[level])));
    }
    const events=Object.fromEntries(levels.map(level=>[level,daily.flatMap(r=>
      r.events[level].map(attributes=>({attributes,businessDate:r.day})))]));
    return {summary,events,days:Object.fromEntries(reads.map((r,i)=>[day(dates[i]),summarizeConversions(r.product,r.channel).totals]))};
  }
  const g=period("google_ads",[12,13,14],reference.google);
  const k=period("klaviyo",[12,13,14,15,16,17,18],reference.klaviyo);
  const record=n=>one(records.filter(r=>r.provider==="klaviyo"&&r.day===day(n)));
  const sales=n=>record(n).facts.filter(r=>r.table_name==="cpd_product_sales_facts");
  const extra={
    1(){assert.equal(sales(13).filter(r=>r.intent_counts?.open_sale).length,1);},
    2(){assert.deepEqual(record(13).organic,[80]);assert.equal(sales(13).length,11);},
    3(){assert.equal(one(sales(17)).intent_counts.send_date,day(14));
      assert.equal(one(sales(17)).intent_counts.conversion_in_range,false);
      assert.equal(one(sales(14)).business_date,day(17));},
    4(){assert.deepEqual(record(13).variants,["msg3a","msg3b","sms13a","sms13b","var1","var2","var3","var4"]);},
    5(){assert.deepEqual(record(18).pages,[30,21]);
      assert.deepEqual(record(18).facts.filter(r=>r.table_name==="klaviyo_link_clicks"&&r.rows?.length)
        .map(r=>r.rows.length).sort((a,b)=>b-a),[50,1]);},
    16(){assert.equal(one(sales(15)).intent_counts.send_date??one(sales(15)).business_date,day(15));}
  };
  const ids=checkScenarioResults(g,k,(id,check)=>{
    try { extra[id]?.(); check(); }
    catch(error){console.error("EO07A_525_FAILED",id);throw error;}
    console.log("EO07A_525_POSTGRES_PASS",String(id).padStart(2,"0"));
  });
  assert.equal(ids.length,32);
  console.log("EO07A_525_POSTGRES_COMPLETE",JSON.stringify({ids,days:records.length,http:"synthetic",rollbackOnly:true}));
}

// The same independent arithmetic is usable in local unit tests. Local
// callers do not have SQL evidence and cannot emit the staged PASS markers.
export function checkScenarioResults(g,k,run){
  const mail=()=>channel(k,13,"mail13"), flow=()=>channel(k,13,"msg1");
  const shopping=()=>channel(g,13,"13");
  const cases=[
    [1,()=>{check(mail(),20,6,4,180,174);check(child(mail(),"1001"),12,3.6,3,120,116.4);}],
    [2,()=>{
      const rows=dateRows(k.summary.channel,13);
      assert.equal(rows.reduce((a,r)=>a+Number(r.sales),0),525);
      assert.ok(!dateRows(k.summary.product,13).some(p=>idOf(p)==="1004"));
    }],
    [3,()=>{
      check(channel(k,14,"msg1"),15,10,1,40,30);
      for(const level of levels)assert.equal(dateRows(k.events[level],17).length,0);
    }],
    [4,()=>{
      check(mail(),20,6,4,180,174);check(flow(),40,4,2,85,81);
      for(const id of ["sms13","msg3"])check(channel(k,13,id),15,6,2,100,94);
    }],
    [5,()=>{
      const rows=dateRows(k.summary.product,18);
      assert.equal(rows.length,51);
      assert.equal(rows.reduce((n,r)=>n+Number(r.click),0),272);
      assert.equal(dateRows(k.summary.channel,18).length,17);
      for(const level of levels)assert.deepEqual(sumEvents(dateRows(k.events[level],18).map(e=>e.attributes)),[272,1000,2,9000,8000]);
    }],
    [6,()=>{check(child(mail(),"1002"),4,1.2,1,60,58.8);check(mail(),20,6,4,180,174);}],
    [7,()=>{
      check(child(mail(),"1001"),12,3.6,3,120,116.4);
      check(child(channel(g,13,"11"),"1001"),50,15,3,120,105);
    }],
    [8,()=>{
      for(const row of [shopping(),channel(g,13,"17"),flow()]){
        assert.equal(child(row,"1001").conversionProductName,"Silver Earring");
        assert.equal(child(row,"1005").conversionProductName,"Silver Earring");
      }
      const twin=channel(g,13,"17");
      assert.notEqual(twin.campaignId,shopping().campaignId);
      assert.equal(twin.campaign,shopping().campaign);
      assert.equal(twin.conversionChannelName,shopping().conversionChannelName);
      check(twin,18,7,2,85,78);
    }],
    [9,()=>{
      check(child(flow(),"1003"),10,1,null,0,-1);
      check(channel(g,13,"11"),60,18,3,120,102);
      check(shopping(),53,61,5,205,144);
      const extras=dateRows(g.events.channel,13).filter(e=>e.attributes.product==="Channel only");
      assert.deepEqual(extras.map(e=>e.attributes.sales_after_spend_amount).sort(),[-300,-400]);
      assert.ok(g.events.product.every(e=>e.attributes.product!=="Channel only"));
    }],
    [10,()=>{
      check(channel(g,12,"11"),180,50,6,280,230);check(channel(g,12,"12"),100,25,4,230,205);
      check(channel(g,13,"11"),60,18,3,120,102);
    }],
    [11,()=>{const r=channel(g,13,"16");check(r,10,10,null,0,-10);assert.equal(r.products.length,0);}],
    [12,()=>{
      check(channel(g,14,null),2,2.469134,2,20,17.530866);
      assert.deepEqual(sumEvents(dateRows(g.events.channel,14).map(e=>e.attributes)),[10,747,7,7000,6253]);
      const rows=channel(k,16,"mail16").products;
      assert.deepEqual(rows.map(p=>Math.round(Number(p.spend)*100)).sort(),[333,333,334]);
    }],
    [13,()=>{check(child(mail(),"1001"),12,3.6,3,120,116.4);check(child(flow(),"1001"),20,2,1,40,38);}],
    [14,()=>{
      const rows=dateRows(g.summary.product,14);
      assert.equal(rows.length,3);assert.ok(rows.every(p=>idOf(p)==="1006"));
      assert.deepEqual(dateRows(g.summary.channel,14).map(r=>[r.channelId,Number(r.quantityOrdered)]).sort(),
        [[null,2],["81",2],["91",3]].sort());
      assert.equal(rows.reduce((a,p)=>a+Number(p.sales),0),70);
    }],
    [15,()=>{assert.equal(mail().spend,"6");assert.equal(flow().spend,"4");assert.equal(child(mail(),"1001").spend,"3.6");}],
    [16,()=>{check(channel(k,14,"msg1"),15,10,1,40,30);check(channel(k,15,"msg1"),12,10,1,50,40);}],
    [17,()=>{check(child(mail(),"1001"),12,3.6,3,120,116.4);}],
    [18,()=>{check(child(mail(),null),4,1.2,null,0,-1.2);assert.equal(mail().products.length,3);}],
    [19,()=>{
      assert.deepEqual(Array.from({length:8},(_,i)=>Number(channel(k,12,"msg"+i).spend)),[6,4,5,3,4,6,8,4]);
      assert.deepEqual(["mail13","msg1","sms13","msg3","mail13b","msg7"].map(id=>Number(channel(k,13,id).spend)),[6,4,6,6,12,4]);
    }],
    [20,()=>{assert.equal(child(mail(),"1001").quantityOrdered,"3");assert.equal(mail().quantityOrdered,"4");}],
    [21,()=>{for(const level of levels)check(k.days[day(16)][level][0],40,20,0,0,-20);}],
    [22,()=>{const r=channel(g,13,"18");check(r,20,8,null,80,72);assert.equal(r.products.length,0);}],
    [23,()=>{
      check(channel(g,12,"15"),70,21,3,140,119);
      assert.equal(channel(g,12,"15").products.length,2);
      assert.equal(channel(g,13,"15").products.length,1);
      for(const n of [12,13]){
        const rows=dateRows(g.events.channel,n).filter(e=>e.attributes.campaign==="Search Feed");
        assert.deepEqual(sumEvents(rows.map(e=>e.attributes)),n===12?[70,2100,3,14000,11900]:[12,600,1,6000,5400]);
      }
    }],
    [24,()=>check(child(shopping(),"1001"),31,11,4,160,149)],
    [25,()=>{check(child(shopping(),"1002"),12,4,null,null,null);check(child(shopping(),"1001"),31,11,4,160,149);}],
    [26,()=>{const r=child(shopping(),"1003");check(r,0,0,null,null,null);assert.deepEqual([r.cpc,r.roas],[null,null]);}],
    [27,()=>{check(child(shopping(),"1005"),10,46,1,45,-1);check(channel(k,13,"mail13b"),6,12,1,10,-2);}],
    [28,()=>{
      const a=child(channel(g,12,"11"),"1001"),b=child(channel(k,12,"msg0"),"1001");
      assert.equal(a.productId,b.shopifyProductId);
      assert.deepEqual([a.platform,b.platform],["google_ads","klaviyo"]);
    }],
    [29,()=>{
      for(const v of [g,k])for(const level of levels){
        const points=v.summary.charts[level].points;
        const dates=Object.keys(v.days).filter(d=>v.days[d][level].length);
        assert.deepEqual(points.map(p=>p.businessDate).sort(),dates.sort());
        for(const p of points)assert.equal(p.salesAfterSpend,v.days[p.businessDate][level][0].salesAfterSpend);
        for(const f of fields.slice(0,4)){
          const sum=dates.reduce((s,d)=>s+Number(v.days[d][level][0][f]),0);
          assert.ok(Math.abs(sum-Number(v.summary.totals[level][0][f]))<1e-6);
        }
      }
    }],
    [30,()=>{
      for(const v of [g,k])for(const level of levels){
        const total=one(v.summary.totals[level]);
        assert.deepEqual([total.cpc,total.roas],v===g?[null,null]:["0.176309","15.585938"]);
        for(const r of [...v.summary[level],...Object.values(v.days).flatMap(d=>d[level]),total]){
          for(const [key,n,d] of [["cpc",r.spend,r.click],["roas",r.sales,r.spend]]){
            const aggregate=!r.platform, unresolved=v===g&&level==="channel"&&r.platform&&r.channelId===null;
            const uncovered=v===g&&aggregate&&(level==="product"||r===total||r.spend==="7.469134");
            if(unresolved||uncovered||n==null||!(Number(d)>0))assert.equal(r[key],null);
            else assert.ok(r[key]!=null&&Math.abs(Number(r[key])-Number(n)/Number(d))<1e-6);
          }
        }
      }
    }],
    [31,()=>{
      for(const v of [g,k])for(const level of levels){
        const provider=v===g?"google_ads":"klaviyo";
        for(const n of v===g?[12,13,14]:[12,13,14,15,16,17,18]){
          compareDelivery(provider,n,level,dateRows(v.events[level],n).map(e=>e.attributes));
        }
      }
    }],
    [32,()=>{
      for(const v of [g,k])for(const level of levels){
        const sent=sumEvents(v.events[level].map(e=>e.attributes));
        const expected=v===k?[726,12800,40,199500,186700]:level==="product"?[553,20847,40,169000,105853]:[723,27347,40,177000,149653];
        assert.deepEqual(sent,expected);
        const total=one(v.summary.totals[level]);
        for(const [i,key] of fields.entries()){
          if(v===g&&level==="product"&&key==="salesAfterSpend")assert.equal(total[key],null);
          else assert.equal(Math.round(Number(total[key])*([1,3,4].includes(i)?100:1)),sent[i]);
        }
        if(v===k){
          assert.ok(Math.abs(sent[1]/100/sent[0]-Number(total.cpc))<1e-6);
          assert.ok(Math.abs(sent[3]/sent[1]-Number(total.roas))<1e-6);
        }
      }
    }]
  ];
  const ids=cases.map(([id])=>id);
  assert.deepEqual(ids,Array.from({length:32},(_,i)=>i+1));
  for(const [id,check] of cases)run(id,check);
  return ids;
}
