import test from "node:test";
import {verifyItems} from "../tools/eo07a-conversions-postgres-proof.mjs";
import {projectShopifyConversionsDraft} from "../app/lib/reporting/shopify-conversions-draft.server.js";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {projectUsdSample} from "./fixtures/conversions-usd-projection.js";
import {validateConversionsReportFields} from "../app/lib/reporting/shopify-initial-report-schema.server.js";

import {checkScenarioResults} from "../tools/eo07a-conversions-525-matrix.mjs";
const bytes=readFileSync(new URL("./fixtures/Conversions-525-USD-01.json",import.meta.url));
assert.equal(createHash("sha256").update(bytes).digest("hex"),"cb01899e02fd87094f18a12bb8f91fa5f403f0b27a08e2239fbea3c6896986ae");
const {google:g,klaviyo:k}=projectUsdSample(JSON.parse(bytes));
checkScenarioResults(g,k,(id,check)=>test("local projection #525."+id,check));
const byDay=(rows,day)=>rows.filter(r=>r.businessDate==="2026-12-"+day);
function channel(view,day,id){
  const found=byDay(view.summary.channel,day).filter(r=>r.channelId===id);
  assert.equal(found.length,1);
  return found[0];
}
function product(row,id){
  const found=row.products.filter(p=>p.productId===id || (id && p.productId==="gid://shopify/Product/"+id));
  assert.equal(found.length,1);
  return found[0];
}
function metrics(row,...expected){
  assert.deepEqual([row.click,row.spend,row.quantityOrdered,row.sales,row.salesAfterSpend],expected);
}
const fields=["click_count","spend_amount","quantity_ordered_count","sales_amount","sales_after_spend_amount"];
function sums(events){
  return fields.map(key=>events.filter(e=>Object.hasOwn(e.attributes,key)).reduce((n,e)=>n+e.attributes[key],0));
}

test("PostgreSQL probe expectations agree with independently projected USD rows",()=>{
  for(const level of ["product","channel"]){
    for(const day of [12,18])verifyItems(byDay(k.events[level],day).map(e=>e.attributes),level,"klaviyo",day===12?"routes":"pages");
    const keys=new Set(projectShopifyConversionsDraft({product:[],channel:[channel(g,13,"11"),channel(g,13,"13")]},
      {includeRowKeys:true}).channel.map(e=>e.rowKey));
    verifyItems(byDay(g.events[level],13).filter(e=>keys.has(e.rowKey)).map(e=>e.attributes),level,"google_ads","cost");
  }
});

