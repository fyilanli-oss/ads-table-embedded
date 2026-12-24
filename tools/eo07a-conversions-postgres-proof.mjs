import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {createGoogleConversionsReportDelivery,createKlaviyoConversionsReportDelivery}
  from "../app/lib/reporting/shopify-conversions-delivery.server.js";
import {conversionsEventHandles} from "../app/lib/reporting/shopify-initial-report-schema.server.js";

// Owner-only inspection after closure. The sender never sees these rows.
export async function readSearchDataset(client,owner,day,batchIds) {
  const scope=`f.workspace_id=$1 and f.installation_id=$2 and f.installation_generation=$3
    and f.provider_connection_id=$4 and f.platform_account_id=$5 and f.platform='google_ads'
    and f.business_date=$6 and f.source_batch_id=any($7::bigint[]) and f.campaign_type='SEARCH'`;
  const {rows}=await client.query(`
    with scoped as (
    select 'pd_facts' as table_name,f.business_date::text,f.campaign_type,f.root_entity_id,
      f.parent_entity_id as channel_id,f.source_completeness,f.provenance->'catalog_evidence' as catalog_evidence,
      f.ad_click::text,f.spend_value::text,f.purchase_value::text as sales_value,f.purchase::text as purchase,
      null::text as native_sold_product_id,null::text as sales_quantity
    from analytics.pd_facts f where ${scope}
    union all
    select 'cpd_product_sales_facts',f.business_date::text,f.campaign_type,f.root_entity_id,
      f.channel_id,f.source_completeness,f.provenance->'catalog_evidence',
      null,null,f.sales_value::text,null,f.native_sold_product_id,f.sales_quantity::text
    from analytics.cpd_product_sales_facts f where ${scope})
    select scoped.*, (sum(sales_quantity::numeric) filter (where table_name='cpd_product_sales_facts')
      over (partition by business_date,root_entity_id,channel_id))::text as channel_quantity_ordered
    from scoped`,
    [owner.workspaceId,owner.installationId,owner.generation,owner.connectionId,owner.accountId,day,batchIds]);
  return rows;
}

