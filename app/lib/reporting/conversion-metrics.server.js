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
    purchase: null, sales: null, spend: null, ...sales.get(key), ...spend.get(key),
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