// Numbers refer to #525. A projection assertion never certifies a SQL or UI step.
test("01-08, 13, 17-20 Klaviyo attribution, variants, same names, shared messages and link costs",()=>{
  const mail=channel(k,13,"mail13");
  metrics(mail,"20","6","4","180","174");
  metrics(product(mail,"1001"),"12","3.6","3","120","116.4");
  metrics(product(mail,"1002"),"4","1.2","1","60","58.8");
  metrics(product(mail,null),"4","1.2",null,"0","-1.2");
  const flow=channel(k,13,"msg1");
  metrics(flow,"40","4","2","85","81");
  assert.deepEqual(flow.products.filter(p=>p.sales!=="0").map(p=>p.productId).sort(),["1001","1005"]);
  for(const id of ["sms13","msg3"])metrics(channel(k,13,id),"15","6","2","100","94");
  assert.deepEqual(byDay(k.summary.channel,12).map(c=>c.spend),["6","4","5","3","4","6","8","4"]);
  assert.equal(byDay(k.summary.product,18).reduce((a,p)=>a+Number(p.click),0),272);
  assert.equal(byDay(k.summary.channel,18).length,17);
  assert.equal(byDay(k.summary.channel,13).reduce((n,r)=>n+Number(r.sales),0),525);
});
test("03, 15, 16, 21, 27 send day, delivered allocation, zero-order day and negative net",()=>{
  metrics(channel(k,14,"msg1"),"15","10","1","40","30");
  metrics(channel(k,15,"msg1"),"12","10","1","50","40");
  assert.equal(byDay(k.summary.channel,17).length,0);
  assert.equal(k.days["2026-12-16"].channel[0].salesAfterSpend,"-20");
  assert.equal(channel(k,13,"mail13b").salesAfterSpend,"-2");
});
test("07-12, 24-27 Google cost-only products, cross sales and genuine zero",()=>{
  for(const [id,name,cost,net] of [["11","Jewelry PMax",300,10200],["13","Jewelry Shopping",400,14400]]){
    const c=channel(g,13,id);
    const child=product(c,"1002");
    assert.equal(child.sales,null);
    assert.equal(child.salesAfterSpend,null);
    const keys=new Set(projectShopifyConversionsDraft({product:[],channel:[c]},{includeRowKeys:true}).channel.map(e=>e.rowKey));
    const items=byDay(g.events.channel,13).filter(e=>keys.has(e.rowKey));
    assert.equal(items.length,c.products.length+1);
    assert.equal(sums(items)[4],net);
    const extra=items.filter(e=>e.attributes.product==="Channel only");
    assert.equal(extra.length,1);
    assert.deepEqual(extra[0].attributes,{product:"Channel only",platform:"Google Ads",campaign:name,channel:"Earrings",
      sales_after_spend_amount:-cost});
  }
  assert.ok(g.events.product.every(e=>e.attributes.product!=="Channel only"));
  const c=channel(g,13,"13");
  metrics(product(c,"1001"),"31","11","4","160","149");
  metrics(product(c,"1002"),"12","4",null,null,null);
  metrics(product(c,"1005"),"10","46","1","45","-1");
  const zero=product(c,"1003");
  metrics(zero,"0","0",null,null,null);
  assert.deepEqual([zero.cpc,zero.roas],[null,null]);
  assert.equal(channel(g,13,"17").sales,"85");
  assert.equal(channel(g,12,"11").sales,"280");
  assert.equal(channel(g,12,"12").sales,"230");
});
test("11, 12, 14, 22, 23 Search and PMax with two groups",()=>{
  metrics(channel(g,13,"16"),"10","10",null,"0","-10");
  metrics(channel(g,13,"18"),"20","8",null,"80","72");
  for(const id of ["16","18"])assert.equal(channel(g,13,id).products.length,0);
  metrics(channel(g,14,null),"2","2.469134","2","20","17.530866");
  assert.deepEqual(sums(byDay(g.events.channel,14)),[10,747,7,7000,6253]);
  assert.deepEqual(sums(byDay(g.events.channel,12).filter(e=>e.attributes.campaign==="Search Feed")),[70,2100,3,14000,11900]);
  assert.equal(channel(g,13,"15").products.length,1);
});
test("28-32 identity, daily charts, period totals, ratio coverage and USD event totals",()=>{
  assert.equal(product(channel(g,12,"11"),"1001").productId,product(channel(k,12,"msg0"),"1001").shopifyProductId);
  for(const view of [g,k])for(const level of ["product","channel"]){
    const events=view.events[level];
    assert.equal(new Set(events.map(e=>e.rowKey)).size,events.length);
    for(const {attributes,eventHandle} of events){
      validateConversionsReportFields(eventHandle,attributes);
      assert.ok(attributes.campaign && attributes.channel && attributes.product);
    }
    const total=view.summary.totals[level][0];
    const expected=view===k?[726,12800,40,199500,186700]:level==="product"?[553,20847,40,169000,105853]:[723,27347,40,177000,149653];
    assert.deepEqual(sums(events),expected);
    assert.deepEqual([total.cpc,total.roas],view===g?[null,null]:["0.176309","15.585938"]);
    if(view===g&&level==="product")assert.equal(total.salesAfterSpend,null); // partial event sum
    else assert.equal(Math.round(Number(total.salesAfterSpend)*100),expected[4]);
    const points=view.summary.charts[level].points;
    assert.equal(points.length,Object.keys(view.days).length);
    for(const p of points)assert.equal(p.salesAfterSpend,view.days[p.businessDate][level][0].salesAfterSpend);
    for(const row of view.summary[level]){
      for(const [key,n,d] of [["cpc",row.spend,row.click],["roas",row.sales,row.spend]]){
        if(row[key]!=null)assert.ok(Number(d)>0 && n!=null && Math.abs(Number(row[key])-Number(n)/Number(d))<0.000001);
      }
    }
  }
});
