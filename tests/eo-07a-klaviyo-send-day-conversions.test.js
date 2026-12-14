import assert from "node:assert/strict";
import test from "node:test";
import {summarizeConversions} from "../app/lib/reporting/conversion-metrics.server.js";
import {projectOtherConversionFacts} from "../app/lib/reporting/meta-klaviyo-conversions.server.js";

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

test("Klaviyo allocates late clicks to their send day and preserves both report totals", () => {
  const view = read([delivery(monday), delivery(tuesday), sales, ...evidence]);
  assert.deepEqual(shares(view.product, monday), {"101": ["1", "20"], "102": ["3", "60"], Unknown: ["1", "20"]});
  assert.deepEqual(shares(view.product, tuesday), {"101": ["2", "100"], Unknown: [null, null]});
  const lotus = view.product.find(row => row.businessDate === monday && row.productId === "101");
  assert.equal(lotus.quantityOrdered, "2");
  assert.equal(lotus.sales, "120");
  assert.equal(lotus.cpc, "20");
  assert.equal(lotus.roas, "6");
  assert.deepEqual(view.channel.map(row => [row.click, row.spend, row.purchase]), [["5", "100", "1"], ["2", "100", "1"]]);
  const {totals} = summarizeConversions(view.product, view.channel);
  assert.equal(totals.product[0].spend, "200");
  assert.equal(totals.channel[0].spend, "200");
});

test("a Monday-only report uses Tuesday's clicks on Monday's send", () => {
  const view = read([delivery(monday), ...evidence]);
  assert.equal(view.channel.length, 1);
  assert.deepEqual(shares(view.product, monday), {"101": ["1", "20"], "102": ["3", "60"], Unknown: ["1", "20"]});
});

test("missing click coverage or unresolved send dates preserve channel spend without guessing", () => {
  const mondayClicks = evidence[0];
  for (const laterDays of [
    [],
    [day(tuesday, [], "partial")],
    [day(wednesday, [])],
    [day(tuesday, [click(null, "102", "2")])],
  ]) {
    const view = read([delivery(monday), sales, ...(laterDays.length ? [mondayClicks, ...laterDays] : [])]);
    assert.deepEqual(shares(view.product, monday), {"101": [null, null], Unknown: [null, "100"]});
    assert.equal(view.channel[0].spend, "100");
    assert.equal(view.channel[0].cpc, null);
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
