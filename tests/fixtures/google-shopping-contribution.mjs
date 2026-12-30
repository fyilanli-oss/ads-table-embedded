import assert from "node:assert/strict";
import {googleResponses} from "../../tools/eo07a-conversions-native-fixture.mjs";
import {googleDatasetNativeRows} from "./dataset-source-binding-fixture.js";

const goldBracelet = "shopify_US_1004_2005";
const silverBracelet = "shopify_US_1003_2004";
const silverEarring = "shopify_US_1005_2006";
const goldEarring = "shopify_US_1002_2003";
const lotus = "shopify_US_1006_2007";
const otherEarring = "shopify_US_1001_2001";

export function shoppingSample(account, date) {
  const r = googleResponses(account, date);
  const group = {id: "21", name: "Shopping Earrings"};
  const performance = n => ({impressions: String(100*n), clicks: String(5*n), costMicros: String(5000000*n)});
  const action = (count, value) => ({conversions: String(count), conversionsValue: String(value)});
  const offer = (row, productItemId) => ({...row, segments: {...row.segments, productItemId}, metrics: performance(1)});
  function sale(row, ad, sold, units, value) {
    const direct = ad === sold, n = String(units), amount = String(value*1000000);
    return {...row, segments: {...row.segments, productItemId: ad, productSoldItemId: sold},
      metrics: {unitsSold: n, revenueMicros: amount, allUnitsSold: n, allRevenueMicros: amount,
        leadUnitsSold: direct ? n : "0", leadRevenueMicros: direct ? amount : "0",
        crossSellUnitsSold: direct ? "0" : n, crossSellRevenueMicros: direct ? "0" : amount}};
  }
  const [shopping] = r.shopping_product_daily, [pmax] = r.pmax_product_daily;
  const [ad] = r.ad_group_channel_daily, [purchase] = r.shopping_ad_group_conversion_action_daily;
  const [listing] = r.pmax_product_group_aggregate_daily;
  return {responses: {...r,
    account_identity: googleDatasetNativeRows("account_identity", account),
    // Both Search campaigns sell a known item. Neither belongs in Contribution.
    search_cart_data_product_sales_daily: r.search_cart_data_product_sales_daily.map(row => ({
      ...row, segments: {...row.segments, productSoldItemId: goldBracelet},
    })),
    ad_group_channel_daily: [{...ad, metrics: performance(2)}, {...ad, adGroup: group, metrics: performance(1)}],
    shopping_ad_group_conversion_action_daily: [{...purchase, metrics: action(4, 315)},
      {...purchase, adGroup: group, metrics: action(1, 45)}],
    shopping_product_daily: [offer(shopping, goldBracelet), offer(shopping, silverBracelet),
      {...offer(shopping, silverEarring), adGroup: group}],
    shopping_cart_data_product_sales_daily: [
      sale(shopping, goldBracelet, goldBracelet, 2, 160),
      sale(shopping, goldBracelet, silverBracelet, 1, 50),
      sale(shopping, goldBracelet, silverEarring, 1, 45),
      sale(shopping, goldBracelet, goldEarring, 1, 60),
      sale({...shopping, adGroup: group}, silverEarring, silverEarring, 1, 45),
    ],
    pmax_asset_group_channel_daily: [{...r.pmax_asset_group_channel_daily[0], metrics: performance(2)}],
    pmax_asset_group_conversion_action_daily: [{...r.pmax_asset_group_conversion_action_daily[0], metrics: action(2, 50)}],
    pmax_product_daily: [offer(pmax, lotus), offer(pmax, otherEarring)],
    pmax_product_group_aggregate_daily: [lotus, otherEarring].map((value, i) => ({
      ...listing, assetGroupListingGroupFilter: {...listing.assetGroupListingGroupFilter,
        id: String(401+i), caseValue: {productItemId: {value}}},
      metrics: {...performance(1), leadUnitsSold: "1", leadRevenueMicros: i ? "40000000" : "10000000"},
    })),
    pmax_cart_data_product_sales_daily: [sale(pmax, lotus, lotus, 1, 10),
      sale(pmax, otherEarring, otherEarring, 1, 40)],
  }};
}

const names = {1001:"Silver Earring", 1002:"Gold Earring", 1003:"Silver Bracelet",
  1004:"Gold Bracelet", 1005:"Silver Earring", 1006:"Lotus Bracelet"};
const channels = {20:"Shopping Group", 21:"Shopping Earrings", 40:"PMax Group"};
const gid = id => "gid://shopify/Product/" + id;

