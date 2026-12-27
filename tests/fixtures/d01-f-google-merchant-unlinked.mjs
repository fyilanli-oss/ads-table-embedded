// Isolated D01 F harness: setup-stop with Google token quota route. Run replacement and empty separately.
import './guard.cjs'

import '@shopify/shopify-api/adapters/node'
import {fresh,root,cfg} from './db.mjs'
import {make} from './fixture.mjs'
import {setup} from './setup-stop.mjs'
import pg from 'pg'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {SHOPIFY_PERMISSION_SCOPES_QUERY} from './main/app/lib/shopify/permission-scope-protocol.server.js'

import {createGoogleDailyRefreshExecution} from './main/app/lib/refresh/google-daily-refresh.server.js'

import {setup as ui} from './flow.mjs'
const mode=process.argv[2]
assert(['replacement','empty'].includes(mode))
assert(!process.env.RESUME)
const linked=mode==='replacement'?['97']:[]
const Original=pg.Pool
async function audit(p){
const h=await fresh(),q=h.read,events=[],report={provider:p,events},db=(await q('select current_database() d'))[0].d
const counts=async()=> (await q('select (select count(*) from identity.product_identity_mappings) mappings,(select count(*) from identity.source_rule_versions) rules,(select count(*) from evidence.source_batches) batches,(select count(*) from evidence.source_pages) pages,(select count(*) from analytics.cpd_product_performance_facts) performance,(select count(*) from analytics.cpd_product_sales_facts) sold,(select count(*) from analytics.pd_facts) pd'))[0]
try{
let x=await make(p)
const owner=await setup(h,x,p)

h.ephemeralKey=Buffer.from(x.environment.ADSTABLE_PROVIDER_TOKEN_ENCRYPTION_KEY_V1,'base64url')
// Both synthetic clients must use the same Ads account as the daily job.
const {three}=await import('./G.mjs')
three[0]=owner.accountId
const screen=await ui(h)

await screen.a.login()
screen.a.grants.add('read_products')
const state=async()=>({accounts:await q("select id,provider_account_id,connection_id from integrations.provider_accounts order by id"),bindings:await q("select * from integrations.reporting_account_bindings order by id"),connection:await q("select id,lifecycle_status from integrations.provider_connections")})
const before=await screen.view()
report.initial=await state()
report.beforeCard=before.google
console.log('before',before.google)
assert.equal(before.google.view,"connected")

assert.deepEqual(await q("select job_id from operations.refresh_work_stops"),[])
report.owner=owner;report.day=x.plan.target.window.from;report.before=await counts()
const {shopDomain,shopId}=owner,shop={id:shopId,myshopifyDomain:shopDomain}
pg.Pool=class extends Original{
constructor(config){
let role=new URL(config.connectionString).username.split('.')[0]
assert.match(role,/^adstable_[a-z_]+$/)
super({...cfg,database:db,options:'-c role='+role,max:config.max})
}}
async function fetchFn(url,init){
const u=new URL(url)
if(u.hostname!==shopDomain){
let event={host:u.hostname,path:u.pathname};events.push(event)
if(u.hostname==="googleads.googleapis.com"){
 assert.match(u.pathname,/customers\/123\/googleAds:search$/)
 assert.match(JSON.parse(init.body).query,/FROM product_link/)
 return Response.json({results:linked.map(id=>({productLink:{resourceName:'customers/123/productLinks/'+id,productLinkId:id,type:'MERCHANT_CENTER',merchantCenter:{merchantCenterId:id}}}))})
}
assert.equal(u.hostname,'partners.shopify.com')
return x.options.fetchFn(url,init)
}
assert.equal(JSON.parse(init.body).query,SHOPIFY_PERMISSION_SCOPES_QUERY)
const data={shop,currentAppInstallation:{id:'gid://shopify/AppInstallation/42',accessScopes:[{handle:'read_products'}]}}
return Response.json({data,extensions:{cost:{requestedQueryCost:5,actualQueryCost:4,throttleStatus:{maximumAvailable:1000,currentlyAvailable:996,restoreRate:50}}}})
}
const options={environment:x.environment,fetchFn,operationId:x.plan.target.operationId,deliver:async({receipt})=>{report.deliveryStub=receipt;return true}}
const run=createGoogleDailyRefreshExecution(options)
try{report.result=await run.run()}finally{await run.close()}

pg.Pool=Original
const stops=await q("select s.reason,s.state,s.account_id,s.fence,r.status from operations.refresh_work_stops s join operations.refresh_runs r using(workspace_id,install_generation,provider,account_id,job_id,fence) where s.provider='google_ads'")
console.log('result',report.result?.status,report.result?.reason,stops)
const after=await screen.view()
console.log('after',after.google,after.text.slice(0,320))
report.stops=stops;report.final=await state()
assert.equal(after.google.view,"connected")
assert.equal(after.google.binding.merchant.id,'99')
assert.match(after.text,/The selected Merchant Center is no longer linked/)
assert.deepEqual(report.initial,report.final)
assert.equal(events.filter(e=>e.host==='googleads.googleapis.com').length,1)
assert.equal(report.result.reason,'merchant_target_not_linked')
assert(!report.deliveryStub)
report.after=await counts()
assert.deepEqual(report.before,report.after)
assert.equal(stops[0].status,'paused')
assert.equal(stops[0].state,'paused')
assert.equal(stops[0].reason,'authority_check_failed_after_request')
assert.equal(report.result.reservationMayExist,false)
const g=screen.fx.G
g.keys.set(x.f.f.token.access_token,1)
g.settings.links={'123':linked}
if(!linked.length){
 const missing=await screen.a.action({requestId:crypto.randomUUID(),feature:'google_ads',intent:'permission_list_merchants'})
 assert.equal(missing.merchantError,'merchant_missing')
 assert.equal((await screen.view()).google.binding.merchant.id,'99')
 g.settings.links['123']=['97']
}
const list=await screen.act('G','list_merchants')
console.log('list',list.stage)
assert.equal(list.stage,'change_merchant')
assert.deepEqual(list.selection.accounts.map(a=>a.id),['97'])
const b=after.google.binding
const result=await screen.act('G','change_merchant',{connectionId:b.connectionId,version:b.version,selectionId:b.merchant.selectionId,merchantId:'97'})
report.switched=(await screen.view()).google
console.log('selection',result.stage,report.switched.binding)
assert.equal(result.stage,'reporting_selected')
assert.equal(report.switched.binding.merchant.id,'97')
assert.equal(report.switched.reporting,before.google.reporting)
assert.doesNotMatch((await screen.view()).text,/The selected Merchant Center is no longer linked/)
fs.writeFileSync('proof/daily-stop-'+mode+'.json',JSON.stringify(report,null,2))
}finally{pg.Pool=Original;await h.close()}
}
try{await audit('google_ads')}finally{await root.end()}
