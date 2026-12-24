import test from "node:test";
import { readFileSync } from "node:fs";
import { productFunnelEventRow, funnelEventViews } from "../app/lib/reporting/shopify-product-funnel-delivery.server.js";
import { productFunnelEvent, channelFunnelEvent, channelFunnelDimensions, funnelDimensions, funnelCounts, conversionsReportEventHandles } from "../app/lib/reporting/shopify-initial-report-schema.server.js";
import assert from "node:assert/strict";
import { projectProductFunnel, readProductFunnel } from "../app/lib/reporting/product-funnel.server.js";
import { KLAVIYO_CLICK_MEDIA } from "../app/lib/providers/klaviyo-click-source.server.js";

const day = "2026-12-15";
const base = {
  business_date: day,
  source_currency: "USD",
  source_timezone: "UTC",
  source_completeness: "complete",
};
const fields = [
  "click",
  "addToCart",
  "clickToCartRate",
  "checkout",
  "cartToCheckoutRate",
  "purchase",
  "checkoutToPurchaseRate",
  "clickToPurchaseRate",
  "unitsSold",
];
const cases = [
  ["Silver Earring", "101", 20, 10, 5, 1, 3],
  ["Gold Earring", "102", 10, 5, 2, 1, 2],
];
function google(type, id, channel) {
  const root = {
    ...base,
    platform: "google_ads",
    campaign_type: type,
    root_entity_id: id,
    root_entity_name: "Jewelry " + id,
    channel_id: channel,
    channel_type: type === "SHOPPING" ? "ad_group" : "asset_group",
    channel_resolution: "verified",
  };
  const proof = { basis: "google_product_delivery", businessDate: day, usesProductCatalog: true };
  return [
    {
      ...root,
      table_name: "channel_intent",
      channel_name: "Group " + channel,
      click: "30",
      add_to_cart: "15",
      checkout: "7",
      purchase: "2",
    },
    ...cases.flatMap(([title, pid, click, cart, checkout, purchase, units]) => {
      const offer = "shopify_US_" + pid + "_900" + pid;
      const record = {
        ...root,
        product_context: { merchant_id: "10", feed_label: "US", language: "en" },
        verified_shopify_product_id: "gid://shopify/Product/" + pid,
        verified_shopify_product_title: title,
      };
      return [
        {
          ...record,
          table_name: "cpd_product_performance_facts",
          native_product_id: offer,
          ad_click: String(click),
          catalog_evidence: proof,
          intent_counts: {
            add_to_cart: String(cart),
            checkout: String(checkout),
            purchase: String(purchase),
          },
        },
        {
          ...record,
          table_name: "cpd_product_sales_facts",
          native_sold_product_id: offer,
          advertised_id: offer,
          lead_units: String(units),
          sales_quantity: String(units),
        },
      ];
    }),
  ];
}

function messages(type, format, id, opened = false) {
  const medium = format === "mms" ? "sms" : format;
  const event = { sms: "Clicked Text Message", email: "Clicked Email", whatsapp: "Clicked WhatsApp" }[medium];
  assert.equal(KLAVIYO_CLICK_MEDIA[event], medium);
  const channel = "M" + id;
  const root = {
    ...base,
    platform: "klaviyo",
    campaign_type: type,
    root_entity_id: id,
    root_entity_name: "Jewelry " + id,
    channel_type: type + "_message",
    channel_id: channel,
    channel_name: "Group " + channel,
    channel_resolution: "verified",
  };
  const message = { campaignType: type, campaignId: id };
  const action = (metric, index) => ({
    ...base,
    table_name: "klaviyo_product_intent_events",
    metric,
    rows: cases.map((item) => ({
      ...message,
      channelId: channel,
      productId: item[1],
      count: String(item[index]),
    })),
  });
  return [
    { ...root, table_name: "channel_intent", click: "30", add_to_cart: "15", checkout: "7", purchase: "2" },
    {
      ...base,
      table_name: "klaviyo_product_intent_clicks",
      coverage: "complete",
      klaviyo_medium: medium,
      rows: cases.map(([title, pid, n]) => ({
        ...message,
        messageId: channel,
        productId: pid,
        productTitle: title,
        clicks: String(n),
      })),
    },
    action("add_to_cart", 3),
    action("checkout", 4),
    ...cases.flatMap((item) => {
      const [title, pid] = item,
        units = item[6];
      const sale = {
        ...root,
        table_name: "cpd_product_sales_facts",
        native_sold_product_id: pid,
        product_context: { shopify_sale_product: { product_id: pid, product_title: title } },
      };
      const items = pid === "101" ? [1, 2] : [units];
      const lines = items.map((n, i) => ({
        ...sale,
        sales_quantity: String(n),
        ...(opened
          ? {
              channel_resolution: "unresolved",
              channel_id: null,
              channel_type: null,
              intent_counts: { action_in_range: true, open_sale: { campaignId: id, messageId: channel } },
            }
          : { intent_counts: { action_in_range: true, purchase: i === 0 ? "1" : "0" } }),
      }));
      if (opened)
        lines.push({
          ...base,
          table_name: "klaviyo_open_purchase",
          campaign_id: id,
          channel_id: channel,
          product_id: pid,
        });
      return lines;
    }),
  ];
}

