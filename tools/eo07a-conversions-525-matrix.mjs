import {searchOnlyDay} from "./eo07a-conversions-native-fixture.mjs";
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
      product:ref==null?"Unknown":one(sample.products.filter(p=>p.ref===ref)).title};
    numbers.forEach((value,i)=>{if(value!=null)a[attrs[i]]=value;});
    result.push(a);
  }
  if(google){
    if(n===12){
      row("11","A",100,3000,4,16000,13000);row("11","B",80,2000,2,12000,10000);
      row("12","C",60,1500,3,15000,13500);row("12","D",40,1000,1,8000,7000);
      row("13","A",50,1500,2,8000,6500);row("13","B",30,1200,1,6000,4800);
      row("14","C",40,1000,2,10000,9000);row("14","D",20,800,1,8000,7200);
    }else if(n===13){
      row("11","A",50,1500,3,12000,10500);row("11","B",10,300,null,null,-300);
      row("13","A",31,1100,4,16000,14900);row("13","E",10,4600,1,4500,-100);
      row("13","B",12,400,null,null,-400);row("13","C",0,0);
      row("17","A",10,400,1,4000,3600);row("17","E",8,300,1,4500,4200);
    }else if(n===14){
      row("40","L",2,247,2,2000,1753);
    }else assert.equal(n,15);
  }else if(n===13){
    row("mail13","A",12,200,3,12000,11800);row("mail13","B",4,66,1,6000,5934);
    row("mail13",null,4,67,null,0,-67);
    row("msg1","A",20,333,1,4000,3667);row("msg1","E",10,167,1,4500,4333);
    row("msg1","C",10,167,null,0,-167);
    for(const id of ["sms13","msg3"]){
      row(id,"A",10,400,1,4000,3600);row(id,"B",5,200,1,6000,5800);
    }
    row("mail13b","L",6,1200,1,1000,-200);row("msg7","C",6,400,1,5000,4600);
  }else if(n===14){
    row("msg1","A",0,0,1,4000,4000);row("msg1",null,0,1000,null,0,-1000);
  }else if(n===15){
    row("msg1","A",10,371,null,0,-371);row("msg1","B",5,185,null,0,-185);
    row("msg1","C",8,296,1,5000,4704);row("msg1","D",4,148,null,0,-148);
  }else if(n===16){
    row("mail16","A",10,334,0,0,-334);row("mail16","B",10,333,0,0,-333);row("mail16","C",10,333,0,0,-333);
    row("msg3","A",4,267,0,0,-267);row("msg3","C",2,133,0,0,-133);row("msg7","D",4,600,0,0,-600);
  }else assert.equal(n,17);
  return result;
}
function compareDelivery(provider,n,level,items,observe){
  if(provider==="klaviyo"&&(n===12||n===18)){
    const sorted=[...items];
    const expected=verifyItems(sorted,level,provider,n===18?"pages":"routes");
    observe?.(sorted,expected,provider+" "+n+" "+level);
  }else{
    const actual=canonical(items),expected=canonical(expectedItems(provider,n,level));
    observe?.(actual,expected,provider+" "+n+" "+level);
    assert.deepEqual(actual,expected,provider+" "+n+" "+level);
  }
}
// Verify native product identities and amounts independently of the report RPC.
// The nightly replay observes historical days. Only same-day capture proves feed attachment.
export function checkSearchDataset(date,rows,{sameDay=false}={}){
  const scenario=date===day(15)?searchOnlyDay:sample;
  const ads=scenario.googleChannels.filter(c=>c.type==="SEARCH"&&c.date===date);
  let count=0;
  for(const c of ads){
    const group=rows.filter(f=>f.business_date===date&&f.campaign_type==="SEARCH"&&
      f.root_entity_id===c.campaignId&&f.channel_id===c.channelId);
    const ad=one(group.filter(f=>f.table_name==="pd_facts"));
    const cart=scenario.googleCart.filter(r=>r.date===date&&r.campaignId===c.campaignId&&r.channelId===c.channelId);
    count+=1+cart.length;
    assert.ok(group.every(f=>f.source_completeness==="complete"));
    const values=[ad.ad_click,ad.spend_value,ad.sales_value];
    assert.ok(values.every(x=>x!=null&&String(x).trim()!==""));
    assert.deepEqual(values.map(Number),[c.click,c.costMicros/1e6,c.salesUSD]);
    if(c.salesUSD===0)assert.equal(ad.purchase,null);
    assert.equal(ad.catalog_evidence?.basis,c.feed?(sameDay?"google_search_campaign_feed":undefined):"google_ad_product_data");
    assert.equal(ad.catalog_evidence?.usesProductCatalog,c.feed&&!sameDay?undefined:c.feed);
    const sales=group.filter(f=>f.table_name==="cpd_product_sales_facts");
    assert.equal(sales.length,cart.length);
    for(const item of cart){
      const p=one(sample.products.filter(p=>p.ref===item.sold));
      const sale=one(sales.filter(s=>s.native_sold_product_id==="shopify_US_"+p.productId+"_"+p.variantId));
      assert.deepEqual([Number(sale.sales_quantity),Number(sale.sales_value)],[item.units,item.revenueMicros/1e6]);
      assert.equal(sale.catalog_evidence?.basis,c.feed&&sameDay?"google_search_campaign_feed":undefined);
    }
  }
  assert.equal(rows.length,count);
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
  assert.equal(records.length,11);
  assert.equal(new Set(records.map(r=>r.workspace)).size,1);
  assert.equal(new Set(records.map(r=>r.job)).size,11);
  for(const r of records.filter(r=>r.provider==="google_ads")){
    checkSearchDataset(r.day,r.searchDataset);
    assert.ok(r.facts.every(f=>f.campaign_type!=="SEARCH"));
  }
  assert.ok(periods.google_ads.every(f=>f.campaign_type!=="SEARCH"));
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
    return {summary,events,facts,searchDataset:daily.flatMap(r=>r.searchDataset??[]),days:Object.fromEntries(reads.map((r,i)=>[day(dates[i]),summarizeConversions(r.product,r.channel).totals]))};
  }
  const g=period("google_ads",[12,13,14,15],reference.google);
  const k=period("klaviyo",[12,13,14,15,16,17,18],reference.klaviyo);
  const record=n=>one(records.filter(r=>r.provider==="klaviyo"&&r.day===day(n)));
  const sales=n=>record(n).facts.filter(r=>r.table_name==="cpd_product_sales_facts");
  const extra={
    22(eq){
      const isolated=one(records.filter(r=>r.provider==="google_ads"&&r.day===day(15)));
      const recordGoogle13=one(records.filter(r=>r.provider==="google_ads"&&r.day===day(13)));
      const brand=one(recordGoogle13.searchDataset.filter(f=>f.table_name==="pd_facts"&&
        f.campaign_type==="SEARCH"&&f.root_entity_id==="6"&&f.channel_id==="18"));
      eq([Number(brand.sales_value),brand.channel_quantity_ordered],[80,null],"Search 18 sales / quantity");
      eq(isolated.received,0);
      eq(isolated.events,{product:[],channel:[]});
    },
    1(eq){eq(sales(13).filter(r=>r.intent_counts?.open_sale).length,1);},
    2(eq){eq(record(13).organic,[80]);eq(sales(13).length,11);},
    3(eq){eq(one(sales(17)).intent_counts.send_date,day(14));
      eq(one(sales(17)).intent_counts.conversion_in_range,false);
      eq(one(sales(14)).business_date,day(17));},
    4(eq){
      eq(record(13).variants,["msg3a","msg3b","sms13a","sms13b","var1","var2","var3","var4"]);
      const expected=sample.messages.filter(m=>m.sendDate===day(13)).flatMap(m=>
        m.variations.map(v=>[v.id,m.kind.toLowerCase(),m.campaignId,m.messageId])).sort();
      eq(record(13).variantParents,expected,"variation / kind / parent / message");
    },
    5(eq){eq(record(18).pages,[30,21]);
      eq(record(18).facts.filter(r=>r.table_name==="klaviyo_link_clicks"&&r.rows?.length)
        .map(r=>r.rows.length).sort((a,b)=>b-a),[50,1]);},
    16(eq){eq(one(sales(15)).intent_counts.send_date??one(sales(15)).business_date,day(15));}
  };
  const ids=checkScenarioResults(g,k,(id,check)=>{
    let comparisons=0;
    const observe=(observed,expected,label)=>{
      comparisons++;
      console.log("EO07A_525_COMPARISON",JSON.stringify({id,comparison:comparisons,label,expected,observed},
        (_,value)=>value===undefined?"<absent>":value));
    };
    try {
      extra[id]?.((actual,expected,label)=>{observe(actual,expected,label);assert.deepEqual(actual,expected,label);});
      check(observe);
      assert.ok(comparisons>0);
    }
    catch(error){console.error("EO07A_525_FAILED",id);throw error;}
    console.log("EO07A_525_POSTGRES_PASS",String(id).padStart(2,"0"));
  });
  assert.equal(ids.length,32);
  console.log("EO07A_525_POSTGRES_COMPLETE",JSON.stringify({ids,days:records.length,http:"synthetic",rollbackOnly:true}));
}

