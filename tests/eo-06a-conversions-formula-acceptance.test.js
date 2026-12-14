import test from "node:test";
import assert from "node:assert/strict";
import {summarizeConversions} from "../app/lib/reporting/conversion-metrics.server.js";
import {projectOtherConversionFacts} from "../app/lib/reporting/meta-klaviyo-conversions.server.js";
import {projectShopifyConversionsDraft} from "../app/lib/reporting/shopify-conversions-draft.server.js";

// The acceptance example starts with synthetic report inputs and integer kuruş.
function allocate(amount, weights, complete = true) {
  const totalWeight = Object.values(weights).reduce((total, weight) => total + weight, 0);
  if (!complete || totalWeight === 0) return { Unknown: amount };

  const shares = Object.entries(weights).map(([id, weight]) => ({
    id,
    amount: Math.floor((amount * weight) / totalWeight),
    remainder: (amount * weight) % totalWeight,
  }));
  shares.sort((left, right) => right.remainder - left.remainder || left.id.localeCompare(right.id));
  const remaining = amount - shares.reduce((total, share) => total + share.amount, 0);
  for (const share of shares.slice(0, remaining)) share.amount += 1;

  return Object.fromEntries(shares.map(({ id, amount }) => [id, amount]));
}

const additiveMetrics = ["click", "spend", "purchase", "sales"];
function totals(rows) {
  return Object.fromEntries(additiveMetrics.map((metric) => {
    const known = rows.map((row) => row[metric]).filter((value) => typeof value === "number");
    return [metric, known.length ? known.reduce((sum, value) => sum + value, 0) : null];
  }));
}

function ratio(rows, numerator, denominator) {
  if (rows.some((row) => typeof row[numerator] !== "number" || typeof row[denominator] !== "number")) return null;
  const combined = totals(rows);
  if (!combined[denominator]) return null;
  return combined[numerator] / combined[denominator];
}

test("Klaviyo allocates one daily budget to Campaign and Flow and preserves each message share", () => {
  const dailyBudget = 300_000 / 30;
  const messages = allocate(dailyBudget, { winterCampaign: 3_000, welcomeFlow: 1_000 });
  assert.deepEqual(messages, { winterCampaign: 7_500, welcomeFlow: 2_500 });
  assert.deepEqual(allocate(messages.winterCampaign, { lotus: 30, zircon: 15, Unknown: 5 }), {
    lotus: 4_500, zircon: 2_250, Unknown: 750,
  });
  assert.deepEqual(allocate(messages.welcomeFlow, { lotus: 20 }), { lotus: 2_500 });
  assert.deepEqual(allocate(dailyBudget, { welcomeFlow: 1_000 }), { welcomeFlow: 10_000 });
});

test("incomplete or empty denominators retain spend and allocation conserves every kuruş", () => {
  assert.deepEqual(allocate(7_500, { lotus: 12 }, false), { Unknown: 7_500 });
  assert.deepEqual(allocate(10_000, { campaign: 0, flow: 0 }), { Unknown: 10_000 });
  assert.deepEqual(allocate(100, { c: 1, b: 1, a: 1 }), { a: 34, b: 33, c: 33 });
});

