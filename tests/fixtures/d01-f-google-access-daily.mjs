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
assert(["partners.shopify.com","googleads.googleapis.com","merchantapi.googleapis.com"].includes(u.hostname))
return x.options.fetchFn(url,init)
}
const {query,variables}=JSON.parse(init.body)
if(restored && query.includes("productVariant(")){
 const pid=variables.productId.split('/').at(-1),vid=variables.variantId.split('/').at(-1)
 assert.equal(({123:'456',124:'457'})[pid],vid)
 const product={id:variables.productId,legacyResourceId:pid,title:pid==='123'?'Silver Necklace':'Silver Earring'}
 return Response.json({data:{shop,product,productVariant:{id:variables.variantId,legacyResourceId:vid,product}},
  extensions:{cost:{requestedQueryCost:8,actualQueryCost:5,throttleStatus:{maximumAvailable:1000,currentlyAvailable:995,restoreRate:50}}}})
}
assert.equal(query,SHOPIFY_PERMISSION_SCOPES_QUERY)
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
 assert.match(after.text,/Google denied access to products.*Check status/)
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
const b=after.google.binding
const check=()=>screen.a.action({requestId:crypto.randomUUID(),feature:'google_ads',intent:'permission_check_merchant_products',
 connectionId:b.connectionId,version:String(b.version),selectionId:b.merchant.selectionId,merchantId:b.merchant.id})
if(ads){
 await check()
 assert.equal((await q("select state from operations.refresh_work_stops"))[0].state,'paused')
 assert.match((await screen.view()).text,/Check access to your Reporting Account/)
}
if(mode==='recovery'){
 const g=screen.fx.G
 g.keys.set(x.f.f.token.access_token,1)
 g.settings.links={'123':['99']}
 const productChecks=()=>g.http.filter(e=>e.host==='merchantapi.googleapis.com' && e.path==='/products/v1/accounts/99/products').length
 const initialChecks=productChecks()
 g.settings.denied=true
 const denied=await check()
 console.log('still denied',denied.kind,denied.stage,denied.merchantError)
 assert.equal(denied.merchantError,'merchant_denied')
 assert.equal(productChecks(),initialChecks+1)
 assert.equal((await q("select state from operations.refresh_work_stops"))[0].state,'paused')
 assert.match((await screen.view()).text,/Google denied access to products/)
 g.settings.denied=false
 const quota=()=>q("select o.stopped,d.stopped as held from operations.api_quota_operations o join operations.api_quota_failure_bindings b using(operation_key) join operations.api_quota_failure_domains d on d.id=b.domain_id where o.provider='google_ads'")
 const blocked=await quota()
 assert.equal(blocked.filter(v=>v.stopped).length,1)
 assert(blocked.every(v=>v.held))
 const debits=()=>q("select attempt_id,policy_id,units,settled from operations.api_quota_debits join operations.api_quota_operations using(operation_key) where provider='google_ads' order by attempt_id,policy_id")
 const charged=await debits()
 assert(charged.length)
 const resumed=await check()
 assert.equal(productChecks(),initialChecks+2)
 assert.deepEqual(await debits(),charged)
 console.log('checked',resumed.kind,resumed.stage,resumed.merchantError)
 assert.equal(resumed.stage,'reporting_selected')
 assert.equal((await q("select state from operations.refresh_work_stops"))[0].state,'resolved')
 assert((await quota()).every(v=>!v.stopped&&!v.held))
 assert.deepEqual((await screen.view()).google,before.google)
 restored=true
 pg.Pool=IsolatedPool
 // A fresh job uses a new operation ID. The original job remains paused in history.
 x.plan.target.operationId=crypto.randomUUID()
 x.setPlan()
 const next=createGoogleDailyRefreshExecution({...options,operationId:x.plan.target.operationId})
 try{report.recovery=await next.run()}finally{await next.close();pg.Pool=Original}
 const recovered=await screen.view()
 console.log('recovery',report.recovery.status,report.recovery.reason,recovered.google)
 assert.deepEqual(recovered.google,before.google)
 assert.doesNotMatch(recovered.text,/Google denied access to products/)
 console.log('next job',events.slice(-4),await counts())
 assert(events.filter(e=>e.host==='merchantapi.googleapis.com').length>1)
 assert.equal(report.recovery.DatasetWritePerformed,true)
 assert.equal(report.recovery.status,'completed')
 assert(report.deliveryStub)
 report.afterRecovery=await counts()
 assert.equal(report.afterRecovery.performance,'2')
 assert.equal(report.afterRecovery.sold,'2')
}
fs.writeFileSync('proof/daily-stop-'+mode+'.json',JSON.stringify(report,null,2))
}finally{pg.Pool=Original;await h.close()}
}
try{await audit('google_ads')}finally{await root.end()}
