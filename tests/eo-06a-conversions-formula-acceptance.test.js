import test from "node:test";
import assert from "node:assert/strict";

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
