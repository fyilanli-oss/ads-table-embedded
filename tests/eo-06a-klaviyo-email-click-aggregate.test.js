import assert from "node:assert/strict";
import test from "node:test";
import {readKlaviyoEmailClickAggregate} from "../app/lib/providers/klaviyo-email-click-aggregate.server.js";
import {createRefreshKlaviyoRawTransport} from "../app/lib/refresh/quota-authority-binding.server.js";
import {createQuotaManagedFetch} from "../app/lib/refresh/quota-native-fetch.server.js";
import {quotaRouteIdentity} from "../app/lib/refresh/quota-scope-resolver.server.js";

const dates = Array.from({length: 7}, (_, index) => new Date(Date.UTC(2026, 11, index, 21)).toISOString());
const context = {
  provider: "klaviyo", clientScopeKey: "a".repeat(64), connectionScopeKey: "b".repeat(64),
  connectionEpoch: 1, accountId: "test-account", organizationId: null, apiVersion: "2026-10-15",
};
const group = (messageId, url, count) => ({dimensions: [messageId, url], measurements: {count: [count, 0, 0, 0, 0, 0, 0]}});
const payload = (data, links = {}) => ({data: {type: "metric-aggregate", attributes: {dates, data}}, links});

function setup(body, {status = 200, ...overrides} = {}) {
  const calls = [];
  const transport = createQuotaManagedFetch({
    provider: "klaviyo", lane: "interactive",
    resolveOperation: descriptor => {
      assert.equal(descriptor.family, "email_click_aggregate");
      return quotaRouteIdentity(context, descriptor).routeKey;
    },
    guard: {async execute({beforeDispatch, run}) {
      assert.equal(await beforeDispatch(), true);
      const result = await run();
      return result.outcome === "success" ? {status: "returned", value: result.value} : {status: "stopped", stopRecorded: true};
    }},
    fetchFn: async (url, init) => {
      calls.push({url, init, attributes: JSON.parse(init.body).data.attributes});
      return new Response(JSON.stringify(Array.isArray(body) ? body[calls.length - 1] : body), {status, headers: {"content-type": "application/json"}});
    },
  });
  const run = () => readKlaviyoEmailClickAggregate({
    transport, checkCurrent: async () => true, accessToken: "fixture-token", grantedScopes: ["metrics:read"],
    clickedEmailMetric: {type: "metric", id: "clicked-email", attributes: {name: "Clicked Email", integration: {name: "Klaviyo"}}},
    now: new Date("2026-12-07T22:30:00Z"), timeZone: "Europe/Istanbul", maxPages: 4, ...overrides,
  });
  return {calls, run};
}

test("fixed managed probe reads seven completed local dates and projects message URL counts", async () => {
  const {calls, run} = setup(payload([
    group("campaign-message", "https://store.example/products/lotus?recipient=private", 6),
    group("campaign-message", "https://store.example/products/lotus#section", 4),
    group("flow-message", "https://store.example/products/lotus", 2),
    group("flow-message", null, 3),
  ]));
  const result = await run();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://a.klaviyo.com/api/metric-aggregates");
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[0].init.redirect, "error");
  assert.equal(calls[0].init.headers.get("revision"), "2026-10-15");
  assert.deepEqual(calls[0].attributes, {
    metric_id: "clicked-email", measurements: ["count"], interval: "day", by: ["$message", "URL"],
    filter: ["greater-or-equal(datetime,2026-12-01T00:00:00)", "less-than(datetime,2026-12-08T00:00:00)"],
    timezone: "Europe/Istanbul", page_size: 500,
  });
  assert.equal(result.status, "observed");
  assert.deepEqual(result.rows.filter(row => row.date === "2026-12-01"), [
    {date: "2026-12-01", messageId: "campaign-message", url: "https://store.example/products/lotus", clicks: 10},
    {date: "2026-12-01", messageId: "flow-message", url: "https://store.example/products/lotus", clicks: 2},
    {date: "2026-12-01", messageId: "flow-message", url: null, clicks: 3},
  ]);
  assert.doesNotMatch(JSON.stringify(result), /private|fixture-token/);
});

test("missing scope, invalid metric, or stale authority prevents dispatch", async () => {
  for (const [overrides, error] of [
    [{grantedScopes: []}, /SCOPE_MISSING/],
    [{clickedEmailMetric: {id: "guessed"}}, /METRIC_REQUIRED/],
    [{checkCurrent: async () => false}, /AUTHORITY_REQUIRED/],
  ]) {
    const {calls, run} = setup(payload([]), overrides);
    await assert.rejects(run, error);
    assert.equal(calls.length, 0);
  }
  const {run: runUnmanaged} = setup(payload([]), {transport: async () => assert.fail("unmanaged dispatch")});
  await assert.rejects(runUnmanaged, /AUTHORITY_REQUIRED/);
});

test("partial and empty responses are distinct, and the next URL is never followed", async () => {
  const partial = setup(payload([group("flow", "https://store.example/", 1)], {next: "https://other.example/"}));
  assert.equal((await partial.run()).status, "partial");
  assert.equal(partial.calls.length, 1);
  const empty = setup(payload([]));
  assert.equal((await empty.run()).status, "not_observed_in_this_execution");
});

