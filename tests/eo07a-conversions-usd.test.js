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
  metrics(mail,"20","3.33","4","180","176.67");
  metrics(product(mail,"1001"),"12","2","3","120","118");
  metrics(product(mail,"1002"),"4","0.66","1","60","59.34");
  metrics(product(mail,null),"4","0.67",null,"0","-0.67");
  const flow=channel(k,13,"msg1");
  metrics(flow,"40","6.67","2","85","78.33");
  assert.deepEqual(flow.products.filter(p=>p.sales!=="0").map(p=>p.productId).sort(),["1001","1005"]);
  for(const id of ["sms13","msg3"])metrics(channel(k,13,id),"15","6","2","100","94");
  assert.deepEqual(byDay(k.summary.channel,12).map(c=>c.spend),["6","4","5","3","4","6","8","4"]);
  assert.equal(byDay(k.summary.product,18).reduce((a,p)=>a+Number(p.click),0),272);
  assert.equal(byDay(k.summary.channel,18).length,17);
  assert.equal(byDay(k.summary.channel,13).reduce((n,r)=>n+Number(r.sales),0),525);
});
test("03, 15, 16, 21, 27 send-day sales, click-day allocation, zero-order day and negative net",()=>{
  metrics(channel(k,14,"msg1"),"0","10","1","40","30");
  metrics(channel(k,15,"msg1"),"27","10","1","50","40");
  assert.equal(byDay(k.summary.channel,17).length,0);
  assert.equal(k.days["2026-12-16"].channel[0].salesAfterSpend,"-20");
  assert.equal(channel(k,13,"mail13b").salesAfterSpend,"-2");
});
test("07-12, 24-27 Google cost-only products, cross sales and genuine zero",()=>{
  for(const [id,name,cost,net] of [["11","Jewelry PMax",300,10200],["13","Jewelry Shopping",400,14400]]){
    const c=channel(g,13,id);
    const child=product(c,"1002");
    assert.equal(child.sales,null);
    assert.equal(child.salesAfterSpend,String(-cost/100));
    const keys=new Set(projectShopifyConversionsDraft({product:[],channel:[c]},{includeRowKeys:true}).channel.map(e=>e.rowKey));
    const items=byDay(g.events.channel,13).filter(e=>keys.has(e.rowKey));
    assert.equal(items.length,c.products.length);
    assert.equal(sums(items)[4],net);
    const [expense]=items.filter(e=>e.attributes.product==="Gold Earring");
    assert.deepEqual(expense.attributes,{product:"Gold Earring",platform:"Google Ads",campaign:name,channel:"Earrings",
      click_count:id==="11"?10:12,spend_amount:cost,sales_after_spend_amount:-cost});
  }
  assert.ok(g.events.product.every(e=>e.attributes.product!=="Channel only"));
  const c=channel(g,13,"13");
  metrics(product(c,"1001"),"31","11","4","160","149");
  metrics(product(c,"1002"),"12","4",null,null,"-4");
  metrics(product(c,"1005"),"10","46","1","45","-1");
  const zero=product(c,"1003");
  metrics(zero,"0","0",null,null,null);
  assert.deepEqual([zero.cpc,zero.roas],[null,null]);
  assert.equal(channel(g,13,"17").sales,"85");
  assert.equal(channel(g,12,"11").sales,"280");
  assert.equal(channel(g,12,"12").sales,"230");
});
test("11, 12, 14, 22, 23 Search and PMax with two groups",()=>{
  const ratios=row=>[row.cpc,row.roas];
  const day=g.days["2026-12-14"];
  assert.deepEqual(day.product.map(ratios),[["1.234567","8.100006"]]);
  assert.deepEqual(day.channel.map(ratios),[[null,null]]);
  assert.deepEqual(g.days["2026-12-13"].product.map(ratios),[["0.656489","4.767442"]]);
  metrics(channel(g,14,null),"2","2.469134","2","20","17.530866");
  assert.ok(g.facts.some(r=>r.campaign_type==="SEARCH"&&r.sales_value==="0"));
  for(const level of ["product","channel"]){
    assert.deepEqual(sums(byDay(g.events[level],14)),[2,247,2,2000,1753]);
    assert.equal(g.events[level].length,17);
    const expenses=byDay(g.events[level],13).filter(e=>e.attributes.product==="Gold Earring");
    assert.deepEqual(expenses.map(({attributes:a})=>[a.campaign,a.spend_amount,a.sales_after_spend_amount]).sort(),
      [["Jewelry PMax",300,-300],["Jewelry Shopping",400,-400]]);
    for(const {attributes:a} of expenses){
      assert.ok(!Object.hasOwn(a,"sales_amount") && !Object.hasOwn(a,"quantity_ordered_count"));
    }
    assert.ok(g.events[level].every(e=>!e.attributes.campaign.includes("Search")));
  }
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
    const expected=view===k?[726,12800,40,199500,186700]:[553,20847,28,126000,105153];
    assert.deepEqual(sums(events),expected);
    assert.deepEqual([total.cpc,total.roas],view===g?(level==="product"?["0.376979","6.04406"]:[null,null]):["0.176309","15.585938"]);
    assert.equal(Math.round(Number(total.salesAfterSpend)*100),expected[4]);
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

test("Google single unsold Shopping offer keeps its spend in both daily ROAS totals", () => {
  const sample = JSON.parse(bytes);
  const date = "2026-12-12";
  for (const key of ["googleChannels", "googleTraffic", "googleCart"])
    sample[key] = sample[key].filter(row => row.date === date);
  sample.googleCart = sample.googleCart.filter(row => !(row.channelId === "13" && row.sold === "B"));
  const {summary} = projectUsdSample(sample).google;
  assert.equal(summary.product.length, 8);
  assert.ok(summary.product.every(row => row.channelId));
  const unsold = summary.product.filter(row => row.sales == null);
  assert.equal(unsold.length, 1);
  const [row] = unsold;
  assert.deepEqual([row.channelId, row.productId, row.click, row.spend, row.cpc, row.quantityOrdered,
    row.salesAfterSpend, row.roas], ["13", "gid://shopify/Product/1002", "30", "12", "0.4", null, "-12", null]);
  for (const level of ["product", "channel"]) {
    const [total] = summary.totals[level];
    assert.deepEqual([total.click, total.spend, total.quantityOrdered, total.sales, total.salesAfterSpend,
      total.cpc, total.roas], ["420", "120", "15", "770", "650", "0.285714", "6.416667"]);
  }
});