function verify(rows, groups) {
  assert.equal(rows.length, groups * 2);
  for (const row of rows) {
    const silver = row.product === "Silver Earring";
    assert.equal(row.product, silver ? "Silver Earring" : "Gold Earring");
    assert.equal(row.campaign, "Jewelry " + row.campaignId);
    assert.equal(row.channel, "Group " + row.channelId);
    assert.equal(row.platformLabel, row.platform === "google_ads" ? "Google Ads" : "Klaviyo");
    assert.equal(
      row.productId,
      (row.platform === "google_ads" ? "gid://shopify/Product/" : "") + (silver ? "101" : "102"),
    );
    assert.deepEqual(Object.keys(row).slice(-9), fields);
    assert.deepEqual(
      fields.map((k) => row[k]),
      silver
        ? ["20", "10", "0.5", "5", "0.5", "1", "0.2", "0.05", "3"]
        : ["10", "5", "0.5", "2", "0.4", "1", "0.5", "0.1", "2"],
    );
  }
  for (const [field, n] of Object.entries({
    click: 30,
    addToCart: 15,
    checkout: 7,
    purchase: 2,
    unitsSold: 5,
  })) {
    assert.equal(
      rows.reduce((sum, row) => sum + Number(row[field]), 0),
      n * groups,
    );
  }
  for (const channel of new Set(rows.map((r) => r.channelId)))
    assert.equal(rows.filter((r) => r.channelId === channel).length, 2);
}
const search = [true, false].map((feed, i) => ({
  ...base,
  table_name: "channel_intent",
  campaign_type: "SEARCH",
  root_entity_id: "9" + i,
  channel_type: "ad_group",
  channel_id: "90" + i,
  click: "20",
  add_to_cart: "10",
  checkout: "5",
  purchase: "1",
  catalog_evidence: {
    basis: feed ? "google_search_campaign_feed" : "google_ad_product_data",
    businessDate: day,
    usesProductCatalog: feed,
  },
}));
const google_ads = [...google("SHOPPING", "1", "11"), ...google("PERFORMANCE_MAX", "2", "22"), ...search];
const klaviyo = ["campaign", "flow"].flatMap((t, i) =>
  ["email", "sms", "mms", "whatsapp"].flatMap((fmt, j) => messages(t, fmt, "C" + i + j)),
);

test("Google only – Shopping and Merchant PMax, both Search paths excluded", async () => {
  const database = {
    query: async (sql, params) => {
      assert.match(sql, /read_product_funnel_facts/);
      assert.ok(!sql.includes("klaviyo"));
      assert.deepEqual(params, ["shop", 1, 2, day, day]);
      return { rows: [{ google_ads }] };
    },
  };
  const result = await readProductFunnel(
    database,
    { workspaceId: "shop", installationId: 1, installGeneration: 2 },
    { startDate: day, endDate: day },
    ["google_ads"],
  );
  verify(result.product, 2);
});
test("Campaign and Flow, Email SMS MMS WhatsApp, per-order purchase and per-line units", () =>
  verify(projectProductFunnel({ klaviyo }), 8));
test("Campaign email open attribution keeps every sold line", () =>
  verify(projectProductFunnel({ klaviyo: messages("campaign", "email", "O", true) }), 1));
