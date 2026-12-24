import assert from "node:assert/strict";
// Caller supplies a migrated, isolated local instance inside a rollback-only transaction.
export async function proveProductFunnel(client, format, { lotusCart = false, publish = false } = {}) {
  assert.equal(client.connectionParameters.host, "127.0.0.1");
  assert.equal(Number(client.connectionParameters.port), 54322);
  assert.ok(["email", "sms", "mms", "whatsapp"].includes(format));
  // Klaviyo's value reports group SMS and MMS under the same send_channel.
  // The format is known to the synthetic sender, not inferred from the report.
  const medium = format === "mms" ? "sms" : format;
  const publications = [];
  const q = client.query.bind(client);
  await q("savepoint product_funnel_proof");
  try {
    const { storedBindingFixture } = await import("../../tools/eo05b-source-dataset-binding-probe.mjs");
    const { reconcileStoredDatasetSources } =
      await import("../../app/lib/database/dataset-reconciliation.server.js");
    const { ownerFixture } = await import("../../tools/eo05b-dataset-storage-probe.mjs");
    const { readProductFunnel } = await import("../../app/lib/reporting/product-funnel.server.js");
    const google = await ownerFixture(client, "google_ads"),
      klaviyo = await ownerFixture(client, "klaviyo", google);
    const date = "2026-11-01",
      url = "https://example.com/products/silver-earring";
    const { klaviyoClickDestination } =
      await import("../../app/lib/providers/klaviyo-click-source.server.js");
    const { createKlaviyoSourceCapture } =
      await import("../../app/lib/providers/klaviyo-source-capture.server.js");
    const request = { method: "GET", path: "/api/metrics" };
    const metrics = [
      ["order", "Placed Order"],
      ["cart", "Added to Cart"],
      ["checkout", "Checkout Started"],
      ["product", "Ordered Product"],
      [
        "clicked",
        { email: "Clicked Email", sms: "Clicked Text Message", whatsapp: "Clicked WhatsApp" }[medium],
      ],
    ].map(([id, name]) => ({
      type: "metric",
      id,
      attributes: { name, integration: { name: id === "clicked" ? "Klaviyo" : "Shopify" } },
    }));
    const capture = createKlaviyoSourceCapture({
      maxBytes: 100000,
      check() {},
      signal: new AbortController().signal,
    });
    await capture.read(
      Response.json({ data: metrics, links: { next: null } }),
      "https://a.klaviyo.com/api/metrics",
    );
    const metricPage = capture.finish()[0];
    const msg = ["campaign", "flow"].map((kind) => ({
      campaignType: kind,
      campaignId: kind + "-1",
      channelId: kind === "campaign" ? "message-1" : "flow-message-1",
      productId: "101",
    }));
    const period = { businessDate: date, timeZone: "UTC" };
    const pages = [
      {
        ...period,
        family: "klaviyo_link_clicks",
        dateBasis: "click_and_send_date",
        coverage: "complete",
        metricId: "clicked",
        ...(medium === "email" ? {} : { providerMedium: medium }),
        selectedFields: [
          ...(medium === "email" ? [] : ["medium:" + medium]),
          "messageId",
          "sendDate",
          "clickDate",
          "destinationDigest",
          "clicks",
        ],
        records: msg.map((m) => ({
          messageId: m.channelId,
          sendDate: date,
          clickDate: date,
          destinationDigest: klaviyoClickDestination(url).digest,
          clicks: "10",
        })),
      },
      ...[
        ["cart", "Added to Cart", "3"],
        ["checkout", "Checkout Started", "2"],
      ].map(([metricId, metric, count]) => ({
        ...period,
        family: "klaviyo_product_intent_events",
        dateBasis: "event_date",
        metric,
        metricId,
        selectedFields: ["campaignType", "campaignId", "channelId", "productId", "count"],
        records: msg.map((m) => ({ ...m, count })),
      })),
    ];
    const syntheticShop = {
      owner: klaviyo,
      grantedScopes: ["read_products"],
      maxPages: 1,
      admin: {
        async graphql(query, { variables }) {
          const shop = { id: klaviyo.shopId, myshopifyDomain: klaviyo.shopDomain };
          const product = {
            id: "gid://shopify/Product/101",
            legacyResourceId: "101",
            title: "Silver Earring",
          };
          return Response.json({
            data: variables.productId
              ? { shop, product }
              : {
                  shop,
                  products: {
                    nodes: [{ ...product, onlineStoreUrl: url }],
                    pageInfo: { hasNextPage: false },
                  },
                },
          });
        },
      },
    };
    async function googleCapture(owner) {
      const {
        buildGoogleReportingQueries,
        buildGoogleProductIntentQueries,
        GOOGLE_DAILY_PRODUCT_QUERY_FAMILIES,
        GOOGLE_PRODUCT_INTENT_QUERY_FAMILIES,
        GOOGLE_REPORTING_QUERY_FAMILIES,
        buildGooglePmaxProductPurchaseQuery,
        GOOGLE_PMAX_PRODUCT_PURCHASE_FAMILY,
      } = await import("../../app/lib/providers/google-reporting.server.js");
      const { parseGoogleRawJson, projectGoogleRawPage } =
        await import("../../app/lib/providers/google-raw-projection.server.js");
      const dateWindow = { start: date, end: date },
        queries = {
          ...buildGoogleReportingQueries({ dateWindow, pmaxDatedSales: true }),
          ...buildGoogleProductIntentQueries(dateWindow),
          [GOOGLE_PMAX_PRODUCT_PURCHASE_FAMILY]: buildGooglePmaxProductPurchaseQuery(dateWindow, {
            includeIntent: true,
          }),
        };
      const customer = { id: owner.accountId },
        rows = {
          account_identity: [
            { customer: { ...customer, currencyCode: "USD", timeZone: "UTC", descriptiveName: "Demo" } },
          ],
        };
      const push = (family, row) => (rows[family] ??= []).push(row);
      for (const p of [false, true]) {
        const name = p ? "PMax" : "Shopping",
          prefix = p ? "pmax" : "shopping",
          item = lotusCart ? "lotus" : p ? "silver" : "gold",
          lead = lotusCart ? "2" : "3",
          leadValue = lotusCart ? "20000000" : "30000000",
          campaign = {
            id: p ? "12" : "11",
            advertisingChannelType: p ? "PERFORMANCE_MAX" : "SHOPPING",
            name,
            shoppingSetting: { merchantId: "99", feedLabel: "US" },
          };
        const channel = p
          ? { assetGroup: { id: "42", name: "Earrings PMax" } }
          : { adGroup: { id: "41", name: "Earrings Shopping" } };
        const leaf = { customer, campaign, ...channel, segments: { date } },
          segments = {
            date,
            productMerchantId: "99",
            productFeedLabel: "US",
            productLanguage: "languageConstants/1000",
            productItemId: item,
          };
        const offer = { customer, campaign, ...(p ? {} : channel), segments },
          traffic = { clicks: "10", costMicros: "2000000", impressions: "100" };
        const group = {
          ...leaf,
          assetGroupListingGroupFilter: {
            id: "123",
            type: "UNIT_INCLUDED",
            listingSource: "SHOPPING",
            caseValue: { productItemId: { value: item } },
          },
        };
        push("campaign_context", { customer, campaign });
        push(p ? "pmax_asset_group_channel_daily" : "ad_group_channel_daily", { ...leaf, metrics: traffic });
        push(prefix + "_product_daily", { ...offer, metrics: traffic });
        push(prefix + "_cart_data_product_sales_daily", {
          ...offer,
          segments: { ...segments, productSoldItemId: item },
          metrics: {
            unitsSold: lead,
            revenueMicros: leadValue,
            leadUnitsSold: lead,
            leadRevenueMicros: leadValue,
            crossSellUnitsSold: "0",
            crossSellRevenueMicros: "0",
          },
        });
        if (lotusCart)
          push(prefix + "_cart_data_product_sales_daily", {
            ...offer,
            segments: { ...segments, productSoldItemId: "silver-earring" },
            metrics: {
              unitsSold: "1",
              revenueMicros: "10000000",
              leadUnitsSold: "0",
              leadRevenueMicros: "0",
              crossSellUnitsSold: "1",
              crossSellRevenueMicros: "10000000",
            },
          });
        if (p)
          push("pmax_product_group_aggregate_daily", {
            ...group,
            metrics: { ...traffic, leadUnitsSold: lead, leadRevenueMicros: leadValue },
          });
        for (const [conversionActionCategory, conversions] of [
          ["ADD_TO_CART", "3"],
          ["BEGIN_CHECKOUT", "2"],
          ["PURCHASE", "1"],
        ]) {
          const metrics = { conversions };
          push(prefix + "_product_intent_daily", {
            ...offer,
            segments: { ...segments, conversionActionCategory },
            metrics,
          });
          push(p ? "pmax_asset_group_conversion_action_daily" : "shopping_ad_group_conversion_action_daily", {
            ...leaf,
            segments: {
              date,
              conversionActionCategory,
              conversionAction: "customers/" + owner.accountId + "/conversionActions/" + conversions,
            },
            metrics: { ...metrics, conversionsValue: "30" },
          });
          if (p)
            push(GOOGLE_PMAX_PRODUCT_PURCHASE_FAMILY, {
              ...group,
              segments: { date, conversionActionCategory },
              metrics,
            });
        }
      }
      return [
        ["account_performance", GOOGLE_REPORTING_QUERY_FAMILIES.slice(0, 9)],
        [
          "product_performance",
          [
            ...GOOGLE_DAILY_PRODUCT_QUERY_FAMILIES,
            ...GOOGLE_PRODUCT_INTENT_QUERY_FAMILIES,
            GOOGLE_PMAX_PRODUCT_PURCHASE_FAMILY,
          ],
        ],
      ].map(([dataset, families]) => ({
        dataset,
        pages: families.map((family) =>
          projectGoogleRawPage(parseGoogleRawJson(JSON.stringify({ results: rows[family] ?? [] })), {
            family,
            query: queries[family],
            ordinal: 0,
            accountId: owner.accountId,
            requestId: "synthetic",
          }),
        ),
      }));
    }
    const events = [],
      reports = {};
    for (const kind of ["campaign", "flow"]) {
      const message = kind === "campaign" ? "message-1" : "flow-message-1";
      const groupings = {
        [kind + "_id"]: kind + "-1",
        [kind + "_name"]: kind,
        [kind + "_message_id"]: message,
        [kind + "_message_name"]: format === "mms" ? "Earrings with image" : "Earrings",
        send_channel: medium,
      };
      reports[kind] = {};
      for (const [metric, n] of [
        ["Placed Order", "1"],
        ["Added to Cart", "3"],
        ["Checkout Started", "2"],
      ])
        reports[kind][metric] = [
          {
            groupings,
            statistics: {
              ...(medium === "email" ? {} : { text_message_spend: "4" }),
              delivered: "50",
              clicks: "10",
              conversions: n,
              conversion_value: "25",
            },
          },
        ];
      for (const n of [1, 2])
        events.push({
          id: kind + "-line-" + n,
          productId: "101",
          kind,
          orderId: kind + "-order",
          quantity: String(n),
        });
    }
    const options = {
      klaviyo: { klaviyoClickPages: pages, klaviyoEvents: events, klaviyoReportRows: reports },
      google_ads: { googleProductIntent: true, googlePmaxPurchaseGroups: [] },
    };
    for (const owner of [klaviyo, google]) {
      const { datasetSourceBindingFixture } =
        await import("../../tests/fixtures/dataset-source-binding-fixture.js");
      const observation = { observedAt: new Date().toISOString() };
      const { native } =
        owner.provider === "google_ads"
          ? { native: await googleCapture(owner) }
          : await datasetSourceBindingFixture(owner.provider, { owner, ...options[owner.provider] });
      observation.completedAt = new Date().toISOString();
      const x = await storedBindingFixture(client, owner, {
        ...options[owner.provider],
        nativeCapture: {
          observation,
          read: async () =>
            owner.provider === "google_ads"
              ? native
              : native.map((d) => ({
                  ...d,
                  pages: d.pages.map((p) =>
                    p.family === metricPage.family
                      ? {
                          family: metricPage.family,
                          ...metricPage.payload,
                          request,
                          selectedFields: ["records"],
                        }
                      : p,
                  ),
                })),
        },
        jobId: "funnel-" + owner.provider,
      });
      const r = await reconcileStoredDatasetSources({
        ...x,
        expectedRevision: 0,
        ...(owner.provider === "klaviyo" ? { klaviyoClickIdentity: syntheticShop } : {}),
      });
      assert.equal(r.status, "consumed");
      assert.equal(r.consumerReceipt, true);
      publications.push({owner, receipt: r, cipher: x.cipher});
    }
    await q("set local role adstable_runtime");
    if (lotusCart) {
      const { projectGoogleConversionFacts } =
        await import("../../app/lib/reporting/google-product-conversions.server.js");
      const { summarizeConversions } = await import("../../app/lib/reporting/conversion-metrics.server.js");
      const conversionRead = await q(
        "select analytics.read_conversions_facts($1,$2,$3,$4,$4,'google_ads') as facts",
        [google.workspaceId, google.installationId, google.generation, date],
      );
      const { product, channel } = projectGoogleConversionFacts(conversionRead.rows[0].facts);
      const report = summarizeConversions(product, channel);
      const metrics = (r) => [r.click, r.spend, r.cpc, r.quantityOrdered, r.sales, r.salesAfterSpend, r.roas];
      const lotus = ["10", "2", "0.2", "2", "20", "18", "10"];
      const earring = [null, null, null, "1", "10", null, null];
      const products = report.product.map((r) => [r.campaignType, r.channelId, r.productId, ...metrics(r)]);
      assert.deepEqual(
        products.sort(),
        [
          ["SHOPPING", "41", "lotus", ...lotus],
          ["SHOPPING", "41", "silver-earring", ...earring],
          ["PERFORMANCE_MAX", "42", "lotus", ...lotus],
          ["PERFORMANCE_MAX", null, "silver-earring", ...earring],
        ].sort(),
      );
      // The lead link is not evidence that the cross-sale belongs to group 42.
      const channels = report.channel.map((r) => [
        r.campaignType,
        r.channelId,
        r.products.map((p) => p.productId).sort(),
        ...metrics(r),
      ]);
      assert.deepEqual(
        channels.sort(),
        [
          ["SHOPPING", "41", ["lotus", "silver-earring"], "10", "2", "0.2", "3", "30", "28", "15"],
          ["PERFORMANCE_MAX", "42", ["lotus"], "10", "2", null, "2", "20", "18", null],
          ["PERFORMANCE_MAX", null, ["silver-earring"], ...earring],
        ].sort(),
      );
      for (const level of ["product", "channel"]) {
        assert.deepEqual(report.totals[level].map(metrics), [["20", "4", null, "6", "60", null, null]]);
      }
      const {
        rows: [{ facts }],
      } = await q("select analytics.read_product_funnel_facts($1,$2,$3,$4,$4,'google_ads') as facts", [
        google.workspaceId,
        google.installationId,
        google.generation,
        date,
      ]);

      for (const type of ["PERFORMANCE_MAX", "SHOPPING"]) {
        const sales = facts.filter(
          (f) => f.campaign_type === type && f.table_name === "cpd_product_sales_facts",
        );
        const direct = sales.find((f) => f.native_sold_product_id === "lotus");
        assert.equal(direct.channel_resolution, "verified");
        assert.equal(direct.channel_id, type === "SHOPPING" ? "41" : "42");
        assert.deepEqual(
          sales
            .map((f) => [f.advertised_id, f.native_sold_product_id, f.sales_quantity, f.lead_units])
            .sort(),
          [
            ["lotus", "lotus", "2", "2"],
            ["lotus", "silver-earring", "1", "0"],
          ],
        );
      }
    }
    const result = await readProductFunnel(
      client,
      { ...google, installGeneration: google.generation },
      { startDate: "2026-11-01", endDate: "2026-11-01" },
    );
    const only = await readProductFunnel(
      client,
      { ...google, installGeneration: google.generation },
      { startDate: date, endDate: date },
      ["google_ads"],
    );
    assert.deepEqual(
      only.product,
      result.product.filter((r) => r.platform === "google_ads"),
    );

    const failures = [];
    for (const campaign of ["Shopping", "campaign", "flow", "PMax"]) {
      const group = result.product.filter((row) => row.campaign === campaign);
      try {
        assert.equal(group.length, 1, campaign + " must have one product row");
        checkRow(group[0]);
        console.log(campaign, "validated", group[0].purchase, group[0].unitsSold);
      } catch (error) {
        failures.push(
          error.message +
            " " +
            JSON.stringify(
              group.map((r) => ({
                product: r.productId,
                channel: r.channelId,
                click: r.click,
                purchase: r.purchase,
                units: r.unitsSold,
              })),
            ),
        );
      }
    }
    assert.equal(failures.length, 0, failures.join("\n"));
    assert.equal(result.product.length, 4);
    if (publish) {
      const {createProductFunnelPublication} = await import("../../app/lib/reporting/shopify-product-funnel-delivery.server.js");
      await q("set local role adstable_owner");
      for (const {owner, receipt, cipher} of publications) {
        const captured = [];
        const send = createProductFunnelPublication({
          database: client, cipher, resolveShopTimeZone: async () => "UTC",
          submit: async payload => {
            captured.push(payload);
            return Response.json({success: true}, {status: 202});
          },
        });
        const deadlineAt = Date.now() + 60000;
        const input = {owner, receipt, deadlineAt, stop: () => assert.ok(Date.now() < deadlineAt)};
        assert.equal(await send(input), true);
        assert.equal(captured.length, 4);
        assert.equal(new Set(captured.map(p => p.idempotency_key)).size, 4);
        const google = owner.provider === "google_ads";
        const byLevel = ["product", "channel"].map(level => {
          const events = captured.filter(p => p.event_handle === "adstable-1." + level + "_funnel");
          assert.deepEqual(events.map(p => p.attributes.campaign).sort(),
            google ? ["PMax", "Shopping"] : ["campaign", "flow"]);
          return events.map(p => p.attributes).sort((a, b) => a.campaign.localeCompare(b.campaign));
        });
        assert.deepEqual(byLevel[1], byLevel[0]);
        for (const p of captured) {
          const a = p.attributes;
          assert.ok(["adstable-1.product_funnel", "adstable-1.channel_funnel"].includes(p.event_handle));
          assert.equal(p.timestamp.slice(0, 10), date);
          assert.equal(p.shop_id, owner.shopId);
          assert.equal(Object.keys(a).length, 12);
          assert.equal(a.platform, google ? "Google Ads" : "Klaviyo");
          assert.deepEqual([a.click_count, a.add_to_cart_count, a.checkout_count, a.purchase_count, a.units_sold_count],
            [10, 3, 2, 1, google && lotusCart ? 2 : 3]);
          const source = result.product.find(row => row.platform === owner.provider && row.campaign === a.campaign);
          assert.deepEqual([a.product_id, a.campaign_id, a.channel_id, a.channel],
            [source.productId, source.campaignId, source.channelId, source.channel]);
          if (!google) {
            assert.equal(a.product, "Silver Earring");
            if (format === "mms") assert.equal(a.channel, "Earrings with image");
          }
        }
        console.log(format, owner.provider, "Funnel local delivery", captured.length);
      }
    }
    function checkRow(row) {
      assert.deepEqual(
        [
          row.click,
          row.addToCart,
          row.checkout,
          row.purchase,
          row.unitsSold,
          row.clickToCartRate,
          row.cartToCheckoutRate,
          row.checkoutToPurchaseRate,
          row.clickToPurchaseRate,
        ],
        [
          "10",
          "3",
          "2",
          "1",
          lotusCart && row.platform === "google_ads" ? "2" : "3",
          "0.3",
          "0.666667",
          "0.5",
          "0.1",
        ],
      );
      if (lotusCart && row.platform === "google_ads") assert.equal(row.productId, "lotus");
      assert.ok(row.campaign && row.channel);
      if (row.platform === "klaviyo") assert.equal(row.product, "Silver Earring");
    }
  } finally {
    await q("rollback to savepoint product_funnel_proof");
  }
}
