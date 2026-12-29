// Isolated D01 F harness: setup-stop with Google token quota route. Run invalid and temp separately.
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
assert(['invalid','temp','missing-content','missing-adwords'].includes(mode))
assert(!process.env.RESUME)
const temp=mode==='temp'
const Original=pg.Pool
async function audit(p){
const h=await fresh(),q=h.read,events=[],report={provider:p,events},db=(await q('select current_database() d'))[0].d
const counts=async()=> (await q('select (select count(*) from identity.product_identity_mappings) mappings,(select count(*) from identity.source_rule_versions) rules,(select count(*) from evidence.source_batches) batches,(select count(*) from evidence.source_pages) pages,(select count(*) from analytics.cpd_product_performance_facts) performance,(select count(*) from analytics.cpd_product_sales_facts) sold,(select count(*) from analytics.pd_facts) pd'))[0]
try{
let x=await make(p)
const issue=Date.now()-3700000
x.f.f.token={...x.f.f.token,scope_verified_at:new Date(issue).toISOString(),expires_at:new Date(issue+3600000).toISOString()}
const owner=await setup(h,x,p)

h.ephemeralKey=Buffer.from(x.environment.ADSTABLE_PROVIDER_TOKEN_ENCRYPTION_KEY_V1,'base64url')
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
if(u.hostname==="oauth2.googleapis.com"&&u.pathname==="/token"){
 assert.equal(new URLSearchParams(init.body).get("grant_type"),"refresh_token")
 if(mode.startsWith("missing-")){
  const scope=mode==="missing-content"?"adwords":"content"
  return Response.json({access_token:"SYNTHETIC-G02-5",expires_in:3600,token_type:"Bearer",scope:"https://www.googleapis.com/auth/"+scope})
 }
 return Response.json({error:temp?"temporarily_unavailable":"invalid_grant"},{status:temp?503:400})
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
assert.equal(events.filter(e=>e.path==='/token').length,1)
assert.equal(after.google.view,temp?'connected':'reauthorization')
if(!temp){assert.match(after.text,/Reconnect Google Ads/);assert.equal(stops[0].reason,'reauthorization_required')}
assert.deepEqual(report.initial.accounts,report.final.accounts)
assert.deepEqual(report.initial.bindings,report.final.bindings)
assert(!report.deliveryStub)
if(mode.startsWith('missing-'))assert(!events.some(e=>['googleads.googleapis.com','merchantapi.googleapis.com'].includes(e.host)))
assert.deepEqual(await counts(),report.before)
report.check={mode,stops,view:after.google.view,passed:true}
assert.equal(report.result.reason,temp?'provider_http_error':'reauthorization_required')
if(!temp){
 assert.equal(stops[0].status,'paused')
 assert.equal(stops[0].state,'blocked')
 assert.equal(report.final.connection[0].lifecycle_status,'reauthorization_required')
 assert.equal(report.result.reservationMayExist,false)
} else assert.deepEqual(report.initial,report.final)
fs.writeFileSync('proof/daily-stop-'+mode+'.json',JSON.stringify(report,null,2))
}finally{pg.Pool=Original;await h.close()}
}
try{await audit('google_ads')}finally{await root.end()}
