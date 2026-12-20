import {addSourceDecimals} from "../database/dataset-source-values.server.js";

const sumObserved = (total, amount) => total === null || amount === null ? null : addSourceDecimals(total, amount);

export function channelIdentity(row) {
  const {platform, businessDate, campaignType, campaignId, channelType, channelId, currency, sourceTimezone} = row;
  return {platform, businessDate, campaignType, campaignId, channelType, channelId, currency, sourceTimezone};
}

export function addReportRow(groups, identity, campaign, values) {
  const key = JSON.stringify(identity);
  const existing = groups.get(key);
  if (!existing) {
    groups.set(key, {...identity, campaign, ...values});
    return;
  }
  for (const [metric, value] of Object.entries(values)) existing[metric] = Object.hasOwn(existing, metric)
    ? sumObserved(existing[metric], value) : value;
}

export function mergeSalesAndSpend(sales, spend) {
  return [...new Set([...sales.keys(), ...spend.keys()])].map(key => ({
    purchase: null, quantityOrdered: null, sales: null, spend: null, click: null, ...sales.get(key), ...spend.get(key),
  }));
}

export function reportRatio(numeratorValue, denominatorValue) {
  if (numeratorValue === null || denominatorValue === null || denominatorValue === "0") return null;
  const [wholeNumerator, fractionNumerator = ""] = numeratorValue.split(".");
  const [wholeDenominator, fractionDenominator = ""] = denominatorValue.split(".");
  const numerator = BigInt(wholeNumerator + fractionNumerator) * 10n ** BigInt(fractionDenominator.length + 6);
  const divisor = BigInt(wholeDenominator + fractionDenominator) * 10n ** BigInt(fractionNumerator.length);
  if (divisor === 0n) return null;
  const digits = ((numerator + divisor / 2n) / divisor).toString().padStart(7, "0");
  const fraction = digits.slice(-6).replace(/0+$/, "");
  return digits.slice(0, -6) + (fraction ? "." + fraction : "");
}

export const reportRoas = reportRatio;
export const reportCpc = (click, spend) => reportRoas(spend ?? null, click ?? null);

export function reportSalesAfterSpend(sales, spend) {
  if (sales == null || spend == null) return null;
  const [wholeSales, fractionSales = ""] = sales.split(".");
  const [wholeSpend, fractionSpend = ""] = spend.split(".");
  const scale = Math.max(fractionSales.length, fractionSpend.length);
  const difference = BigInt(wholeSales + fractionSales.padEnd(scale, "0"))
    - BigInt(wholeSpend + fractionSpend.padEnd(scale, "0"));
  if (difference === 0n) return "0";
  const sign = difference < 0n ? "-" : "";
  const digits = (difference < 0n ? -difference : difference).toString().padStart(scale + 1, "0");
  if (scale === 0) return sign + digits;
  const fraction = digits.slice(-scale).replace(/0+$/, "");
  return sign + digits.slice(0, -scale) + (fraction ? "." + fraction : "");
}

const metricColumns = Object.freeze([
  {key: "click", label: "Click"},
  {key: "spend", label: "Spend"},
  {key: "cpc", label: "CPC"},
  {key: "quantityOrdered", label: "Quantity Ordered"},
  {key: "sales", label: "Sales"},
  {key: "salesAfterSpend", label: "Sales After Spend", emptyDisplay: "—"},
  {key: "roas", label: "ROAS"},
].map(Object.freeze));

const additiveMetrics = ["click", "spend", "purchase", "sales", "quantityOrdered"];

export function sumConversionMetrics(rows) {
  return Object.fromEntries(additiveMetrics.map(metric => [
    metric, rows.reduce((total, row) => addSourceDecimals(total, row[metric] ?? null), null),
  ]));
}

export function unknownProduct(row) {
  return {...channelIdentity(row), campaign: row.campaign, channelLabel: row.channelLabel ?? null,
    productId: null, product: "Unknown", click: null, spend: null, purchase: null,
    quantityOrdered: null, sales: row.sales, cpc: null, roas: null};
}

export function nonCatalogChannel(row) {
  const {click, spend, sales, purchase} = row;
  return {...unknownProduct(row), catalogUsage: "non_catalog", click, spend, purchase,
    cpc: reportCpc(click, spend), roas: reportRoas(sales, spend)};
}