// The same independent arithmetic is usable in local unit tests. Local
// callers do not have SQL evidence and cannot emit the staged PASS markers.
export function checkScenarioResults(g,k,run){
  let observe;
  function eq(actual,expected,label){
    observe?.(actual,expected,label);
    assert.deepEqual(actual,expected,label);
  }
  function check(row,...numbers){
    eq(metrics(row),numbers.map(x=>x===null?null:String(x)),fields.join("/"));
  }
  function near(actual,expected,label){
    observe?.(actual,expected,label);
    assert.ok(actual!=null&&Math.abs(Number(actual)-expected)<1e-6,label);
  }
  const scope=(v,level)=>[v===g?"google_ads":"klaviyo",level].join("/");
  const mail=()=>channel(k,13,"mail13"), flow=()=>channel(k,13,"msg1");
  const shopping=()=>channel(g,13,"13");
  function excluded(n,id){
    const src=one(sample.googleChannels.filter(c=>c.type==="SEARCH"&&c.date===day(n)&&c.channelId===id));
    const matches=f=>f.campaign_type==="SEARCH"&&f.business_date===src.date&&f.root_entity_id===src.campaignId&&f.channel_id===id;
    const ad=one((g.searchDataset??g.facts).filter(f=>matches(f)&&f.table_name==="pd_facts"));
    const measures=[ad.ad_click,ad.spend_value,ad.sales_value];
    eq(measures.every(v=>v!=null&&String(v).trim()!==""),true,src.date+"/"+id+"/coverage");
    eq(measures.map(Number),[src.click,src.costMicros/1e6,src.salesUSD]);
    const sales=(g.searchDataset??g.facts).filter(f=>matches(f)&&f.table_name==="cpd_product_sales_facts");
    const cart=sample.googleCart.filter(r=>r.date===src.date&&r.campaignId===src.campaignId&&r.channelId===id);
    eq(sales.map(f=>[Number(f.sales_quantity),Number(f.sales_value)]).sort(),
      cart.map(r=>[r.units,r.revenueMicros/1e6]).sort());
    for(const level of levels){
      eq(g.summary[level].every(r=>r.campaignType!=="SEARCH"),true,"period/"+id+"/"+level+"/report excluded");
      eq(g.events[level].every(e=>e.attributes.campaign!==src.campaign),true,"period/"+id+"/"+level+"/delivery excluded");
    }
  }
  const cases=[
    [1,()=>{check(mail(),20,3.33,4,180,176.67);check(child(mail(),"1001"),12,2,3,120,118);}],
    [2,()=>{
      const rows=dateRows(k.summary.channel,13);
      eq(rows.reduce((a,r)=>a+Number(r.sales),0),525);
      eq(dateRows(k.summary.product,13).some(p=>idOf(p)==="1004"),false,"organic product included");
    }],
    [3,()=>{
      check(channel(k,14,"msg1"),0,10,1,40,30);
      for(const level of levels)eq(dateRows(k.events[level],17).length,0);
    }],
    [4,()=>{
      check(mail(),20,3.33,4,180,176.67);check(flow(),40,6.67,2,85,78.33);
      for(const id of ["sms13","msg3"])check(channel(k,13,id),15,6,2,100,94);
    }],
    [5,()=>{
      const rows=dateRows(k.summary.product,18);
      eq(rows.length,51);
      eq(rows.reduce((n,r)=>n+Number(r.click),0),272);
      eq(dateRows(k.summary.channel,18).length,17);
      for(const level of levels)eq(sumEvents(dateRows(k.events[level],18).map(e=>e.attributes)),[272,1000,2,9000,8000]);
    }],
    [6,()=>{check(child(mail(),"1002"),4,0.66,1,60,59.34);check(mail(),20,3.33,4,180,176.67);}],
    [7,()=>{
      check(child(mail(),"1001"),12,2,3,120,118);
      check(child(channel(g,13,"11"),"1001"),50,15,3,120,105);
    }],
    [8,()=>{
      for(const row of [shopping(),channel(g,13,"17"),flow()]){
        eq(child(row,"1001").conversionProductName,"Silver Earring");
        eq(child(row,"1005").conversionProductName,"Silver Earring");
      }
      const twin=channel(g,13,"17");
      eq(twin.campaignId!==shopping().campaignId,true,"distinct campaign IDs");
      eq(twin.campaign,shopping().campaign);
      eq(twin.conversionChannelName,shopping().conversionChannelName);
      check(twin,18,7,2,85,78);
    }],
    [9,()=>{
      check(child(flow(),"1003"),10,1.67,null,0,-1.67);
      check(channel(g,13,"11"),60,18,3,120,102);
      check(shopping(),53,61,5,205,144);
      for(const level of levels){
        const sent=dateRows(g.events[level],13).map(e=>e.attributes);
        eq(sent.length,8);
        eq(sent.every(e=>e.product!=="Channel only"),true,"no extra Channel only event");
        eq(sent.filter(e=>e.product==="Gold Earring").map(e=>e.sales_after_spend_amount).sort(),[-300,-400]);
        eq(sumEvents(sent),[131,8600,10,41000,32400]);
      }
    }],
    [10,()=>{
      check(channel(g,12,"11"),180,50,6,280,230);check(channel(g,12,"12"),100,25,4,230,205);
      check(channel(g,13,"11"),60,18,3,120,102);
    }],
    [11,()=>excluded(13,"16")],
    [12,()=>{
      check(channel(g,14,null),2,2.469134,2,20,17.530866);
      eq(sumEvents(dateRows(g.events.channel,14).map(e=>e.attributes)),[2,247,2,2000,1753]);
      const rows=channel(k,16,"mail16").products;
      eq(rows.map(p=>Math.round(Number(p.spend)*100)).sort(),[333,333,334]);
    }],
    [13,()=>{check(child(mail(),"1001"),12,2,3,120,118);check(child(flow(),"1001"),20,3.33,1,40,36.67);}],
    [14,()=>{
      const rows=dateRows(g.summary.product,14);
      const ratios=r=>[r.cpc,r.roas];
      eq(ratios(one(rows)),["1.234567","8.100006"]);
      eq(ratios(one(g.days[day(14)].product)),ratios(one(rows)));
      eq(ratios(one(g.days[day(14)].channel)),[null,null]);
      excluded(14,"81");excluded(14,"91");
      eq(rows.length,1);eq(rows.map(idOf),["1006"]);
      eq(dateRows(g.summary.channel,14).map(r=>[r.channelId,Number(r.quantityOrdered)]).sort(),
        [[null,2]]);
      eq(rows.reduce((a,p)=>a+Number(p.sales),0),20);
    }],
    [15,()=>{eq(mail().spend,"3.33");eq(flow().spend,"6.67");eq(child(mail(),"1001").spend,"2");}],
    [16,()=>{check(channel(k,14,"msg1"),0,10,1,40,30);check(channel(k,15,"msg1"),27,10,1,50,40);}],
    [17,()=>{check(child(mail(),"1001"),12,2,3,120,118);}],
    [18,()=>{check(child(mail(),null),4,0.67,null,0,-0.67);eq(mail().products.length,3);}],
    [19,()=>{
      eq(Array.from({length:8},(_,i)=>Number(channel(k,12,"msg"+i).spend)),[6,4,5,3,4,6,8,4]);
      eq(["mail13","msg1","sms13","msg3","mail13b","msg7"].map(id=>Number(channel(k,13,id).spend)),[3.33,6.67,6,6,12,4]);
    }],
    [20,()=>{eq(child(mail(),"1001").quantityOrdered,"3");eq(mail().quantityOrdered,"4");}],
    [21,()=>{for(const level of levels)check(k.days[day(16)][level][0],40,20,0,0,-20);}],
    [22,()=>{excluded(13,"18");}],
    [23,()=>{excluded(12,"15");excluded(13,"15");excluded(12,"16");}],
    [24,()=>check(child(shopping(),"1001"),31,11,4,160,149)],
    [25,()=>{check(child(shopping(),"1002"),12,4,null,null,-4);check(child(shopping(),"1001"),31,11,4,160,149);}],
    [26,()=>{const r=child(shopping(),"1003");check(r,0,0,null,null,null);eq([r.cpc,r.roas],[null,null]);}],
    [27,()=>{check(child(shopping(),"1005"),10,46,1,45,-1);check(channel(k,13,"mail13b"),6,12,1,10,-2);}],
    [28,()=>{
      const a=child(channel(g,12,"11"),"1001"),b=child(channel(k,12,"msg0"),"1001");
      eq(a.productId,b.shopifyProductId);
      eq([a.platform,b.platform],["google_ads","klaviyo"]);
    }],
    [29,()=>{
      eq(one(g.days[day(13)].product).salesAfterSpend,"324");
      eq(one(g.days[day(13)].channel).salesAfterSpend,"324");
      for(const v of [g,k])for(const level of levels){
        const points=v.summary.charts[level].points;
        const dates=Object.keys(v.days).filter(d=>v.days[d][level].length);
        eq(points.map(p=>p.businessDate).sort(),dates.sort(),scope(v,level)+"/chart dates");
        for(const p of points)eq(p.salesAfterSpend,v.days[p.businessDate][level][0].salesAfterSpend,scope(v,level)+"/"+p.businessDate+"/chart net");
        for(const f of fields.slice(0,4)){
          const sum=dates.reduce((s,d)=>s+Number(v.days[d][level][0][f]),0);
          near(v.summary.totals[level][0][f],sum,scope(v,level)+"/daily sum/"+f);
        }
      }
    }],
    [30,()=>{
      eq(one(g.days[day(13)].product).roas,"4.767442","13 Dec Google Product ROAS");
      for(const v of [g,k])for(const level of levels){
        const total=one(v.summary.totals[level]);
        eq([total.cpc,total.roas],v===g
          ? (level==="product"?["0.376979","6.04406"]:[null,null]) : ["0.176309","15.585938"]);
        const dateOf=new Map(Object.entries(v.days).flatMap(([date,d])=>d[level].map(row=>[row,date])));
        for(const r of [...v.summary[level],...dateOf.keys(),total]){
          const label=[scope(v,level),r.businessDate??dateOf.get(r)??"period",r.campaignId,r.channelId,idOf(r)].join("/");
          for(const [key,n,d] of [["cpc",r.spend,r.click],["roas",r.sales,r.spend]]){
            const aggregate=!r.platform, unresolved=v===g&&level==="channel"&&r.platform&&r.channelId===null;
            const uncovered=v===g&&aggregate&&level==="channel"&&
              (r===total||r===v.days[day(14)].channel[0]);
            if(unresolved||uncovered||n==null||!(Number(d)>0))eq(r[key],null,label+"/"+key);
            else near(r[key],Number(n)/Number(d),label+"/"+key);
          }
        }
      }
    }],
    [31,()=>{
      for(const v of [g,k])for(const level of levels){
        const provider=v===g?"google_ads":"klaviyo";
        for(const n of v===g?[12,13,14,15]:[12,13,14,15,16,17,18]){
          compareDelivery(provider,n,level,dateRows(v.events[level],n).map(e=>e.attributes),observe);
        }
      }
    }],
    [32,()=>{
      for(const v of [g,k])for(const level of levels){
        const sent=sumEvents(v.events[level].map(e=>e.attributes));
        const expected=v===k?[726,12800,40,199500,186700]:[553,20847,28,126000,105153];
        eq(sent,expected,scope(v,level)+"/sent/"+attrs.join("/"));
        const total=one(v.summary.totals[level]);
        for(const [i,key] of fields.entries()){
          eq(Math.round(Number(total[key])*([1,3,4].includes(i)?100:1)),sent[i],scope(v,level)+"/period/"+key);
        }
        if(v===k){
          near(total.cpc,sent[1]/100/sent[0],scope(v,level)+"/sent CPC");
          near(total.roas,sent[3]/sent[1],scope(v,level)+"/sent ROAS");
        }
      }
    }]
  ];
  const ids=cases.map(([id])=>id);
  assert.deepEqual(ids,Array.from({length:32},(_,i)=>i+1));
  for(const [id,checkCase] of cases)run(id,(record)=>{
    observe=typeof record==="function"?record:undefined;
    try{checkCase();}finally{observe=undefined;}
  });
  return ids;
}
