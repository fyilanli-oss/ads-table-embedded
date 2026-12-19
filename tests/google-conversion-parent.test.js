import assert from "node:assert/strict";
import test from "node:test";
import {projectGoogleIntent} from "../app/lib/reporting/channel-intent.server.js";
import {projectGoogleConversionFacts} from "../app/lib/reporting/google-product-conversions.server.js";
import {summarizeConversions} from "../app/lib/reporting/conversion-metrics.server.js";
import {projectShopifyConversionsDraft} from "../app/lib/reporting/shopify-conversions-draft.server.js";

import {datasetSourceBindingFixture} from "./fixtures/dataset-source-binding-fixture.js";
import {readStoredDatasetSources} from "../app/lib/database/dataset-source-reader.server.js";
import {projectStoredGoogleDataset} from "../app/lib/providers/stored-dataset-projection.server.js";

const parent = "gid://shopify/Product/123";
const names = {"20":"Shopping Bracelets","40":"Summer Bracelets","81":"Jewelry Search","82":"Brand Search"};
const day = "2026-12-10";
const variants = [
  ["shopify_US_123_456", "5", "10", "1", "2", "30"],
  ["shopify_US_123_457", "10", "20", "2", "3", "90"],
];

function normalFacts(twoSearchParents = false, pricing = null, twoCatalogParents = false) {
  const facts = [];
  for (const [campaign, group, type, catalog] of [
    ["10", "20", "SHOPPING", true], ["11", "40", "PERFORMANCE_MAX", true],
    ["12", "81", "SEARCH", true], ["13", "82", "SEARCH", false],
  ]) {
    const base = {
      campaign_type: type, business_date: day, root_entity_id: campaign, root_entity_name: type + " " + campaign,
      channel_id: group, channel_type: type === "PERFORMANCE_MAX" ? "asset_group" : "ad_group",
      channel_resolution: "verified", source_currency: "USD", source_timezone: "UTC", source_completeness: "complete",
    };
    facts.push({...base,table_name:"channel_intent",channel_name:names[group]});
    if (type === "SEARCH") facts.push({...base, table_name: "pd_facts", ad_click: "15", spend_value: "30",
      sales_quantity: "3", sales_value: pricing?.total ?? "120", catalog_evidence: {businessDate: day, usesProductCatalog: catalog,
        basis: catalog ? "google_search_campaign_feed" : "google_ad_product_data"}});
    if (!catalog && !twoSearchParents) continue;
    for (const [id, clicks, spend, purchase, units, sales] of variants) {
      const second = (type === "SEARCH" ? twoSearchParents : twoCatalogParents) && id.endsWith("_457");
      const offer = {...base, verified_shopify_product_id: second ? "gid://shopify/Product/124" : parent,
        verified_shopify_product_title: second ? "Silver Earring" : "Lotus Bracelet",
        product_context: {merchant_id: "99", feed_label: "US", content_language: "en"}};
      if (type !== "SEARCH") facts.push({...offer, table_name: "cpd_product_performance_facts", native_product_id: id,
        ...(type === "PERFORMANCE_MAX" ? {channel_resolution: "unresolved", channel_type: null, channel_id: null,
          pmax_spend_asset_group_id: group, pmax_click_asset_group_id: group, pmax_purchase_asset_group_id: group} : {}),
        catalog_evidence: {basis: "google_product_delivery", businessDate: day, usesProductCatalog: true},
        ad_click: clicks, spend_value: pricing?.offerSpend ?? spend, intent_counts: {add_to_cart: "4", checkout: "3", purchase,
          ...(type === "PERFORMANCE_MAX" ? {asset_group_id: group} : {})}, pmax_purchase_report: type === "PERFORMANCE_MAX"});
      facts.push({...offer, table_name: "cpd_product_sales_facts", native_sold_product_id: second ? "shopify_US_124_457" : id,
        sales_quantity: units, sales_value: type === "SEARCH" && pricing ? pricing.amount : sales});
    }
  }
  return facts;
}

