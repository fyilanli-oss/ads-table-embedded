import assert from "node:assert/strict";
import {checkGoogleSubtotals} from "./contribution-subtotals.mjs";
import {shoppingSample, verifyShopping} from "./google-shopping-contribution.mjs";
import { googleResponses } from "../../tools/eo07a-conversions-native-fixture.mjs";
import { googleDatasetNativeRows } from "./dataset-source-binding-fixture.js";
import { createInitialShopifyReportPublication } from "../../app/lib/reporting/shopify-initial-report-publication.server.js";
import { ownerFixture, prepareConversionRoles } from "../../tools/eo05b-dataset-storage-probe.mjs";
import {
  prepareGoogleTimingLocalRoles,
  googleDailyTimingProbe,
} from "../../tools/eo05-google-daily-timing-probe.mjs";

const lotus = "shopify_US_1006_2007",
  silver = "shopify_US_1001_2001",
  bracelet = "shopify_US_1003_2004",
  gold = "shopify_US_1002_2003";
const traffic = [
  [lotus, 40, "Bracelets", 2, 100],
  [bracelet, 40, "Bracelets", 0, 50],
  [silver, 41, "Earrings", 2, 80],
];
const cart = [
  [lotus, lotus, 2, 100],
  [lotus, bracelet, 1, 50],
  [lotus, silver, 1, 80],
  [lotus, gold, 1, 120],
  [silver, silver, 2, 80],
  [silver, lotus, 1, 100],
];
function sample(account, date, missingGold, missingShopping, fractionalSales) {
  const rows = googleResponses(account, date);
  const micro = (n) => String(n * 1000000);
  const product = rows.pmax_product_daily[0],
    group = rows.pmax_product_group_aggregate_daily[0];
  const ad = (id, name) => ({ id: String(id), name });
  const performance = (n) => ({
    impressions: String(n * 100),
    clicks: String(n * 10),
    costMicros: micro(n * 5),
  });
  const other = missingShopping ? "shopify_US_1098_2098" : "shopify_US_1004_2005";
  const offer = (r, sale) => ({
    ...r,
    segments: {
      ...r.segments,
      ...(r.adGroup && r.campaign.advertisingChannelType === "SEARCH" ? {} : { productItemId: other }),
      ...(sale ? { productSoldItemId: other } : {}),
    },
  });
  return {
    responses: {
      ...rows,
      account_identity: googleDatasetNativeRows("account_identity", account),
      shopping_product_daily: rows.shopping_product_daily.map((r) => offer(r, false)),
      shopping_cart_data_product_sales_daily: rows.shopping_cart_data_product_sales_daily.map((r) =>
        offer(r, true),
      ),
      search_cart_data_product_sales_daily: rows.search_cart_data_product_sales_daily.map((r) =>
        offer(r, true),
      ),
      pmax_asset_group_channel_daily: [
        [40, "Bracelets", 2],
        [41, "Earrings", 1],
      ].map(([id, name, n]) => ({
        ...rows.pmax_asset_group_channel_daily[0],
        assetGroup: ad(id, name),
        metrics: performance(n),
      })),
      pmax_asset_group_conversion_action_daily: [
        [40, "Bracelets", 5, fractionalSales ? "450.014" : 450],
        [41, "Earrings", 3, 260],
      ].map(([id, name, units, value]) => ({
        ...rows.pmax_asset_group_conversion_action_daily[0],
        assetGroup: ad(id, name),
        metrics: { conversions: String(units), conversionsValue: String(value) },
      })),
      pmax_product_daily: traffic.map(([productItemId]) => ({
        ...product,
        segments: { ...product.segments, productItemId },
        metrics: performance(1),
      })),
      pmax_product_group_aggregate_daily: traffic.map(([value, id, name, n, price], i) => ({
        ...group,
        assetGroup: ad(id, name),
        assetGroupListingGroupFilter: {
          ...group.assetGroupListingGroupFilter,
          id: String(401 + i),
          caseValue: { productItemId: { value } },
        },
        metrics: { ...performance(1), leadUnitsSold: String(n), leadRevenueMicros: micro(n * price) },
      })),
      pmax_cart_data_product_sales_daily: cart.map(([productItemId, productSoldItemId, n, price]) => {
        const direct = productItemId === productSoldItemId,
          units = String(n),
          // Native micro amounts. Two half-kurus ties round up independently.
          amount = fractionalSales && productItemId === lotus && !direct
            ? new Map([[bracelet, "50005000"], [silver, "80005000"], [gold, "120004000"]]).get(productSoldItemId)
            : micro(n * price);
        return {
          ...product,
          segments: { ...product.segments, productItemId, productSoldItemId: missingGold && productSoldItemId === gold ? "shopify_US_1099_2099" : productSoldItemId },
          metrics: {
            unitsSold: units,
            revenueMicros: amount,
            allUnitsSold: units,
            allRevenueMicros: amount,
            leadUnitsSold: direct ? units : "0",
            leadRevenueMicros: direct ? amount : "0",
            crossSellUnitsSold: direct ? "0" : units,
            crossSellRevenueMicros: direct ? "0" : amount,
          },
        };
      }),
    },
  };
}

