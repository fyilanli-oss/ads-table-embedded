import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {createInitialShopifyReportDispatcher} from "../app/lib/reporting/shopify-initial-report-dispatch.server.js";
import {prepareShopifyReportEvent, sendShopifyReportEvent} from "../app/lib/reporting/shopify-report-event.server.js";

const schema = readFileSync(new URL(
  "../docs/evidence/eo06-shopify-report-foundations/shopify.extension.toml", import.meta.url,
), "utf8").replace(/\r\n/g, "\n");
const [extension, ...entries] = schema.split(/(?=^\[\[extensions\.(?:events|metrics)\]\]$)/m);
const events = ["adstable-1.product_ad_analysis", "adstable-1.channel_ad_analysis"];
const metrics = {
  quantity_ordered: "ordered_quantity", sales: "sales_delta",
  quantity_contributed_to: "contributed_quantity", contribution_to: "contribution_to_sales_amount",
};
const controls = {ordered_quantity: 2, sales_delta: 10000, contributed_quantity: 0, contribution_to_sales_amount: 0};
const eventFixture = {
  shopId: "gid://shopify/Shop/42", timestamp: "2026-11-23T12:00:00.000Z",
  publicationKey: "a".repeat(64), rowKey: "b".repeat(64),
};

function fieldsFor(entry) {
  return entry.split(/(?=^\[extensions\.events\.dimensions\.)/m).slice(1).map(block => ({
    name: block.match(/^\[extensions\.events\.dimensions\.(\w+)\]$/m)[1],
    type: block.match(/^type = "(string|int)"$/m)[1],
    optional: block.match(/^optional = (true|false)$/m)[1] === "true",
    money: /^semantic_type = "money"$/m.test(block),
  }));
}

function values(fields) {
  return Object.fromEntries(fields.map(({name, type}) => [name, type === "int" ? controls[name] : "Fixture"]));
}

test("the staged definition has only the two report sources and their four sum metrics each", () => {
  assert.match(extension, /^type = "analytics_app_events"$/m);
  assert.match(extension, /^handle = "adstable-report-events"$/m);
  assert.doesNotMatch(schema, /rehearsal|_probe/i);
  assert.deepEqual([...schema.matchAll(/^\[\[([^\]]+)\]\]$/gm)].map(([, header]) => header), [
    "extensions", "extensions.events", "extensions.events", ...Array(8).fill("extensions.metrics"),
  ]);
  for (const [index, event] of events.entries()) {
    const entry = entries[index];
    assert.equal(entry.match(/^name = "([^"]+)"$/m)[1], event);
    assert.match(entry, /^currency = "TRY"$/m);
    const fields = fieldsFor(entry);
    assert.equal(new Set(fields.map(({name}) => name)).size, [14, 15][index]);
    const declaredMetrics = entries.slice(2).map(block => ({
      handle: block.match(/^handle = "([^"]+)"$/m)[1],
      event: block.match(/^source = \{ event = "([^"]+)", field = "(\w+)" \}$/m)[1],
      field: block.match(/^source = \{ event = "([^"]+)", field = "(\w+)" \}$/m)[2],
      sum: /^aggregation = "sum"$/m.test(block),
    })).filter(metric => metric.event === event);
    assert.equal(declaredMetrics.length, 4);
    assert.deepEqual(Object.fromEntries(declaredMetrics.map(({handle, field}) => [handle, field])), metrics);
    for (const {handle, field, sum} of declaredMetrics) {
      assert.equal(sum, true);
      const source = fields.find(({name}) => name === field);
      assert.equal(source.type, "int");
      assert.equal(source.money, handle === "sales" || handle === "contribution_to");
    }
  }
});

test("initial payloads follow the staged definition and old sources never reach transport", async () => {
  let submissions = 0;
  const submit = () => { submissions++; };
  for (const [index, eventHandle] of events.entries()) {
    const fields = fieldsFor(entries[index]);
    const event = {...eventFixture, eventHandle, attributes: values(fields)};
    assert.deepEqual(prepareShopifyReportEvent(event).payload.attributes, event.attributes);
    for (const {name, optional} of fields) {
      const attributes = {...event.attributes, [name]: null};
      if (optional) {
        assert.equal(Object.hasOwn(prepareShopifyReportEvent({...event, attributes}).payload.attributes, name), false);
      } else {
        await assert.rejects(sendShopifyReportEvent({...event, attributes}, submit), /FIELD_REQUIRED/);
      }
    }
    const foreignField = index === 0 ? "interactivity" : "product_name";
    await assert.rejects(sendShopifyReportEvent({
      ...event, attributes: {...event.attributes, [foreignField]: "Fixture", advertised_sku: null},
    }, submit), /FIELD_NOT_ALLOWED_FOR_SOURCE/);
    for (const invalid of ["adstable-1.ecosystem_product_sku_probe", "adstable-1.ecosystem_channel_sku_probe",
      "adstable-1.unknown"]) {
      await assert.rejects(sendShopifyReportEvent({...event, eventHandle: invalid}, submit), /SHOPIFY_REPORT_EVENT_/);
    }
  }
  assert.equal(submissions, 0);
});

test("each clean report submits the same logical row once across reruns", async () => {
  const requests = [];
  const ledger = new Map();
  for (const [index, eventHandle] of events.entries()) {
    const binding = {
      ...eventFixture, eventHandle, businessDate: "2026-11-23", currency: "TRY",
    };
    const fields = fieldsFor(entries[index]);
    const dispatch = createInitialShopifyReportDispatcher({
      snapshots: {load: async () => ({})},
      readSnapshot: () => ({rows: [{
        rowKey: eventFixture.rowKey, dimensions: values(fields.filter(field => field.type === "string")), metrics: controls,
      }]}),
      cipher: {open() {}},
      deliveries: {
        async claim(_binding, _rowKey, {payload}) {
          const key = payload.idempotency_key;
          if (ledger.has(key)) return {decision: "already_recorded", state: ledger.get(key)};
          ledger.set(key, "dispatching");
          return {decision: "claimed", state: "dispatching", claimId: "00000000-0000-4000-8000-000000000001"};
        },
        async record(_binding, _claimId, {idempotencyKey, state}) {
          assert.equal(ledger.get(idempotencyKey), "dispatching");
          ledger.set(idempotencyKey, state);
          return true;
        },
      },
      submit: async payload => {
        requests.push(payload);
        return Response.json({success: true}, {status: 202});
      },
      now: () => Date.parse("2026-11-24T12:00:00.000Z"),
    });
    const input = {
      binding, expectedDigest: "c".repeat(64), timestamp: eventFixture.timestamp,
      shopTimeZone: "UTC", stop() {},
    };
    assert.deepEqual(await dispatch(input), {state: "received", received: 1, alreadyReceived: 0});
    assert.deepEqual(await dispatch(input), {state: "received", received: 0, alreadyReceived: 1});
  }
  assert.deepEqual(requests.map(({event_handle}) => event_handle), events);
  for (const {attributes} of requests) {
    for (const [field, expected] of Object.entries(controls)) assert.equal(attributes[field], expected);
  }
  assert.equal(ledger.size, 2);
});