function checkParents(facts) {
  const {product, channel} = projectGoogleConversionFacts(facts);
  const summary = summarizeConversions(product, channel);
  const measures = r => [r.click, r.spend, r.cpc, r.quantityOrdered, r.purchase, r.sales, r.salesAfterSpend, r.roas];
  const totals = ["15", "30", "2", "5", "3", "120", "90", "4"];
  assert.equal(product.length, 3);
  assert.equal(channel.length, 4);
  for (const id of ["20", "40", "81", "82"]) {
    const group = summary.channel.find(r => r.channelId === id);
    assert.deepEqual(measures(group), id === "82" ? ["15","30","2",null,"3","120","90","4"] : totals);
    assert.equal(group.products.length, id === "82" ? 0 : 1);
    if (id === "82") continue;
    const [item] = group.products;
    assert.equal(item.productId, parent);
    assert.deepEqual(measures(item), id === "81" ? [null,null,null,"5",null,"120",null,null] : totals);
  }
  const googleProductIntent = projectGoogleIntent(facts, {resolvePmaxIntentGroup: true}).product;
  const draft = projectShopifyConversionsDraft({...summary, googleProductIntent}, {includeRowKeys: true});
  assert.equal(draft.unmatchedProductIntent, undefined);
  assert.equal(draft.product.length, 3);
  assert.equal(draft.channel.length, 4);
  assert.deepEqual(draft.product.map(r => r.attributes.channel).sort(), [names["20"],names["40"],names["81"]].sort());
  assert.deepEqual(draft.channel.map(r => r.attributes.channel).sort(), Object.values(names).sort());
  for (const {attributes:a} of draft.channel) {
    assert.equal(a.product, a.channel === names["82"] ? "Unknown" : "Lotus Bracelet");
    assert.equal(a.quantity_ordered_count, a.channel === names["82"] ? undefined : 5);
  }
  assert.equal(new Set(draft.product.map(r => r.rowKey)).size, 3);
  for (const {attributes: a} of draft.product) {
    assert.deepEqual([a.product, a.quantity_ordered_count, a.sales_amount], ["Lotus Bracelet", 5, 12000]);
    if (a.channel !== names["81"]) assert.deepEqual([a.click_count, a.spend_amount, a.conversion_purchase_count,
      a.sales_after_spend_amount, a.purchase_count, a.add_to_cart_count, a.checkout_count], [15, 3000, undefined, 9000, 3, 8, 6]);
  }
  for (const {attributes: a} of draft.channel) {
    assert.deepEqual([a.click_count, a.spend_amount, a.purchase_count, a.sales_amount, a.sales_after_spend_amount],
      [15, 3000, undefined, 12000, 9000]);
  }
}

test("Google verified variants roll up once per parent and Channel in Shopping, PMax and Search", () => {
  checkParents(normalFacts());
});

test("Google verified Search parents keep distinct sales and one set of Channel metrics", () => {
  const facts = normalFacts(true);
  const {product, channel} = projectGoogleConversionFacts(facts);
  const summary = summarizeConversions(product, channel);
  const draft = projectShopifyConversionsDraft(summary, {includeRowKeys:true});
  assert.equal(new Set(draft.channel.map(event => event.rowKey)).size, 8);
  for (const name of [names["81"], names["82"]]) {
    const rows = grain => draft[grain].map(event => event.attributes).filter(row => row.channel === name);
    const [control, ...children] = rows("channel");
    assert.equal(control.product, "Channel only");
    assert.deepEqual([control.click_count, control.spend_amount, control.purchase_count,
      control.sales_after_spend_amount, control.sales_amount, control.quantity_ordered_count],
      [15, 3000, undefined, 9000, undefined, undefined]);
    assert.deepEqual(children, rows("product"));
    assert.deepEqual(children.map(a => [a.product, a.quantity_ordered_count, a.sales_amount]).sort(),
      [["Lotus Bracelet", 2, 3000], ["Silver Earring", 3, 9000]]);
    const group = summary.channel.find(r => names[r.channelId] === name);
    assert.deepEqual([group.quantityOrdered, group.sales, group.cpc, group.roas], ["5", "120", "2", "4"]);
  }
});

