import {installDailyProductsFixture} from "./fixtures/daily-products-fixture.js";
import "@shopify/shopify-app-react-router/adapters/node";
import "@shopify/shopify-api/adapters/node";
import {Session} from "@shopify/shopify-api";
import {createEncryptedShopifySessionStorage} from "../app/lib/shopify/encrypted-session-storage.server.js";
import {SHOPIFY_PERMISSION_SCOPES_QUERY} from "../app/lib/shopify/permission-scope-protocol.server.js";
import assert from "node:assert/strict";
import test from "node:test";
import {klaviyoRawDatasetsFixture} from "./fixtures/klaviyo-raw-datasets-fixture.js";
import {createKlaviyoDailyRefreshExecution} from "../app/lib/refresh/klaviyo-daily-refresh.server.js";
import {readShopifyReportPublicationSnapshot} from "../app/lib/reporting/shopify-report-publication-snapshot.server.js";
import {createKlaviyoConversionsReportDelivery} from "../app/lib/reporting/shopify-conversions-delivery.server.js";
import {createConfiguredSourceEvidenceCipher} from "../app/lib/database/source-evidence-config.server.js";
import {projectShopifyConversionsDraft} from "../app/lib/reporting/shopify-conversions-draft.server.js";
import {projectShopifyIntentDraft} from "../app/lib/reporting/shopify-intent-draft.server.js";
import {projectChannelIntent,projectGoogleIntent} from "../app/lib/reporting/channel-intent.server.js";
import {summarizeConversions} from "../app/lib/reporting/conversion-metrics.server.js";
import {projectOtherConversionFacts} from "../app/lib/reporting/meta-klaviyo-conversions.server.js";
import {KLAVIYO_CLICK_HISTORY_SQL,KLAVIYO_CHANNEL_INTENT_READY_SQL} from "../app/lib/database/klaviyo-source-postgres.server.js";
import {sourcePayloadHash} from "../app/lib/database/source-evidence-store.server.js";
import {DATASET_RECONCILE_READ_SQL, SCHEDULED_DATASET_RECONCILE_SQL, SCHEDULED_DATASET_FINISH_SQL} from "../app/lib/database/dataset-reconciliation.server.js";

