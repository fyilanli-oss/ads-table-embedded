import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {GOOGLE_CATALOG_USAGE_FAMILY} from "../app/lib/providers/google-reporting.server.js";

// Native rows for the four campaign paths in eo-07a-google-daily-refresh.test.js.
// The refresh clock determines the closed business day.
export function googleResponses(accountId,date) {
  const item = "shopify_US_123_456";
  const customer = {id:accountId}, segments = {date};
  const channel = (id,name,type,leaf,clicks,cost,units) => ({
    row:{customer,campaign:{id,name,advertisingChannelType:type},segments,...leaf},
    clicks:String(clicks),costMicros:String(cost*1000000),units:String(units),sales:String(units*10)});
  const shopping = channel("10","Shopping","SHOPPING",{adGroup:{id:"20",name:"Shopping Group"}},5,10,2);
  const pmax = channel("11","PMax","PERFORMANCE_MAX",{assetGroup:{id:"40",name:"PMax Group"}},10,15,3);
  const searches = ["81","91"].map((id,i)=>channel(i?"90":"80",i?"Search Plain":"Search Feed","SEARCH",
    {adGroup:{id,name:"Group "+id},adGroupAd:{ad:{id:i?"92":"82",name:"Ad "+id}}},i?3:2,i?6:4,i?2:1));
  const shoppingSetting = {merchantId:"99",feedLabel:"US"};
  const performance = c => ({...c.row,metrics:{impressions:"100",clicks:c.clicks,costMicros:c.costMicros}});
  const action = c => ({...c.row,segments:{date,conversionAction:"customers/"+accountId+"/conversionActions/1",
    conversionActionCategory:"PURCHASE"},metrics:{conversions:"1",conversionsValue:c.sales}});
  const offer = (c,sale=false) => {
    const search = c.row.campaign.advertisingChannelType === "SEARCH";
    const revenueMicros = c.sales+"000000";
    return {customer,campaign:c.row.campaign,...(c.row.adGroup ? {adGroup:c.row.adGroup} : {}),
      segments:{date,productMerchantId:"99",productFeedLabel:"US",productLanguage:"languageConstants/1000",
        ...(!search ? {productItemId:item} : {}),...(sale ? {productSoldItemId:item} : {})},
      metrics:sale ? {unitsSold:c.units,revenueMicros,...(!search ? {leadUnitsSold:c.units,leadRevenueMicros:revenueMicros,
        crossSellUnitsSold:"0",crossSellRevenueMicros:"0",allUnitsSold:c.units,allRevenueMicros:revenueMicros} : {})}
        : performance(c).metrics};
  };
  const responses = {
    campaign_context:[shopping,pmax,...searches].map(c=>({customer,campaign:{...c.row.campaign,
      ...(c===searches[1]?{feedTypes:[]}:{shoppingSetting,feedTypes:["MERCHANT_CENTER_FEED"]})}})),
    ad_group_channel_daily:[performance(shopping)],shopping_ad_group_conversion_action_daily:[action(shopping)],
    shopping_product_daily:[offer(shopping)],shopping_cart_data_product_sales_daily:[offer(shopping,true)],
    pmax_asset_group_channel_daily:[{...performance(pmax),campaign:{...pmax.row.campaign,shoppingSetting}}],
    pmax_asset_group_conversion_action_daily:[action(pmax)],
    pmax_product_daily:[offer(pmax)],pmax_cart_data_product_sales_daily:[offer(pmax,true)],
    pmax_product_group_aggregate_daily:[{...performance(pmax),campaign:{...pmax.row.campaign,shoppingSetting},
      assetGroupListingGroupFilter:{id:"401",type:"UNIT_INCLUDED",listingSource:"SHOPPING",caseValue:{productItemId:{value:item}}},
      metrics:{...performance(pmax).metrics,leadUnitsSold:pmax.units,leadRevenueMicros:pmax.sales+"000000"}}],
    search_ad_channel_daily:searches.map(performance),search_ad_conversion_action_daily:searches.map(action),
    search_cart_data_product_sales_daily:searches.map(c=>offer(c,true)),
    [GOOGLE_CATALOG_USAGE_FAMILY]:searches.map((c,i)=>({customer,campaign:c.row.campaign,
      segments:{date,adUsingProductData:i===0},metrics:{impressions:"100"}})),
  };
  return responses;
}