test("Google verified Search parents round independently on both levels without shifting cents", () => {
  for (const [amount, total, cents] of [["1.005", "2.01", 101], ["1.004", "2.008", 100]]) {
    const facts = normalFacts(true, {amount, total, offerSpend:"1.234567"}, true);
    const {product, channel} = projectGoogleConversionFacts(facts);
    const draft = projectShopifyConversionsDraft(summarizeConversions(product, channel));
    for (const name of [names["20"], names["40"]]) {
      for (const grain of ["product","channel"]) {
        const rows = draft[grain].map(e => e.attributes).filter(a => a.channel === name);
        assert.deepEqual(rows.map(a => a.spend_amount), [123,123]);
      }
    }
    for (const name of [names["81"], names["82"]]) {
      const byProduct = grain => draft[grain].map(event => event.attributes)
        .filter(row => row.channel === name && row.sales_amount != null)
        .map(row => [row.product, row.sales_amount]).sort();
      const items = byProduct("channel");
      assert.deepEqual(items.map(([name]) => name), ["Lotus Bracelet", "Silver Earring"]);
      assert.deepEqual(items, byProduct("product"));
      assert.deepEqual(items.map(([,value]) => value), [cents,cents]);
    }
  }
});

test("Google standard Purchase matching from encrypted Shopping and PMax sources with Search controls", async () => {
  const item = "shopify_US_123_456";
  for (const [type, options] of [
    ["SHOPPING", {googlePmaxPurchaseGroups: []}],
    ["PERFORMANCE_MAX", {shopifyMapping:true, googlePmaxChannel:true,
      googlePmaxDatedGroups:[{group:"40", item, clicks:"2", costMicros:"1234567"}],
      googlePmaxPurchaseGroups:[{group:"40", item, conversions:"1"}]}],
    ["SEARCH", {nonempty:false, googleSearchFeeds:[["MERCHANT_CENTER_FEED"]], googleSearchCartSale:true}],
    ["SEARCH", {nonempty:false, googleSearchFeeds:[], googleSearchCatalogUsage:[[false,"20"]]}],
  ]) {
    const source = await datasetSourceBindingFixture("google_ads", {...options, googleDailyReport:true,
      googleOfferId:item, googleProductLanguage:"languageConstants/1000", googleProductCarts:"2",
      googlePurchase:"1", googleProductPurchase:"1", googleSearchOrderCount:"1", googleSearchSalesValue:"20"});
    const bundle = await readStoredDatasetSources(source);
    const {rows} = projectStoredGoogleDataset(bundle);
    const matching = table => rows.filter(r => r.table === table && r.row.campaign_type === type).map(r => r.row);
    const sales = matching("cpd_product_sales_facts");
    const performance = matching("cpd_product_performance_facts");
    if (type === "SEARCH") {
      assert.equal(performance.length, 0);
      assert.equal(sales.length, options.googleSearchCartSale ? 1 : 0);
      assert.equal(matching("pd_facts").find(r => r.entity_id === "82").purchase, "1");
      continue;
    }
    assert.equal(performance.length, 1);
    assert.equal(sales.length, 1);
    const [offer] = performance;
    assert.equal(offer.native_product_id, item);
    assert.equal(offer.metric_extensions.purchase, "1");
    assert.equal(sales[0].sales_quantity, "2");
    assert.equal(sales[0].sales_value, "12.5");
    assert.equal(offer.click, "2");
    assert.equal(offer.spend_value, "1.234567");
    if (type === "PERFORMANCE_MAX") assert.equal(offer.provenance.pmax_purchase_asset_group.channelId, "40");
    else assert.equal(offer.channel_id, "20");
  }
});