function fixture({productIntentReady = false, channelIntentReady = false, mobileReady = false, maxRequests, maxRows, businessDate, rawKey, contributionProof = false, proofCurrency = "TRY", organicOrder = false, emailVariations = false, smsVariations = false, separateOrders = false, multiProduct = false, weightedEmail = false, distinctMobile = false, noOrders = false, campaignOpen = contributionProof} = {}) {
  const x = klaviyoRawDatasetsFixture({linkClicksReady: true, productIntentReady, intentReady: channelIntentReady});
  if (maxRequests !== undefined) x.plan.limits.maxRequests = maxRequests;
  if (maxRows !== undefined) x.plan.limits.maxRows = maxRows;
  if (contributionProof) x.f.source.currency = proofCurrency;
  if (businessDate) x.plan.target.window = {from: businessDate, to: businessDate};
  if (rawKey) x.environment.ADSTABLE_SOURCE_EVIDENCE_ENCRYPTION_KEY_V1=rawKey;
  x.setPlan();
  const day = x.plan.target.window.from;
  const previous = new Date(Date.parse(day + "T00:00:00Z") - 86400000).toISOString().slice(0, 10);
  x.f.source.eligibleFromMs = Date.parse(previous + "T00:00:00Z");
  Object.assign(x.environment, {
    ADSTABLE_REFRESH_DATASET_DATABASE_URL: "postgresql://adstable_refresh_dataset_runner.podpwkrpmjiksskxhwsu:"
      + "d".repeat(32) + "@aws-0-eu-central-1.pooler.supabase.com:6543/postgres?sslmode=require",
    ADSTABLE_REFRESH_DATASET_DB_TIMEOUT_MS: "5000",
  });
  const campaigns = [
    {kind: "campaign", name: "Launch", product: "101", delivered: weightedEmail ? 600 : 60, sales: 75, quantity: 3},
    {kind: "flow", name: "Welcome", product: "102", delivered: weightedEmail ? 400 : 40, sales: 50, quantity: 2},
  ];
  const mobileMessages = mobileReady ? campaigns.flatMap(({kind, name, product}) =>
    ["sms", "whatsapp"].map(medium => ({kind, name: name+" "+medium, medium,
      product: distinctMobile && medium === "whatsapp" ? (product === "101" ? "102" : "101") : product,
      message: kind+"-"+medium, event: kind+"-"+medium,
      spend: distinctMobile && kind === "flow" ? (medium === "sms" ? 6 : 3) : (medium === "sms" ? 12 : 9), sales:20, quantity:multiProduct ? 2 : 1}))) : [];
  const urlFor = product => "https://test.myshopify.com/products/product-" + product;
  let clickRequests = 0;
  let written = [], receipt, closed = false;
  const steps = [], sent = [], snapshots = new Map(), claims = new Map();
  let deliveryError;
  const response = result => ({rows: [{result}]});
  if(mobileReady)x.hooks.source=sql=>sql===KLAVIYO_CHANNEL_INTENT_READY_SQL
    ?{rows:[{link_clicks_enabled:true,mobile_clicks_enabled:true,enabled:channelIntentReady,product_intent_enabled:productIntentReady}]}:undefined;
  x.hooks.fetch = u => {
    if (u.hostname !== "a.klaviyo.com") return;
    if (contributionProof && u.pathname === "/api/accounts/") return Response.json({data:[{type:"account",
      id:x.plan.target.accountId,attributes:{timezone:"UTC",preferred_currency:proofCurrency}}]});
    if (contributionProof && u.pathname === "/api/events/opened-campaign") return Response.json({
      data:{type:"event",id:"opened-campaign",attributes:{datetime:day+"T10:00:00Z",event_properties:{
        $message:"campaign-msg","$_cohort$message_send_cohort":(Date.parse(day+"T09:00:00Z")/1000)+":campaign-msg"}},
        relationships:{metric:{data:{type:"metric",id:"open"}}}},
      included:[{type:"metric",id:"open",attributes:{name:"Opened Email",integration:{name:"Klaviyo"}}}]});
    if (contributionProof && u.pathname === "/api/campaigns/campaign-1/relationships/campaign-messages")
      return Response.json({data:[{type:"campaign-message",id:"campaign-msg"}],links:{next:null}});
    if (u.pathname === "/api/metrics" && u.searchParams.get("filter")?.includes("'Klaviyo'")) {
      return Response.json({data: [{type: "metric", id: "clicked", attributes: {
        name: "Clicked Email", integration: {name: "Klaviyo"},
      }}, ...(mobileReady?[["clicked-sms","Clicked Text Message"],["clicked-whatsapp","Clicked WhatsApp"]].map(([id,name])=>
        ({type:"metric",id,attributes:{name,integration:{name:"Klaviyo"}}})):[])], links: {next: null}});
    }
    const intentMetrics = [["view", "Viewed Product"], ["add", "Added to Cart"], ["finish", "Checkout Started"]];
    if (productIntentReady && u.pathname === "/api/metrics") {
      return Response.json({data: [...intentMetrics, ["metric2","Placed Order"], ["metric3","Ordered Product"]].map(([id,name]) =>
        ({type:"metric",id,attributes:{name,integration:{name:"Shopify"}}})), links:{next:null}});
    }
    if (u.pathname.includes("values-reports")) {
      const row = campaigns.find(({kind}) => u.pathname.includes(kind));
      const {kind, name, delivered, sales} = row;
      const emailRows = (emailVariations ? ["A", "B"] : [null]).map(variation => ({
        groupings: {[kind + "_id"]: kind + "-1", [kind + "_name"]: name,
          [kind + "_message_id"]: kind + "-msg", [kind + "_message_name"]: name, send_channel: "email",
          ...(variation ? {variation, variation_name: "Version " + variation} : {})},
        statistics: {delivered: String(emailVariations ? delivered / 2 : delivered),
          clicks: variation === "B" ? "0" : weightedEmail ? "4" : multiProduct ? "2" : "1", conversions: noOrders || variation === "B" ? "0" : separateOrders ? "2" : "1",
          conversion_value: noOrders || variation === "B" ? "0" : String(sales)},
      }));
      const mobileRows = mobileMessages.filter(message => message.kind === kind).flatMap(message => {
        const parts = smsVariations && message.medium === "sms"
          ? [["A", 60, 2, 1, 20, message.spend === 6 ? 3.6 : 7.2], ["B", 40, 1, 0, 0, message.spend === 6 ? 2.4 : 4.8]]
          : [[null, 100, 3, separateOrders ? 2 : 1, message.sales, message.spend]];
        return parts.map(([variation, delivered, clicks, conversions, value, cost]) => ({
          groupings: {[kind+"_id"]:kind+"-1", [kind+"_name"]:name, [kind+"_message_id"]:message.message,
            [kind+"_message_name"]:message.name, send_channel:message.medium,
            ...(variation ? {variation, variation_name:"Version "+variation} : {})},
          statistics: {delivered:String(delivered), clicks:String(clicks), conversions:noOrders ? "0" : String(conversions),
            conversion_value:noOrders ? "0" : String(value), text_message_spend:String(cost)},
        }));
      });
      return Response.json({data: {type: kind + "-values-report", attributes: {results: [
        ...emailRows, ...mobileRows]}}, links: {next: null}});
    }
    if (u.pathname !== "/api/events") return;
    const mobileMetric=["sms","whatsapp"].find(medium=>u.searchParams.get("filter")?.includes("'clicked-"+medium+"'"));
    if(mobileMetric){
      clickRequests++;
      return Response.json({data:mobileMessages.filter(message=>message.medium===mobileMetric).flatMap(message=>
        [message.product,message.product,message.product==="101"?"102":"101"].map((product,index)=>({
          type:"event",id:message.event+"-click-"+index,attributes:{datetime:day+"T12:00:00Z",event_properties:{
            $message:message.message,URL:urlFor(product),"$_cohort$message_send_cohort":(Date.parse(day+"T09:00:00Z")/1000)+":"+message.message,
          }},relationships:{metric:{data:{type:"metric",id:"clicked-"+mobileMetric}}}}))),links:{next:null}});
    }
    if (u.searchParams.get("filter")?.includes("clicked")) {
      clickRequests++;
      const second = u.searchParams.has("page[cursor]");
      const {kind, product} = campaigns[second ? 1 : 0];
      const click = (id, sendDate, type = kind, destination = product) => ({type: "event", id, attributes: {
        datetime: day + "T12:00:00Z", event_properties: {$message: type + "-msg", URL: urlFor(destination),
          "$_cohort$message_send_cohort": (Date.parse(sendDate + "T09:00:00Z") / 1000) + ":" + type + "-msg"},
      }, relationships: {metric: {data: {type: "metric", id: "clicked"}}}});
      const today = [click(kind, day)];
      if (weightedEmail) today.push(click(kind+"-third", day), click(kind+"-fourth", day));
      if (multiProduct) today.push(click(kind+"-second", day, kind, product==="101"?"102":"101"));
      return Response.json({data: second ? [...today, click("prior", previous)] : today,
        links: {next: second ? null : "https://a.klaviyo.com/api/events?page%5Bcursor%5D=flow-page"}});
    }
    const intent = intentMetrics.find(([id]) => u.searchParams.get("filter")?.includes("'" + id + "'"));
    if (productIntentReady && intent) {
      const [id] = intent;
      const records = [...campaigns,...mobileMessages].map(({kind, product,event=kind}) => {
        const products = kind === "campaign" && id === "view" ? "103" : product;
        const properties = id === "finish" ? {$extra:{line_items:[{product_id: products},{product:{id: products}}],email:"synthetic-private@example.invalid"}}
          : {ProductID: products, email: "synthetic-private@example.invalid"};
        return {type:"event",id:event+"-"+id,attributes:{datetime:day+"T13:00:00Z",event_properties:properties},
          relationships:{metric:{data:{type:"metric",id}},attributions:{data:[{type:"attribution",id:event+"-"+id+"-attribution"}]}}};
      });
      return Response.json({data:records,included:[...campaigns,...mobileMessages].map(({kind,event=kind,message=kind+"-msg"})=>({
        type:"attribution",id:event+"-"+id+"-attribution",relationships:{
          [kind]:{data:{type:kind,id:kind+"-1"}},
          [kind+"-message"]:{data:{type:kind+"-message",id:message}},
          event:{data:{type:"event",id:event+"-"+id}},
          ...(event!==kind?{"attributed-event":{data:{type:"event",id:event+"-click-0"}}}:{}),
        },
      })),links:{next:null}});
    }
    const salesRows = noOrders ? [] : [...campaigns,...mobileMessages].flatMap(item=>contributionProof ? Array.from({length:item.quantity},(_,index)=>({
      ...item, product:multiProduct ? (index === item.quantity-1 ? "102" : "101") : item.product,
      event:(item.event??item.kind)+"-unit-"+index, orderId:(item.event??item.kind)+"-order"+(separateOrders ? (index === item.quantity-1 ? "-silver" : "-lotus") : ""),
      message:item.message??item.kind+"-msg", quantity:1, sales:item.sales/item.quantity,
    })) : [item]);
    return Response.json({
      data: [...(organicOrder ? [{type:"event",id:"store-sale",attributes:{datetime:day+"T15:00:00Z",
        event_properties:{ProductID:"101",Quantity:"1",$value:"25",OrderId:"store-order"}},
        relationships:{metric:{data:{type:"metric",id:"metric3"}},attributions:{data:[]}}}] : []),
        ...salesRows.map(({kind, product, quantity, sales,event=kind,orderId}) => ({type: "event", id: event + "-sale",
        attributes: {datetime: day + "T13:00:00Z", event_properties: {
          ProductID: product, Quantity: String(quantity), $value: String(sales), OrderId: orderId ?? event + "-order",
          ...(contributionProof && kind === "flow" ? {"Variant ID":multiProduct && product==="101" ? "201" : "202"} : {}),
        }}, relationships: {metric: {data: {type: "metric", id: "metric3"}},
          attributions: {data: [{type: "attribution", id: event + "-attribution"}]}}}))],
      included: salesRows.map(({kind,event=kind,message=kind+"-msg"}) => ({type: "attribution", id: event + "-attribution", relationships: {
        [kind]: {data: {type: kind, id: kind + "-1"}},
        ...(campaignOpen&&message==="campaign-msg"?{"attributed-event":{data:{type:"event",id:"opened-campaign"}}}
          :{[kind+"-message"]:{data:{type:kind+"-message",id:message}}}),
        event: {data: {type: "event", id: event + "-sale"}},
        ...(!contributionProof&&event!==kind?{"attributed-event":{data:{type:"event",id:event+"-click-0"}}}:{}),
      }})), links: {next: null},
    });
  };

  const datasetPoolFactory = () => ({
    on() {}, async end() {},
    async connect() {return {release() {}, async query(sql, params) {
      if (["begin", "commit", "rollback"].includes(sql) || sql.startsWith("select pg_catalog.set_config")) return {rows: []};
      if (sql.includes("as profile_ready")) return {rows: [{role: "adstable_refresh_dataset_runner", profile_ready: true}]};
      if (sql.includes("assert_source_owner")) return response(null);
      if (sql.includes("read_dataset_source_context")) return {rows: [{source: x.f.source, snapshot_hash: "a".repeat(64)}]};
      if (sql.includes("read_source_receipt") || sql.includes("read_source_pages")) {
        const bundle = x.writes.find(w => w.attemptId === params[1]);
        if (sql.includes("read_source_pages")) return response(bundle.pages.filter(p => BigInt(p.id)>BigInt(params[3])).slice(0,params[4]));
        return response({...bundle.receipt, manifest: {...bundle.receipt.manifest,
          klaviyoDatasetRead: bundle.read, klaviyoDatasetInputDigest: bundle.receipt.digest}});
      }
      if (sql === SCHEDULED_DATASET_RECONCILE_SQL) {
        assert.equal(x.f.state.phase, "ready_for_dataset");
        const write = JSON.parse(params[1]), context = JSON.parse(params[2]);
        written = write.rows;
        receipt = {status: "consumed", comparison: "matched", consumerReceipt: true,
          checkpointAdvanced: true, revision: 1, rowCount: written.length, operationId: write.operationId,
          businessDate: context.businessDate, timeZone: context.timeZone, batchIds: context.batchIds,
          requestDigest: sourcePayloadHash({write, context}), digest: sourcePayloadHash(context)};
        steps.push("write");
        return response(receipt);
      }
      if (sql === DATASET_RECONCILE_READ_SQL) {steps.push("readback");return response(receipt);}
      if (sql === SCHEDULED_DATASET_FINISH_SQL) {
        assert.deepEqual(params.slice(1,3),[x.writes[0].read.jobId,x.writes[0].read.fence]);
        closed = true; steps.push("closed"); return response(true);
      }
      assert.fail(sql);
    }};},
  });

  // Simulate the read RPC from the actual encrypted-source projection that was
  // written above. There is no separate handcrafted metrics fixture at delivery.
  function publishedFacts(reportDay = day) {
    const facts = written.map(({table,row}) => {
      if(["klaviyo_link_clicks","klaviyo_product_intent_events"].includes(row.entity_type)) return {table_name:row.entity_type,business_date:row.business_date,
        source_currency:row.source_currency,source_timezone:row.source_timezone,klaviyo_medium:row.reporting_scope.native_breakdowns?.provider_medium,...row.metric_extensions,
        ...(row.entity_type === "klaviyo_link_clicks" ? {rows:row.metric_extensions.rows.map(link => ({
          ...link,productTitle:row.provenance.klaviyo_product_titles?.[link.productId] ?? null,
        }))} : {})};
      const medium=row.reporting_scope.native_breakdowns?.provider_medium;
      const metrics=row.native_sales_metrics;
      const sendDate=metrics?.klaviyo_open_send_date ?? metrics?.klaviyo_intent_send_date;
      return {...row,platform:"klaviyo",table_name:table,campaign_type:row.root_entity_type,klaviyo_medium:medium,
        channel_type:table==="pd_facts"?row.entity_type:row.channel_type,
        channel_id:table==="pd_facts"?row.entity_id:row.channel_id,
        sales_quantity:table==="pd_facts"?row.purchase:row.sales_quantity,
        sales_value:table==="pd_facts"?row.purchase_value:row.sales_value,
        klaviyo_email_delivered:table==="pd_facts"&&medium==="email"?row.impression:null,
        klaviyo_monthly_estimate:table==="pd_facts"&&medium==="email"?(weightedEmail ? "2400" : "3000"):null,
        ...(table==="pd_facts"&&medium==="email"?{
          spend_period_id:"00000000-0000-4000-8000-000000000022",correction_version:"2",spend_effective_from:row.business_date,
        }:{}),
        quantity_ordered:table==="cpd_product_sales_facts"?row.sales_quantity:null,
        intent_counts:!metrics ? null : {purchase:metrics.klaviyo_purchase_event_count,
          open_sale:metrics.klaviyo_open_sale,open_purchase:metrics.klaviyo_open_purchase?"1":undefined,
          send_date:sendDate,conversion_in_range:(sendDate??row.business_date)===reportDay,
          action_in_range:row.business_date===reportDay,attribution_reason:row.sales_role_evidence?.reason}};
    });
    const native = facts.filter(row => row.table_name === "pd_facts");
    const channelIntent = native.map(row => ({...row, table_name:"channel_intent", channel_name:row.entity_name, click:row.ad_click}));
    const intentClicks = facts.filter(row => row.table_name === "klaviyo_link_clicks").map(row => ({
      ...row, table_name:"klaviyo_product_intent_clicks",
      rows: row.rows.flatMap(link => {
        const channel = native.find(message => message.channel_id === link.messageId && message.business_date === link.sendDate && message.klaviyo_medium === (row.klaviyo_medium??"email"));
        return channel && link.productId ? [{...link, campaignType:channel.campaign_type, campaignId:channel.root_entity_id}] : [];
      }),
    }));
    const openPurchases=facts.flatMap(row=>{
      const proof=row.native_sales_metrics?.klaviyo_open_purchase;
      return proof?[{table_name:"klaviyo_open_purchase",business_date:row.business_date,
        source_currency:row.source_currency,source_timezone:row.source_timezone,
        campaign_id:proof.campaignId,channel_id:proof.messageId,product_id:row.native_sold_product_id}]:[];
    });
    return [...facts, ...channelIntent, ...intentClicks, ...openPurchases].filter(row =>
      row.business_date===reportDay || (row.table_name==="cpd_product_sales_facts" && row.intent_counts?.conversion_in_range));
  }
  const database = {async query(sql, params) {
    if (sql.includes("analytics.read_closed_shopify_conversions")) {
      assert.equal(closed,true);
      assert.equal(params[11],"klaviyo");
      assert.equal(params[8],receipt.operationId);
      assert.equal(params[9],receipt.digest);
      steps.push("load");
      return {rows:[{sourceBatchId:receipt.batchIds[0],facts:publishedFacts()}]};
    }
    if (sql.includes("store_shopify_report_snapshot")) {
      const snapshot = JSON.parse(params[0]); snapshots.set(snapshot.digest,snapshot); return response("stored");
    }
    if (sql.includes("read_shopify_report_snapshot")) return response(snapshots.get(params[1]));
    if (sql.includes("claim_shopify_report_delivery")) {
      claims.set(params[9],"dispatching");
      return {rows:[{decision:"claimed",state:"dispatching",claimId:"00000000-0000-4000-8000-000000000004"}]};
    }
    assert.match(sql,/record_shopify_report_delivery/);
    claims.set(params[3],params[5]);
    return {rows:[{recorded:true}]};
  }};
  const deliverReport = createKlaviyoConversionsReportDelivery({
    database,cipher:createConfiguredSourceEvidenceCipher(x.environment),
    now:x.options.now,resolveShopTimeZone:async()=>"UTC",
    async fetchFn(url,init) {
      assert.equal(url,"https://api.shopify.com/app/2026-10/events");
      const payload=JSON.parse(init.body);
      assert.equal(payload.timestamp,day+"T00:00:00.000Z");
      assert.equal(claims.get(payload.idempotency_key),"dispatching");
      sent.push(payload);
      return Response.json({success:true},{status:202});
    },
  });
  const options={...x.options,datasetPoolFactory,
    loadClickIdentity: async ownerScope => ({
      owner:ownerScope.owner,grantedScopes:["read_products"],maxPages:1,
      admin:{async graphql(_query,{variables}){
        assert.equal(closed,false);
        assert.equal(x.f.state.phase,"request_intent");
        const {shopId:id,shopDomain:myshopifyDomain}=ownerScope.owner;
        if (variables.productId) {
          const product=campaigns.find(item=>variables.productId===`gid://shopify/Product/${item.product}`);
          const parent=product?{id:variables.productId,legacyResourceId:product.product,title:product.product==="101"?"Lotus Bracelet":"Silver Earring"}:null;
          const variant=variables.variantId?{productVariant:{id:variables.variantId,legacyResourceId:multiProduct && product?.product==="101" ? "201" : "202",product:parent}}:{};
          return Response.json({data:{shop:{id,myshopifyDomain},product:parent,...variant}});
        }
        return Response.json({data:{shop:{id,myshopifyDomain},products:{
          nodes:campaigns.map(({product})=>({id:"gid://shopify/Product/"+product,legacyResourceId:product,title:product==="101"?"Lotus Bracelet":"Silver Earring",onlineStoreUrl:urlFor(product)})),
          pageInfo:{hasNextPage:false,endCursor:null},
        }}});
      }},
    }),
    async deliver(args) {try {return await deliverReport({...args,deadlineAt:x.options.now()+10_000,accessToken:"SYNTHETIC",stop(){}});}
      catch(error){deliveryError=error; throw error;}},
  };
  return {x, options, campaigns, day, previous, steps, sent, claims, snapshots, publishedFacts,
    get written(){return written;},get clickRequests(){return clickRequests;},get deliveryError(){return deliveryError;}};
}

