import assert from "node:assert/strict";
import test from "node:test";
import {summarizeConversions} from "../app/lib/reporting/conversion-metrics.server.js";
import {projectOtherConversionFacts} from "../app/lib/reporting/meta-klaviyo-conversions.server.js";

import {projectShopifyConversionsDraft} from "../app/lib/reporting/shopify-conversions-draft.server.js";

const monday = "2026-12-07";
const tuesday = "2026-12-08";
const wednesday = "2026-12-09";
const dimensions = {
  platform: "klaviyo", root_entity_id: "flow-1", root_entity_name: "Flow",
  campaign_type: "flow", channel_type: "flow_message", channel_id: "message-1",
  source_timezone: "UTC", source_currency: "USD", source_completeness: "complete",
};
const delivery = business_date => ({
  ...dimensions, table_name: "pd_facts", business_date,
  klaviyo_email_delivered: "10", klaviyo_monthly_estimate: "3000",
  sales_quantity: "1", sales_value: "120",
});
const sales = {
  ...dimensions, table_name: "cpd_product_sales_facts", business_date: monday,
  channel_resolution: "verified", native_sold_product_id: "101",
  quantity_ordered: "2", sales_value: "120",
};
const day = (business_date, rows, coverage = "complete") => ({
  table_name: "klaviyo_link_clicks", business_date,
  source_currency: "USD", source_timezone: "UTC", rows, coverage,
});
const click = (sendDate, productId, clicks) => ({sendDate, messageId: "message-1", productId, clicks});
const evidence = [
  day(monday, [click(monday, "101", "1")]),
  day(tuesday, [click(monday, "102", "3"), click(monday, null, "1"), click(tuesday, "101", "2")]),
];
const read = facts => projectOtherConversionFacts("klaviyo", facts);
const shares = (rows, date) => Object.fromEntries(rows.filter(row => row.businessDate === date)
  .map(row => [row.productId ?? "Unknown", [row.click, row.spend]]));

test("Klaviyo allocates email clicks to their activity day and preserves both report totals", () => {
  const view = read([delivery(monday), delivery(tuesday), sales, ...evidence]);
  assert.deepEqual(shares(view.product, monday), {"101": ["1", "100"]});
  assert.deepEqual(shares(view.product, tuesday), {"101": ["2", "33.33"], "102": ["3", "50"], Unknown: ["1", "16.67"]});
  const lotus = view.product.find(row => row.businessDate === monday && row.productId === "101");
  assert.equal(lotus.quantityOrdered, "2");
  assert.equal(lotus.sales, "120");
  assert.equal(lotus.cpc, "100");
  assert.equal(lotus.roas, "1.2");
  assert.deepEqual(view.channel.map(row => [row.click, row.spend, row.purchase]), [["1", "100", "1"], ["6", "100", "1"]]);
  const {totals} = summarizeConversions(view.product, view.channel);
  assert.equal(totals.product[0].spend, "200");
  assert.equal(totals.channel[0].spend, "200");
});

test("a Monday-only report excludes Tuesday email clicks", () => {
  const view = read([delivery(monday), sales, ...evidence]);
  assert.equal(view.channel.length, 1);
  assert.deepEqual(shares(view.product, monday), {"101": ["1", "100"]});
});

test("only the activity day coverage controls email spend", () => {
  const mondayClicks = evidence[0];
  for (const laterDays of [
    [],
    [day(tuesday, [], "partial")],
    [day(wednesday, [])],
    [day(tuesday, [click(null, "102", "2")])],
  ]) {
    const view = read([delivery(monday), sales, ...(laterDays.length ? [mondayClicks, ...laterDays] : [])]);
    assert.deepEqual(shares(view.product, monday), laterDays.length ? {"101":["1","100"]} : {"101": [null, null], Unknown: [null, "100"]});
    assert.equal(view.channel[0].spend, "100");
    assert.equal(view.channel[0].cpc, laterDays.length ? "100" : null);
  }
  const zero = read([delivery(monday), day(monday, [])]);
  assert.deepEqual(shares(zero.product, monday), {Unknown: ["0", "100"]});
  assert.equal(zero.channel[0].click, "0");
});