export function verifyShopping(views, sent, missingSource = false) {
  // The missing Shopify parent is 1004. Ad Group 20 remains verified.
  const toUnits = missingSource ? 0 : 3;
  const toAmount = missingSource ? 0 : 15500;
  const differences = [];
  for (const {level, rows} of views) {
    const events = sent.filter(p => p.event_handle === "adstable-1." + level + "_ad_analysis_usd").map(p => p.attributes);
    const total = (list, key) => list.reduce((n, r) => n + r[key], 0);
    for (const [channel, count, from, to, sales, contribution] of [
      ["20",4+toUnits,5,toUnits,31500,toAmount], ["21",1,1,0,4500,0], ["40",2,2,0,5000,0], [null,7+toUnits,8,toUnits,41000,toAmount],
    ]) {
      const draft = rows.filter(r => !channel || r.dimensions.channel_id === channel).map(r => r.metrics);
      const old = events.filter(r => !channel || r.channel === channels[channel]);
      assert.deepEqual([total(old,"sales_delta"),total(old,"contribution_to_sales_amount")], [sales,contribution]);
      const observed = [draft.length,total(draft,"quantity_ordered_from"),total(draft,"quantity_ordered_to"),
        old.length,total(old,"ordered_quantity"),total(old,"contributed_quantity")];
      console.log(level, channel ?? "total", observed.join("/"));
      if (observed.join() !== [count,from,to,count,from,to].join()) differences.push([level,channel,observed]);
    }
    const shopping = rows.filter(r => r.dimensions.campaign_id === "10").map(r => r.metrics);
    const published = events.filter(e => e.campaign === "Shopping");
    assert.deepEqual([shopping.length, total(shopping,"quantity_ordered_from"), total(shopping,"quantity_ordered_to")],
      [5+toUnits,6,toUnits]);
    assert.deepEqual([published.length, total(published,"ordered_quantity"), total(published,"contributed_quantity"),
      total(published,"sales_delta"), total(published,"contribution_to_sales_amount")], [5+toUnits,6,toUnits,36000,toAmount]);
    for (const [source, ad, sold, units, value, target] of [
      ["20",1004,1004,2,16000,"20"], ["20",1004,1003,1,5000,"20"],
      ["20",1004,1005,1,4500,"21"], ["20",1004,1002,1,6000,null],
      ["21",1005,1005,1,4500,"21"], ["40",1006,1006,1,1000,"40"], ["40",1001,1001,1,4000,"40"],
    ]) {
      if (missingSource && ad === 1004) {
        const product = sold === ad ? "Unknown Product" : names[sold];
        const id = sold === ad ? null : gid(sold);
        const unknown = {interactivity:"Unknown", interacted_channel:"Unknown"};
        const hits = rows.filter(r => r.dimensions.channel_id === source && r.dimensions.product_id === id);
        assert.equal(hits.length, 1);
        assert.deepEqual(hits[0].dimensions, {
          platform:"Google", campaign_id:"10", campaign:"Shopping", channel_id:source, channel:channels[source],
          product_id:id, product, related_product_id:null, related_product:"Unknown", contribution_roles:"Unknown",
          ...(level === "channel" ? {...unknown, interacted_channel_id:null} : {}),
        });
        assert.deepEqual(hits[0].metrics, {quantity_ordered_from:units, quantity_ordered_to:0});
        assert.deepEqual(events.filter(e => e.channel === channels[source] && e.sold_product === product), [{
          platform:"Google", campaign:"Shopping", channel:channels[source], advertised_product:"Unknown",
          sold_product:product, sales_role:"Unknown", contribution_role:"Unknown",
          ...(level === "channel" ? unknown : {product_name:product}),
          ordered_quantity:units, contributed_quantity:0, sales_delta:value, contribution_to_sales_amount:0,
        }]);
        continue;
      }
      for (const from of ad === sold ? [true] : [true,false]) {
        const product = from ? sold : ad, related = from ? ad : sold;
        const role = from ? "Contribution From" : "Contribution To";
        const interaction = {interactivity: !target ? "Unknown" : target === source ? "Same Channel" : "Other Channels in Campaign",
          interacted_channel: !target ? "Unknown" : target === source ? "This Channel" : channels[target]};
        const common = {platform:"Google", campaign:source === "40" ? "PMax" : "Shopping", channel:channels[source]};
        const hit = rows.filter(({dimensions:d}) => d.product_id === gid(product) &&
          d.related_product_id === gid(related) && d.contribution_roles === role && d.channel_id === source);
        const old = events.filter(e => e.channel === channels[source] && e.advertised_product === names[ad]
          && e.sold_product === names[sold] && e.contribution_role === role);
        if (hit.length !== 1 || old.length !== 1) {
          differences.push([level,source,ad,sold,role,hit.length,old.length]);
          continue;
        }
        assert.deepEqual(hit[0].dimensions, {...common, campaign_id:source === "40" ? "11" : "10",
          channel_id:source, product_id:gid(product), product:names[product], contribution_roles:role,
          related_product_id:gid(related), related_product:names[related],
          ...(level === "channel" ? {...interaction,interacted_channel_id:target} : {})});
        assert.deepEqual(hit[0].metrics, {quantity_ordered_from:from ? units : 0, quantity_ordered_to:from ? 0 : units});
        assert.deepEqual(old[0], {...common, advertised_product:names[ad], sold_product:names[sold],
          sales_role:ad === sold ? "Direct" : "Cross Sell", contribution_role:role,
          ...(level === "channel" ? interaction : {product_name:names[product]}),
          ordered_quantity:from ? units : 0, contributed_quantity:from ? 0 : units,
          sales_delta:from ? value : 0, contribution_to_sales_amount:from ? 0 : value});
      }
    }
  }
  assert.deepEqual(differences, []);
}