test("E01.5 Klaviyo verifies Campaign and Flow clicks and sales with offline Shopify before the Dataset queue", async () => {
  const f=fixture({maxRequests:20,productIntentReady:true,channelIntentReady:true,mobileReady:true,contributionProof:true,proofCurrency:"USD"});
  const {shopId,shopDomain}=f.x.plan.target;
  let encrypted;
  const sessionStorage = createEncryptedShopifySessionStorage({
    environment:{ADSTABLE_SESSION_ENCRYPTION_KEY_V1:Buffer.alloc(32,7).toString("base64url")},
    repository:{async store(value){encrypted=value;},async load(key){
      assert.equal(key,"offline_"+shopDomain);return encrypted;
    }},
  });
  await sessionStorage.storeSession(new Session({shop:shopDomain,id:"offline_"+shopDomain,state:"synthetic",
    accessToken:"offline-only",scope:"read_products",isOnline:false}));
  Object.assign(f.options.environment,{SHOPIFY_API_KEY:"a".repeat(32),SHOPIFY_API_SECRET:"b".repeat(32),
    SHOPIFY_APP_URL:"https://embedded.adstable.app",SCOPES:"read_products",
    ADSTABLE_SESSION_ENCRYPTION_KEY_V1:Buffer.alloc(32,7).toString("base64url")});
  const runtime=f.x.hooks.runtime;
  f.x.hooks.runtime=(sql,args)=>{
    if(!sql.includes("shopify.load_runtime_session"))return runtime?.(sql,args);
    assert.deepEqual(args,["offline_"+shopDomain]);
    return {rows:[{session_id:encrypted.sessionId,shop_domain:encrypted.shopDomain,
      payload_ciphertext:encrypted.payloadCiphertext,nonce:encrypted.nonce,auth_tag:encrypted.authTag,
      key_version:encrypted.keyVersion,expires_at:encrypted.expiresAt}]};
  };

  const {admin}=await f.options.loadClickIdentity({owner:{shopId,shopDomain}});
  delete f.options.loadClickIdentity;
  const previous=f.x.hooks.source, send=f.options.fetchFn, seen=[];
  let adminPhase=false;
  f.x.hooks.source=(sql,args)=>{
    const result=value=>({rows:[{result:value}]});
    if(sql.includes("load_refresh_quota_context")&&args[8]==="shopify_admin") {
      adminPhase=true;
      return result({provider:"shopify_admin",clientScopeKey:"c".repeat(64),connectionScopeKey:"d".repeat(64),
        connectionEpoch:3,accountId:shopDomain,organizationId:null,apiVersion:"2026-10"});
    }
    if(adminPhase&&sql.includes("reserve_shared_api_quota"))
      return result({status:"reserved",operationKey:args[0],attemptId:args[1],dispatchBeforeMs:f.options.now()+10000,
        dispatchBudgetMs:10000,costBudget:{unit:"shopify_admin_query_points",reservedRequestedCost:10}});
    if(sql.includes("record_shopify_admin_quota_feedback"))return result(true);
    return previous?.(sql,args);
  };
  f.options.fetchFn=async(url,init)=>{
    if(new URL(url).hostname!==shopDomain)return send(url,init);
    const {query,variables}=JSON.parse(init.body);
    assert.equal(init.headers.get("x-shopify-access-token"),"offline-only");
    assert.equal(f.x.f.state.phase,"request_intent");
    seen.push(query===SHOPIFY_PERMISSION_SCOPES_QUERY?"scope":variables.productId?"sale":"catalog");
    const data=query===SHOPIFY_PERMISSION_SCOPES_QUERY?{shop:{id:shopId,myshopifyDomain:shopDomain},
      currentAppInstallation:{id:"gid://shopify/AppInstallation/42",accessScopes:[{handle:"read_products"}]}}
      :(await (await admin.graphql(query,{variables})).json()).data;
    return Response.json({data,extensions:{cost:{requestedQueryCost:5,actualQueryCost:4,
      throttleStatus:{maximumAvailable:1000,currentlyAvailable:996,restoreRate:50}}}});
  };
  const result=await createKlaviyoDailyRefreshExecution(f.options).run();
  assert.equal(result.status,"completed",JSON.stringify({result,seen}));
  const sales=f.written.filter(({table})=>table==="cpd_product_sales_facts").map(({row})=>row);
  assert.equal(sales.length,9);
  for(const row of sales)assert.equal(row.product_context.shopify_sale_product.product_id,row.native_sold_product_id);
  const clicks=f.written.find(({row})=>row.entity_type==="klaviyo_link_clicks").row.metric_extensions.rows;
  assert.deepEqual([...new Set(clicks.map(row=>row.productId))].sort(),["101","102"]);
  assert.deepEqual([...new Set(seen)],["scope","catalog","sale"]);
  assert.deepEqual(f.steps,["write","readback","closed","load"]);
  assert.equal(result.delivery,"delivered");
});

test("single Klaviyo start writes Campaign and Flow and delivers both Conversions reports after closure", async () => {
  const f = fixture();
  await installDailyProductsFixture(f);
  const result = await createKlaviyoDailyRefreshExecution(f.options).run();
  assert.equal(result.status,"completed",JSON.stringify(result));
  if(f.deliveryError)throw f.deliveryError;
  assert.equal(result.delivery,"delivered");
  assert.deepEqual(f.steps,["write","readback","closed","load"]);
  assert.equal(f.clickRequests,2);
  assert.equal(f.x.f.state.paused,0);
  const clickBatch=f.written.find(({row})=>row.entity_type==="klaviyo_link_clicks").row;
  const clicks=clickBatch.metric_extensions.rows;
  assert.equal(clickBatch.provenance.klaviyo_product_titles["102"],"Silver Earring");
  assert.ok(clicks.some(row=>row.sendDate===f.previous&&row.clickDate===f.day&&row.productId==="102"));
  for (const grain of ["product","channel"]) {
    const rows=f.sent.filter(event=>event.event_handle===`adstable-1.${grain}_conversions_usd`).map(event=>event.attributes);
    assert.deepEqual(rows.filter(row=>row.product!=="Unknown").map(row=>[row.campaign,row.product,row.click_count,
      row.spend_amount,row.quantity_ordered_count,row.sales_amount,row.sales_after_spend_amount]).sort(),
    [["Launch","Lotus Bracelet",1,3333,3,7500,4167],["Welcome","Silver Earring",2,6667,2,5000,-1667]]);
    assert.equal(rows.reduce((sum,row)=>sum+(row.spend_amount??0),0),10000);
    const purchaseField=grain==="product"?"conversion_purchase_count":"purchase_count";
    assert.ok(rows.every(row => !Object.hasOwn(row,purchaseField)));
    assert.ok(rows.every(row=>!Object.hasOwn(row,"add_to_cart_count")));
  }
  const products=f.sent.filter(row=>row.event_handle==="adstable-1.product_conversions_usd").map(r=>r.attributes);
  assert.deepEqual(products.filter(row=>row.product!=="Unknown").map(row=>[row.product,row.conversion_purchase_count]).sort(),
    [["Lotus Bracelet",undefined],["Silver Earring",undefined]]);
  assert.ok([...f.claims.values()].every(state=>state==="received"));
});