const input = JSON.parse(readFileSync(new URL("../tests/fixtures/Conversions-525-USD-01.json",import.meta.url)));
const daily = date => ({
  messages:input.messages.filter(m=>m.sendDate===date),
  links:input.links.filter(l=>l.clickDate===date),
  orders:input.orders.filter(o=>o.purchaseDate===date),
});
const product = ref => input.products.find(p=>p.ref===ref);
const urlFor = (owner, link) => "https://"+owner.shopDomain+link.link;
const metrics = {email:"Clicked Email",sms:"Clicked Text Message",whatsapp:"Clicked WhatsApp"};

export function klaviyoIdentity(owner,date="2026-12-12") {

  const shop = {id:owner.shopId,myshopifyDomain:owner.shopDomain};
  const catalog=new Map();
  for(const l of input.links.filter(l=>l.ref)){
    const {productId,title}=product(l.ref);
    if(!catalog.has(productId))catalog.set(productId,{id:"gid://shopify/Product/"+productId,
      legacyResourceId:productId,title,onlineStoreUrl:urlFor(owner,l).split("?")[0]});
  }
  const nodes=[...catalog.values()];
  return {owner,grantedScopes:["read_products"],maxPages:1,admin:{async graphql(query,{variables}){
    if (!variables.productId) return Response.json({data:{shop,products:{nodes,pageInfo:{hasNextPage:false,endCursor:null}}}});
    const parent=nodes.find(p=>p.id===variables.productId);
    assert.ok(parent);
    const variant=input.products.find(p=>p.productId===parent.legacyResourceId && "gid://shopify/ProductVariant/"+p.variantId===variables.variantId);
    assert.ok(variant);
    return Response.json({data:{shop,product:parent,productVariant:{id:variables.variantId,legacyResourceId:variant.variantId,product:parent}}});
  }}};
}

