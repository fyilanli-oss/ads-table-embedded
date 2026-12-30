import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { projectUsdSample } from "./fixtures/conversions-usd-projection.js";

test("Klaviyo bound checks retain the verified job and day without widening access or deadlines", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20261220130000_eo07a_klaviyo_bound_refresh_checks.sql", import.meta.url), "utf8");
  assert.doesNotMatch(sql, /\bgrant\b/i);
  assert.equal(sql.match(/revoke all on function/g)?.length, 2);
  assert.equal(sql.match(/'SECURITY INVOKER'/g)?.length, 2);
  for (const clause of [
    "set local statement_timeout='30s'",
    "p_provider='klaviyo' and checked_zone is not null and a.timezone_name=checked_zone",
    "p_account,b.source->>'timezone'", "and b.fence=p_fence",
    "position(day_check in writer)>=position(row_check in writer)",
    "position(day_call in writer)>=position(row_call in writer)",
    "r->'provenance'->'source_context' is distinct from c->'sourceContext'",
    "original->>'timezone' is distinct from checked_zone",
    "(r->>'business_date')::date is distinct from scope_date",
    "r->>'source_timezone' is distinct from scope_tz",
    "scope_date,scope_tz,r->'provenance'->'sources'",
  ]) assert.ok(sql.includes(clause), clause);
});

test("Campaign and Flow retain sold and unsold products and reconcile both USD totals", () => {
  const d=JSON.parse(readFileSync(new URL("./fixtures/Conversions-525-USD-01.json", import.meta.url),"utf8")),date="2026-12-13";
  for(const k of ["messages","orders","links"])d[k]=d[k].filter(x=>x.sendDate===date);
  for(const k of ["googleChannels","googleTraffic","googleCart"])d[k]=[];
  Object.assign(d.links.find(l=>l.messageId==="mail13"&&l.link==="/"),{ref:"C",link:"/products/silver-bracelet"});
  const {summary,events}=projectUsdSample(d).klaviyo;
  for(const level of ["product","channel"]){
    const e=events[level].map(event=>event.attributes);
    assert.equal(e.length,12);
    assert.ok(e.every(x=>x.product&&x.channel&&!/unknown|belirsiz/i.test(x.product+x.channel)));
    assert.equal(e.filter(x=>x.sales_amount===0).length,2);
    assert.deepEqual(e.filter(x=>x.sales_amount===0).map(x=>[x.campaign,x.product,x.click_count,x.spend_amount,x.sales_after_spend_amount]).sort(),[
      ["Abandoned Flow","Silver Bracelet",10,167,-167],
      ["Winter Campaign","Silver Bracelet",4,66,-66],
    ]);
    const t=summary.totals[level][0];
  assert.deepEqual([t.click,t.spend,t.quantityOrdered,t.sales,t.salesAfterSpend,t.cpc,t.roas],["102","38","12","525","487","0.372549","13.815789"]);
  }
  // USD 300 / 30 days. Split 1,000 cents by 20 and 40 email clicks before allocating to products.
  const email = summary.channel.filter(x=>["mail13","msg1"].includes(x.channelId));
  assert.deepEqual(email.map(x=>[x.channelId,+x.click,+x.spend]).sort(),[
    ["mail13",20,3.33],["msg1",40,6.67],
  ]);
  // For the two equal four-click shares, product 1002 receives the remaining cent before 1003.
  const expected=[
  ["mail13",12,2,3,120],["mail13",4,0.67,1,60],["mail13",4,0.66,null,0],
  ["msg1",20,3.33,1,40],["msg1",10,1.67,1,45],["msg1",10,1.67,null,0],
  ["sms13",10,4,1,40],["sms13",5,2,1,60],["msg3",10,4,1,40],["msg3",5,2,1,60],["mail13b",6,12,1,10],["msg7",6,4,1,50]];
  const canonical=rows=>rows.map(x=>JSON.stringify(x)).sort();
  const metrics=x=>[x.channelId,+x.click,+x.spend,x.quantityOrdered==null?null:+x.quantityOrdered,+x.sales];
  assert.deepEqual(canonical(summary.product.map(metrics)),canonical(expected));
  assert.deepEqual(canonical(summary.channel.flatMap(x=>x.products.map(metrics))),canonical(expected));
  for(const x of [...summary.product,...summary.channel]){
  assert.ok(Math.abs(+x.cpc-x.spend/x.click)<0.000001 && Math.abs(+x.roas-x.sales/x.spend)<0.000001);
  assert.ok(Math.abs(+x.salesAfterSpend-(+x.sales-x.spend))<0.000001)}
  for(const x of summary.channel)for(const k of ["click","spend","quantityOrdered","sales","salesAfterSpend"])assert.ok(Math.abs(x.products.reduce((s,p)=>s+Number(p[k]),0)-Number(x[k]))<0.000001);
});
