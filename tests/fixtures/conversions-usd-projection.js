import {projectGoogleConversionFacts as google} from '../../app/lib/reporting/google-product-conversions.server.js';
import {projectOtherConversionFacts as kl} from '../../app/lib/reporting/meta-klaviyo-conversions.server.js';
import {summarizeConversions as sum} from '../../app/lib/reporting/conversion-metrics.server.js';
import {projectShopifyConversionsDraft as draft} from '../../app/lib/reporting/shopify-conversions-draft.server.js';

// Isolate the reporting layer. These inputs model the SQL read shape.
// No database, raw collection or provider attribution is claimed here.
export function projectUsdSample(d) {
const g=[],k=[],s=String,product=v=>d.products.find(x=>x.ref===v),usd=n=>s(n/1e6);
const base=(date,platform)=>({business_date:date,platform,source_currency:d.currency,source_timezone:d.timezone,source_completeness:'complete',channel_resolution:'verified'})
const dim=(c,id)=>({...base(c.date,'google_ads'),campaign_type:c.type,root_entity_id:c.campaignId,root_entity_name:c.campaign,channel_type:id?(c.type==='PERFORMANCE_MAX'?'asset_group':'ad_group'):null,channel_id:id,channel_resolution:id?'verified':'unresolved'})
for(let c of d.googleChannels){
let h=dim(c,c.channelId);
g.push({...h,table_name:'channel_intent',channel_name:c.channel});
if(c.type==='SEARCH')g.push({...h,table_name:'pd_facts',catalog_evidence:{basis:c.feed?'google_search_campaign_feed':'google_ad_product_data',businessDate:c.observedOn,usesProductCatalog:c.feed},sales_value:s(c.salesUSD),ad_click:s(c.click),spend_value:usd(c.costMicros)})}
function offer(r,v){
const p=product(v),c=d.googleChannels.find(x=>x.date===r.date&&x.campaignId===r.campaignId),membership=[...new Set(d.googleTraffic.filter(t=>t.date===r.date&&t.campaignId===r.campaignId&&t.offer===(r.advertised??v)).map(t=>t.channelId))],id=c.type==='PERFORMANCE_MAX'?(membership.length===1?membership[0]:null):r.channelId;
return {...dim(c,id),product_context:{merchant_id:'900',feed_label:'US',language:'en'},verified_shopify_product_id:'gid://shopify/Product/'+p.productId,verified_shopify_product_title:p.title}}
for(let t of d.googleTraffic)g.push({...offer(t,t.offer),table_name:'cpd_product_performance_facts',native_product_id:t.offer,ad_click:s(t.click),spend_value:usd(t.costMicros)})
for(let r of d.googleCart)g.push({...offer(r,r.sold),table_name:'cpd_product_sales_facts',native_sold_product_id:r.sold,sales_quantity:s(r.units),quantity_ordered:s(r.units),sales_value:usd(r.revenueMicros)})
for(let m of d.messages){
let kind=m.kind.toLowerCase(),h={...base(m.sendDate,'klaviyo'),root_entity_id:m.campaignId,root_entity_name:m.campaign,campaign_type:kind,channel_type:kind+'_message',channel_id:m.messageId,klaviyo_medium:m.medium}
k.push({...h,table_name:'channel_intent',channel_name:m.channel})
for(let v of m.variations.length?m.variations:[m]){
let orders=d.orders.filter(o=>o.sendDate===m.sendDate&&o.messageId===m.messageId&&(!m.variations.length||o.variation===v.id))
k.push({...h,table_name:'pd_facts',sales_quantity:s(orders.length),sales_value:s(orders.flatMap(o=>o.items).reduce((a,p)=>a+p.units*p.unitUSD,0)),...(m.medium==='email'?{klaviyo_email_delivered:s(v.delivered??m.emailDelivered),klaviyo_monthly_estimate:d.monthlyEmailPlan}:{spend_value:s(v.mobileUSD)})})
}}
for(let o of d.orders)for(let [n,i] of o.items.entries()){
let m=d.messages.find(x=>x.messageId===o.messageId&&x.sendDate===o.sendDate),p=product(i.ref),proof={product_id:p.productId,variant_id:p.variantId},kind=m?.kind.toLowerCase()??null,open=o.attribution==='open',organic=o.attribution==='organic'
k.push({...base(o.purchaseDate,'klaviyo'),table_name:'cpd_product_sales_facts',root_entity_id:o.campaignId,root_entity_name:m?.campaign??null,campaign_type:kind,channel_type:open||organic?null:kind+'_message',channel_id:open?null:o.messageId,channel_resolution:open||organic?'unresolved':'verified',native_sold_product_id:p.productId,product_context:{...proof,shopify_sale_product:{...proof,product_title:p.title}},quantity_ordered:s(i.units),sales_value:s(i.units*i.unitUSD),intent_counts:organic?{attribution_reason:'attribution_not_observed'}:{send_date:o.sendDate,...(open?{open_sale:{campaignId:o.campaignId,messageId:o.messageId},open_purchase:'1'}:{purchase:n?'0':'1'})}})}
for(let day=12;day<=18;day++)for(let medium of ['email','sms','whatsapp']){
let date='2026-12-'+day,rows=d.links.filter(l=>l.clickDate===date&&d.messages.find(m=>m.messageId===l.messageId&&m.sendDate===l.sendDate).medium===medium).map(l=>({sendDate:l.sendDate,messageId:l.messageId,productId:product(l.ref)?.productId??null,productTitle:product(l.ref)?.title??null,clicks:s(l.clicks)}))
for(let at=0;at<Math.max(rows.length,1);at+=50) {
  k.push({...base(date,'klaviyo'),table_name:'klaviyo_link_clicks',coverage:'complete',klaviyo_medium:medium,rows:rows.slice(at,at+50)})
}}
let report={};
for(let [key,view] of [['google',google(g)],['klaviyo',kl('klaviyo',k)]]){
const summary=sum(view.product,view.channel),events=draft(summary,{includeRowKeys:true,...(key==='klaviyo'?{includeIntent:false}:{})})
report[key]={summary,events,days:{},facts:key==="google"?g:k}
for(let date of new Set(view.channel.map(v=>v.businessDate))){
let {totals}=sum(view.product.filter(v=>v.businessDate===date),view.channel.filter(v=>v.businessDate===date))
report[key].days[date]=totals
}}
return report;
}
