import assert from "node:assert/strict";
import test from "node:test";
import {prepareShopifyReportEvent, sendShopifyReportEvent} from "../app/lib/reporting/shopify-report-event.server.js";

const required = {
  advertised_product: "A", sold_product: "B", campaign: "Campaign", contribution_role: "Contribution From",
  contributed_quantity: 0,
};
const event = {
  shopId: "gid://shopify/Shop/1234",
  eventHandle: "adstable-1.product_ad_analysis",
  timestamp: "2026-11-28T12:00:00Z",
  publicationKey: "dataset-revision-1",
  rowKey: "product-42/contribution-from",
  attributes: {...required, sold_sku: "SKU-42", advertised_sku: null, sales_delta: 8000, ordered_quantity: 0},
};

test("preparation preserves the timestamp and zero, omits nulls and returns a stable key", () => {
  const prepared = prepareShopifyReportEvent(event);
  assert.deepEqual(prepared.payload.attributes, {...required, ordered_quantity: 0, sales_delta: 8000, sold_sku: "SKU-42"});
  assert.equal(prepared.payload.timestamp, "2026-11-28T12:00:00.000Z");
  assert.match(prepared.payload.idempotency_key, /^[a-f0-9]{64}$/);
  assert.deepEqual(prepareShopifyReportEvent({...event, attributes: {ordered_quantity: 0,
    sales_delta: 8000, sold_sku: "SKU-42", advertised_sku: null, ...required}}), prepared);

  const changed = prepareShopifyReportEvent({...event, attributes: {...event.attributes, sales_delta: 6000}});
  assert.equal(changed.payload.idempotency_key, prepared.payload.idempotency_key);
  assert.notEqual(changed.payloadHash, prepared.payloadHash);
  for (const change of [{shopId: "gid://shopify/Shop/5678"},
    {publicationKey: "dataset-revision-2"}, {rowKey: "product-42/contribution-to"}]) {
    assert.notEqual(prepareShopifyReportEvent({...event, ...change}).payload.idempotency_key, prepared.payload.idempotency_key);
  }
});

test("invalid identity, undeclared data or out-of-range values fail before transport", async () => {
  let called = false;
  const submit = () => { called = true; };
  for (const change of [{timestamp: "2026-11-31T12:00:00Z"}, {eventHandle: "shopify.marketing.email_sent"},
    {shopId: "gid://shopify/Product/1234"}, {attributes: {...event.attributes, arbitrary_field: "data"}},
    {attributes: {...event.attributes, sold_sku: "ğ".repeat(65)}}, {attributes: {...event.attributes, sales_delta: 1.5}}]) {
    await assert.rejects(sendShopifyReportEvent({...event, ...change}, submit), /SHOPIFY_REPORT_EVENT_/);
  }
  assert.equal(called, false);
});

test("the Shopify event attribute limit is checked after missing values are omitted", () => {
  const attributes = {
    product_name: "A", platform: "Meta", campaign: "C", channel: "D", interactivity: "Same Channel",
    interacted_channel: "D", contribution_role: "Contribution To", sales_role: "Cross Sell",
    advertised_sku: "A", advertised_product: "A", sold_sku: "B", sold_product: "B",
    ordered_quantity: 0, contributed_quantity: 1, sales_delta: 0, contribution_to_sales_amount: -2000,
  };
  const channelEvent = {...event, eventHandle: "adstable-1.channel_ad_analysis"};
  assert.throws(() => prepareShopifyReportEvent({...channelEvent, attributes}), /FIELD_COUNT_INVALID/);
  const prepared = prepareShopifyReportEvent({...channelEvent, attributes: {...attributes, product_name: null}});
  assert.equal(Object.keys(prepared.payload.attributes).length, 15);
  assert.equal(prepared.payload.attributes.contribution_to_sales_amount, -2000);
});

test("202 receipt is classified as received, including documented idempotent replay", async () => {
  let requests = 0;
  const receipt = await sendShopifyReportEvent(event, async payload => {
    requests++;
    assert.equal(payload.shop_id, event.shopId);
    return Response.json({success: true}, {status: 202, headers: {"Idempotent-Replay": "true"}});
  });
  assert.equal(requests, 1);
  assert.deepEqual(receipt, {
    idempotencyKey: prepareShopifyReportEvent(event).payload.idempotency_key,
    payloadHash: prepareShopifyReportEvent(event).payloadHash,
    state: "received", status: 202, replayed: true,
  });
});

test("provider refusal, uncertain responses and lost acknowledgments never trigger a resend", async () => {
  const cases = [
    [() => new Response(null, {status: 429}), "refused", 429],
    [() => new Response(null, {status: 403}), "refused", 403],
    [() => new Response(null, {status: 409}), "unconfirmed", 409],
    [() => new Response(null, {status: 503}), "unconfirmed", 503],
    [() => Response.json({success: false}, {status: 202}), "unconfirmed", 202],
    [() => new Response("broken", {status: 202}), "unconfirmed", 202],
    [() => { throw new Error("provider diagnostics"); }, "unconfirmed", null],
  ];
  for (const [respond, state, status] of cases) {
    let requests = 0;
    const outcome = await sendShopifyReportEvent(event, () => { requests++; return respond(); });
    assert.equal(requests, 1);
    assert.equal(outcome.state, state);
    assert.equal(outcome.status, status);
    assert.equal(Object.hasOwn(outcome, "error"), false);
  }
});