test("Klaviyo daily Campaign and Flow share product costs across email and mobile message reports", async () => {
  const f=fixture({mobileReady:true,maxRequests:20});
  await installDailyProductsFixture(f);
  const result=await createKlaviyoDailyRefreshExecution(f.options).run();
  assert.equal(result.status,"completed",JSON.stringify(result));
  if(f.deliveryError)throw f.deliveryError;
  assert.equal(result.delivery,"delivered");
  assert.deepEqual(f.steps,["write","readback","closed","load"]);
  const clickFacts=f.written.filter(({row})=>row.entity_type==="klaviyo_link_clicks");
  assert.deepEqual(clickFacts.map(({row})=>row.reporting_scope.native_breakdowns?.provider_medium??"email").sort(),["email","sms","whatsapp"]);
  const report=projectOtherConversionFacts("klaviyo",f.publishedFacts());
  for(const kind of ["campaign","flow"]){
    for(const [medium,spend,first,second] of [["sms","12","8","4"],["whatsapp","9","6","3"]]){
      const channel=report.channel.find(row=>row.channelId===kind+"-"+medium);
      assert.equal(channel.spend,spend);
      assert.equal(channel.click,"3");
      assert.equal(channel.cpc,medium==="sms"?"4":"3");
      assert.equal(channel.roas,medium==="sms"?"1.666667":"2.222222");
      assert.equal(channel.sales,"20");
      assert.equal(channel.quantityOrdered,"1");
      assert.equal(channel.purchase,"1");
      assert.deepEqual(report.product.filter(row=>row.channelId===channel.channelId&&row.productId!=null)
        .map(row=>[row.click,row.spend]).sort(),[["1",second],["2",first]]);
      assert.ok(report.product.filter(row=>row.channelId===channel.channelId).every(row=>row.spendBasis!=="estimated"));
    }
  }
  for (const grain of ["product","channel"]) {
    const rows=f.sent.filter(event=>event.event_handle===`adstable-1.${grain}_conversions_usd`).map(event=>event.attributes);
    assert.equal(rows.reduce((sum,row)=>sum+(row.spend_amount??0),0),14200);
    assert.equal(rows.reduce((sum,row)=>sum+(row.sales_amount??0),0),20500);
    assert.equal(rows.reduce((sum,row)=>sum+(row.quantity_ordered_count??0),0),9);
    assert.equal(rows.reduce((sum,row)=>sum+(row.click_count??0),0),15);
    const purchaseField=grain==="product"?"conversion_purchase_count":"purchase_count";
    assert.ok(rows.every(row => !Object.hasOwn(row,purchaseField)));
  }
});

test("Klaviyo Campaign and Flow deliver email and mobile conversions and intent in the same refresh", async () => {
  const f=fixture({mobileReady:true,productIntentReady:true,channelIntentReady:true,maxRequests:20});
  await installDailyProductsFixture(f);
  const result=await createKlaviyoDailyRefreshExecution(f.options).run();
  assert.equal(result.status,"completed",JSON.stringify(result));
  if(f.deliveryError)throw f.deliveryError;
  assert.deepEqual(f.steps,["write","readback","closed","load"]);
  const requests=f.x.f.http.filter(value=>new URL(value).hostname==="a.klaviyo.com").length;
  assert.equal(requests,18);
  const mobileSales=f.written.filter(({row})=>row.native_sales_metrics?.klaviyo_intent_send_date===f.day);
  assert.equal(mobileSales.length,4);
  const facts=f.publishedFacts();
  const conversion=projectOtherConversionFacts("klaviyo",facts);
  const intent=projectShopifyIntentDraft({googleIntent:projectGoogleIntent([]),klaviyoProducts:conversion.product,klaviyoFacts:facts});
  for(const rows of [intent.product,intent.channel]){
    for(const kind of ["campaign","flow"])for(const medium of ["sms","whatsapp"]){
      const message=kind+"-"+medium;
      const product=kind==="campaign"?"101":"102";
      const sold=rows.find(row=>row.channelId===message&&row.productId===product);
      assert.deepEqual([sold.click,sold.addToCart,sold.checkout,sold.purchase],["2","1","1","1"]);
      assert.equal(sold.clickToCartRate,"0.5");
      assert.equal(sold.cartToCheckoutRate,"1");
      assert.equal(sold.checkoutToPurchaseRate,"1");
      assert.equal(rows.filter(row=>row.channelId===message).reduce((sum,row)=>sum+Number(row.click??0),0),3);
    }
  }
  assert.equal(conversion.channel.reduce((sum,row)=>sum+Number(row.spend??0),0),142);
});

test("Klaviyo connection-day records with pre-connection hours stay out of Dataset and delivery", async () => {
  const f=fixture();
  f.x.f.source.eligibleFromMs=Date.parse(f.day+"T05:00:00Z");
  await installDailyProductsFixture(f);
  const result=await createKlaviyoDailyRefreshExecution(f.options).run();
  assert.equal(result.datasetReason,"klaviyo_day_contains_preconnection_hours");
  assert.equal(result.delivery,"waiting_for_dataset");
  assert.deepEqual(f.steps,[]);
});

test("Klaviyo Campaign and Flow carry all Product and Channel Intent counters within the 20-request plan", async () => {
  const f = fixture({productIntentReady:true, channelIntentReady:true, maxRequests:20});
  await installDailyProductsFixture(f);
  const result = await createKlaviyoDailyRefreshExecution(f.options).run();
  assert.equal(result.status,"completed",JSON.stringify(result));
  assert.deepEqual(f.steps,["write","readback","closed","load"]);
  const sourceRequests = f.x.f.http.map(value => new URL(value)).filter(url => url.hostname === "a.klaviyo.com");
  assert.equal(sourceRequests.length,16);
  assert.equal(f.clickRequests,2);
  assert.ok(!sourceRequests.some(url=>url.pathname==="/api/events" && url.searchParams.get("filter")?.includes("'view'")));
  assert.deepEqual(f.written.filter(({row})=>row.entity_type==="klaviyo_product_intent_events")
    .map(({row})=>row.metric_extensions.metric).sort(), ["add_to_cart","checkout"]);
  assert.ok(!JSON.stringify(f.written).includes("synthetic-private"));
  const facts = f.publishedFacts();
  const draft = projectShopifyIntentDraft({googleIntent:projectGoogleIntent([]),
    klaviyoProducts:projectOtherConversionFacts("klaviyo",facts).product,klaviyoFacts:facts});
  assert.deepEqual(draft.product.map(row=>[row.campaignType,row.productId,row.click,row.addToCart,row.checkout,row.purchase]).sort(), [
    ["campaign","101","1","1","1","1"], ["flow","102","1","1","1","1"],
  ]);
  assert.deepEqual(draft.channel.map(row=>[row.campaignType,row.click,row.addToCart,row.checkout,row.purchase]).sort(),
    [["campaign","1","1","1","1"],["flow","1","1","1","1"]]);
  assert.ok([...draft.product,...draft.channel].every(row=>row.clickToCartRate==="1"
    && row.cartToCheckoutRate==="1" && row.checkoutToPurchaseRate==="1"));
  assert.ok([...draft.product,...draft.channel].every(row=>!Object.hasOwn(row,"productViews")));
});


