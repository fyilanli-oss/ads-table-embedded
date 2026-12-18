import assert from "node:assert/strict";
import test from "node:test";
import {klaviyoClickDestination} from "../app/lib/providers/klaviyo-click-source.server.js";
import {readKlaviyoClickEvents} from "../app/lib/providers/klaviyo-click-events.server.js";
import {createQuotaManagedFetch} from "../app/lib/refresh/quota-native-fetch.server.js";
import {quotaRouteIdentity} from "../app/lib/refresh/quota-scope-resolver.server.js";

const nextPage = "https://a.klaviyo.com/api/events?page%5Bcursor%5D=next-page";
const messageId = "flow-message";
const lotus = "https://store.example/products/lotus";
const zircon = "https://store.example/products/zircon";
const monday = "2026-12-07";
const tuesday = "2026-12-08";
const tuesdayLocal = "2026-12-07T21:15:00Z";
const metric = {type: "metric", id: "clicked-email", attributes: {name: "Clicked Email", integration: {name: "Klaviyo"}}};

function event(eventId, sendInstant, url = lotus, properties = {}) {
  const seconds = Date.parse(sendInstant) / 1000;
  return {type: "event", id: eventId, attributes: {datetime: tuesdayLocal, event_properties: {
    $message: messageId, "$_cohort$message_send_cohort": seconds + ":" + messageId,
    URL: url, "Recipient Email Address": "private-fixture", ...properties,
  }}, relationships: {metric: {data: {type: "metric", id: metric.id}}}};
}

const page = (data, next = null) => ({data, links: {next}});
const mondayClick = () => event("monday-native-event", "2026-12-07T18:00:00Z", lotus + "?recipient=private-fixture");
const tuesdayClick = () => event("tuesday-native-event", "2026-12-07T21:05:00Z", zircon);

function fixture(pages, overrides = {}) {
  const requests = [];
  const context = {provider: "klaviyo", clientScopeKey: "a".repeat(64), connectionScopeKey: "b".repeat(64),
    connectionEpoch: 1, accountId: "test-account", organizationId: null, apiVersion: "2026-10-15"};
  const transport = createQuotaManagedFetch({
    provider: "klaviyo", lane: "background",
    resolveOperation: descriptor => {
      assert.equal(descriptor.family, "events");
      return quotaRouteIdentity(context, descriptor).routeKey;
    },
    guard: {async execute({beforeDispatch, run}) {
      assert.equal(await beforeDispatch(), true);
      const result = await run();
      return result.outcome === "success" ? {status: "returned", value: result.value} : {status: "stopped", stopRecorded: true};
    }},
    fetchFn: async (url, init) => {
      requests.push(new URL(url));
      assert.equal(init.method, "GET");
      return Response.json(pages[requests.length - 1] ?? assert.fail("unexpected request"));
    },
  });
  const run = () => readKlaviyoClickEvents({
    transport, checkCurrent: async () => true, accessToken: "fixture-credential", grantedScopes: ["events:read"],
    clickedEmailMetric: metric, businessDate: tuesday, timeZone: "Europe/Istanbul",
    limits: {maxPages: 3, maxRows: 10, maxBytes: 16_384}, ...overrides,
  });
  return {requests, run};
}

test("Tuesday clicks on one Flow message retain their separate Monday and Tuesday send dates", async () => {
  const mondayEvent = mondayClick(), tuesdayEvent = tuesdayClick();
  const {requests, run} = fixture([page([mondayEvent], nextPage), page([mondayEvent, tuesdayEvent])]);
  const result = await run();
  assert.equal(result.status, "complete");
  assert.deepEqual(result.rows.map(row => [row.messageId, row.sendDate, row.clickDate, row.destinationDigest, row.clicks]), [
    [messageId, monday, tuesday, klaviyoClickDestination(lotus).digest, 1],
    [messageId, tuesday, tuesday, klaviyoClickDestination(zircon).digest, 1],
  ]);
  assert.equal(requests.length, 2);
  assert.equal(requests[1].searchParams.get("page[cursor]"), "next-page");
  assert.equal(requests[1].searchParams.get("filter"), requests[0].searchParams.get("filter"));
  assert.equal(requests[0].searchParams.get("filter"),
    "equals(metric_id,'clicked-email'),greater-or-equal(datetime,2026-12-08T00:00:00+03:00),less-than(datetime,2026-12-08T21:00:00.000Z)");
  assert.doesNotMatch(JSON.stringify(result), /private-fixture|native-event|store\.example/);
});

test("native text and WhatsApp click metrics use the same scoped reader and destination", async () => {
  for (const [name, metricId] of [["Clicked Text Message", "clicked-text"], ["Clicked WhatsApp", "clicked-whatsapp"]]) {
    const clickedMetric = {type: "metric", id: metricId, attributes: {name, integration: {name: "Klaviyo"}}};
    const click = tuesdayClick();
    click.relationships.metric.data.id = metricId;
    const {requests, run} = fixture([page([click])], {clickedMetric});
    const result = await run();
    assert.equal(result.status, "complete");
    assert.equal(result.rows.length, 1);
    assert.equal(result.rows[0].destinationDigest, klaviyoClickDestination(zircon).digest);
    assert.equal(result.rows[0].sendDate, tuesday);
    assert.equal(result.rows[0].clicks, 1);
    assert.match(requests[0].searchParams.get("filter"), new RegExp("equals\\(metric_id,'" + metricId + "'\\)"));
  }
});

test("missing and conflicting send observations retain the click without assigning a send date", async () => {
  const field = "$_cohort$message_send_cohort", good = mondayClick();
  const rows = [
    event("missing", null, lotus, {[field]: null}),
    event("wrong-message", null, lotus, {[field]: good.attributes.event_properties[field].replace(messageId, "another-message")}),
    event("future", "2026-12-08T13:00:00Z"),
  ];
  const result = await fixture([page(rows)]).run();
  assert.deepEqual(result.rows.map(row => [row.sendDate, row.clickDate, row.clicks]), [[null, tuesday, 3]]);
});

test("partial page traversal is explicit and foreign continuations or wrong metrics stop", async () => {
  const partial = fixture([page([mondayClick()], nextPage)], {limits: {maxPages: 1, maxRows: 10, maxBytes: 16_384}});
  assert.equal((await partial.run()).status, "partial");
  assert.equal(partial.requests.length, 1);
  const external = fixture([page([mondayClick()], "https://other.example/api/events?page%5Bcursor%5D=unknown")]);
  await assert.rejects(external.run, /CURSOR_INVALID/);
  assert.equal(external.requests.length, 1);
  const wrong = mondayClick();
  wrong.relationships.metric.data.id = "other-metric";
  await assert.rejects(fixture([page([wrong])]).run, /SCOPE_MISMATCH/);
  const first = mondayClick(), conflicting = tuesdayClick();
  conflicting.id = first.id;
  await assert.rejects(fixture([page([first], nextPage), page([conflicting])]).run, /DUPLICATE_CONFLICT/);
});

test("insufficient scope prevents requests and a complete empty day stays distinct", async () => {
  const denied = fixture([page([])], {grantedScopes: ["metrics:read"]});
  await assert.rejects(denied.run, /SCOPE_MISSING/);
  assert.equal(denied.requests.length, 0);
  assert.deepEqual((await fixture([page([])]).run()).rows, []);
});