export function klaviyoResponse(endpoint,owner,day,date="2026-12-12") {
  const {messages,orders,links}=daily(date);
  const url=new URL(endpoint),filter=url.searchParams.get("filter")??"";
  assert.equal(url.origin,"https://a.klaviyo.com");
  const reply=(data,included)=>Response.json({data,included,links:{next:null}});
  if(url.pathname.includes("/accounts"))return reply([{type:"account",id:owner.accountId,attributes:{timezone:"UTC",preferred_currency:"USD"}}]);
  if(url.pathname==="/api/metrics"){
    const native=filter.includes("'Klaviyo'");
    return reply(Object.entries(native?metrics:{m0:"Placed Order",m1:"Added to Cart",m2:"Checkout Started",m3:"Ordered Product"})
      .map(([id,name])=>({type:"metric",id,attributes:{name,integration:{name:native?"Klaviyo":"Shopify"}}})));
  }
  if(url.pathname==="/api/events/opened13")return Response.json({
    data:{type:"event",id:"opened13",attributes:{datetime:day+"T10:00:00Z",event_properties:{
      $message:"mail13","$_cohort$message_send_cohort":Date.parse(day+"T09:00:00Z")/1000+":mail13"}},
      relationships:{metric:{data:{type:"metric",id:"open"}}}},
    included:[{type:"metric",id:"open",attributes:{name:"Opened Email",integration:{name:"Klaviyo"}}}]});
  if(url.pathname==="/api/campaigns/campaign13/relationships/campaign-messages")
    return reply([{type:"campaign-message",id:"mail13"}]);
  if(url.pathname.includes("values-reports")){
    const kind=url.pathname.includes("campaign")?"campaign":"flow";
    const results=messages.filter(m=>m.kind.toLowerCase()===kind).flatMap(m=>{
      const match=x=>x.messageId===m.messageId&&x.sendDate===date;
      const clicks=input.links.filter(match).reduce((a,l)=>a+l.clicks,0);
      // The sample has message totals. Supply two whole-number native click
      // counts for each A/B report without changing any message total.
      return (m.variations.length?m.variations:[null]).map((v,index)=>{
        const sales=input.orders.filter(o=>match(o)&&(!v||o.variation===v.id));
        return {groupings:{[kind+"_id"]:m.campaignId,[kind+"_name"]:m.campaign,[kind+"_message_id"]:m.messageId,
          [kind+"_message_name"]:m.channel,send_channel:m.medium,...(v?{variation:v.id,variation_name:v.id}:{})},statistics:{
          ...(m.emailDelivered==null?{text_message_spend:String(v?.mobileUSD??m.mobileUSD)}:{delivered:String(v?.delivered??m.emailDelivered)}),
          clicks:String(v?(index?Math.floor(clicks/2):Math.ceil(clicks/2)):clicks),conversions:String(sales.length),
          conversion_value:String(sales.flatMap(o=>o.items).reduce((s,i)=>s+i.units*i.unitUSD,0))}};
      });
    });
    return reply({type:kind+"-values-report",attributes:{results}});
  }
  assert.equal(url.pathname,"/api/events");
  const medium=Object.keys(metrics).find(k=>filter.includes("'"+k+"'"));
  if(medium){
    const groups=links.filter(l=>input.messages.find(m=>m.sendDate===l.sendDate&&m.messageId===l.messageId).medium===medium);
    const paged=date===input.pagination.clickDate&&medium===input.pagination.medium, second=url.searchParams.has("page[cursor]");
    const split=input.pagination.apiGroupCounts[0];
    const events=(paged?(second?groups.slice(split):groups.slice(0,split)):groups)
      .flatMap((l,n)=>Array.from({length:l.clicks},(_,i)=>({type:"event",id:medium+"-"+date+"-"+Number(second)+"-"+n+"-"+i,
        attributes:{datetime:day+"T12:00:00Z",event_properties:{$message:l.messageId,URL:urlFor(owner,l),
          "$_cohort$message_send_cohort":Date.parse(l.sendDate+"T09:00:00Z")/1000+":"+l.messageId}},
        relationships:{metric:{data:{type:"metric",id:medium}}}})));
    if(paged&&!second)return Response.json({data:events,links:{next:"https://a.klaviyo.com/api/events?page%5Bcursor%5D=second"}});
    return reply(events);
  }
  if(filter.includes("'m1'")||filter.includes("'m2'"))return reply([],[]);
  assert.ok(filter.includes("'m3'"));
  const included=[];
  return reply(orders.flatMap(o=>o.items.map((i,n)=>{
    const kind=input.messages.find(m=>m.messageId===o.messageId&&m.sendDate===o.sendDate)?.kind.toLowerCase();
    const id=o.id+"-"+n,attr={type:"attribution",id:"attr-"+id};
    if(kind)included.push({...attr,relationships:{[kind]:{data:{type:kind,id:o.campaignId}},
      ...(o.attribution==="open"?{"attributed-event":{data:{type:"event",id:"opened13"}}}:
        {[kind+"-message"]:{data:{type:kind+"-message",id:o.messageId}},
        ...(date==="2026-12-17"?{"attributed-event":{data:{type:"event",id:"email-2026-12-15-0-0-0"}}}:{})}),event:{data:{type:"event",id}}}});
    return {type:"event",id,attributes:{datetime:day+"T13:00:00Z",event_properties:{
      ProductID:product(i.ref).productId,"Variant ID":product(i.ref).variantId,OrderId:o.id,Quantity:String(i.units),$value:String(i.units*i.unitUSD)}},
      relationships:{metric:{data:{type:"metric",id:"m3"}},attributions:{data:kind?[attr]:[]}}};
  })),included);
}

