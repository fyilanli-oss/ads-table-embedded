import assert from "node:assert/strict";
import {checkKlaviyoSubtotals} from "./contribution-subtotals.mjs";
import { datasetSourceBindingFixture } from "./dataset-source-binding-fixture.js";
export async function proveKlaviyoContributionSendDay(client, { sameDay = false, opened = false, unmappedKind = null, basket = false } = {}) {
  assert.equal(client.connectionParameters.host, "127.0.0.1");
  assert.equal(Number(client.connectionParameters.port), 54322);
  const q = client.query.bind(client);

  const { createSourceEvidenceRepository } =
    await import("../../app/lib/database/source-evidence-store.server.js");
  const { collectKlaviyoRawDatasets } =
    await import("../../app/lib/refresh/klaviyo-raw-collection.server.js");

  const { ownerFixture } = await import("../../tools/eo05b-dataset-storage-probe.mjs");
  const { reconcileStoredDatasetSources } =
    await import("../../app/lib/database/dataset-reconciliation.server.js");
  const { createInitialShopifyReportPublication } =
    await import("../../app/lib/reporting/shopify-initial-report-publication.server.js");
  for (const fmt of opened ? ["email"] : ["email", "sms", "mms", "whatsapp"]) {
    await q("savepoint k");
    const medium = fmt === "mms" ? "sms" : fmt;
    const owner = await ownerFixture(client, "klaviyo");

    const monday = "2026-11-02",
      thursday = "2026-11-05",
      kinds = ["campaign", "flow"],
      history = new Map();
    const saleDay = sameDay ? monday : thursday;
    // One order per message. The second product adds two units to that same order.
    const lines = kinds.flatMap(kind => (basket ? [kind, kind + "-second"] : [kind])
      .map(key => ({kind, key, second: key !== kind})));
    const perMessage = basket ? 3 : 1;
    for (const day of new Set([monday, saleDay])) {
      const first = day === monday,
        window = { from: day, to: day },
        native = [],
        observation = { observedAt: new Date().toISOString() };
      const metrics = [
        ["order", "Placed Order"],
        ["product", "Ordered Product"],
        ["cart", "Added to Cart"],
        ["checkout", "Checkout Started"],
      ].map(([id, name]) => ({ type: "metric", id, attributes: { name, integration: { name: "Shopify" } } }));
      const msg = (k) => k + "-message-1",
        attr = (k) => k + "-attribution",
        event = (k) => k + "-product",
        click = (k) => k + "-click";
      const reply = (data, included) => Response.json({ data, included, links: { next: null } });
      let requests = 0,
        opens = 0,
        links = 0;
      const mockHttp = async (url, init) => {
        const u = new URL(url),
          p = u.pathname;
        requests++;
        if (opened && p.startsWith("/api/events/opened-")) {
          const k = p.split("opened-")[1];
          opens++;
          return reply(
            {
              type: "event",
              id: "opened-" + k,
              attributes: {
                datetime: monday + "T10:00:00Z",
                event_properties: {
                  $message: msg(k),
                  $_cohort$message_send_cohort: Date.parse(monday + "T09:00:00Z") / 1000 + ":" + msg(k),
                },
              },
              relationships: { metric: { data: { type: "metric", id: "open" } } },
            },
            [
              {
                type: "metric",
                id: "open",
                attributes: { name: "Opened Email", integration: { name: "Klaviyo" } },
              },
            ],
          );
        }
        if (opened && p === "/api/campaigns/campaign-1/relationships/campaign-messages") {
          links++;
          return reply([{ type: "campaign-message", id: msg("campaign") }]);
        }

        if (p.includes("/accounts"))
          return reply([
            {
              type: "account",
              id: owner.accountId,
              attributes: { timezone: "UTC", preferred_currency: "USD" },
            },
          ]);
        if (p.includes("/metrics"))
          return reply(
            u.searchParams.get("filter").includes("Shopify")
              ? metrics
              : [
                  {
                    id: "clicked",
                    type: "metric",
                    attributes: {
                      name: {
                        email: "Clicked Email",
                        sms: "Clicked Text Message",
                        whatsapp: "Clicked WhatsApp",
                      }[medium],
                      integration: { name: "Klaviyo" },
                    },
                  },
                ],
          );
        if (p.includes("-values-reports")) {
          const k = p.includes("campaign") ? "campaign" : "flow";
          const groupings = {
            [k + "_id"]: k + "-1",
            [k + "_name"]: "Jewelry " + k,
            [k + "_message_id"]: msg(k),
            [k + "_message_name"]: "Earrings " + fmt + " " + k,
            send_channel: medium,
          };
          const statistics = {
            delivered: "50",
            clicks: opened ? "0" : "1",
            conversions: sameDay ? "1" : "0",
            conversion_value: sameDay ? (basket ? "52.50" : "12.50") : "0",
            ...(medium === "email" ? {} : { text_message_spend: "4" }),
          };
          return reply({
            type: k + "-values-report",
            attributes: { results: first ? [{ groupings, statistics }] : [] },
          });
        }
        const filter = u.searchParams.get("filter") || "";
        if (filter.includes("'clicked'"))
          return reply(
            first && !opened
              ? kinds.map((k) => ({
                  type: "event",
                  id: click(k),
                  attributes: {
                    datetime: monday + "T10:00:00Z",
                    event_properties: {
                      $message: msg(k),
                      $_cohort$message_send_cohort: Date.parse(monday + "T09:00:00Z") / 1000 + ":" + msg(k),
                      URL: "https://example.com/products/silver-earring",
                    },
                  },
                  relationships: { metric: { data: { type: "metric", id: "clicked" } } },
                }))
              : [],
          );
        if (day !== saleDay || !filter.includes("'product'")) return reply([], []);
        return reply(
          lines.map(({kind:k, key, second}) => ({
            type: "event",
            id: event(key),
            attributes: {
              datetime: saleDay + "T12:00:00Z",
              event_properties: { ProductID: second ? "103" : k === unmappedKind ? "102" : "101",
                Quantity: second ? "2" : "1", $value: second ? "40.00" : "12.50", OrderId: k + "-order" },
            },
            relationships: {
              metric: { data: { type: "metric", id: "product" } },
              attributions: { data: [{ type: "attribution", id: attr(key) }] },
            },
          })),
          lines.map(({kind:k, key}) => ({
            type: "attribution",
            id: attr(key),
            relationships: {
              [k]: { data: { type: k, id: k + "-1" } },
              ...(opened && k === "campaign"
                ? {}
                : { [k + "-message"]: { data: { type: k + "-message", id: msg(k) } } }),
              event: { data: { type: "event", id: event(key) } },
              "attributed-event": { data: { type: "event", id: opened ? "opened-" + k : click(k) } },
            },
          })),
        );
      };
      const { createQuotaManagedFetch } = await import("../../app/lib/refresh/quota-native-fetch.server.js");
      const transport = createQuotaManagedFetch({
        provider: "klaviyo",
        lane: "background",
        resolveOperation: async () => "a".repeat(64),
        guard: {
          async execute({ beforeDispatch, run }) {
            assert.equal(await beforeDispatch(), true);
            const r = await run();
            return r.outcome === "success"
              ? { status: "returned", value: r.value }
              : { status: "stopped", stopRecorded: true };
          },
        },
        fetchFn: mockHttp,
      });
      await collectKlaviyoRawDatasets({
        accessToken: "SYNTHETIC",
        accountId: owner.accountId,
        source: { timezone: "UTC", currency: "USD" },
        window,
        limits: { maxBytes: 1048576, maxRows: 1000, maxPages: 1 },
        signal: new AbortController().signal,
        transport,
        guard: async () => {},
        now: Date.now,
        pacerFactory: () => async () => {},
        dailyReport: true,
        includeDailyIntent: true,
        includeProductIntent: true,
        includeMobileClicks: true,
        canVerifyIntentCampaign: true,
        canReadIntentOpen: (reserved) => requests + reserved < 20,
        linkClickScopes: ["events:read", "metrics:read"],
        loadHistoricalSends: async (ids) =>
          ids.filter((id) => history.has(id)).map((id) => [id, history.get(id)]),
        onDataset: (d) => native.push(d),
      });
      for (const d of native)
        for (const p of d.pages)
          for (const { id, ...send } of p.interactionSends ?? []) history.set(id, send);
      assert.equal(history.size, opened ? 0 : 2);
      if (opened && day === saleDay) {
        assert.ok(requests <= 20);
        assert.equal(opens, 2);
        assert.equal(links, 1);
      }
      observation.completedAt = new Date().toISOString();
      const jobId = "delayed-" + day;
      const x = await datasetSourceBindingFixture("klaviyo", {
        owner,
        klaviyoCurrency: "USD",
        nativeCapture: { window, observation, read: async () => native },
        jobId,
      });
      for (const e of x.envelopes.values()) {
        const r = await createSourceEvidenceRepository(client).commit(e.sourceWrite);
        const metadata = Object.fromEntries(
          Object.entries(e.receipt.manifest).filter(([k]) => k !== "counts"),
        );
        await q("update evidence.source_batches set manifest=manifest || $2::jsonb where id=$1", [
          r.batchId,
          JSON.stringify(metadata),
        ]);
      }
      await q(
        "insert into operations.refresh_work_bindings(workspace_id,install_generation,provider,account_id,job_id,fence,source,from_date,to_date,partition_id) values($1,$2,$3,$4,$6,1,$5::jsonb,$7,$7,'synthetic-only')",
        [
          owner.workspaceId,
          owner.generation,
          owner.provider,
          owner.accountId,
          JSON.stringify(x.source),
          jobId,
          day,
        ],
      );
      x.database = client;
      const shop = { id: owner.shopId, myshopifyDomain: owner.shopDomain },
        product = { id: "gid://shopify/Product/101", legacyResourceId: "101", title: "Silver Earring" };
      const receipt = await reconcileStoredDatasetSources({
        ...x,
        expectedRevision: 0,
        klaviyoClickIdentity: {
          owner,
          grantedScopes: ["read_products"],
          maxPages: 1,
          admin: {
            async graphql(query, { variables }) {
              return Response.json({
                data: variables.productId
                  ? { shop, product: variables.productId === "gid://shopify/Product/102" ? null
                      : variables.productId === "gid://shopify/Product/103"
                        ? {id: "gid://shopify/Product/103", legacyResourceId: "103", title: "Lotus Bracelet"}
                        : product }
                  : {
                      shop,
                      products: {
                        nodes: [
                          { ...product, onlineStoreUrl: "https://example.com/products/silver-earring" },
                        ],
                        pageInfo: { hasNextPage: false },
                      },
                    },
              });
            },
          },
        },
      });
      assert.equal(receipt.status, "consumed");
      assert.equal(receipt.businessDate, day);
      if (day === saleDay) {
        const dbRows = (
          await q(
            "select coalesce(native_sales_metrics->'klaviyo_open_sale'->>'campaignId',root_entity_id) as root_entity_id,coalesce(native_sales_metrics->'klaviyo_open_sale'->>'messageId',channel_id) as channel_id,coalesce(native_sales_metrics->>'klaviyo_open_send_date',native_sales_metrics->>'klaviyo_intent_send_date') as send from analytics.cpd_product_sales_facts where workspace_id=$1",
            [owner.workspaceId],
          )
        ).rows;
        assert.equal(dbRows.length, lines.length);
        for (const k of kinds)
          assert.ok(
            dbRows.some((r) => r.root_entity_id === k + "-1" && r.channel_id === msg(k) && r.send === monday),
          );
      }
      const sent = [];
      const publish = createInitialShopifyReportPublication({
        currency: "USD",
        database: client,
        cipher: x.cipher,
        resolveShopTimeZone: async () => "UTC",
        submit: async (p) => {
          sent.push(p);
          return Response.json({ success: true }, { status: 202 });
        },
      });
      const deadlineAt = Date.now() + 60000;
      const {checkDraft} = await import("./contribution-draft-checks.mjs");
      const draft = await checkDraft(client, {owner, receipt, deadlineAt});
      checkKlaviyoSubtotals(draft, fmt, unmappedKind, day === saleDay, basket);
      for (const {level, rows} of draft) {
        assert.equal(rows.length, day === saleDay ? lines.length : 0);
        if (day !== saleDay) continue;
        for (const k of kinds) {
          const missing = k === unmappedKind;
          const messages = rows.filter(r => r.dimensions.campaign_id === k + "-1");
          assert.equal(messages.reduce((n, r) => n + r.metrics.quantity_ordered_from, 0), perMessage);
          for (const message of messages) assert.equal(message.attributionDate ?? day, monday);
          const row = messages.find(r => r.dimensions.product_id !== "gid://shopify/Product/103");
          assert.ok(row);
          assert.deepEqual(row.dimensions, {
            platform: "Klaviyo", campaign_id: k + "-1", campaign: "Jewelry " + k,
            channel_id: msg(k), channel: "Earrings " + fmt + " " + k,
            product_id: missing ? null : "gid://shopify/Product/101",
            product: missing ? "Unknown Product" : "Silver Earring",
            contribution_roles: missing ? "Unknown" : "Contribution From",
            related_product_id: null, related_product: "Unknown",
            ...(level === "channel" ? {interactivity: "Unknown", interacted_channel_id: null,
              interacted_channel: "Unknown"} : {}),
          });
          assert.deepEqual(row.metrics, {quantity_ordered_from: 1, quantity_ordered_to: 0});
        }
        assert.equal(rows.reduce((n, r) => n + r.metrics.quantity_ordered_from, 0), 2 * perMessage);
        assert.equal(rows.reduce((n, r) => n + r.metrics.quantity_ordered_to, 0), 0);
      }
      const ok = await publish({
        owner,
        receipt,
        deadlineAt,
        stop: () => assert.ok(Date.now() < deadlineAt),
      });
      assert.equal(ok, true);
      if (day !== saleDay) {
        assert.equal(sent.length, 0);
        continue;
      }
      assert.equal(sent.length, 2 * lines.length);
      for (const level of ["product", "channel"]) {
        const rows = sent.filter((p) => p.event_handle === "adstable-1." + level + "_ad_analysis_usd");
        assert.equal(rows.length, lines.length);
        for (const {kind:k, second} of lines) {
          const missing = k === unmappedKind;
          const soldTitle = second ? "Lotus Bracelet" : missing ? "Unknown Product" : "Silver Earring";
          const p = rows.find(p => p.attributes.campaign === "Jewelry " + k && p.attributes.sold_product === soldTitle);
          assert.ok(p);
          assert.equal(p.timestamp, monday + "T00:00:00.000Z");
          assert.deepEqual(p.attributes, {
            advertised_product: "Unknown",
            campaign: "Jewelry " + k,
            channel: "Earrings " + fmt + " " + k,
            contributed_quantity: 0,
            contribution_role: missing ? "Unknown" : "Contribution From",
            contribution_to_sales_amount: 0,
            ordered_quantity: second ? 2 : 1,
            platform: "Klaviyo",
            ...(level === "product"
              ? { product_name: soldTitle }
              : { interactivity: "Unknown", interacted_channel: "Unknown" }),
            sales_delta: second ? 4000 : 1250,
            sales_role: missing ? "Unknown" : "Indirect",
            sold_product: soldTitle,
          });
        }
        const sums = (items) =>
          ["ordered_quantity", "sales_delta", "contributed_quantity", "contribution_to_sales_amount"].map(
            (key) => items.reduce((s, p) => s + p.attributes[key], 0),
          );
        for (const kind of kinds)
          assert.deepEqual(
            sums(rows.filter((p) => p.attributes.campaign === "Jewelry " + kind)),
            basket ? [3, 5250, 0, 0] : [1, 1250, 0, 0],
          );
        assert.deepEqual(sums(rows), basket ? [6, 10500, 0, 0] : [2, 2500, 0, 0]);
        console.log(fmt, level, opened ? "open" : "click", saleDay, "=>", monday, sums(rows));
      }
    }
    await q("rollback to savepoint k");
  }
}
export async function proveKlaviyoUnmappedContribution(client) {
  for (const unmappedKind of ["campaign", "flow"]) {
    await proveKlaviyoContributionSendDay(client, {unmappedKind});
    await proveKlaviyoContributionSendDay(client, {unmappedKind, opened: true});
  }
}

export async function proveKlaviyoContributionTotals(client) {
  for (const options of [{ sameDay: true }, {}, { opened: true }, {sameDay: true, basket: true}])
    await proveKlaviyoContributionSendDay(client, options);
}