// Caller owns a rollback-only transaction on the F01 replay database. Only the
// outgoing HTTP boundary is replaced here. Claim, readback and recording use SQL.
export function conversionsProof(client,{owner,cipher,now,day,scenario}) {
  assert.equal(client.connectionParameters.host,"127.0.0.1");
  assert.equal(Number(client.connectionParameters.port),54322);
  const sent=[];
  const matrix=Boolean(scenario?.date);
  let facts, pending, batchIds;
  // Observe the actual response used by the sender. Forward every SQL call
  // unchanged on the same connection, including snapshot and receipt writes.
  const database={async query(sql,args){
    const result=await client.query(sql,args);
    if(sql.includes("analytics.read_closed_shopify_conversions(")){
      assert.equal(result.rows.length,1);
      facts=result.rows[0].facts;
    }
    return result;
  }};
  const cost=scenario==="cost",pages=scenario==="pages";
  const google=owner.provider==="google_ads";
  assert.ok(google || owner.provider==="klaviyo");
  const create=google?createGoogleConversionsReportDelivery:createKlaviyoConversionsReportDelivery;
  const deliver=create({database,cipher,now,resolveShopTimeZone:async()=>"UTC",
    async fetchFn(url,init){
      assert.equal(url,"https://api.shopify.com/app/2026-10/events");
      assert.equal(init.method,"POST");
      const event=JSON.parse(init.body);
      assert.equal(event.timestamp,day+"T00:00:00.000Z");
      sent.push(event);
      return Response.json({success:true},{status:202});
    }});
  let failure,closed;
  async function send(input) {
      try {
        const {receipt}=input;
        batchIds=receipt.batchIds;
        assert.equal(receipt.jobCompleted,true);
        assert.equal(receipt.businessDate,day);
        const {rows}=await client.query(`select b.id::text,run.job_id from evidence.source_batches b
          join operations.refresh_runs run on run.workspace_id=b.workspace_id and run.provider=b.primary_source
          and run.job_id=b.manifest->$4::text->>'jobId' and run.fence::text=b.manifest->$4::text->>'fence'
          where b.workspace_id=$1 and b.id=any($2::bigint[]) and b.handoff_receipt=$3
          and b.handoff_state='consumed' and b.storage_state='committed'
          and run.status='completed' and run.finished_at is not null`,
          [owner.workspaceId,receipt.batchIds,receipt.digest,google?"googleDatasetRead":"klaviyoDatasetRead"]);
        assert.deepEqual(rows.map(r=>r.id).sort(),[...receipt.batchIds].sort());
        closed=new Set(rows.map(r=>r.job_id));
        await client.query("set local role adstable_shopify_conversions_runner");
        assert.equal((await client.query("select current_user as role")).rows[0].role,"adstable_shopify_conversions_runner");
        const ok=await deliver({...input,deadlineAt:now()+30000,accessToken:"SYNTHETIC",stop(){}});
        await client.query("set local role adstable_owner");
        return ok;
      } catch(error) { failure=error; throw error; }
  }
  const deferred=matrix&&!google&&day==="2026-12-14";
  async function verify(run) {
      if(failure) throw failure;
      assert.equal(run.work?.status,"completed");
      if(!deferred)assert.equal(run.work.delivery,"delivered");
      assert.deepEqual(closed,new Set([run.work.claim.id]));
      const {rows}=await client.query(`select idempotency_key,state,response_status from operations.shopify_report_deliveries
        where workspace_id=$1 and business_date=$2 and source_batch_id=any($3::bigint[])`,[owner.workspaceId,day,batchIds]);
      assert.equal(rows.length,sent.length);
      assert.ok(rows.every(r=>r.state==="received"&&r.response_status===202));
      assert.deepEqual(rows.map(r=>r.idempotency_key).sort(),sent.map(r=>r.idempotency_key).sort());
      const {rows:[{n}]}=await client.query("select count(*)::int n from operations.shopify_report_snapshots where workspace_id=$1 and business_date=$2 and source_batch_id=any($3::bigint[])",[owner.workspaceId,day,batchIds]);
      assert.equal(n,2);
      if(matrix){
        assert.ok(Array.isArray(facts));
        const events=Object.fromEntries(Object.entries(conversionsEventHandles).map(([level,handle])=>
          [level,sent.filter(event=>event.event_handle===handle).map(event=>event.attributes)]));
        assert.equal(events.product.length+events.channel.length,sent.length);
        const record={day,provider:owner.provider,workspace:owner.workspaceId,facts,events,
          job:run.work.claim.id,received:rows.length};
        if(google)record.searchDataset=await readSearchDataset(client,owner,day,batchIds);
        if(!google&&day==="2026-12-13"){
          const stored=await client.query(`select sales_value::text as amount from analytics.cpd_product_sales_facts
            where workspace_id=$1 and provider_connection_id=$2 and business_date=$3
              and sales_role_evidence->>'reason'='attribution_not_observed'`,[owner.workspaceId,owner.connectionId,day]);
          record.organic=stored.rows.map(r=>Number(r.amount));
          const variants=await client.query(`select reporting_scope->'native_breakdowns'->>'variation_id' as variant,
              root_entity_type as kind,root_entity_id as parent,entity_id as message
            from analytics.pd_facts where workspace_id=$1 and provider_connection_id=$2 and business_date=$3
              and platform='klaviyo' and installation_id=$4 and installation_generation=$5
              and platform_account_id=$6 and source_batch_id=any($7::bigint[])
              and reporting_scope->'native_breakdowns'->>'variation_id' is not null`,
            [owner.workspaceId,owner.connectionId,day,owner.installationId,owner.generation,owner.accountId,batchIds]);
          record.variantParents=variants.rows.map(r=>[r.variant,r.kind,r.parent,r.message]).sort();
          record.variants=variants.rows.map(r=>r.variant).sort();
        }
        record.pages=scenario.pages;
        return record;
      }
      for(const [level,handle] of Object.entries(conversionsEventHandles)){
        const items=sent.filter(e=>e.event_handle===handle).map(e=>e.attributes);
        verifyItems(items,level,owner.provider,scenario);
        const totals=columns
          .map(k=>items.filter(item=>Object.hasOwn(item,k)).reduce((a,item)=>a+item[k],0));
        const expected = cost ? [113,7900,8,32500,24600]
          : google ? [15,2500,5,5000,2500]
          : pages ? [272,1000,2,9000,8000] : [285,4000,24,129000,125000];
        assert.deepEqual(totals,expected,owner.provider+" "+level);
      }
      return {provider:owner.provider,day,scenario,closed:true,received:rows.length,http:"synthetic",rollbackOnly:true};
  }
  return {
    deliverAfterDatasetClose: deferred ? async input=>{pending=input;return false;} : send,
    async verify(run){
      if(!deferred)return verify(run);
      assert.equal(run.work.status,"completed");
      assert.equal(run.work.delivery,"unconfirmed");
      assert.ok(pending?.receipt.jobCompleted);
      // First publication of Dec 14 waits for the Dec 17 sale. This is
      // not a correction of a previously published Shopify event.
      scenario.series.publish14=async()=>{
        assert.equal(await send(pending),true);
        return verify(run);
      };
      return null;
    }
  };
}
// Independent expectations. An omitted metric must not become an explicit 0.
const columns=["click_count","spend_amount","quantity_ordered_count","sales_amount","sales_after_spend_amount"];
// Independent integer-cent oracle for this bounded synthetic sample.
function share(pool,entries,target,weight,key){
  const denominator=entries.reduce((a,x)=>a+weight(x),0);
  const quotient=x=>Math.floor(pool*weight(x)/denominator);
  const left=pool-entries.reduce((a,x)=>a+quotient(x),0);
  const fraction=x=>pool*weight(x)%denominator;
  const rank=[...entries].sort((a,b)=>fraction(b)-fraction(a)||key(a).localeCompare(key(b)));
  return quotient(target)+Number(rank.indexOf(target)<left);
}
export function verifyItems(items,level,provider,scenario){
  const google=provider==="google_ads";
  const expected=[];
  function row(campaign,channel,product,...values){
    const attrs={platform:google?"Google Ads":"Klaviyo",campaign,channel,product};
    for(const [i,n] of values.entries())if(n!=null)attrs[columns[i]]=n;
    expected.push(attrs);
  }
  if(scenario==="cost"){
    const p=(product,...v)=>row("Jewelry PMax","Earrings",product,...v);
    const s=(product,...v)=>row("Jewelry Shopping","Earrings",product,...v);
    p("Silver Earring",50,1500,3,12000,10500);
    p("Gold Earring",10,300,null,null,-300);
    s("Silver Earring",31,1100,4,16000,14900);
    s("Silver Earring",10,4600,1,4500,-100);
    s("Gold Earring",12,400,null,null,-400);
    s("Silver Bracelet",0,0);
  }else if(google){
    row("Shopping","Shopping Group","Lotus Bracelet",5,1000,2,2000,1000);
    row("PMax","PMax Group","Lotus Bracelet",10,1500,3,3000,1500);
  }else{
    const input=JSON.parse(readFileSync(new URL("../tests/fixtures/Conversions-525-USD-01.json",import.meta.url)));
    const date=scenario==="pages"?"2026-12-18":"2026-12-12";
    const messages=input.messages.filter(m=>m.sendDate===date);
    for(const m of messages){
      const links=input.links.filter(l=>(m.medium==="email"?l.clickDate:l.sendDate)===date&&l.messageId===m.messageId);
      const orders=input.orders.filter(o=>o.sendDate===date&&o.messageId===m.messageId);
      for(const l of links){
        const {title}=input.products.find(p=>p.ref===l.ref);
        const sales=orders.flatMap(o=>o.items).filter(i=>i.ref===l.ref);
        const amount=sales.reduce((n,i)=>n+i.units*i.unitUSD*100,0);
        const units=sales.reduce((n,i)=>n+i.units,0);
        const hasOrder=orders.length>0;
        const email=messages.filter(x=>x.medium==="email");
        const budget=m.medium==="email"?share(1000,email,m,x=>input.links.filter(l=>l.clickDate===date&&l.messageId===x.messageId).reduce((sum,l)=>sum+l.clicks,0),x=>x.messageId):m.mobileUSD*100;
        const cost=share(budget,links,l,x=>x.clicks,x=>input.products.find(p=>p.ref===x.ref).productId);
        row(m.campaign,m.channel,title,l.clicks,cost,(units||!hasOrder)?units:null,amount,amount-cost);
      }
    }
  }
  const key=a=>JSON.stringify([a.campaign,a.channel,a.product,...columns.map(k=>a[k])]);
  const compare=(a,b)=>key(a).localeCompare(key(b));
  assert.deepEqual(items.sort(compare),expected.sort(compare));
  return expected;
}