test("Google standard Purchase stays in Intent and out of Shopping and PMax Conversions", () => {
  const facts = normalFacts(false, null, true);
  const {product, channel} = projectGoogleConversionFacts(facts);
  const intent = projectGoogleIntent(facts, {resolvePmaxIntentGroup:true});
  const summary = summarizeConversions(product, channel);
  const draft = projectShopifyConversionsDraft({...summary, googleProductIntent:intent.product,
    channelIntent:{google_ads:intent.channel}}, {includeRowKeys:true});
  for (const id of ["20","40"]) {
    const group = summary.channel.find(row => row.channelId === id);
    assert.deepEqual([group.click, group.spend, group.cpc, group.quantityOrdered, group.purchase,
      group.sales, group.salesAfterSpend, group.roas], ["15","30","2","5","3","120","90","4"]);
    const byName = grain => draft[grain].map(event => event.attributes).filter(row => row.channel === names[id]);
    const products = byName("product");
    assert.deepEqual(products.map(a => [a.product,a.click_count,a.spend_amount,a.quantity_ordered_count,
      a.conversion_purchase_count,a.sales_amount,a.sales_after_spend_amount]).sort(),
      [["Lotus Bracelet",5,1000,2,undefined,3000,2000],["Silver Earring",10,2000,3,undefined,9000,7000]]);
    const children = byName("channel");
    assert.equal(children.length, 2);
    assert.deepEqual(children.map(a => [a.product,a.click_count,a.spend_amount,a.quantity_ordered_count,
      a.purchase_count,a.sales_amount,a.sales_after_spend_amount]).sort(),
      [["Lotus Bracelet",5,1000,2,undefined,3000,2000],["Silver Earring",10,2000,3,undefined,9000,7000]]);
    assert.deepEqual(children.filter(a => a.intent_purchase_count != null)
      .map(a => [a.add_to_cart_count,a.checkout_count,a.intent_purchase_count]), [[8,6,3]]);
    assert.deepEqual(["click_count","spend_amount","quantity_ordered_count","sales_amount",
      "sales_after_spend_amount"].map(field => children.reduce((sum, a) => sum + (a[field] ?? 0), 0)),
      [15,3000,5,12000,9000]);
  }
});

test("Google standard zero delivery metrics stay numeric while unavailable product metrics stay absent", () => {
  // Shopping and PMax receive impressions without clicks. Search has paid
  // traffic, a confirmed zero on one ad group and a cart sale on the other.
  const facts = [];
  for (const [type,id,group] of [["SHOPPING","10","20"],["PERFORMANCE_MAX","11","40"],
    ["SEARCH","12","81"],["SEARCH","13","82"]]) {
    const base = {campaign_type:type, business_date:day, root_entity_id:id, root_entity_name:type+" "+id,
      channel_id:group, channel_type:type === "PERFORMANCE_MAX" ? "asset_group" : "ad_group",
      channel_resolution:"verified",source_currency:"USD",source_timezone:"UTC",source_completeness:"complete"};
    facts.push({...base,table_name:"channel_intent",channel_name:names[group]});
    const offer = {...base,verified_shopify_product_id:parent,verified_shopify_product_title:"Lotus Bracelet",
      product_context:{merchant_id:"99",feed_label:"US",content_language:"en"}};
    if (type !== "SEARCH") {
      facts.push({...offer,table_name:"cpd_product_performance_facts",native_product_id:variants[0][0],
        impression:"100",ad_click:"0",spend_value:"0",
        catalog_evidence:{basis:"google_product_delivery",businessDate:day,usesProductCatalog:true},
        ...(type === "PERFORMANCE_MAX" ? {channel_resolution:"unresolved",channel_type:null,channel_id:null,
          pmax_spend_asset_group_id:group,pmax_click_asset_group_id:group} : {})});
      continue;
    }
    const catalog = group === "81";
    facts.push({...base,table_name:"pd_facts",ad_click:"5",spend_value:"10",
      sales_quantity:catalog ? "1" : "0",sales_value:catalog ? "30" : "0",
      catalog_evidence:{businessDate:day,usesProductCatalog:catalog,
        basis:catalog ? "google_search_campaign_feed" : "google_ad_product_data"}});
    if (catalog) facts.push({...offer,table_name:"cpd_product_sales_facts",
      native_sold_product_id:variants[0][0],sales_quantity:"2",sales_value:"30"});
  }
  const projection = projectGoogleConversionFacts(facts);
  const summary = summarizeConversions(projection.product,projection.channel);
  const draft = projectShopifyConversionsDraft(summary,{includeIntent:false});
  assert.equal(draft.product.length,3);
  assert.equal(draft.channel.length,4);
  for (const grain of ["product","channel"]) {
    for (const id of ["20","40","81","82"]) {
      const row = summary[grain].find(r => r.channelId === id);
      const event = draft[grain].find(e => e.attributes.channel === names[id]);
      if (grain === "product" && id === "82") {
        assert.equal(row,undefined);
        assert.equal(event,undefined);
        continue;
      }
      const expected = id === "82" ? ["5","10","2",null,"0","-10","0"]
        : id !== "81" ? ["0","0",null,null,null,null,null]
        : grain === "product" ? [null,null,null,"2","30",null,null] : ["5","10","2","2","30","20","3"];
      assert.deepEqual([row.click,row.spend,row.cpc,row.quantityOrdered,row.sales,row.salesAfterSpend,row.roas],expected,grain+id);
      const a = event.attributes;
      assert.deepEqual([a.platform,a.campaign,a.product],["Google Ads",row.campaign,id === "82" ? "Unknown" : "Lotus Bracelet"]);
      for (const [key,index,scale] of [["click_count",0,1],["spend_amount",1,100],["quantity_ordered_count",3,1],
        ["sales_amount",4,100],["sales_after_spend_amount",5,100]]) {
        if (expected[index] == null) assert.ok(!Object.hasOwn(a,key),grain+id+key);
        else assert.equal(a[key],Number(expected[index])*scale,grain+id+key);
      }
    }
  }
});