export async function proveContribution(client, {shoppingMatrix = false, missingGold = false, missingShopping = false, shopifyAbsent = false, fractionalSales = false} = {}) {
  assert.equal(client.connectionParameters.host, "127.0.0.1");
  assert.equal(Number(client.connectionParameters.port), 54322);
  await prepareConversionRoles(client, { googleProductLinks: true });
  await prepareGoogleTimingLocalRoles(client);
  const series = {},
    sent = [];
  let error, draft;
  const contribution = {
    sample: shoppingMatrix ? shoppingSample : (account, date) => sample(account, date, missingGold, missingShopping, fractionalSales),
    unavailableProducts: shopifyAbsent ? (shoppingMatrix ? ["1004"] : ["1002", "1004"]) : [],
    prepare({ cipher, now }) {
      const publish = createInitialShopifyReportPublication({
        currency: "USD",
        database: client,
        cipher,
        now,
        resolveShopTimeZone: async () => "UTC",
        async submit(payload) {
          sent.push(payload);
          return Response.json({ success: true }, { status: 202 });
        },
      });
      return async (input) => {
        try {
          const {checkDraft} = await import("./contribution-draft-checks.mjs");
          draft = await checkDraft(client, input, now);
          return await publish(input);
        } catch (e) {
          error = e;
          throw e;
        }
      };
    },
    async verify({ run }) {
      if (error) throw error;
      assert.equal(run.work?.status, "completed", JSON.stringify(run.work));
      checkGoogleSubtotals(draft, {shoppingMatrix, missingGold, missingShopping, shopifyAbsent});
      if (shoppingMatrix) verifyShopping(draft, sent, shopifyAbsent);
      else verifyRows(draft, sent, missingGold || shopifyAbsent, missingShopping || shopifyAbsent, fractionalSales);
      return sent;
    },
  };
  try {
    return await googleDailyTimingProbe(client, {
      ownerFixture,
      conversions: { date: "2026-12-13", series, contribution },
    });
  } finally {
    await series.quota?.database.close();
  }
}

function verifyDraft(views, expected, titles, channels, missingGold, missingShopping) {
  const gid = id => id === null ? null : "gid://shopify/Product/" + id;
  for (const {level, rows} of views) {
    const remaining = new Set(rows);
    for (const [a, s, source, relation, target, units] of expected) {
      const missing = (missingGold && s === 1002) || (missingShopping && s === 1004);
      const sold = missing ? null : s;
      const ad = missing && a === s ? null : a;
      for (const from of missing || a === s ? [true] : [true, false]) {
        const product = from ? sold : ad, related = from ? ad : sold;
        const role = missing ? "Unknown" : from ? "Contribution From" : "Contribution To";
        const matches = [...remaining].filter(({dimensions:d}) => d.product_id === gid(product)
          && d.related_product_id === gid(related) && d.channel_id === source && d.contribution_roles === role);
        assert.equal(matches.length, 1, JSON.stringify({level, source, product, related, role}));
        const [row] = matches;
        remaining.delete(row);
        const destination = missing || target === "Unknown" ? null : target === "This Channel" ? source : target;
        assert.deepEqual(row.dimensions, {
          platform: "Google", campaign_id: source === "20" ? "10" : "11",
          campaign: source === "20" ? "Shopping" : "PMax",
          channel_id: source, channel: channels[source],
          product_id: gid(product), product: product === null ? "Unknown Product" : titles[product],
          related_product_id: gid(related), related_product: related === null ? "Unknown" : titles[related],
          contribution_roles: role,
          ...(level === "channel" ? {interactivity: missing ? "Unknown" : relation,
            interacted_channel_id: destination,
            interacted_channel: missing ? "Unknown" : channels[target] ?? target} : {}),
        });
        assert.deepEqual(row.metrics, {quantity_ordered_from: from ? units : 0, quantity_ordered_to: from ? 0 : units});
      }
    }
    assert.equal(remaining.size, 0);
    for (const [key, id, count, from, to] of [
      ["channel_id","40",missingGold ? 6 : 7,5,missingGold ? 2 : 3],
      ["channel_id","41",3,3,1], ["channel_id","20",1,2,0],
      ["campaign_id","11",missingGold ? 9 : 10,8,missingGold ? 3 : 4],
      ["campaign_id","10",1,2,0], [null,null,missingGold ? 10 : 11,10,missingGold ? 3 : 4],
    ]) {
      const items = rows.filter(r => !key || r.dimensions[key] === id);
      assert.deepEqual([items.length, items.reduce((n,r) => n+r.metrics.quantity_ordered_from,0),
        items.reduce((n,r) => n+r.metrics.quantity_ordered_to,0)], [count, from, to]);
    }
  }
}