async function verifyMessageIntent({crossDay=false,kind="flow",withOpen=false}={}) {
  const config={productIntentReady:true,channelIntentReady:true,maxRequests:20};
  const prior=crossDay?fixture({...config,businessDate:"2026-11-02"}):null;
  const f=fixture({...config,...(prior?{businessDate:"2026-11-05",rawKey:prior.x.environment.ADSTABLE_SOURCE_EVIDENCE_ENCRYPTION_KEY_V1}:{})});
  const day=f.day, sendDay=prior?.day??day, products=["101","102"], group=kind+"-1", message=kind+"-msg";
  const sendCohort=(Date.parse(sendDay+"T09:00:00Z")/1000)+":"+message;
  const interactionId=product=>withOpen&&product==="102"?"opened-102":"click-"+product;
  function events(metric, fields) {
    return Response.json({data:products.map(product=>({type:"event",id:metric+"-"+product,
      attributes:{datetime:day+"T13:00:00Z",event_properties:fields(product)},
      relationships:{metric:{data:{type:"metric",id:metric}},attributions:{data:[{type:"attribution",id:"attr-"+metric+"-"+product}]}}})),
    included:products.map(product=>({type:"attribution",id:"attr-"+metric+"-"+product,relationships:{
      [kind]:{data:{type:kind,id:group}},...(withOpen&&product==="102"&&kind==="campaign"?{}:{[kind+"-message"]:{data:{type:kind+"-message",id:message}}}),
      event:{data:{type:"event",id:metric+"-"+product}},
      "attributed-event":{data:{type:"event",id:interactionId(product)}},
    }})),links:{next:null}});
  }
  function source(run) {
    const isHistoricalRun=run===prior;
    const fallback=run.x.hooks.fetch;
    run.x.hooks.fetch=(url,init)=>{
      if (url.hostname!=="a.klaviyo.com") return;
      if (withOpen&&url.pathname==="/api/events/opened-102") {
        assert.match(url.searchParams.get("fields[event]"),/event_properties/);
        return Response.json({data:{type:"event",id:"opened-102",attributes:{datetime:sendDay+"T10:00:00Z",
          event_properties:{$message:message,"$_cohort$message_send_cohort":sendCohort}},
          relationships:{metric:{data:{type:"metric",id:"open"}}}},
          included:[{type:"metric",id:"open",attributes:{name:"Opened Email",integration:{name:"Klaviyo"}}}]});
      }
      if (withOpen&&url.pathname==="/api/campaigns/"+group+"/relationships/campaign-messages") {
        return Response.json({data:[{type:"campaign-message",id:message}],links:{next:null}});
      }
      if (url.pathname.includes("values-reports")) {
        const flow=url.pathname.includes("flow");
        return Response.json({data:{type:flow?"flow-values-report":"campaign-values-report",attributes:{results:(flow?"flow":"campaign")===kind&&(!prior||isHistoricalRun)?[{
          groupings:{[kind+"_id"]:group,[kind+"_name"]:"Welcome",[kind+"_message_id"]:message,[kind+"_message_name"]:"Welcome",send_channel:"email"},
          statistics:{delivered:"2",clicks:"2",conversions:"2",conversion_value:"50"},
        }]:[]}},links:{next:null}});
      }
      const filter=url.searchParams.get("filter");
      if (url.pathname==="/api/events") {
        if (filter?.includes("'clicked'")) return Response.json({data:(prior&&!isHistoricalRun?[]:products.filter(product=>interactionId(product).startsWith("click-"))).map(product=>({type:"event",id:"click-"+product,
          attributes:{datetime:sendDay+"T10:00:00Z",event_properties:{$message:message,
            "$_cohort$message_send_cohort":sendCohort,URL:"https://test.myshopify.com/products/product-"+product}},
          relationships:{metric:{data:{type:"metric",id:"clicked"}}}})),links:{next:null}});
        if (isHistoricalRun) return Response.json({data:[],links:{next:null}});
        if (filter?.includes("'add'")) return events("add",ProductID=>({ProductID}));
        if (filter?.includes("'finish'")) return events("finish",product=>({$extra:{line_items:[{product_id:product}]}}));
        if (filter?.includes("'metric3'")) return events("metric3",ProductID=>({ProductID,Quantity:"1",$value:"25",OrderId:"order-"+ProductID}));
      }
      return fallback(url,init);
    };
  }
  let historyReads=0;
  if(prior){
    source(prior);
    prior.x.hooks.source=sql=>sql===KLAVIYO_CHANNEL_INTENT_READY_SQL?{rows:[{enabled:true,link_clicks_enabled:true,product_intent_enabled:true,click_history_enabled:true}]}:undefined;
    await installDailyProductsFixture(prior);
    const result=await createKlaviyoDailyRefreshExecution(prior.options).run();
    assert.equal(result.status,"completed",JSON.stringify(result));
    const batch=prior.x.writes.find(write=>write.read.dataset==="account_performance");
    const page=batch.pages.find(page=>page.family==="klaviyo_link_clicks");
    assert.ok(page.fieldCoverage.includes("interactionSends"));
    f.x.hooks.source=(sql,params)=>{
      if(sql===KLAVIYO_CHANNEL_INTENT_READY_SQL)return {rows:[{enabled:true,link_clicks_enabled:true,product_intent_enabled:true,click_history_enabled:true}]};
      if(sql!==KLAVIYO_CLICK_HISTORY_SQL)return;
      historyReads++;
      assert.deepEqual(JSON.parse(params[0]),batch.owner);
      assert.deepEqual(params.slice(1,3),[day,"UTC"]);
      return {rows:[{result:params[3]==="0"?[{attemptId:batch.attemptId,ordinal:0,day:prior.day,page}]:[]}]};
    };
  }
  source(f);
  await installDailyProductsFixture(f);
  const result=await createKlaviyoDailyRefreshExecution(f.options).run();
  assert.equal(result.status,"completed",JSON.stringify(result));
  assert.equal(historyReads,prior?(withOpen?2:1):0);
  assert.deepEqual(f.steps,["write","readback","closed","load"]);
  const providerCalls=f.x.f.http.map(value=>new URL(value)).filter(url=>url.hostname==="a.klaviyo.com");
  assert.equal(providerCalls.length,15+(withOpen?(kind==="campaign"?2:1):0));
  assert.equal(providerCalls.filter(url=>url.pathname==="/api/events/opened-102").length,withOpen?1:0);
  assert.equal(providerCalls.filter(url=>url.pathname.endsWith("/relationships/campaign-messages")).length,withOpen&&kind==="campaign"?1:0);
  assert.notEqual(result.intentAttributionPartial,true);
  const facts=f.publishedFacts();
  if(!withOpen){
    const activity=f.written.filter(({row})=>row.entity_type==="klaviyo_product_intent_events")
      .flatMap(({row})=>row.metric_extensions.rows);
    const sales=f.written.filter(({table})=>table==="cpd_product_sales_facts").map(({row})=>row.native_sales_metrics);
    assert.deepEqual(activity.map(row=>row.sendDays),Array(4).fill({[sendDay]:"1"}));
    assert.deepEqual(sales.map(row=>row.klaviyo_intent_send_date),[sendDay,sendDay]);
  }
  if(withOpen&&kind==="campaign"){
    assert.equal(facts.filter(fact=>fact.table_name==="klaviyo_open_purchase"&&fact.business_date===day).length,1);
    const opened=f.written.find(({table,row})=>table==="cpd_product_sales_facts"&&row.native_sold_product_id==="102").row;
    assert.deepEqual(opened.native_sales_metrics.klaviyo_open_sale,{campaignId:group,messageId:message});
    assert.equal(opened.sales_quantity,"1");
    assert.equal(opened.sales_value,"25");
    assert.equal(opened.native_sales_metrics.klaviyo_open_send_date,sendDay);
  }
  if (prior) {
    const monday=projectOtherConversionFacts("klaviyo",[...prior.publishedFacts(),...f.publishedFacts(sendDay)]);
    const thursday=projectOtherConversionFacts("klaviyo",facts);
    for(const level of ["product","channel"]){
      assert.equal(monday[level].reduce((n,r)=>n+Number(r.sales),0),50);
      assert.equal(monday[level].reduce((n,r)=>n+Number(r.quantityOrdered),0),2);
      assert.ok(monday[level].every(r=>r.businessDate===sendDay && r.channelId===message));
      assert.equal(thursday[level].length,0);
    }
  }
  const counts=row=>[row.click,row.addToCart,row.checkout,row.purchase];
  const draft=projectShopifyIntentDraft({googleIntent:projectGoogleIntent([]),klaviyoChannelIntent:projectChannelIntent("klaviyo",facts),
    klaviyoProducts:projectOtherConversionFacts("klaviyo",facts).product,klaviyoFacts:facts});
  for (const grain of ["product","channel"]) {
    assert.deepEqual(draft[grain].map(row=>[row.businessDate,row.productId,row.channelId,...counts(row),
      row.clickToCartRate,row.cartToCheckoutRate,row.checkoutToPurchaseRate]).sort(),
    products.map(id=>{
      const click=prior||(withOpen&&id==="102")?null:"1";
      return [day,id,message,click,"1","1","1",click,"1","1"];
    }));
  }
}

test("Klaviyo one Flow message keeps two verified products on their action day in both Intent reports",()=>verifyMessageIntent());
for(const kind of ["campaign","flow"]) {
  test("Klaviyo Friday refresh links Thursday "+kind+" actions to Monday clicks from encrypted history",async t=>{
    t.mock.method(Date,"now",()=>Date.parse("2026-11-06T12:00:00Z"));
    await verifyMessageIntent({crossDay:true,kind});
  });
}

for (const kind of ["campaign","flow"]) {
  test("Klaviyo "+kind+" attributes a click and an open to separate products on their purchase day",async t=>{
    t.mock.method(Date,"now",()=>Date.parse("2026-11-06T12:00:00Z"));
    await verifyMessageIntent({kind,withOpen:true});
    await verifyMessageIntent({kind,withOpen:true,crossDay:true});
  });
}


test("Klaviyo normal TRY Campaign and Flow unit sales bind the verified Shopify main product before the Dataset receipt", async () => {
  const f=fixture({maxRequests:20,productIntentReady:true,channelIntentReady:true,mobileReady:true,contributionProof:true});
  let publication;
  await installDailyProductsFixture(f);
  const result=await createKlaviyoDailyRefreshExecution({...f.options,async deliver(args){publication=args;return false;}}).run();
  assert.equal(result.status,"completed",JSON.stringify(result));
  assert.equal(result.delivery,"unconfirmed");
  assert.equal(publication.receipt.jobCompleted,true);
  assert.deepEqual(f.steps,["write","readback","closed"]);
  const sales=f.written.filter(({table})=>table==="cpd_product_sales_facts").map(({row})=>row);
  assert.equal(sales.length,9);
  const conversions=projectOtherConversionFacts("klaviyo",f.publishedFacts());
  for(const rows of [conversions.product,conversions.channel]){
    assert.equal(rows.reduce((sum,row)=>sum+Number(row.sales),0),205);
    assert.equal(rows.reduce((sum,row)=>sum+Number(row.quantityOrdered),0),9);
    assert.equal(rows.filter(row=>row.channelId==="campaign-msg").reduce((sum,row)=>sum+Number(row.sales),0),75);
  }
  assert.ok(sales.every(row=>row.sales_quantity==="1"&&row.source_currency==="TRY"));
  for(const row of sales){
    assert.deepEqual(row.product_context.shopify_sale_product,{product_id:row.native_sold_product_id,variant_id:row.native_sold_product_id==="102"?"202":null,
      product_title:row.native_sold_product_id==="101"?"Lotus Bracelet":"Silver Earring"});
  }
  const opened=sales.filter(row=>row.native_sales_metrics.klaviyo_open_sale);
  assert.equal(opened.length,3);
  assert.ok(opened.every(row=>row.native_sales_metrics.klaviyo_open_sale.messageId==="campaign-msg"));
  assert.equal(opened.filter(row=>row.native_sales_metrics.klaviyo_open_purchase).length,1);
  for(const kind of ["campaign","flow"]){
    const rows=sales.filter(row=>row.root_entity_type===kind||kind==="campaign"&&row.native_sales_metrics.klaviyo_open_sale);
    assert.equal(rows.reduce((total,row)=>total+Number(row.sales_quantity),0),kind==="campaign"?5:4);
    assert.equal(rows.reduce((total,row)=>total+Number(row.sales_value),0),kind==="campaign"?115:90);
  }
});

test("Klaviyo Campaign opens reconcile once and store-only sales stay outside both Conversions levels", async () => {
  const f=fixture({maxRequests:20,productIntentReady:true,channelIntentReady:true,mobileReady:true,
    contributionProof:true,proofCurrency:"USD",organicOrder:true});
  await installDailyProductsFixture(f);
  const result=await createKlaviyoDailyRefreshExecution(f.options).run();
  assert.equal(result.status,"completed",JSON.stringify(result));
  if(f.deliveryError)throw f.deliveryError;
  assert.equal(result.delivery,"delivered");
  assert.equal(f.written.filter(({row})=>row.sales_role_evidence?.reason==="attribution_not_observed").length,1);
  const report=projectOtherConversionFacts("klaviyo",f.publishedFacts());
  for(const grain of ["product","channel"]){
    const campaign=report[grain].filter(row=>row.channelId==="campaign-msg" && row.sales!=null && row.sales!=="0");
    assert.deepEqual(campaign.map(row=>[row.quantityOrdered,row.sales]),[["3","75"]]);
    const rows=f.sent.filter(event=>event.event_handle==="adstable-1."+grain+"_conversions_usd").map(event=>event.attributes);
    const total=field=>rows.reduce((n,row)=>n+(row[field]??0),0);
    assert.deepEqual([total("click_count"),total("spend_amount"),total("quantity_ordered_count"),
      total("sales_amount")],[15,14200,9,20500]);
  }
});