test("Google standard Product Sales After Spend reconciles per product and day without assigning Search costs", () => {
  const facts = normalFacts(false, null, true);
  const expected = ["20","40"].flatMap(id => [
    [names[id],"Lotus Bracelet",3000,1000,2000],
    [names[id],"Silver Earring",9000,2000,7000],
  ]);
  for (const includeSearch of [false,true]) {
    const {product,channel} = projectGoogleConversionFacts(
      facts.filter(f => includeSearch || f.campaign_type !== "SEARCH"));
    const summary = summarizeConversions(product,channel);
    const draft = projectShopifyConversionsDraft(summary,{includeIntent:false});
    const rows = draft.product.map(({attributes:a}) =>
      [a.channel,a.product,a.sales_amount,a.spend_amount,a.sales_after_spend_amount]);
    const search = [[names["81"],"Lotus Bracelet",12000,undefined,undefined]];
    assert.deepEqual(rows.sort(),expected.concat(includeSearch ? search : []).sort());
    const ratios = r => [r.cpc,r.roas];
    assert.deepEqual(summary.totals.product.map(ratios),[includeSearch ? [null,null] : ["2","4"]]);
    assert.deepEqual(summary.totals.channel.map(ratios),[["2","4"]]);
    for (const r of summary.product) {
      assert.deepEqual(ratios(r),r.campaignType === "SEARCH" ? [null,null]
        : ["2",r.productId === parent ? "3" : "4.5"]);
    }
    for (const {attributes:a,coverage} of draft.product) {
      const covered = a.channel !== names["81"];
      assert.deepEqual([coverage.cpc,coverage.roas],[covered,covered],a.channel);
    }
    const net = includeSearch ? null : "180";
    assert.deepEqual(summary.totals.product.map(r => r.salesAfterSpend),[net]);
    assert.deepEqual(summary.charts.product.points.map(p => [p.businessDate,p.salesAfterSpend]),[[day,net]]);
  }
});