test("Product and Channel dip totals reconcile without summing displayed subtotals twice", () => {
  const dailyBudget = 300_000 / 30;
  const messages = allocate(dailyBudget, { campaign: 3_000, flow: 1_000 });
  const campaignProducts = allocate(messages.campaign, { lotus: 30, zircon: 15, Unknown: 5 });
  const flowProducts = allocate(messages.flow, { lotus: 20 });
  const channels = {
    metaCatalog: [{ click: 50, spend: 10_000, purchase: 3, sales: 30_000 }],
    googlePmax: [{ click: 40, spend: 8_000, purchase: 2, sales: 24_000 }],
    googleShopping: [{ click: 30, spend: 6_000, purchase: 1, sales: 18_000 }],
    klaviyoCampaign: [
      { click: 30, spend: campaignProducts.lotus, purchase: 2, sales: 15_000 },
      { click: 15, spend: campaignProducts.zircon, purchase: 1, sales: 7_500 },
      { click: 5, spend: campaignProducts.Unknown, purchase: 0, sales: 0 },
    ],
    klaviyoFlow: [{ click: 20, spend: flowProducts.lotus, purchase: 1, sales: 10_000 }],
    metaNonCatalog: [{ product: "Unknown", click: null, spend: null, purchase: null, sales: 399_900 }],
    googleSearch: [{ product: "Unknown", click: null, spend: null, purchase: null, sales: 100_000 }],
  };
  const expected = { click: 190, spend: 34_000, purchase: 10, sales: 604_400 };
  const productRows = Object.values(channels).flat();
  const channelSubtotals = Object.values(channels).map(totals);

  assert.deepEqual(totals(productRows), expected);
  assert.deepEqual(totals(channelSubtotals), expected);
  for (const [rows, sales] of [[channels.metaNonCatalog, 399_900], [channels.googleSearch, 100_000]]) {
    assert.equal(rows[0].product, "Unknown");
    assert.deepEqual(totals(rows), { click: null, spend: null, purchase: null, sales });
    assert.equal(ratio(rows, "spend", "click"), null);
    assert.equal(ratio(rows, "sales", "spend"), null);
  }
  for (const rows of [productRows, channelSubtotals]) {
    assert.equal(ratio(rows, "spend", "click"), null);
    assert.equal(ratio(rows, "sales", "spend"), null);
  }
  assert.equal(ratio(channels.klaviyoCampaign, "spend", "click"), 150);
  assert.equal(ratio(channels.klaviyoCampaign, "sales", "spend"), 3);
});

test("CPC and ROAS use weighted totals and distinguish real zero from a zero denominator", () => {
  const rows = [
    { click: 10, spend: 4_000, sales: 12_000 },
    { click: 30, spend: 6_000, sales: 8_000 },
  ];
  assert.equal(ratio(rows, "spend", "click"), 250);
  assert.equal(ratio(rows, "sales", "spend"), 2);
  assert.equal(ratio([{ spend: 750, sales: 0 }], "sales", "spend"), 0);
  assert.equal(ratio([{ click: 0, spend: 750 }], "spend", "click"), null);
  assert.equal(ratio([{ spend: 0, sales: 750 }], "sales", "spend"), null);
});

const klaviyoScope = {
  platform: "klaviyo", business_date: "2026-12-08", root_entity_id: "campaign-1", root_entity_name: "Holiday",
  campaign_type: "campaign", channel_type: "campaign_message", channel_id: "message-1", channel_resolution: "verified",
  source_currency: "USD", source_timezone: "UTC", source_completeness: "complete",
};
const klaviyoFlow = {
  ...klaviyoScope, root_entity_id: "flow-1", root_entity_name: "Welcome",
  campaign_type: "flow", channel_type: "flow_message", channel_id: "message-2",
};
const lotus = "https://example.test/products/lotus";
const lotusAlt = "https://example.test/en/products/lotus";
const zircon = "https://example.test/products/zircon";
const collection = "https://example.test/collections/bracelets";
const verifiedProductIdsByUrl = {[lotus]: "lotus", [lotusAlt]: "lotus", [zircon]: "zircon"};
const klaviyoLink = (scope, url, clicks) => ({date: scope.business_date, messageId: scope.channel_id, url, clicks});
const klaviyoEvidence = (rows, extra = {}) => ({status: "observed", timeZone: "UTC", rows, verifiedProductIdsByUrl, ...extra});
const klaviyoMessage = (scope, delivered, sales, evidence) => ({
  ...scope, table_name: "pd_facts", klaviyo_email_delivered: delivered, klaviyo_monthly_estimate: "3000",
  sales_value: sales, sales_quantity: "1", klaviyo_email_click_evidence: evidence,
});
const klaviyoSale = (scope, id, sales) => ({
  ...scope, table_name: "cpd_product_sales_facts", native_sold_product_id: id, quantity_ordered: "1",
  sales_value: sales, intent_counts: {purchase: "1"},
});
function klaviyoReport(facts) {
  const projection = projectOtherConversionFacts("klaviyo", facts);
  return summarizeConversions(projection.product, projection.channel);
}