test("Klaviyo Campaign and Flow A/B messages allocate clicks and spend once at both Conversions levels", async () => {
  const f = fixture({maxRequests:20, productIntentReady:true, channelIntentReady:true, mobileReady:true,
    contributionProof:true, proofCurrency:"USD", emailVariations:true});
  await installDailyProductsFixture(f);
  const result = await createKlaviyoDailyRefreshExecution(f.options).run();
  assert.equal(result.status, "completed", JSON.stringify(result));
  if (f.deliveryError) throw f.deliveryError;
  assert.equal(result.delivery, "delivered");
  assert.deepEqual(f.steps, ["write","readback","closed","load"]);
  const facts = f.publishedFacts();
  const projected = projectOtherConversionFacts("klaviyo", facts);
  const summary = summarizeConversions(projected.product, projected.channel);
  const intent = projectShopifyIntentDraft({googleIntent:projectGoogleIntent([]),
    klaviyoProducts:projected.product, klaviyoFacts:facts});
  const names = new Map([
    ["gid://shopify/Product/101", "Lotus Bracelet"], ["gid://shopify/Product/102", "Silver Earring"],
  ]);
  const draft = projectShopifyConversionsDraft(summary, {includeRowKeys:true});
  const expectedProductNet = [
    ["Launch","Lotus Bracelet",7500,3333,4167],
    ["Launch sms","Lotus Bracelet",2000,800,1200],
    ["Launch sms","Silver Earring",0,400,-400],
    ["Launch whatsapp","Lotus Bracelet",2000,600,1400],
    ["Launch whatsapp","Silver Earring",0,300,-300],
    ["Welcome","Silver Earring",5000,6667,-1667],
    ["Welcome sms","Lotus Bracelet",0,400,-400],
    ["Welcome sms","Silver Earring",2000,800,1200],
    ["Welcome whatsapp","Lotus Bracelet",0,300,-300],
    ["Welcome whatsapp","Silver Earring",2000,600,1400],
  ].sort();
  const amounts = a => [a.channel,a.product,a.sales_amount,a.spend_amount,a.sales_after_spend_amount];
  assert.deepEqual(draft.product.map(e => amounts(e.attributes)).sort(),expectedProductNet);
  assert.deepEqual(f.sent.filter(e => e.event_handle === "adstable-1.product_conversions_usd")
    .map(e => amounts(e.attributes)).sort(),expectedProductNet);
  assert.deepEqual(summary.totals.product.map(r => [r.sales,r.spend,r.salesAfterSpend]),[["205","142","63"]]);
  assert.deepEqual(summary.charts.product.points.map(p => p.salesAfterSpend),["63"]);
  const channelEvents = f.sent.filter(e => e.event_handle === "adstable-1.channel_conversions_usd");
  assert.deepEqual(draft.channel.map(e => amounts(e.attributes)).sort(),expectedProductNet);
  assert.deepEqual(channelEvents.map(e => amounts(e.attributes)).sort(),expectedProductNet);
  assert.equal(summary.channel.length,6);
  for (const [label,sales,cost,net] of [
    ["Launch",75,33.33,41.67],["Welcome",50,66.67,-16.67],
    ["Launch sms",20,12,8],["Welcome sms",20,12,8],
    ["Launch whatsapp",20,9,11],["Welcome whatsapp",20,9,11],
  ]) {
    const group = summary.channel.find(r => r.products.some(p => p.conversionChannelName === label));
    assert.deepEqual([group.sales,group.spend,group.salesAfterSpend],[String(sales),String(cost),String(net)],label);
    const children = channelEvents.map(e => e.attributes).filter(a => a.channel === label);
    const sums = ["sales_amount","spend_amount","sales_after_spend_amount"]
      .map(field => children.reduce((sum,a) => sum + a[field],0));
    assert.deepEqual(sums,[sales*100,Math.round(cost*100),Math.round(net*100)],label);
  }
  assert.deepEqual(summary.totals.channel.map(r => [r.sales,r.spend,r.salesAfterSpend]),[["205","142","63"]]);
  assert.deepEqual(summary.charts.channel.points.map(p => p.salesAfterSpend),["63"]);
  for (const grain of ["product","channel"]) {
    const [total] = summary.totals[grain];
    assert.deepEqual([total.click,total.spend,total.cpc,total.sales,total.roas],
      ["15","142","9.466667","205","1.443662"]);
    assert.ok(draft[grain].every(e => e.coverage.cpc && e.coverage.roas));
  }
  for (const group of summary.channel) {
    const label = group.products[0].conversionChannelName;
    const sms = label.endsWith(" sms");
    const whatsapp = label.endsWith(" whatsapp");
    const cpc = sms ? "4" : whatsapp ? "3" : label === "Launch" ? "33.33" : "33.335";
    assert.deepEqual([group.cpc,group.roas],[cpc,sms ? "1.666667" : whatsapp ? "2.222222" : label === "Launch" ? "2.250225" : "0.749963"],label);
    for (const item of group.products) {
      const roas = item.sales === "0" ? "0" : sms ? "2.5" : whatsapp ? "3.333333" : label === "Launch" ? "2.250225" : "0.749963";
      assert.deepEqual([item.cpc,item.roas],[cpc,roas],label);
    }
  }
  for (const grain of ["product","channel"]) {
    const rows = grain === "product" ? summary.product : summary.channel.flatMap(group => group.products);
    const sold = rows.filter(row => row.quantityOrdered != null);
    assert.equal(sold.length, 6);
    for (const row of sold) {
      assert.equal(row.shopifyProductId, "gid://shopify/Product/" + row.productId);
      assert.equal(row.shopifyProductTitle, names.get(row.shopifyProductId));
      assert.ok(draft[grain].some(({attributes:a}) => a.channel === row.conversionChannelName
        && a.product === row.shopifyProductTitle && a.quantity_ordered_count === Number(row.quantityOrdered)));
    }
  }
  for (const [kind, product, spend, qty, sales, net] of [
    ["campaign","101","33.33","3","75","41.67"], ["flow","102","66.67","2","50","-16.67"],
  ]) {
    const message = kind + "-msg";
    const native = f.written.filter(({table,row}) => table === "pd_facts" && row.entity_id === message);
    assert.deepEqual(native.map(({row}) => row.reporting_scope.native_breakdowns.variation_id).sort(), ["A","B"]);
    for (const grain of ["product","channel"]) {
      const byMessage = row => row.channelId === message;
      const rows = summary[grain].filter(row => byMessage(row) && (grain === "channel" || row.productId === product));
      assert.equal(rows.length, 1);
      const [r] = rows;
      assert.deepEqual([r.click,r.spend,r.cpc,r.quantityOrdered,grain === "channel" ? r.purchase : r.conversionPurchase,
        r.sales,r.salesAfterSpend,r.roas], [kind==="flow"?"2":"1",spend,kind==="flow"?"33.335":"33.33",qty,"1",sales,net,kind==="flow"?"0.749963":"2.250225"]);
      assert.deepEqual(intent[grain].filter(row => byMessage(row) && row.productId === product)
        .map(row => [row.click,row.purchase]), [["1","1"]]);
    }
  }
  for (const grain of ["product","channel"]) {
    const rows = f.sent.filter(event => event.event_handle === "adstable-1."+grain+"_conversions_usd").map(event => event.attributes);
    assert.deepEqual([...new Set(rows.map(r => r.channel))].sort(),
      ["Launch","Launch sms","Launch whatsapp","Welcome","Welcome sms","Welcome whatsapp"]);
    assert.ok(rows.every(r => ["Lotus Bracelet","Silver Earring","Unknown"].includes(r.product)));
    const total = field => rows.reduce((sum,row) => sum + (row[field] ?? 0), 0);
    assert.deepEqual([total("click_count"),total("spend_amount"),total("quantity_ordered_count"),
      total("sales_amount")],
      [15,14200,9,20500]);
    // Revenue reconciles fully. Four additional clicked products have costs
    // but no remaining revenue. Money alone cannot prove unit counts.
    const clickOnly = rows.filter(r => r.sales_amount === 0);
    assert.deepEqual(clickOnly.map(r => [r.channel,r.product,r.spend_amount,r.sales_after_spend_amount]).sort(),[
      ["Launch sms","Silver Earring",400,-400],["Launch whatsapp","Silver Earring",300,-300],
      ["Welcome sms","Lotus Bracelet",400,-400],["Welcome whatsapp","Lotus Bracelet",300,-300],
    ]);
    assert.ok(clickOnly.every(r => !Object.hasOwn(r,"quantity_ordered_count")));
    assert.equal(total("sales_after_spend_amount"),6300);
    for (const [channel,product,spend,net] of [["Launch","Lotus Bracelet",3333,4167],["Welcome","Silver Earring",6667,-1667]]) {
      const email = rows.filter(row => row.channel === channel);
      assert.deepEqual(email.filter(row => row.product === product)
        .map(row => [row.click_count,row.spend_amount,row.sales_after_spend_amount]), [[channel==="Welcome"?2:1,spend,net]]);
      assert.ok(email.every(row => row.product === product || row.spend_amount == null));
    }
  }
});