test("Google standard Channel Sales After Spend counts each product and Search spend once per day", () => {
  for (const twoSearchProducts of [false,true]) {
    const price = twoSearchProducts ? {amount:"45",total:"90"} : null;
    const {product,channel} = projectGoogleConversionFacts(normalFacts(twoSearchProducts,price,true));
    const summary = summarizeConversions(product,channel);
    const draft = projectShopifyConversionsDraft(summary,{includeIntent:false});
    assert.equal(summary.channel.length,4);
    assert.equal(draft.channel.length,twoSearchProducts ? 10 : 6);
    for (const id of ["20","40","81","82"]) {
      const search = id === "81" || id === "82";
      const sales = search && twoSearchProducts ? 90 : 120;
      const group = summary.channel.find(r => r.channelId === id);
      assert.deepEqual([group.click,group.spend,group.cpc,group.quantityOrdered,group.sales,group.salesAfterSpend,group.roas],
        ["15","30","2",id === "82" && !twoSearchProducts ? null : "5",String(sales),String(sales-30),String(sales/30)]);
      const rows = draft.channel.map(e => e.attributes).filter(a => a.channel === names[id]);
      const money = rows.map(a => [a.product,a.sales_amount,a.spend_amount,a.sales_after_spend_amount]).sort();
      const expected = !search
        ? [["Lotus Bracelet",3000,1000,2000],["Silver Earring",9000,2000,7000]]
        : twoSearchProducts
          ? [["Channel only",undefined,3000,6000],["Lotus Bracelet",4500,undefined,undefined],
            ["Silver Earring",4500,undefined,undefined]]
          : [[id === "81" ? "Lotus Bracelet" : "Unknown",12000,3000,9000]];
      assert.deepEqual(money,expected,id);
    }
    const daily = twoSearchProducts ? ["420","120","300"] : ["480","120","360"];
    assert.deepEqual(summary.totals.channel.map(r => [r.cpc,r.roas]),[["2",twoSearchProducts ? "3.5" : "4"]]);
    assert.deepEqual(summary.totals.channel.map(r => [r.sales,r.spend,r.salesAfterSpend]),[daily]);
    assert.deepEqual(summary.charts.channel.points.map(p => [p.businessDate,p.salesAfterSpend]),[[day,daily[2]]]);
  }
});