test("Klaviyo Conversions assigns Campaign and Flow spend by verified link clicks and keeps unknown links", () => {
  const campaign = klaviyoEvidence([
    klaviyoLink(klaviyoScope, lotus, 20), klaviyoLink(klaviyoScope, lotusAlt, 10),
    klaviyoLink(klaviyoScope, zircon, 15), klaviyoLink(klaviyoScope, collection, 5),
    klaviyoLink({...klaviyoScope, business_date: "2026-12-07"}, lotus, 1000),
    klaviyoLink(klaviyoFlow, lotus, 1000),
  ]);
  const flow = klaviyoEvidence([klaviyoLink(klaviyoFlow, lotus, 20)]);
  const report = klaviyoReport([
    klaviyoMessage(klaviyoScope, "3000", "225", campaign), klaviyoMessage(klaviyoFlow, "1000", "100", flow),
    klaviyoSale(klaviyoScope, "lotus", "150"), klaviyoSale(klaviyoScope, "zircon", "75"), klaviyoSale(klaviyoFlow, "lotus", "100"),
  ]);
  assert.deepEqual(report.product.map(r => [r.channelId, r.productId, r.click, r.spend, r.cpc]), [
    ["message-1", "lotus", "30", "45", "1.5"], ["message-1", "zircon", "15", "22.5", "1.5"],
    ["message-1", null, "5", "7.5", "1.5"], ["message-2", "lotus", "20", "25", "1.25"],
    ["message-2", null, null, null, null],
  ]);
  assert.deepEqual(report.channel.map(r => [r.spend, r.cpc, r.salesAfterSpend, r.roas, r.purchase]), [
    ["75", "1.5", "150", "3", "1"], ["25", "1.25", "75", "4", "1"],
  ]);
  assert.equal(report.totals.product[0].spend, "100");
  assert.equal(report.totals.channel[0].spend, "100");
  const shopify = projectShopifyConversionsDraft(report);
  const lotusEvent = shopify.product.find(event => event.attributes.product === "lotus");
  assert.equal(lotusEvent.attributes.click_count, 30);
  assert.equal(lotusEvent.attributes.spend_amount, 4500);
  assert.equal(lotusEvent.attributes.conversion_purchase_count, 1);
});

test("incomplete or unscoped Klaviyo clicks keep the entire estimated share on Unknown", () => {
  const valid = klaviyoLink(klaviyoScope, lotus, 10);
  for (const evidence of [
    klaviyoEvidence([valid], {status: "partial"}),
    klaviyoEvidence([valid], {timeZone: "Europe/Istanbul"}),
    klaviyoEvidence([klaviyoLink(klaviyoFlow, lotus, 10)]),
    klaviyoEvidence([valid, valid]),
    klaviyoEvidence([valid, {...valid, messageId: null, url: null}]),
  ]) {
    const report = klaviyoReport([klaviyoMessage(klaviyoScope, "25", "33", evidence), klaviyoSale(klaviyoScope, "lotus", "33")]);
    assert.deepEqual(report.product.map(r => [r.productId, r.click, r.spend]), [["lotus", null, null], [null, null, "100"]]);
    assert.equal(report.channel[0].spend, "100");
  }
  const realZero = klaviyoEvidence([klaviyoLink(klaviyoScope, lotus, 0)]);
  const report = klaviyoReport([klaviyoMessage(klaviyoScope, "25", "33", realZero), klaviyoSale(klaviyoScope, "lotus", "33")]);
  assert.deepEqual(report.product.map(r => [r.productId, r.click, r.spend]), [["lotus", "0", null], [null, null, "100"]]);
  assert.equal(report.channel[0].click, "0");
  assert.equal(report.channel[0].cpc, null);
});

test("Klaviyo spend keeps rounded cents and shows clicked products with no sales observation", () => {
  const links = klaviyoEvidence([
    klaviyoLink(klaviyoScope, collection, 1), klaviyoLink(klaviyoScope, zircon, 1), klaviyoLink(klaviyoScope, lotus, 1),
  ]);
  const report = klaviyoReport([
    {...klaviyoMessage(klaviyoScope, "10", "50", links), klaviyo_monthly_estimate: "30"},
    klaviyoSale(klaviyoScope, "lotus", "50"),
  ]);
  const byProduct = new Map(report.product.map(r => [r.productId, r]));
  assert.equal(byProduct.get("lotus").spend, "0.33");
  assert.equal(byProduct.get("zircon").spend, "0.33");
  assert.equal(byProduct.get("zircon").sales, null);
  assert.equal(byProduct.get(null).spend, "0.34");
  assert.equal(report.channel[0].spend, "1");
});
