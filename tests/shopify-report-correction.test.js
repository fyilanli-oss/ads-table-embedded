import assert from "node:assert/strict";
import test from "node:test";
import {diffShopifyReportRevisions} from "../app/lib/reporting/shopify-report-correction.server.js";

function row(sales, {rowKey = "product-a-product-b/from", dimensions = {}, metrics = {}} = {}) {
  return {
    rowKey,
    dimensions: {advertised_product: "A", sold_product: "B", ...dimensions},
    metrics: {
      ordered_quantity: 1, contributed_quantity: 0, sales_delta: sales, contribution_to_sales_amount: 0,
      ...metrics,
    },
  };
}

function revisions(before = [row(10000)], after = [row(8000)]) {
  const scope = {
    workspaceId: "workspace-1", installationId: "1", installationGeneration: "3",
    reportScopeKey: "google-account-1/product", businessDate: "2026-11-23",
    eventHandle: "adstable-1.product", currency: "TRY", coverage: "complete",
  };
  return [
    {...scope, publicationKey: "revision-1", reportState: "confirmed", rows: before},
    {...scope, publicationKey: "revision-2", previousPublicationKey: "revision-1", rows: after},
  ];
}

function reportRevisions(report, before, after) {
  return revisions(before, after).map(revision => ({
    ...revision, eventHandle: `adstable-1.ecosystem_${report}_sku_probe`,
  }));
}

test("100 TRY to 80 TRY produces only a -20 TRY event for the original date", () => {
  const input = revisions();
  const result = diffShopifyReportRevisions(...input);
  assert.equal(result.state, "ready");
  assert.equal(result.businessDate, "2026-11-23");
  assert.equal(result.publicationKey, "revision-2");
  assert.equal(result.events.length, 1);
  assert.deepEqual(result.events[0].attributes, {advertised_product: "A", sold_product: "B", sales_delta: -2000});
  assert.deepEqual(diffShopifyReportRevisions(...input), result);
  assert.equal(input[0].rows[0].metrics.sales_delta + result.events[0].attributes.sales_delta, 8000);
});

test("unchanged rows and reordered dimensions produce no event", () => {
  const before = row(8000);
  const after = {...row(8000), dimensions: {sold_product: "B", advertised_product: "A", sold_sku: null}};
  assert.deepEqual(diffShopifyReportRevisions(...revisions([before], [after])).events, []);
});

test("quantity and amount deltas stay with their respective contribution direction", () => {
  const before = row(0, {metrics: {ordered_quantity: 0, contributed_quantity: 2, contribution_to_sales_amount: 5000}});
  const after = row(0, {metrics: {ordered_quantity: 0, contributed_quantity: 3, contribution_to_sales_amount: 6000}});
  const {events} = diffShopifyReportRevisions(...revisions([before], [after]));
  assert.deepEqual(events[0].attributes, {
    advertised_product: "A", sold_product: "B", contributed_quantity: 1, contribution_to_sales_amount: 1000,
  });
});

test("incomplete empty readings and unconfirmed bases cannot reverse earlier sales", () => {
  const [before, after] = revisions([row(10000)], []);
  const held = {state: "held", reason: "unconfirmed_or_incomplete", events: []};
  assert.deepEqual(diffShopifyReportRevisions(before, {...after, coverage: "partial"}), held);
  assert.deepEqual(diffShopifyReportRevisions({...before, reportState: "received"}, after), held);
  const {events} = diffShopifyReportRevisions(before, after);
  assert.deepEqual(events[0].attributes, {
    advertised_product: "A", sold_product: "B", ordered_quantity: -1, sales_delta: -10000,
  });
});

test("a known metric becoming unknown holds the full revision while an observed zero is retained", () => {
  const changed = row(99, {rowKey: "a"});
  const [before, after] = revisions([row(10000)], [changed, row(null, {dimensions: {sold_sku: "SKU-B"}})]);
  assert.deepEqual(diffShopifyReportRevisions(before, after), {
    state: "held", reason: "metric_became_unknown", events: [],
  });
  const {events} = diffShopifyReportRevisions(...revisions([row(null)], [row(0)]));
  assert.deepEqual(events[0].attributes, {advertised_product: "A", sold_product: "B", sales_delta: 0});
});