export async function seedEmailPlan(client,owner,day){
  const result=await client.query(`insert into integrations.klaviyo_email_spend_periods
    (connection_id,account_id,workspace_id,install_generation,provider_account_id,source_currency,estimated_30_day_email_spend,effective_from)
    select connection_id,id,workspace_id,install_generation,provider_account_id,currency_code,$2,$3
    from integrations.provider_accounts where connection_id=$1`,[owner.connectionId,input.monthlyEmailPlan,day]);
  assert.equal(result.rowCount,1);
}

// 13 December: replay both channels where a traffic-only offer contributes
// to the Channel net. No purchase count is inferred from sold units.
// Independent Search-only control. Preserve the pinned three-day source unchanged.
export const searchOnlyDay = {
  googleChannels: [
    {date:"2026-12-15",campaignId:"8",campaign:"Lotus Search Feed",type:"SEARCH",feed:true,channelId:"81",channel:"Search A",click:6,costMicros:4000000,salesUSD:20},
    {date:"2026-12-15",campaignId:"9",campaign:"Lotus Search General",type:"SEARCH",feed:false,channelId:"91",channel:"Search B",click:4,costMicros:2000000,salesUSD:10},
  ],
  googleTraffic: [],
  googleCart: [
    {date:"2026-12-15",campaignId:"8",channelId:"81",sold:"L",units:2,revenueMicros:20000000},
    {date:"2026-12-15",campaignId:"9",channelId:"91",sold:"L",units:1,revenueMicros:10000000},
  ],
};