test("reads both pages through the fixed POST route and merges normalized destinations", async () => {
  const product = "https://store.example/products/lotus";
  const first = payload([group("campaign-message", product + "?tracking=one", 3)],
    {next: "https://a.klaviyo.com/api/metric-aggregates/?page_cursor=next%2Bpage"});
  const second = payload([group("campaign-message", product + "#section", 7), group("flow-message", product, 4)]);
  const {calls, run} = setup([first, second]);
  const result = await run();

  assert.equal(result.status, "observed");
  assert.deepEqual(result.rows.filter(row => row.date === "2026-12-01"), [
    {date: "2026-12-01", messageId: "campaign-message", url: product, clicks: 10},
    {date: "2026-12-01", messageId: "flow-message", url: product, clicks: 4},
  ]);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].url, calls[0].url);
  assert.deepEqual(calls[1].attributes, {...calls[0].attributes, page_cursor: "next+page"});
  assert.doesNotMatch(JSON.stringify(result), /tracking|next.page/);

  const capped = setup([first, second], {maxPages: 1});
  assert.equal((await capped.run()).status, "partial");
  assert.equal(capped.calls.length, 1);
});

test("rejects a repeated cursor or repeated native group across pages", async () => {
  const next = {next: "https://a.klaviyo.com/api/metric-aggregates?page_cursor=repeat"};
  const campaign = group("campaign", "https://store.example/products/lotus", 3);
  const flow = group("flow", "https://store.example/products/lotus", 4);
  const cursorLoop = setup([payload([campaign], next), payload([flow], next)]);
  await assert.rejects(cursorLoop.run, /CURSOR_REPEATED/);
  assert.equal(cursorLoop.calls.length, 2);

  const duplicate = setup([payload([campaign], next), payload([campaign])]);
  await assert.rejects(duplicate.run, /RESPONSE_INVALID/);
  assert.equal(duplicate.calls.length, 2);
});

test("reads both pages for the claimed business date through the refresh transport", async () => {
  const businessDate = "2026-12-01", window = {from: businessDate, to: businessDate};
  const claim = {workspaceId: "00000000-0000-4000-8000-000000000001", installGeneration: "1",
    provider: "klaviyo", accountId: context.accountId, id: "fixture-refresh", fence: 1};
  const requests = [], reservations = [];
  const page = (messageId, count, next) => ({data: {type: "metric-aggregate", attributes: {
    dates: [dates[0]], data: [{dimensions: [messageId, "https://store.example/products/lotus"], measurements: {count: [count]}}],
  }}, links: {next}});
  const pages = [page("campaign-message", 8, "https://a.klaviyo.com/api/metric-aggregates?page_cursor=page2"),
    page("flow-message", 6, null)];
  const transport = createRefreshKlaviyoRawTransport({
    claim, window, now: () => 0,
    workStore: {async loadQuotaContext(input) {
      assert.deepEqual(input.claim, claim);
      assert.deepEqual(input.window, window);
      return context;
    }},
    quotaStore: {
      resolveRoute: async input => input.routeKey,
      async reserve(input) {
        reservations.push(input.lane);
        return {...input, status: "reserved", dispatchBeforeMs: 1000, dispatchBudgetMs: 1000};
      },
      stop: async () => assert.fail("unexpected quota stop"),
      recordFeedback: async () => true,
      settle: async () => true,
    },
    fetchFn: async (_url, init) => {
      requests.push(JSON.parse(init.body).data.attributes);
      return new Response(JSON.stringify(pages.shift()));
    },
  });
  const result = await setup(payload([]), {transport, businessDate}).run();
  assert.equal(result.status, "observed");
  assert.deepEqual(result.rows.map(row => [row.date, row.messageId, row.clicks]),
    [[businessDate, "campaign-message", 8], [businessDate, "flow-message", 6]]);
  assert.deepEqual(requests[0].filter,
    ["greater-or-equal(datetime,2026-12-01T00:00:00)", "less-than(datetime,2026-12-02T00:00:00)"]);
  assert.deepEqual(requests[1], {...requests[0], page_cursor: "page2"});
  assert.deepEqual(reservations, ["background", "background"]);
});

test("provider denial, malformed counts or expired authority stop without retry", async () => {
  const denied = setup({errors: [{code: "permission_denied"}]}, {status: 403});
  await assert.rejects(denied.run, /REQUEST_REJECTED/);
  assert.equal(denied.calls.length, 1);
  const malformed = setup(payload([group("flow", null, -1)]));
  await assert.rejects(malformed.run, /RESPONSE_INVALID/);
  assert.equal(malformed.calls.length, 1);
  let checks = 0;
  const stale = setup(payload([]), {checkCurrent: async () => ++checks === 1});
  await assert.rejects(stale.run, /AUTHORITY_REQUIRED/);
  assert.equal(stale.calls.length, 1);
});