test("dimension changes reverse the old bucket and apply the new one with distinct row keys", () => {
  const initial = row(10000, {dimensions: {channel: "Catalog", sold_sku: null}});
  const updated = row(8000, {dimensions: {channel: "Keywords", sold_sku: "SKU-B"}});
  const {events} = diffShopifyReportRevisions(...revisions([initial], [updated]));
  assert.notEqual(events[0].rowKey, events[1].rowKey);
  assert.deepEqual(events.map(event => event.attributes), [
    {advertised_product: "A", sold_product: "B", channel: "Catalog", ordered_quantity: -1, sales_delta: -10000},
    {
      advertised_product: "A", sold_product: "B", channel: "Keywords", sold_sku: "SKU-B",
      ordered_quantity: 1, contributed_quantity: 0, sales_delta: 8000, contribution_to_sales_amount: 0,
    },
  ]);
});

test("a new row emits only observed metrics", () => {
  const added = row(8000, {metrics: {ordered_quantity: null}});
  const {events} = diffShopifyReportRevisions(...revisions([], [added]));
  assert.deepEqual(events[0].attributes, {
    advertised_product: "A", sold_product: "B", contributed_quantity: 0, sales_delta: 8000, contribution_to_sales_amount: 0,
  });
});

test("the Product correction fills only its required unchanged quantities", () => {
  const {events} = diffShopifyReportRevisions(...reportRevisions("product"));
  assert.deepEqual(events[0].attributes, {
    advertised_product: "A", sold_product: "B", ordered_quantity: 0, contributed_quantity: 0, sales_delta: -2000,
  });
});

test("the Channel correction includes both sales measures even if only one changes", () => {
  const change = diffShopifyReportRevisions(...reportRevisions("channel"));
  assert.deepEqual(change.events[0].attributes, {
    advertised_product: "A", sold_product: "B", sales_delta: -2000, contribution_to_sales_amount: 0,
  });
  const before = row(0, {metrics: {contribution_to_sales_amount: 2500}});
  const after = row(0, {metrics: {contribution_to_sales_amount: 3000}});
  const contribution = diffShopifyReportRevisions(...reportRevisions("channel", [before], [after]));
  assert.deepEqual(contribution.events[0].attributes, {
    advertised_product: "A", sold_product: "B", sales_delta: 0, contribution_to_sales_amount: 500,
  });
});

test("required unknown metrics never become neutral values and unchanged reports stay silent", () => {
  const unknown = row(10000, {metrics: {ordered_quantity: null}, rowKey: "unknown"});
  const after = row(8000, {metrics: {ordered_quantity: null}, rowKey: "unknown"});
  const result = diffShopifyReportRevisions(...reportRevisions("product", [row(10000), unknown], [row(8000), after]));
  assert.deepEqual(result, {state: "held", reason: "required_metric_unknown", events: []});
  assert.deepEqual(diffShopifyReportRevisions(...reportRevisions("product", [unknown], [unknown])).events, []);
});

test("a removed row carries the required neutral contribution metrics on its reversal", () => {
  const {events} = diffShopifyReportRevisions(...reportRevisions("product", [row(10000)], []));
  assert.deepEqual(events[0].attributes, {
    advertised_product: "A", sold_product: "B", ordered_quantity: -1, contributed_quantity: 0, sales_delta: -10000,
  });
});

test("different scopes, invalid lineage, duplicate rows and unsafe arithmetic are rejected", () => {
  const [before, after] = revisions();
  const mismatches = {
    workspaceId: "workspace-2", installationId: "2", installationGeneration: "4", businessDate: "2026-11-24",
    currency: "USD", eventHandle: "adstable-1.channel", reportScopeKey: "some-other-account/product",
    previousPublicationKey: "revision-0", publicationKey: "revision-1",
  };
  for (const [field, value] of Object.entries(mismatches)) {
    assert.throws(() => diffShopifyReportRevisions(before, {...after, [field]: value}), /SCOPE_INVALID/);
  }
  assert.throws(() => diffShopifyReportRevisions(before, {...after, rows: [row(1), row(2)]}), /ROW_KEY_INVALID/);
  assert.throws(() => diffShopifyReportRevisions(...revisions(
    [row(-Number.MAX_SAFE_INTEGER)], [row(Number.MAX_SAFE_INTEGER)],
  )), /DELTA_OUT_OF_RANGE/);
});