export function googleCostResponses(accountId,date,sampleDay="2026-12-13",full=false){
  const scenario=sampleDay==="2026-12-15"?searchOnlyDay:input;
  const responses={}, mappings=new Map(),customer={id:accountId};
  const add=(family,row)=>(responses[family]??=[]).push(row);
  const item=(ref,role,family)=>{
    const p=product(ref);
    if(!mappings.has(ref))mappings.set(ref,{...p,roles:new Map()});
    const roles=mappings.get(ref).roles;
    if(!roles.has(role))roles.set(role,family);
    return "shopify_US_"+p.productId+"_"+p.variantId;
  };
  const sum=(rows,key)=>String(rows.reduce((n,r)=>n+r[key],0));
  const campaigns=new Set();
  for(const c of scenario.googleChannels.filter(c=>c.date===sampleDay&&(full||["1","2"].includes(c.campaignId)))){
    const first=!campaigns.has(c.campaignId);
    campaigns.add(c.campaignId);
    const pmax=c.type==="PERFORMANCE_MAX",prefix=pmax?"pmax":"shopping";
    const channel={id:c.channelId,name:c.channel};
    const campaign={id:c.campaignId,name:c.campaign,advertisingChannelType:c.type,
      shoppingSetting:{merchantId:"99",feedLabel:"US"},feedTypes:["MERCHANT_CENTER_FEED"]};
    const base={customer,campaign,...(pmax?{}:{adGroup:channel})};
    const segments={date,productMerchantId:"99",productFeedLabel:"US",productLanguage:"languageConstants/1000"};
    const traffic=scenario.googleTraffic.filter(t=>t.date===c.date&&t.campaignId===c.campaignId&&t.channelId===c.channelId);
    const cart=scenario.googleCart.filter(r=>r.date===c.date&&r.campaignId===c.campaignId&&(pmax||r.channelId===c.channelId));
    if(!c.feed){delete campaign.shoppingSetting;campaign.feedTypes=[];}
    if(first)add("campaign_context",{customer,campaign});
    if(c.type==="SEARCH"){
      const segments={date},source={...base,adGroupAd:{ad:{id:"9"+c.channelId,name:c.channel}}};
      // This sample has only purchase conversions. Keep explicit zeros on the
      // traffic row, never manufacture an all-zero segmented action row.
      const totals=c.salesUSD==null?{}:{conversions:c.salesUSD===0?"0":"1",conversionsValue:String(c.salesUSD)};
      add("search_ad_channel_daily",{...source,segments,metrics:{impressions:"200",clicks:String(c.click),costMicros:String(c.costMicros),...totals}});
      add(GOOGLE_CATALOG_USAGE_FAMILY,{customer,campaign,segments:{date,adUsingProductData:c.feed},metrics:{impressions:"200"}});
      const cart=scenario.googleCart.filter(r=>r.date===c.date&&r.campaignId===c.campaignId);
      if(c.salesUSD>0)add("search_ad_conversion_action_daily",{...source,segments:{date,
        conversionAction:"customers/"+accountId+"/conversionActions/1",conversionActionCategory:"PURCHASE"},
        metrics:{conversions:"1",conversionsValue:String(c.salesUSD)}});
      for(const r of cart){
        const family="search_cart_data_product_sales_daily";
        add(family,{...base,segments:{date,productMerchantId:"99",productFeedLabel:"US",productLanguage:"languageConstants/1000",
          productSoldItemId:item(r.sold,"sold",family)},metrics:{unitsSold:String(r.units),revenueMicros:String(r.revenueMicros)}});
      }
      continue;
    }
    add(pmax?"pmax_asset_group_channel_daily":"ad_group_channel_daily",{...base,...(pmax?{assetGroup:channel}:{}),
      segments:{date},metrics:{clicks:sum(traffic,"click"),costMicros:sum(traffic,"costMicros")}});
    for(const [index,t] of traffic.entries()){
      const family=prefix+"_product_daily",productItemId=item(t.offer,"performance",family);
      const metrics={clicks:String(t.click),costMicros:String(t.costMicros)};
      // PMax reports offer traffic at campaign grain. Listing groups remain separate.
      const offerTraffic=pmax?scenario.googleTraffic.filter(x=>x.date===c.date&&x.campaignId===c.campaignId&&x.offer===t.offer):[t];
      if(t===offerTraffic[0])add(family,{...base,segments:{...segments,productItemId},metrics:{
        clicks:sum(offerTraffic,"click"),costMicros:sum(offerTraffic,"costMicros")}});
      if(pmax){
        const lead=offerTraffic.length>1?[]:cart.filter(r=>r.advertised===t.offer&&r.sold===t.offer);
        add("pmax_product_group_aggregate_daily",{...base,assetGroup:channel,segments:{date},
          assetGroupListingGroupFilter:{id:String(100*Number(c.channelId)+index+1),type:"UNIT_INCLUDED",listingSource:"SHOPPING",caseValue:{productItemId:{value:productItemId}}},
          metrics:{...metrics,leadUnitsSold:sum(lead,"units"),leadRevenueMicros:sum(lead,"revenueMicros")}});
      }
    }
    if(pmax&&!first)continue;
    for(const r of cart){
      const family=prefix+"_cart_data_product_sales_daily",lead=r.advertised===r.sold;
      const unitsSold=String(r.units),revenueMicros=String(r.revenueMicros);
      add(family,{...base,segments:{...segments,productItemId:item(r.advertised,"advertised",family),
        productSoldItemId:item(r.sold,"sold",family)},metrics:{unitsSold,revenueMicros,allUnitsSold:unitsSold,allRevenueMicros:revenueMicros,
        leadUnitsSold:lead?unitsSold:"0",leadRevenueMicros:lead?revenueMicros:"0",
        crossSellUnitsSold:lead?"0":unitsSold,crossSellRevenueMicros:lead?"0":revenueMicros}});
    }
  }
  return {responses,mappings:[...mappings.values()]};
}

export function googleMerchantFixture(accountId){
  const merchant={targetAccountId:"99",quotaAccountId:"98",apiVersion:"products/v1",bindingEpoch:1};
  const link={resourceName:`customers/${accountId}/productLinks/7`,productLinkId:"7",
    type:"MERCHANT_CENTER",merchantCenter:{merchantCenterId:merchant.targetAccountId}};
  const products=input.products.map(({productId,variantId})=>{
    const offerId=`shopify_US_${productId}_${variantId}`;
    return {offerId,name:"accounts/99/products/en~US~"+offerId,feedLabel:"US",contentLanguage:"en",dataSource:"accounts/99/dataSources/7"};
  });
  return {merchant,link,products};
}