test("Klaviyo Campaign and Flow split SMS spend once across products when both variations receive clicks", async () => {
  const f = fixture({maxRequests:20, productIntentReady:true, channelIntentReady:true, mobileReady:true,
    contributionProof:true, proofCurrency:"USD", emailVariations:true, smsVariations:true, maxRows:200});
  await installDailyProductsFixture(f);
  const result = await createKlaviyoDailyRefreshExecution(f.options).run();
  assert.equal(result.status, "completed", JSON.stringify(result));
  if (f.deliveryError) throw f.deliveryError;
  assert.equal(result.delivery, "delivered");
  const p = projectOtherConversionFacts("klaviyo", f.publishedFacts());
  const summary = summarizeConversions(p.product, p.channel);
  for (const [kind, sold, other] of [["campaign","101","102"],["flow","102","101"]]) {
    const message = kind+"-sms";
    const native = f.written.filter(({table,row}) => table === "pd_facts" && row.entity_id === message);
    assert.deepEqual(native.map(({row}) => [row.reporting_scope.native_breakdowns.variation_id, row.ad_click]).sort(),
      [["A","2"],["B","1"]]);
    const channels = summary.channel.filter(r => r.channelId === message);
    assert.equal(channels.length,1);
    const [channel] = channels;
    assert.deepEqual([channel.click,channel.spend,channel.cpc,channel.quantityOrdered,channel.purchase,channel.sales,channel.roas],
      ["3","12","4","1","1","20","1.666667"]);
    for (const rows of [summary.product,channel.products]) {
      const products = rows.filter(r => r.channelId === message && r.productId != null);
      assert.equal(products.length,2);
      const a = products.find(r => r.productId === sold), b = products.find(r => r.productId === other);
      assert.deepEqual([a.click,a.spend,a.cpc,a.quantityOrdered,a.conversionPurchase,a.sales,a.salesAfterSpend,a.roas],
        ["2","8","4","1","1","20","12","2.5"]);
      assert.deepEqual([b.click,b.spend,b.cpc],["1","4","4"]);
    }
    for (const grain of ["product","channel"]) {
      const rows = f.sent.filter(e => e.event_handle === "adstable-1."+grain+"_conversions_usd").map(e => e.attributes);
      assert.deepEqual(rows.filter(r => r.channel === (kind==="campaign"?"Launch sms":"Welcome sms") && r.spend_amount != null)
        .map(r => [r.product,r.click_count,r.spend_amount]).sort(), [[sold==="101"?"Lotus Bracelet":"Silver Earring",2,800],[other==="101"?"Lotus Bracelet":"Silver Earring",1,400]].sort());
      const sum = key => rows.reduce((n,r) => n + (r[key] ?? 0), 0);
      assert.deepEqual([sum("click_count"),sum("spend_amount"),sum("quantity_ordered_count"),
        sum("sales_amount")],[15,14200,9,20500]);
    }
  }
});

test("Klaviyo multi-product Campaign and Flow orders count once per product and once per message", () =>
  checkKlaviyoOrders(false));

test("Klaviyo distinct Campaign and Flow orders retain quantity without Purchase in Conversions", () =>
  checkKlaviyoOrders(true));

async function checkKlaviyoOrders(separateOrders) {
  const f = fixture({maxRequests:20, maxRows:200, productIntentReady:true, channelIntentReady:true,
    mobileReady:true, contributionProof:true, proofCurrency:"USD", multiProduct:true, separateOrders});
  await installDailyProductsFixture(f);
  const result = await createKlaviyoDailyRefreshExecution(f.options).run();
  if (f.deliveryError) throw f.deliveryError;
  assert.equal(result.status, "completed", JSON.stringify(result));
  assert.equal(result.delivery, "delivered");
  assert.deepEqual(f.steps, ["write","readback","closed","load"]);
  const projection = projectOtherConversionFacts("klaviyo", f.publishedFacts());
  const summary = summarizeConversions(projection.product, projection.channel);
  const sent = grain => f.sent.filter(event => event.event_handle === "adstable-1."+grain+"_conversions_usd")
    .map(event => event.attributes);
  const products = sent("product"), channels = sent("channel");
  const sum = (rows, key) => rows.reduce((total,row) => total + (row[key] ?? 0), 0);
  assert.equal(summary.channel.length, 6);
  for (const [name, clicks, spend, units, sales, cpc, roas] of [
    ["Launch",2,40,3,75,"20","1.875"], ["Welcome",3,60,2,50,"20","0.833333"],
    ["Launch sms",3,12,2,20,"4","1.666667"], ["Welcome sms",3,12,2,20,"4","1.666667"],
    ["Launch whatsapp",3,9,2,20,"3","2.222222"], ["Welcome whatsapp",3,9,2,20,"3","2.222222"],
  ]) {
    const byName = row => row.channel === name;
    const items = products.filter(byName), children = channels.filter(byName);
    const expected = name === "Launch" ? [[1,20,"20",50,30,"2.5"],[1,20,"20",25,5,"1.25"]]
      : name === "Welcome" ? [[1,20,"20",25,5,"1.25"],[2,40,"20",25,-15,"0.625"]]
      : name.endsWith("sms") ? [[2,8,"4",10,2,"1.25"],[1,4,"4",10,6,"2.5"]]
      : [[2,6,"3",10,4,"1.666667"],[1,3,"3",10,7,"3.333333"]];
    if (name.startsWith("Welcome ")) expected.reverse();
    const source = summary.product.filter(r => r.conversionChannelName === name && r.productId != null)
      .sort((a,b) => a.productId.localeCompare(b.productId));
    assert.deepEqual(source.map(r => [r.productId,r.cpc,r.roas]),
      expected.map((r,i) => [String(101+i),r[2],r[5]]), name);
    const group = summary.channel.find(row => row.conversionChannelName === name);
    assert.deepEqual([group.cpc, group.roas, group.purchase], [cpc,roas,separateOrders ? "2" : "1"], name);
    assert.deepEqual(group.products.map(row => [row.productId,row.conversionPurchase]).sort(), [["101","1"],["102","1"]]);
    assert.equal(items.length, 2, name);
    assert.deepEqual(group.products.map(row => [row.productId,row.cpc,row.roas]).sort(),
      expected.map((r,i) => [String(101+i),r[2],r[5]]), name);
    assert.equal(children.length, 2, name);
    const sold = rows => rows.filter(row => row.quantity_ordered_count != null);
    for (const rows of [items, children]) {
      assert.deepEqual(sold(rows).sort((a,b) => a.product.localeCompare(b.product))
        .map(row => [row.click_count,row.spend_amount,row.sales_amount,row.sales_after_spend_amount]),
        expected.map(([click,cost,,amount,net]) => [click,cost*100,amount*100,net*100]), name);
      assert.deepEqual(sold(rows).map(row => [row.product,row.quantity_ordered_count]).sort(),
        [["Lotus Bracelet",units-1],["Silver Earring",1]], name);
      assert.deepEqual(["click_count","spend_amount","quantity_ordered_count","sales_amount","sales_after_spend_amount"]
        .map(key => sum(rows,key)), [clicks,spend*100,units,sales*100,(sales-spend)*100], name);
    }
    assert.ok(items.every(item => !Object.hasOwn(item,"conversion_purchase_count")), name);
    assert.ok(children.every(child => !Object.hasOwn(child,"purchase_count")), name);
  }
  for (const rows of [products, channels]) {
    assert.equal(rows.length, 12);
    assert.ok(rows.every(row => row.product !== "Unknown"));
    assert.deepEqual(["click_count","spend_amount","quantity_ordered_count","sales_amount","sales_after_spend_amount"]
      .map(key => sum(rows,key)), [17,14200,13,20500,6300]);
  }
}

test("Klaviyo email estimate is shared once by activity-day clicks across Campaign and Flow attribution", async () => {
  // 2400 USD / 30 = 80 USD. 4:5 daily clicks allocate 35.56:44.44 USD.
  // Campaign click weights are 3:1 and Flow weights are 1:4 including the prior send. Both products sell.
  const expected = [
    ["Launch","Lotus Bracelet",3,26.67,"8.89",2,50,23.33,"1.874766"],
    ["Launch","Silver Earring",1,8.89,"8.89",1,25,16.11,"2.812148"],
    ["Welcome","Lotus Bracelet",1,8.89,"8.89",1,25,16.11,"2.812148"],
    ["Welcome","Silver Earring",4,35.55,"8.8875",1,25,-10.55,"0.703235"],
  ];
  for (const [campaignOpen,emailVariations] of [[false,false],[true,false],[false,true],[true,true]]) {
    const f = fixture({maxRequests:20,maxRows:200,productIntentReady:true,channelIntentReady:true,
      mobileReady:true,contributionProof:true,proofCurrency:"USD",multiProduct:true,weightedEmail:true,campaignOpen,emailVariations});
    await installDailyProductsFixture(f);
    const result = await createKlaviyoDailyRefreshExecution(f.options).run();
    if (f.deliveryError) throw f.deliveryError;
    assert.equal(result.status,"completed",JSON.stringify(result));
    assert.equal(result.delivery,"delivered");
    assert.deepEqual(f.steps,["write","readback","closed","load"]);
    const facts = f.publishedFacts();
    assert.equal(f.snapshots.size, 2);
    for (const snapshot of f.snapshots.values()) {
      const stored = readShopifyReportPublicationSnapshot({
        publication: {...snapshot.binding,coverage:"complete"}, expectedDigest:snapshot.digest, snapshot,
        cipher:createConfiguredSourceEvidenceCipher(f.x.environment),now:f.day+"T12:00:00.000Z",
      });
      assert.deepEqual(stored.spendBasis, {
        periodId:"00000000-0000-4000-8000-000000000022", version:"2", effectiveFrom:f.day,
        amount:"2400", currency:"USD",
      });
      assert.ok(stored.rows.every(row=>!Object.hasOwn(row.metrics,"spendBasis")));
    }
    assert.ok(!JSON.stringify(f.sent).includes("00000000-0000-4000-8000-000000000022"));
    const messages = facts.filter(row => row.table_name === "pd_facts");
    assert.deepEqual(messages.filter(row => row.klaviyo_medium === "email")
      .map(row => [row.channel_id,row.klaviyo_email_delivered,row.klaviyo_monthly_estimate]).sort(),
      emailVariations
        ? [["campaign-msg","300","2400"],["campaign-msg","300","2400"],["flow-msg","200","2400"],["flow-msg","200","2400"]]
        : [["campaign-msg","600","2400"],["flow-msg","400","2400"]]);
    assert.ok(messages.filter(row => row.klaviyo_medium !== "email").every(row => row.klaviyo_monthly_estimate == null));
    assert.ok(f.written.some(({row}) => row.entity_type === "klaviyo_link_clicks" &&
      row.metric_extensions.rows.some(link => link.sendDate === f.previous && link.clickDate === f.day)));
    assert.equal(facts.some(row => row.table_name === "klaviyo_open_purchase" && row.channel_id === "campaign-msg"),campaignOpen);
    const projected = projectOtherConversionFacts("klaviyo",facts);
    const summary = summarizeConversions(projected.product,projected.channel);
    const email = r => ["campaign-msg","flow-msg"].includes(r.channelId);
    const measures = r => [Number(r.click),Number(r.spend),r.cpc,Number(r.quantityOrdered),
      Number(r.sales),Number(r.salesAfterSpend),r.roas];
    assert.deepEqual(summary.channel.filter(email).map(r => [r.conversionChannelName,...measures(r)]).sort(),
      [["Launch",4,35.56,"8.89",3,75,39.44,"2.109111"],["Welcome",5,44.44,"8.888",2,50,5.56,"1.125113"]]);
    for (const grain of ["product","channel"]) {
      const rows = grain === "product" ? summary.product : summary.channel.flatMap(group => group.products);
      assert.deepEqual(rows.filter(email).map(r => [r.conversionChannelName,r.shopifyProductTitle,...measures(r)]).sort(),expected);
      assert.ok(summary[grain].every(r => (r.spendBasis === "estimated") === email(r)));
      const events = f.sent.filter(e => e.event_handle === "adstable-1."+grain+"_conversions_usd").map(e => e.attributes);
      assert.equal(events.length,12);
      const sentEmail = events.filter(a => a.channel === "Launch" || a.channel === "Welcome");
      assert.deepEqual(sentEmail.map(a => [a.channel,a.product,a.click_count,a.spend_amount,
        a.quantity_ordered_count,a.sales_amount,a.sales_after_spend_amount]).sort(),
        expected.map(([channel,product,click,cost,,qty,sales,net]) => [channel,product,click,Math.round(cost*100),qty,sales*100,Math.round(net*100)]));
      assert.equal(sentEmail.reduce((n,a) => n+a.spend_amount,0),8000);
      assert.deepEqual(sentEmail.map(a => [a.platform,a.campaign,a.channel]).sort(),
        expected.map(([channel]) => ["Klaviyo",channel,channel]));
      assert.ok(events.every(a => !Object.hasOwn(a,grain === "product" ? "conversion_purchase_count" : "purchase_count")));
      assert.deepEqual(["click_count","spend_amount","quantity_ordered_count","sales_amount","sales_after_spend_amount"]
        .map(field => events.reduce((n,a) => n+a[field],0)),[21,12200,13,20500,8300]);
    }
    assert.ok(f.claims.size > 0 && [...f.claims.values()].every(value => value === "received"));
  }
});