function verifyRows(views, sent, missingGold, missingShopping, fractionalSales) {
  assert.equal(sent.length, missingGold ? 20 : 22);
  // Native offers and expected Shopify parent ids are independent test inputs.
  const expected = [
    [1006, 1006, "40", "Same Channel", "This Channel", 2, 20000],
    [1006, 1003, "40", "Same Channel", "This Channel", 1, fractionalSales ? 5001 : 5000],
    [1006, 1001, "40", "Other Channels in Campaign", "41", 1, fractionalSales ? 8001 : 8000],
    [1006, 1002, "40", "Unknown", "Unknown", 1, 12000],
    [1001, 1001, "41", "Same Channel", "This Channel", 2, 16000],
    [1001, 1006, "41", "Other Channels in Campaign", "40", 1, 10000],
    [1004, 1004, "20", "Same Channel", "This Channel", 2, 2000],
  ];
  const titles = {1001: "Silver Earring", 1002: "Gold Earring", 1003: "Silver Bracelet",
    1004: "Gold Bracelet", 1006: "Lotus Bracelet"};
  const channels = {"40": "Bracelets", "41": "Earrings", "20": "Shopping Group"};
  verifyDraft(views, expected, titles, channels, missingGold, missingShopping);
  for (const level of ["product", "channel"]) {
    const rows = sent
      .filter((p) => p.event_handle === "adstable-1." + level + "_ad_analysis_usd")
      .map((p) => p.attributes);
    assert.equal(rows.length, missingGold ? 10 : 11);
    for (const [a, s, source, relation, target, units, amount] of expected) {
      if ((missingGold && s === 1002) || (missingShopping && s === 1004)) {
        const unknown = rows.filter(r => r.sold_product === "Unknown Product" && r.channel === channels[source]);
        assert.equal(unknown.length, 1);
        assert.deepEqual(unknown[0], {
          advertised_product: s === 1004 ? "Unknown" : "Lotus Bracelet", sold_product: "Unknown Product",
          platform: "Google", campaign: s === 1004 ? "Shopping" : "PMax", channel: channels[source],
          contribution_role: "Unknown", sales_role: "Unknown",
          ...(level === "product" ? {product_name: "Unknown Product"}
            : {interactivity: "Unknown", interacted_channel: "Unknown"}),
          ordered_quantity: units, sales_delta: amount, contributed_quantity: 0, contribution_to_sales_amount: 0,
        });
        continue;
      }
      for (const from of a === s ? [true] : [true, false]) {
        const hits = rows.filter(
          (r) =>
            r.advertised_product === titles[a] &&
            r.sold_product === titles[s] &&
            r.contribution_role === (from ? "Contribution From" : "Contribution To"),
        );
        assert.equal(hits.length, 1, JSON.stringify([level, a, s, from]));
        const [row] = hits;
        assert.equal(row.channel, channels[source]);
        assert.equal(row.sales_role, a === s ? "Direct" : "Cross Sell");
        assert.equal(row.platform, "Google");
        assert.equal(row.campaign, source === "20" ? "Shopping" : "PMax");
        assert.deepEqual(
          [row.ordered_quantity, row.contributed_quantity, row.sales_delta, row.contribution_to_sales_amount],
          from ? [units, 0, amount, 0] : [0, units, 0, amount],
        );
        if (level === "product") assert.equal(row.product_name, titles[from ? s : a]);
        else assert.deepEqual([row.interactivity, row.interacted_channel], [relation, channels[target] ?? target]);
      }
    }
    const total = key => rows.reduce((sum, r) => sum + r[key], 0);
    const extra = fractionalSales ? 2 : 0;
    assert.deepEqual([total("ordered_quantity"), total("sales_delta")], [10, 73000 + extra]);
    assert.deepEqual([total("contributed_quantity"), total("contribution_to_sales_amount")],
      missingGold ? [3, 23000 + extra] : [4, 35000 + extra]);
    const sum = (c, key) => rows.filter((r) => r.channel === channels[c]).reduce((n, r) => n + r[key], 0);
    for (const [c, ordered, contributed] of [
      ["40", 5, missingGold ? 2 : 3],
      ["41", 3, 1],
      ["20", 2, 0],
    ]) {
      assert.equal(sum(c, "ordered_quantity"), ordered);
      assert.equal(sum(c, "contributed_quantity"), contributed);
    }
  }
}
