// Isolated D01 F harness: setup-stop with Google token quota route. Run ads, merchant and recovery separately. Recovery asserts the next job can read products.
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
assert(['ads','merchant','recovery'].includes(mode))
assert(!process.env.RESUME)
const ads=mode==='ads'
const Original=pg.Pool
async function audit(p){
const h=await fresh(),q=h.read,events=[],report={provider:p,events},db=(await q('select current_database() d'))[0].d
const counts=async()=> (await q('select (select count(*) from identity.product_identity_mappings) mappings,(select count(*) from identity.source_rule_versions) rules,(select count(*) from evidence.source_batches) batches,(select count(*) from evidence.source_pages) pages,(select count(*) from analytics.cpd_product_performance_facts) performance,(select count(*) from analytics.cpd_product_sales_facts) sold,(select count(*) from analytics.pd_facts) pd'))[0]
try{
let x=await make(p)
const owner=await setup(h,x,p)

h.ephemeralKey=Buffer.from(x.environment.ADSTABLE_PROVIDER_TOKEN_ENCRYPTION_KEY_V1,'base64url')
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
const IsolatedPool=pg.Pool=class extends Original{
constructor(config){
let role=new URL(config.connectionString).username.split('.')[0]
assert.match(role,/^adstable_[a-z_]+$/)
super({...cfg,database:db,options:'-c role='+role,max:config.max})
}}
let restored=false
async function fetchFn(url,init){
const u=new URL(url)
if(u.hostname!==shopDomain){
let event={host:u.hostname,path:u.pathname};events.push(event)
if(ads && u.hostname==="googleads.googleapis.com"){
 assert.match(u.pathname,/customers\/123\/googleAds:search$/)
 return Response.json({error:{code:403,status:"PERMISSION_DENIED",details:[{errors:[{errorCode:{authorizationError:"USER_PERMISSION_DENIED"}}]}]}},{status:403})
}
if(!ads && !restored && u.hostname==="merchantapi.googleapis.com")return Response.json({error:{code:403,status:"PERMISSION_DENIED"}},{status:403})
assert(["partners.shopify.com","googleads.googleapis.com"].includes(u.hostname))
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
if(ads)assert.deepEqual(after.google,before.google)
else {
 assert.equal(after.google.binding.merchant.id,before.google.binding.merchant.id)
 assert.match(after.text,/Google denied access to products/)
 assert.match((await screen.view()).text,/Google denied access to products/)
 assert.equal(stops[0].status,'paused')
 assert.equal(stops[0].reason,'provider_permission_denied')
 assert.equal(report.result.reservationMayExist,false)
}
assert.equal(after.text.includes("Check access to your Reporting Account"),ads)
assert.equal(report.final.bindings[0].google_access_denied,ads)
assert.deepEqual(report.initial.accounts,report.final.accounts)
assert.deepEqual(report.initial.connection,report.final.connection)
assert(!report.deliveryStub)
report.after=await counts()
for(const key of ['mappings','performance','sold','pd'])assert.equal(report.after[key],report.before[key])
if(ads){
 assert.equal(events.filter(e=>e.host==='googleads.googleapis.com').length,1)
 assert.deepEqual(report.after,report.before)
 assert.equal(stops[0].status,'paused')
 assert.equal(stops[0].reason,'provider_permission_denied')
 assert.equal(report.result.reason,'provider_permission_denied')
} else assert.equal(events.filter(e=>e.host==='merchantapi.googleapis.com').length,1)
if(mode==='recovery'){
 restored=true
 pg.Pool=IsolatedPool
 const next=createGoogleDailyRefreshExecution(options)
 try{report.recovery=await next.run()}finally{await next.close();pg.Pool=Original}
 const recovered=await screen.view()
 console.log('recovery',report.recovery.status,report.recovery.reason,recovered.google)
 assert.deepEqual(recovered.google,before.google)
 assert.doesNotMatch(recovered.text,/Google denied access to products/)
 assert(events.filter(e=>e.host==='merchantapi.googleapis.com').length>1)
}
fs.writeFileSync('proof/daily-stop-'+mode+'.json',JSON.stringify(report,null,2))
}finally{pg.Pool=Original;await h.close()}
}
try{await audit('google_ads')}finally{await root.end()}
