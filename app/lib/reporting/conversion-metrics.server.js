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
  for (const [metric, value] of Object.entries(values)) existing[metric] = sumObserved(existing[metric], value);
}

export function mergeSalesAndSpend(sales, spend) {
  return [...new Set([...sales.keys(), ...spend.keys()])].map(key => ({
    purchase: null, quantityOrdered: null, sales: null, spend: null, click: null, ...sales.get(key), ...spend.get(key),
  }));
}

export function reportRoas(sales, spend) {
  if (sales === null || spend === null || spend === "0") return null;
  const [wholeSales, fractionSales = ""] = sales.split(".");
  const [wholeSpend, fractionSpend = ""] = spend.split(".");
  const numerator = BigInt(wholeSales + fractionSales) * 10n ** BigInt(fractionSpend.length + 6);
  const divisor = BigInt(wholeSpend + fractionSpend) * 10n ** BigInt(fractionSales.length);
  if (divisor === 0n) return null;
  const digits = ((numerator + divisor / 2n) / divisor).toString().padStart(7, "0");
  const fraction = digits.slice(-6).replace(/0+$/, "");
  return digits.slice(0, -6) + (fraction ? "." + fraction : "");
}

export const reportCpc = (click, spend) => reportRoas(spend ?? null, click ?? null);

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

function groupRows(rows, keyOf) {
  const groups = new Map();
  for (const row of rows) {
    const key = keyOf(row);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return groups;
}

export function summarizeConversions(product, channel) {
  const productByChannel = groupRows(product, row => JSON.stringify(channelIdentity(row)));
  const withProducts = channel.map(row => {
    const key = JSON.stringify(channelIdentity(row));
    const products = productByChannel.get(key) ?? [];
    if (!products.length) return {...row, products};
    productByChannel.delete(key);
    const metrics = sumConversionMetrics(products);
    return {...row, ...metrics,
      cpc: metrics.click === row.click && metrics.spend === row.spend ? row.cpc : null,
      roas: metrics.sales === row.sales && metrics.spend === row.spend ? row.roas : null,
      products};
  });
  for (const products of productByChannel.values()) {
    withProducts.push({...channelIdentity(products[0]), campaign: products[0].campaign,
      channelLabel: "Unknown", ...sumConversionMetrics(products), cpc: null, roas: null, products});
  }
  function totals(rows) {
    return [...groupRows(rows, row => row.currency)].map(([currency, group]) => {
      const result = sumConversionMetrics(group);
      const full = metric => group.every(row => row[metric] != null);
      const completeCpc = full("click") && full("spend") && group.every(row => row.cpc != null || row.click === "0");
      const completeRoas = full("sales") && full("spend") && group.every(row => row.roas != null || row.spend === "0");
      return {currency, ...result,
        cpc: completeCpc ? reportCpc(result.click, result.spend) : null,
        roas: completeRoas ? reportRoas(result.sales, result.spend) : null};
    });
  }
  // Both views use identical Channel coverage for ratios, independently of display nesting.
  const aggregate = totals(withProducts);
  const channelByCurrency = new Map(aggregate.map(row => [row.currency, row]));
  const productTotals = totals(product).map(row => {
    const channelTotal = channelByCurrency.get(row.currency);
    return {...row, cpc: channelTotal?.cpc ?? null, roas: channelTotal?.roas ?? null};
  });
  return {product, channel: withProducts, totals: {product: productTotals, channel: aggregate}};
}