test("Product Funnel publishes independent additive counts for Google and Klaviyo", () => {
  const declaration = readFileSync(new URL("../docs/evidence/eo07a-shopify-product-funnel-draft/product-funnel.toml", import.meta.url), "utf8");
  assert.equal(productFunnelEvent, "adstable-1.product_funnel");
  assert.ok(!conversionsReportEventHandles.includes(productFunnelEvent));
  assert.ok(declaration.includes('name = "' + productFunnelEvent + '"'));
  const declared = [...declaration.matchAll(/^\[extensions\.events\.dimensions\.(\w+)\]$/gm)].map(m => m[1]);
  assert.deepEqual(declared, [...funnelDimensions, ...Object.values(funnelCounts)]);
  assert.equal(declared.length, 12);
  const metrics = declaration.split("[[extensions.metrics]]").slice(1);
  assert.equal(metrics.length, 5);
  for (const field of Object.values(funnelCounts)) {
    assert.equal(metrics.filter(block => block.includes('aggregation = "sum"')
      && block.includes('event = "' + productFunnelEvent + '", field = "' + field + '"')).length, 1);
  }
  const rows = projectProductFunnel({google_ads, klaviyo}).map(productFunnelEventRow);
  assert.equal(rows.length, 20);
  assert.equal(new Set(rows.map(r => r.rowKey)).size, rows.length);
  for (const row of rows) {
    assert.deepEqual(Object.keys(row.dimensions), funnelDimensions);
    assert.deepEqual(Object.keys(row.metrics), Object.values(funnelCounts));
  }
  assert.deepEqual(Object.values(funnelCounts).map(k => rows.reduce((sum, r) => sum + r.metrics[k], 0)),
    [300, 150, 70, 20, 50]);
});
test("Channel Funnel keeps each product once under its own channel with matching subtotals", () => {
  const declaration = readFileSync(new URL("../docs/evidence/eo07a-shopify-product-funnel-draft/channel-funnel.toml", import.meta.url), "utf8");
  assert.equal(channelFunnelEvent, "adstable-1.channel_funnel");
  assert.ok(declaration.includes('name = "' + channelFunnelEvent + '"'));
  assert.ok(!conversionsReportEventHandles.includes(channelFunnelEvent));
  const keys = ["platform", "campaign_id", "campaign", "channel_id", "channel", "product_id", "product"];
  const measures = ["click_count", "add_to_cart_count", "checkout_count", "purchase_count", "units_sold_count"];
  assert.deepEqual(channelFunnelDimensions, keys);
  assert.deepEqual([...declaration.matchAll(/^\[extensions\.events\.dimensions\.(\w+)\]$/gm)].map(m => m[1]),
    [...keys, ...measures]);
  const metrics = declaration.split("[[extensions.metrics]]").slice(1);
  assert.equal(metrics.length, 5);
  for (const field of measures) {
    assert.equal(metrics.filter(block => block.includes('aggregation = "sum"')
      && block.includes('event = "' + channelFunnelEvent + '", field = "' + field + '"')).length, 1);
  }
  const views = funnelEventViews(projectProductFunnel({google_ads, klaviyo}));
  assert.deepEqual(views.map(v => v.eventHandle), [productFunnelEvent, channelFunnelEvent]);
  const [product, channel] = views.map(v => v.rows);
  const sum = rows => measures.map(field => rows.reduce((n, r) => n + r.metrics[field], 0));
  const groups = new Map();
  assert.equal(channel.length, 20);
  assert.equal(product.length, channel.length);
  for (const child of channel) {
    const d = child.dimensions;
    assert.deepEqual(Object.keys(d), keys);
    assert.deepEqual(child, product.find(p => p.rowKey === child.rowKey));
    const key = JSON.stringify([d.platform, d.campaign_id, d.channel_id]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(child);
  }
  assert.equal(groups.size, 10);
  for (const children of groups.values()) {
    assert.deepEqual(children.map(c => c.dimensions.product).sort(), ["Gold Earring", "Silver Earring"]);
    assert.deepEqual(sum(children), [30, 15, 7, 2, 5]);
  }
  assert.deepEqual(sum(channel), [300, 150, 70, 20, 50]);
  assert.deepEqual(sum(channel), sum(product));
});

test("Combined Product Funnel preserves provider, campaign and message boundaries", () =>
  verify(projectProductFunnel({ google_ads, klaviyo }), 10));

test("An email opened on send day leads to an attributed purchase on a later day", () => {
  const facts = messages("campaign", "email", "O", true)
    .filter((f) => ["klaviyo_open_purchase", "cpd_product_sales_facts"].includes(f.table_name))
    .map((f) =>
      f.intent_counts
        ? {
            ...f,
            root_entity_name: null,
            channel_name: null,
            intent_counts: {
              ...f.intent_counts,
              send_date: "2026-12-13",
              message_labels: { campaign: "Jewelry O", channel: "Group MO" },
            },
          }
        : f,
    );
  const rows = projectProductFunnel({ klaviyo: facts });
  assert.equal(rows.length, 2);
  for (const row of rows) {
    assert.equal(row.campaign, "Jewelry O");
    assert.equal(row.channel, "Group MO");
    assert.equal(row.businessDate, day);
    assert.equal(row.purchase, "1");
    assert.equal(row.unitsSold, row.productId === "101" ? "3" : "2");
  }
});
test("A different sold item adds no lead units to the advertised product", () => {
  const facts = google("SHOPPING", "1", "11");
  const sale = facts.find((f) => f.advertised_id);
  const extra = {
    ...sale,
    native_sold_product_id: "shopify_US_103_900103",
    lead_units: "0",
    sales_quantity: "1",
    verified_shopify_product_id: "gid://shopify/Product/103",
    verified_shopify_product_title: "Silver Ring",
  };
  verify(projectProductFunnel({ google_ads: [...facts, extra] }), 1);
});