test("Google verified same offer in two PMax Asset Groups and both Search types on one day", async () => {
  const item = "shopify_US_123_456";
  const groups = ["40","41"].map((group,i) => ({group,item,units:"1",value:"10000000",
    costMicros:i ? "634567" : "600000",clicks:"1",conversions:"1"}));
  const source = await datasetSourceBindingFixture("google_ads",{
    nonempty:false,googleDailyReport:true,googleOfferId:item,googleProductLanguage:"languageConstants/1000",
    googlePmaxDatedGroups:groups,googlePmaxPurchaseGroups:groups,googleSearchCatalogUsage:[[true,"20"]],
    googlePurchase:"2",googleProductPurchase:"2",googleProductCarts:"2",
    googleSearchFeeds:[["MERCHANT_CENTER_FEED"]],googleSearchCartSale:true,googleSearchOrderCount:"1",
    googleSearchSalesValue:"20",googleExtraRows(family,account,date) {
      const customer = {id:account};
      const offer = {customer,campaign:{id:"10",name:"PMax",advertisingChannelType:"PERFORMANCE_MAX"},
        segments:{date,productMerchantId:"99",productFeedLabel:"US",productItemId:item,productLanguage:"languageConstants/1000"}};
      if (family === "pmax_product_daily") return [{...offer,metrics:{impressions:"6",clicks:"2",costMicros:"1234567"}}];
      if (family === "pmax_cart_data_product_sales_daily") return [{...offer,segments:{...offer.segments,productSoldItemId:item},
        metrics:{unitsSold:"2",revenueMicros:"20000000",leadUnitsSold:"2",leadRevenueMicros:"20000000",
          crossSellUnitsSold:"0",crossSellRevenueMicros:"0",allUnitsSold:"2",allRevenueMicros:"20000000"}}];
      if (family === "pmax_asset_group_channel_daily") return groups.map(g => ({
        customer,campaign:{id:"10",name:"PMax",advertisingChannelType:"PERFORMANCE_MAX",shoppingSetting:{merchantId:"99"}},
        assetGroup:{id:g.group,name:"Group "+g.group},segments:{date},
        metrics:{clicks:g.clicks,costMicros:g.costMicros,impressions:"3"}}));
      const campaign = {id:"90",name:"Search Noncatalog",advertisingChannelType:"SEARCH"};
      const base = {customer,campaign,segments:{date}};
      const ad = {...base,adGroup:{id:"91",name:"Search B"},adGroupAd:{ad:{id:"92",name:"Ad B"}}};
      switch (family) {
        case "search_campaign_catalog_usage_daily": return [{...base,segments:{date,adUsingProductData:false},metrics:{impressions:"40"}}];
        case "search_ad_channel_daily": return [{...ad,metrics:{impressions:"40",clicks:"3",costMicros:"3000000"}}];
        case "search_ad_conversion_action_daily": return [{...ad,segments:{date,conversionAction:"customers/123/conversionActions/1",
          conversionActionCategory:"PURCHASE"},metrics:{conversions:"1",conversionsValue:"30"}}];
        case "search_cart_data_product_sales_daily": return [{...base,adGroup:ad.adGroup,
          segments:{date,productMerchantId:"99",productFeedLabel:"US",productSoldItemId:item},
          metrics:{unitsSold:"3",revenueMicros:"30000000"}}];
        default: return [];
      }
    },
  });
  // Same-day synthetic capture clock, before the stored source is read.
  for (const {receipt} of source.envelopes.values()) Object.assign(receipt.manifest.googleDatasetRead,
    {observedAt:"2026-11-01T22:00:00.000Z",completedAt:"2026-11-01T22:01:00.000Z"});
  const {rows} = projectStoredGoogleDataset(await readStoredDatasetSources(source));
  // Local read model: simulate only the SQL projection and verified Shopify lookup.
  const facts = rows.map(({table,row:r}) => ({
    ...r,table_name:table,catalog_evidence:r.provenance.catalog_evidence,
    ...(table === "pd_facts" ? {channel_id:r.parent_entity_id,channel_type:r.parent_entity_type,
      channel_resolution:"verified",sales_value:r.purchase_value,sales_quantity:r.purchase} : {
      ad_click:r.click,pmax_click_asset_group_id:r.provenance.pmax_click_asset_group?.channelId,
      pmax_spend_asset_group_id:r.provenance.pmax_spend_asset_group?.channelId,
      ...((r.native_product_id ?? r.native_sold_product_id) === item
        ? {verified_shopify_product_id:parent,verified_shopify_product_title:"Lotus Bracelet"} : {})}),
  }));
  const {product,channel} = projectGoogleConversionFacts(facts);
  const summary = summarizeConversions(product,channel);
  const draft = projectShopifyConversionsDraft(summary,{includeIntent:false,includeRowKeys:true});
  const measures = r => [r.click,r.spend,r.cpc,r.quantityOrdered,r.sales,r.salesAfterSpend,r.roas];
  const byCampaign = (a,b) => a.campaignId.localeCompare(b.campaignId);
  assert.deepEqual(facts.filter(f => f.entity_type === "asset_group").map(f => f.entity_id).sort(),["40","41"]);
  assert.deepEqual(product.map(r => [r.productId,r.catalogUsage]).sort(),
    [[parent,"catalog"],[parent,"catalog"],[parent,"non_catalog"]]);
  assert.deepEqual([...summary.product].sort(byCampaign).map(measures),[
    ["2","1.234567","0.617284","2","20","18.765433","16.200012"],
    [null,null,null,"2","20",null,null],[null,null,null,"3","30",null,null]]);
  assert.deepEqual([...summary.channel].sort(byCampaign).map(r => [r.channelId,...measures(r)]),[
    [null,"2","1.234567",null,"2","20","18.765433",null],
    ["81","1","2","2","2","20","18","10"],["91","3","3","1","3","30","27","10"]]);
  for (const grain of ["product","channel"]) {
    assert.equal(draft[grain].length,3);
    assert.equal(new Set(draft[grain].map(e => e.rowKey)).size,3);
    const events = draft[grain].map(e => e.attributes);
    assert.ok(events.every(e => e.product === "Lotus Bracelet"));
    const sum = key => events.reduce((n,e) => n + (e[key] ?? 0),0);
    assert.deepEqual([sum("quantity_ordered_count"),sum("sales_amount")],[7,7000]);
    assert.equal(sum("spend_amount"),grain === "product" ? 123 : 623);
  }
  for (const grain of ["product","channel"]) {
    const channel = grain === "channel";
    const amounts = draft[grain].map(({attributes:a}) => [a.channel,a.click_count,a.spend_amount,
      a.quantity_ordered_count,a.sales_amount,a.sales_after_spend_amount]).sort();
    assert.deepEqual(amounts,[
      [channel ? "Asset Group belirsiz" : "Unknown",2,123,2,2000,1877],
      channel ? ["81",1,200,2,2000,1800] : ["81",undefined,undefined,2,2000,undefined],
      channel ? ["91",3,300,3,3000,2700] : ["91",undefined,undefined,3,3000,undefined],
    ].sort());
  }
});