test("the product allocation conserves every cent", () => {
  const view = read([{...delivery(monday), klaviyo_monthly_estimate: "1.20"},
    day(monday, [click(monday, "101", "1"), click(monday, "102", "1"), click(monday, null, "1")])]);
  assert.deepEqual(shares(view.product, monday), {"101": ["1", "0.01"], "102": ["1", "0.01"], Unknown: ["1", "0.02"]});
  assert.equal(view.channel[0].spend, "0.04");
});

test("prior Campaign and current Flow share only Wednesday's email pool without a new Campaign delivery", () => {
  const prior = {...delivery(tuesday), campaign_type:"campaign", root_entity_id:"c1",
    channel_type:"campaign_message", channel_id:"m1", root_entity_name:"Silver", klaviyo_monthly_estimate:"90"};
  const current = {...delivery(wednesday), klaviyo_monthly_estimate:"90"};
  const campaignClick = {sendDate:tuesday, messageId:"m1", productId:"102", productTitle:"Silver Necklace",
    message:{campaignId:"c1", campaignType:"campaign", campaign:"Silver", channel:"Email"}, clicks:"10"};
  const today = day(wednesday,[campaignClick,click(wednesday,"101","20")]);
  today.klaviyo_monthly_estimate = "90";
  const history = [prior,day(tuesday,[{...campaignClick, productId:"101", productTitle:"Silver Bracelet",clicks:"10"}])];
  const before = read(history);
  const combined = read([...history,current,today]);
  assert.deepEqual(combined.product.filter(r=>r.businessDate===tuesday),before.product);
  assert.deepEqual(combined.channel.filter(r=>r.businessDate===tuesday),before.channel);
  for (const result of [read([current,today]),combined]) {
    assert.equal(result.product.find(r=>r.businessDate===wednesday && r.productId==="102").conversionProductName,"Silver Necklace");
    for (const level of ["product","channel"]) {
      const actual=result[level].filter(r=>r.businessDate===wednesday && r.click!=null)
        .map(r=>[r.channelId,r.click,r.spend,r.cpc]).sort();
      assert.deepEqual(actual,[["m1","10","1","0.1"],["message-1","20","2","0.1"]]);
    }
  }
});

test("K04 Tuesday Flow send, Wednesday click and Friday sale use separate dates", () => {
  const sent = "2026-12-15", clicked = "2026-12-16", purchased = "2026-12-18";
  const send = {...delivery(sent), klaviyo_monthly_estimate:"90", sales_value:"60"};
  const sale = {...sales, business_date:purchased, sales_value:"60", quantity_ordered:"1",
    intent_counts:{send_date:sent, purchase:"1", conversion_in_range:true}};
  const late = day(clicked,[{...click(sent,"101","1"),productTitle:"Silver Necklace",
    message:{campaignId:"flow-1",campaignType:"flow",campaign:"Flow",channel:"Email"}}]);
  late.klaviyo_monthly_estimate="90";
  const initial = [send,day(sent,[click(sent,"102","10")])];
  const before = read(initial);
  const after = read([...initial,late,sale]);
  assert.deepEqual(shares(before.product,sent)["102"],["10","3"]);
  assert.deepEqual(shares(after.product,sent)["102"],["10","3"]);
  assert.deepEqual(shares(after.product,clicked),{"101":["1","3"]});
  const necklace = after.product.find(r=>r.businessDate===sent && r.productId==="101");
  assert.deepEqual([necklace.sales,necklace.quantityOrdered,necklace.click,necklace.spend],["60","1","0","0"]);
  assert.deepEqual(after.channel.map(r=>[r.businessDate,r.click,r.spend,r.sales]),
    [[sent,"10","3","60"],[clicked,"1","3",null]]);
  assert.deepEqual(read([late]).product,after.product.filter(r=>r.businessDate===clicked));
  const events = projectShopifyConversionsDraft(summarizeConversions(after.product,after.channel),{includeIntent:false});
  for (const level of ["product","channel"]) {
    const activity = events[level].filter(event=>event.businessDate===clicked);
    assert.equal(activity.length,1);
    const {product, channel, click_count, spend_amount} = activity[0].attributes;
    assert.deepEqual([product,channel,click_count,spend_amount],["Silver Necklace","Email",1,300]);
    assert.deepEqual(events[level].filter(e=>e.attributes.sales_amount>0)
      .map(e=>[e.businessDate,e.attributes.sales_amount]),[[sent,6000]]);
  }
});