function groupRows(rows, keyOf) {
  const groups = new Map();
  for (const row of rows) {
    const key = keyOf(row);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return groups;
}

function summarizeSalesAfterSpend(rows, sales, spend) {
  const salesAfterSpend = rows.every(row => row.salesAfterSpend != null
    || (row.googleCostOnly && row.spend === "0" && row.netExpenseCovered))
    ? reportSalesAfterSpend(sales, spend) : null;
  return {salesAfterSpend, ...(salesAfterSpend !== null && rows.some(row => row.spendBasis === "estimated")
    ? {salesAfterSpendEstimated: true} : {})};
}

function salesAfterSpendSeries(rows) {
  return [...groupRows(rows, row => JSON.stringify([row.businessDate, row.currency])).values()]
    .map(group => {
      const [{businessDate, currency}] = group;
      const {sales, spend} = sumConversionMetrics(group);
      return {businessDate, currency, ...summarizeSalesAfterSpend(group, sales, spend)};
    }).sort((a, b) => a.businessDate.localeCompare(b.businessDate) || a.currency.localeCompare(b.currency));
}

function isGoogleCatalogConversion(row) {
  return row.platform === "google_ads" && (row.campaignType === "SHOPPING" || row.campaignType === "PERFORMANCE_MAX");
}

export function inReportScope(row) {
  return row.platform !== "google_ads" || row.campaignType !== "SEARCH";
}

export function summarizeConversions(product, channel) {
  const productRows = product.filter(inReportScope).map(row => ({...row, salesAfterSpend: reportSalesAfterSpend(row.sales, row.spend)}));
  const reconciledExpenses = new Set();
  const productByChannel = groupRows(productRows, row => JSON.stringify(channelIdentity(row)));
  const withProducts = channel.filter(inReportScope).map(row => {
    const key = JSON.stringify(channelIdentity(row));
    const products = productByChannel.get(key) ?? [];
    const salesAfterSpend = row.coverage === "observed_products" ? null : reportSalesAfterSpend(row.sales, row.spend);
    if (!products.length) return {...row, salesAfterSpend, products};
    productByChannel.delete(key);
    const metrics = sumConversionMetrics(products);
    const sameAmounts = metrics.sales === row.sales && metrics.spend === row.spend;
    // Only reconcile a closed, matching group with observed sales. Do not
    // manufacture sales, quantities or ratios for offers with spend alone.
    if (isGoogleCatalogConversion(row) && sameAmounts && salesAfterSpend != null
      && products.every(p => p.spend != null && (p.sales != null || p.googleCostOnly))) {
      for (const child of products) {
        if (!child.googleCostOnly || child.sales != null) continue;
        reconciledExpenses.add(child);
        if (child.spend === "0") child.netExpenseCovered = true;
        else child.salesAfterSpend = "-" + child.spend;
      }
    }
    return {...row, ...metrics, purchase: (row.platform === "klaviyo" || isGoogleCatalogConversion(row)) ? row.purchase ?? null : metrics.purchase,
      salesAfterSpend: sameAmounts ? salesAfterSpend : null,
      cpc: metrics.click === row.click && metrics.spend === row.spend ? row.cpc : null,
      roas: metrics.sales === row.sales && metrics.spend === row.spend ? row.roas : null,
      products};
  });
  for (const products of productByChannel.values()) {
    const metrics = sumConversionMetrics(products);
    const {salesAfterSpend, salesAfterSpendEstimated} = summarizeSalesAfterSpend(products, metrics.sales, metrics.spend);
    withProducts.push({...channelIdentity(products[0]), campaign: products[0].campaign,
      channelLabel: "Unknown", ...metrics, purchase: isGoogleCatalogConversion(products[0]) ? null : metrics.purchase,
      cpc: null, roas: null, salesAfterSpend,
      ...(salesAfterSpendEstimated ? {spendBasis: "estimated"} : {}), products});
  }
  function totals(rows) {
    return [...groupRows(rows, row => row.currency)].map(([currency, group]) => {
      const result = sumConversionMetrics(group);
      const full = metric => group.every(row => row[metric] != null);
      const completeCpc = full("click") && full("spend") && group.every(row => row.cpc != null || row.click === "0");
      // A reconciled unsold offer contributes cost without a row-level ROAS.
      const completeRoas = full("spend") && group.every(row => reconciledExpenses.has(row)
        || (row.sales != null && (row.roas != null || row.spend === "0")));
      return {currency, ...result, ...summarizeSalesAfterSpend(group, result.sales, result.spend),
        cpc: completeCpc ? reportCpc(result.click, result.spend) : null,
        roas: completeRoas ? reportRoas(result.sales, result.spend) : null};
    });
  }
  const aggregate = totals(withProducts);
  // Google can prove an offer's spend and sales without assigning it to
  // an Asset Group. Check its Product coverage at the same grain, keeping
  // the existing Channel coverage checks for the other providers.
  const productCoverage = totals([
    ...productRows.filter(isGoogleCatalogConversion),
    ...withProducts.filter(row => !isGoogleCatalogConversion(row) && row.catalogUsage !== "non_catalog"),
  ]);
  const coverageByCurrency = new Map(productCoverage.map(row => [row.currency, row]));
  const productTotals = totals(productRows).map(row => {
    const coverage = coverageByCurrency.get(row.currency);
    const sameSpend = row.spend === coverage?.spend;
    return {...row,
      cpc: sameSpend && row.click === coverage?.click && coverage?.cpc != null ? row.cpc : null,
      roas: sameSpend && row.sales === coverage?.sales && coverage?.roas != null ? row.roas : null};
  });
  return {
    product: productRows, channel: withProducts, totals: {product: productTotals, channel: aggregate},
    metricColumns, charts: {
      product: {metric: "salesAfterSpend", points: salesAfterSpendSeries(productRows)},
      channel: {metric: "salesAfterSpend", points: salesAfterSpendSeries(withProducts)},
    },
  };
}