test("Klaviyo mobile spend follows each Campaign and Flow message through both Conversions levels", async () => {
  // Different amounts per message and opposite SMS/WhatsApp click distributions
  // make both cross-message spend leaks and reused email weights observable.
  const messages = [
    ["campaign-sms","Launch sms","12","4","1.666667",[[2,8,"1.25"],[1,4,"2.5"]]],
    ["campaign-whatsapp","Launch whatsapp","9","3","2.222222",[[1,3,"3.333333"],[2,6,"1.666667"]]],
    ["flow-sms","Welcome sms","6","2","3.333333",[[1,2,"5"],[2,4,"2.5"]]],
    ["flow-whatsapp","Welcome whatsapp","3","1","6.666667",[[2,2,"5"],[1,1,"10"]]],
  ];
  for (const smsVariations of [false,true]) {
    const f = fixture({maxRequests:20,maxRows:200,productIntentReady:true,channelIntentReady:true,
      mobileReady:true,contributionProof:true,proofCurrency:"USD",multiProduct:true,distinctMobile:true,smsVariations});
    await installDailyProductsFixture(f);
    const result = await createKlaviyoDailyRefreshExecution(f.options).run();
    if (f.deliveryError) throw f.deliveryError;
    assert.equal(result.status,"completed",JSON.stringify(result));
    assert.equal(result.delivery,"delivered");
    assert.deepEqual(f.steps,["write","readback","closed","load"]);
    const facts = f.publishedFacts();
    const projection = projectOtherConversionFacts("klaviyo",facts);
    const summary = summarizeConversions(projection.product,projection.channel);
    assert.equal(summary.channel.length,6);
    assert.equal(summary.product.length,12);
    const metrics = r => [r.click,r.spend,r.cpc,r.quantityOrdered,r.sales,r.salesAfterSpend,r.roas];
    for (const [id,label,spend,cpc,roas,shares] of messages) {
      const [kind,medium] = id.split("-");
      const expected = smsVariations && medium === "sms"
        ? (kind === "campaign" ? ["4.8","7.2"] : ["2.4","3.6"]) : [spend];
      const native = f.written.filter(({table,row}) => table === "pd_facts" && row.entity_id === id);
      assert.deepEqual(native.map(({row}) => row.spend_value).sort(),expected,id);
      const read = facts.filter(row => row.table_name === "pd_facts" && row.channel_id === id);
      assert.deepEqual(read.map(r => r.spend_value).sort(),expected,id);
      assert.ok(read.every(r => r.klaviyo_medium === medium && r.klaviyo_monthly_estimate == null));
      const channel = summary.channel.find(r => r.channelId === id);
      assert.equal(channel.campaignType,kind);
      assert.equal(channel.conversionChannelName,label);
      assert.notEqual(channel.spendBasis,"estimated");
      assert.deepEqual(metrics(channel),["3",spend,cpc,"2","20",String(20-Number(spend)),roas],id);
      for (const grain of ["product","channel"]) {
        const products = grain === "product" ? summary.product.filter(r => r.channelId === id) : channel.products;
        const events = f.sent.filter(e => e.event_handle === "adstable-1."+grain+"_conversions_usd" &&
          e.attributes.channel === label).map(e => e.attributes);
        assert.equal(products.length,2);
        assert.equal(events.length,2);
        for (const [index,[click,cost,productRoas]] of shares.entries()) {
          const title = index === 0 ? "Lotus Bracelet" : "Silver Earring";
          const product = products.find(r => r.productId === String(101+index));
          assert.equal(product.shopifyProductTitle,title);
          assert.notEqual(product.spendBasis,"estimated");
          assert.deepEqual(metrics(product),[String(click),String(cost),cpc,"1","10",String(10-cost),productRoas],id);
          const sent = events.find(a => a.product === title);
          assert.deepEqual([sent.platform,sent.campaign,sent.click_count,sent.spend_amount,sent.quantity_ordered_count,
            sent.sales_amount,sent.sales_after_spend_amount],["Klaviyo",label.split(" ")[0],click,cost*100,1,1000,(10-cost)*100]);
        }
        assert.equal(events.reduce((sum,row) => sum+row.spend_amount,0),Number(spend)*100,id);
      }
    }
    for (const grain of ["product","channel"]) {
      const events = f.sent.filter(e => e.event_handle === "adstable-1."+grain+"_conversions_usd").map(e => e.attributes);
      assert.equal(events.length,12);
      assert.ok(events.every(a => !Object.hasOwn(a,grain === "product" ? "conversion_purchase_count" : "purchase_count")));
      const totals = rows => ["click_count","spend_amount","quantity_ordered_count","sales_amount","sales_after_spend_amount"]
        .map(field => rows.reduce((sum,row) => sum+row[field],0));
      assert.deepEqual(totals(events.filter(a => a.channel.endsWith(" sms"))),[6,1800,4,4000,2200]);
      assert.deepEqual(totals(events.filter(a => a.channel.endsWith(" whatsapp"))),[6,1200,4,4000,2800]);
      assert.deepEqual(totals(events),[17,13000,13,20500,7500]);
    }
    assert.ok(f.claims.size > 0 && [...f.claims.values()].every(value => value === "received"));
  }
});

test("Klaviyo zero order day retains true zeros and every product cost for Campaign and Flow", async () => {
  const f = fixture({maxRequests:20,maxRows:200,productIntentReady:true,channelIntentReady:true,
    mobileReady:true,contributionProof:true,proofCurrency:"USD",multiProduct:true,noOrders:true});
  await installDailyProductsFixture(f);
  const result = await createKlaviyoDailyRefreshExecution(f.options).run();
  if (f.deliveryError) throw f.deliveryError;
  assert.equal(result.status,"completed",JSON.stringify(result));
  assert.equal(result.delivery,"delivered");
  assert.deepEqual(f.steps,["write","readback","closed","load"]);
  const facts = f.publishedFacts();
  assert.equal(facts.filter(r => r.table_name === "cpd_product_sales_facts").length,0);
  const native = facts.filter(r => r.table_name === "pd_facts");
  assert.equal(native.length,6);
  assert.ok(native.every(r => r.sales_quantity === "0" && r.sales_value === "0"));
  const projected = projectOtherConversionFacts("klaviyo",facts);
  const summary = summarizeConversions(projected.product,projected.channel);
  const fields = r => [r.click,r.spend,r.cpc,r.quantityOrdered,r.sales,r.salesAfterSpend,r.roas];
  for (const [label,click,cost,cpc,lotus,silver] of [
    ["Launch","2","40","20",20,20],["Welcome","3","60","20",20,40],
    ["Launch sms","3","12","4",8,4],["Welcome sms","3","12","4",4,8],
    ["Launch whatsapp","3","9","3",6,3],["Welcome whatsapp","3","9","3",3,6],
  ]) {
    const channel = summary.channel.find(r => r.conversionChannelName === label);
    assert.deepEqual(fields(channel),[click,cost,cpc,"0","0","-"+cost,"0"],label);
    for (const grain of ["product","channel"]) {
      const rows = grain === "product" ? summary.product : channel.products;
      const events = f.sent.filter(e => e.event_handle === "adstable-1."+grain+"_conversions_usd" && e.attributes.channel === label);
      assert.equal(events.length,2);
      for (const [id,name,amount] of [["101","Lotus Bracelet",lotus],["102","Silver Earring",silver]]) {
        const clicks = amount / Number(cpc);
        assert.deepEqual(fields(rows.find(r => r.productId === id && r.conversionChannelName === label)),
          [String(clicks),String(amount),cpc,"0","0",String(-amount),"0"],label);
        const a = events.find(e => e.attributes.product === name).attributes;
        assert.deepEqual([a.platform,a.campaign,a.click_count,a.spend_amount,a.quantity_ordered_count,
          a.sales_amount,a.sales_after_spend_amount],["Klaviyo",label.split(" ")[0],clicks,amount*100,0,0,-amount*100]);
      }
    }
  }
  for (const grain of ["product","channel"]) {
    assert.deepEqual(fields(summary.totals[grain][0]),["17","142","8.352941","0","0","-142","0"]);
  }
});
