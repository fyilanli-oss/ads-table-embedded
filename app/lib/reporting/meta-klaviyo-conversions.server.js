import {labelConversions} from "./conversion-labels.server.js";
import {readKlaviyoSaleShopifyProduct} from "../database/klaviyo-click-product-binding.server.js";
import {klaviyoClickWeights} from "./klaviyo-conversion-clicks.server.js";
import {reportCatalogUsage} from "./report-catalog-evidence.server.js";
import {sourceDecimal} from "../database/dataset-source-values.server.js";
import {addReportRow, channelIdentity, mergeSalesAndSpend, nonCatalogChannel, reportCpc, reportRoas, sumConversionMetrics, unknownProduct} from "./conversion-metrics.server.js";

function dimensions(row) {
  return channelIdentity({
    platform: row.platform, businessDate: row.business_date, campaignType: row.campaign_type,
    campaignId: row.root_entity_id, channelType: row.channel_type, channelId: row.channel_id,
    currency: row.source_currency, sourceTimezone: row.source_timezone,
  });
}

function salesFrom(row) {
  const complete = row.source_completeness === "complete";
  return {purchase: complete ? sourceDecimal(row.sales_quantity) : null, sales: complete ? sourceDecimal(row.sales_value) : null};
}

function projectMeta(facts) {
  const catalog = new Map(), spend = new Map(), sales = new Map(), ads = new Map();
  for (const row of facts) {
    const identity = dimensions(row);
    // Product rows and ad rows use the same report grain, even on older days
    // whose stored ad objective is missing.
    identity.campaignType = "CATALOG";
    const key = JSON.stringify(identity);
    if (row.table_name === "cpd_product_performance_facts" && row.channel_resolution === "verified") {
      const complete = row.source_completeness === "complete";
      const values = {spend: complete ? sourceDecimal(row.spend_value) : null, click: complete ? sourceDecimal(row.ad_click) : null};
      addReportRow(catalog, identity, row.root_entity_name, values);
      addReportRow(spend, {...identity, productId: row.native_product_id}, row.root_entity_name, values);
    } else if (row.table_name === "pd_facts") {
      ads.set(key, row);
    }
  }
  const adSales = new Map();
  for (const row of facts) {
    if (row.table_name !== "cpd_product_sales_facts" || row.channel_resolution !== "verified") continue;
    const identity = {...dimensions(row), campaignType: "CATALOG"};
    if (!catalog.has(JSON.stringify(identity))) continue;
    const values = salesFrom(row);
    addReportRow(adSales, identity, row.root_entity_name, values);
    addReportRow(sales, {...identity, productId: row.native_sold_product_id}, row.root_entity_name, values);
  }
  const catalogUsage = new Map([...ads].map(([key, ad]) => [
    key, reportCatalogUsage("meta", ad.catalog_evidence, ad.business_date, catalog.has(key)),
  ]));
  const channelOnly = [...ads].filter(([key]) => catalogUsage.get(key) === "non_catalog")
    .map(([, ad]) => nonCatalogChannel({...dimensions(ad), campaign: ad.root_entity_name, ...salesFrom(ad),
      click: ad.source_completeness === "complete" ? sourceDecimal(ad.ad_click) : null,
      spend: ad.source_completeness === "complete" ? sourceDecimal(ad.spend_value) : null}));
  const unknown = [...ads].filter(([key]) => {
    const usage = catalogUsage.get(key);
    return usage === "unknown" || (usage === "catalog" && !catalog.has(key));
  })
    .map(([key, ad]) => ({
      ...unknownProduct({...dimensions(ad), campaign: ad.root_entity_name, sales: salesFrom(ad).sales}),
      catalogUsage: catalogUsage.get(key),
    }));
  const withProductEvidence = row => catalogUsage.get(JSON.stringify(channelIdentity(row))) !== "unknown";
  const knownProducts = mergeSalesAndSpend(sales, spend).filter(withProductEvidence).map(row => ({
    ...row, catalogUsage: "catalog", cpc: reportCpc(row.click, row.spend), roas: reportRoas(row.sales, row.spend),
  }));
  const knownChannels = mergeSalesAndSpend(adSales, catalog).filter(withProductEvidence).map(row => {
      const ad = ads.get(JSON.stringify(channelIdentity(row)));
      const complete = ad?.source_completeness === "complete" && row.purchase !== null && row.sales !== null && row.spend !== null
        && row.purchase === sourceDecimal(ad.sales_quantity) && row.sales === sourceDecimal(ad.sales_value) && row.spend === sourceDecimal(ad.spend_value);
      const matchingClicks = ad?.source_completeness === "complete" && row.click !== null
        && row.click === sourceDecimal(ad.ad_click) && row.spend !== null && row.spend === sourceDecimal(ad.spend_value);
      return {...row, catalogUsage: "catalog", coverage: complete ? "matched_ad_totals" : "observed_products",
        cpc: matchingClicks ? reportCpc(row.click, row.spend) : null, roas: complete ? reportRoas(row.sales, row.spend) : null};
  });
  return {product: [...knownProducts, ...unknown], channel: [...knownChannels, ...unknown, ...channelOnly]};
}

// The ledger stores fixed two-decimal estimates. Keep allocations in integer cents.
function scaledInteger(value, scale = 2) {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole + fraction.padEnd(scale, "0"));
}

function decimalAtScale(value, scale) {
  const digits = value.toString().padStart(scale + 1, "0");
  if (scale === 0) return digits;
  const fraction = digits.slice(-scale).replace(/0+$/, "");
  return digits.slice(0, -scale) + (fraction ? "." + fraction : "");
}

function mobileReportSpend(value) {
  if (value === null) return null;
  const scale = Math.max(2, value.split(".")[1]?.length ?? 0);
  const factor = 10n ** BigInt(scale - 2);
  return decimalAtScale((scaledInteger(value, scale) + factor / 2n) / factor, 2);
}

function unallocatedSales(nativeSales, observedSales) {
  if (nativeSales === null || nativeSales === undefined) return null;
  if (observedSales === null) return nativeSales;
  const scale = Math.max(nativeSales.split(".")[1]?.length ?? 0, observedSales.split(".")[1]?.length ?? 0);
  const integer = value => {
    const [whole, fraction = ""] = value.split(".");
    return BigInt(whole + fraction.padEnd(scale, "0"));
  };
  const rest = integer(nativeSales) - integer(observedSales);
  return rest < 0n ? null : decimalAtScale(rest, scale);
}

function divideKlaviyoSpend(amount, weights, total, scale = 2) {
  const parts = [...weights].map(([key, count]) => {
    const weight = amount * count;
    return {key, amount: weight / total, remainder: weight % total};
  });
  let remainder = amount - parts.reduce((sum, part) => sum + part.amount, 0n);
  parts.sort((left, right) => left.remainder > right.remainder ? -1
    : left.remainder < right.remainder ? 1 : String(left.key ?? "").localeCompare(String(right.key ?? "")));
  return new Map(parts.map(part => {
    const adjustment = remainder > 0n ? 1n : 0n;
    remainder -= adjustment;
    return [part.key, decimalAtScale(part.amount + adjustment, scale)];
  }));
}

function applyKlaviyoProductClicks(rows, anchor, spend, clicks, estimated, noRevenueLeft, noOrders) {
  if (!clicks) return {spend, click: null};
  const total = [...clicks.values()].reduce((sum, count) => sum + count, 0n);
  const scale = Math.max(2, spend?.split(".")[1]?.length ?? 0);
  const shares = spend !== null && total > 0n ? divideKlaviyoSpend(scaledInteger(spend, scale), clicks, total, scale) : new Map();
  const byProduct = new Map(rows.map(row => [row.productId, row]));
  // A verified send-day sale may have no click that day. No product cost
  // is assigned without a click. Unknown destinations cannot prove zero.
  if (estimated && !clicks.has(null)) {
    for (const row of rows) {
      if (row.productId && !clicks.has(row.productId)) {
        row.click = "0";
        row.spend = "0";
        row.spendBasis = "estimated";
      }
    }
  }
  for (const [productId, count] of clicks) {
    if (productId === null) continue;
    const row = byProduct.get(productId) ?? {
      ...channelIdentity(anchor), campaign: anchor.campaign, productId,
      // Only a new click-only row can take the reconciled zero. Never overwrite
      // an observed sale, or infer units from money (a product can be free).
      sales: noRevenueLeft ? "0" : null, quantityOrdered: noOrders ? "0" : null, purchase: null,
    };
    if (!byProduct.has(productId)) rows.push(row);
    row.click = count.toString();
    row.spend = shares.get(productId) ?? null;
    row.cpc = reportCpc(row.click, row.spend);
    row.roas = reportRoas(row.sales, row.spend);
    if (estimated && row.spend !== null) row.spendBasis = "estimated";
  }
  return {
    spend: total === 0n ? spend : shares.get(null) ?? null,
    click: total === 0n ? "0" : clicks.get(null)?.toString() ?? null,
  };
}

function allocateKlaviyoEstimates(emailChannels, clickSources, readClickWeights) {
  const byDay = new Map(), assigned = new Map(), unassigned = [];
  for (const [channelKey, row] of emailChannels) {
    const bucket = JSON.stringify([row.businessDate, row.currency, row.sourceTimezone]);
    if (!byDay.has(bucket)) byDay.set(bucket, []);
    const source = clickSources.get(channelKey);
    const clicks = source && readClickWeights(source.row);
    const count = clicks ? [...clicks.values()].reduce((sum, n) => sum + n, 0n) : null;
    byDay.get(bucket).push({channelKey, ...row, count});
  }
  for (const rows of byDay.values()) {
    const estimates = new Set(rows.map(row => row.estimate));
    if (estimates.size !== 1 || rows[0].estimate == null) continue;
    const daily = (scaledInteger(rows[0].estimate) + 15n) / 30n;
    const complete = rows.every(row => row.count !== null);
    const total = complete ? rows.reduce((sum, row) => sum + row.count, 0n) : 0n;
    if (total === 0n) {
      // Preserve a known single channel's budget without guessing a product.
      if (rows.length === 1) {
        assigned.set(rows[0].channelKey, decimalAtScale(daily, 2));
        continue;
      }
      const row = rows[0];
      unassigned.push({platform: "klaviyo", businessDate: row.businessDate, sourceTimezone: row.sourceTimezone,
        currency: row.currency, campaignType: null, campaignId: null, channelType: null, channelId: null,
        channelLabel: "Unknown", campaign: null, spend: decimalAtScale(daily, 2)});
      continue;
    }
    const weights = rows.map(row => [row.channelKey, row.count]);
    for (const [key, share] of divideKlaviyoSpend(daily, weights, total)) assigned.set(key, share);
  }
  return {assigned, unassigned};
}

function projectKlaviyo(facts) {
  const product = new Map(), channel = new Map(), emailChannels = new Map(), clickSources = new Map(), mobileSpend = new Map();
  const readClickWeights = klaviyoClickWeights(facts);
  const pending = new Map(), datedSales = new Map();
  const verifiedParents = new Map();
  function addSale(identity, campaign, values, proof) {
    addReportRow(product, identity, campaign, values);
    if (!proof) return;
    const key = JSON.stringify(identity);
    const previous = verifiedParents.get(key);
    // Title changes must never split the same parent into multiple sales.
    const title = proof.product_title ?? null;
    verifiedParents.set(key, {
      shopifyProductId: "gid://shopify/Product/" + proof.product_id,
      shopifyProductTitle: previous && previous.shopifyProductTitle !== title ? null : title,
    });
  }
  for (const row of facts) {
    const identity = dimensions(row);
    if (row.table_name === "pd_facts") {
      addReportRow(channel, identity, row.root_entity_name, salesFrom(row));
      const medium = row.klaviyo_medium ?? (row.klaviyo_email_delivered != null ? "email" : null);
      // PD splits variations, but link clicks already cover the entire message.
      // Keep one lookup per channel only if every row is complete and agrees on medium.
      const key = JSON.stringify(identity);
      const source = clickSources.get(key);
      if (row.source_completeness !== "complete" || !["email", "sms", "whatsapp"].includes(medium)
        || (source !== undefined && source?.medium !== medium)) {
        clickSources.set(key, null);
      } else if (source === undefined) {
        clickSources.set(key, {medium, row});
      }
      if (medium === "sms" || medium === "whatsapp") {
        addReportRow(mobileSpend, identity, row.root_entity_name, {
          spend: row.source_completeness === "complete" ? sourceDecimal(row.spend_value) : null,
        });
      }
      if (medium === "email") {
        emailChannels.set(key, {...identity, estimate: sourceDecimal(row.klaviyo_monthly_estimate)});
      }
    } else if (row.table_name === "cpd_product_sales_facts") {
      const counts = row.intent_counts;
      if (counts?.conversion_in_range === false || counts?.attribution_reason === "attribution_not_observed") continue;
      const complete = row.source_completeness === "complete";
      const opened = complete && row.channel_resolution === "unresolved" && row.native_sold_product_id
        ? counts?.open_sale : null;
      if (opened) Object.assign(identity, {
        campaignType: "campaign", campaignId: opened.campaignId,
        channelType: "campaign_message", channelId: opened.messageId,
      });
      const direct = complete && row.channel_resolution === "verified" && row.native_sold_product_id
        ? sourceDecimal(counts?.purchase) : null;
      if (opened || row.channel_resolution === "verified") identity.businessDate = counts?.send_date ?? row.business_date;
      const key = JSON.stringify(identity);
      const proof = complete ? readKlaviyoSaleShopifyProduct(row) : null;
      // Preserve older native-only projections. Never treat a failed Shopify
      // verification in a Dataset context as a confirmed link destination.
      const productId = proof?.product_id ?? (row.product_context == null ? row.native_sold_product_id : null);
      const entry = [{...identity, productId}, row.root_entity_name,
        {quantityOrdered: complete ? sourceDecimal(row.quantity_ordered) : null,
          sales: salesFrom(row).sales,
          conversionPurchase: opened ? counts.open_purchase ?? "0" : direct,
          ...(direct !== null && identity.businessDate === row.business_date ? {intentPurchase: direct} : {})}, proof];
      if (counts?.action_in_range !== undefined && !counts.send_date) {
        // No cohort date. Never create a second channel from an unmatched order.
        if (!pending.has(key)) pending.set(key, []);
        pending.get(key).push(entry);
      } else {
        addSale(...entry);
        addReportRow(datedSales, identity, row.root_entity_name, {sales: entry[2].sales});
      }
    }
  }
  for (const [key, entries] of pending) {
    // Only break down existing message revenue. Never infer a different send day.
    const native = channel.get(key);
    if (!native || native.sales == null || entries.some(entry => entry[2].sales == null)
      || (datedSales.has(key) && datedSales.get(key).sales == null)) continue;
    const remainder = unallocatedSales(native.sales, datedSales.get(key)?.sales ?? null);
    if (remainder === null || sumConversionMetrics(entries.map(entry => entry[2])).sales !== remainder) continue;
    for (const entry of entries) addSale(...entry);
    pending.delete(key);
  }


  const productsByChannel = new Map();
  for (const [productKey, row] of product) {
    const key = JSON.stringify(channelIdentity(row));
    if (!productsByChannel.has(key)) productsByChannel.set(key, []);
    productsByChannel.get(key).push({...row, ...verifiedParents.get(productKey), ...(row.productId === null ? {product: "Unknown"} : {}),
      click: null, cpc: null, spend: null, roas: null, purchase: null});
  }
  // A Campaign may have clicks today but no delivery today. Use the verified
  // sending message for identity only. Do not copy its sales or its budget.
  for (const fact of facts) {
    if (fact.table_name !== "klaviyo_link_clicks" || (fact.klaviyo_medium ?? "email") !== "email"
      || fact.coverage !== "complete" || !Array.isArray(fact.rows)) continue;
    for (const {message, messageId} of fact.rows) {
      if (!message?.campaignId || !["campaign", "flow"].includes(message.campaignType)) continue;
      const row = {...fact, platform: "klaviyo", campaign_type: message.campaignType,
        root_entity_id: message.campaignId, channel_type: message.campaignType + "_message",
        channel_id: messageId, klaviyo_medium: "email", source_completeness: "complete"};
      const identity = dimensions(row), key = JSON.stringify(identity);
      if (clickSources.has(key)) continue;
      clickSources.set(key, {medium: "email", row});
      emailChannels.set(key, {...identity, estimate: sourceDecimal(fact.klaviyo_monthly_estimate)});
      channel.set(key, {...identity, campaign: message.campaign, purchase: null, sales: null});
    }
  }
  const {assigned, unassigned} = allocateKlaviyoEstimates(emailChannels, clickSources, readClickWeights);
  const productRows = [], channels = [];
  for (const key of new Set([...productsByChannel.keys(), ...channel.keys()])) {
    const native = channel.get(key);
    const rows = (productsByChannel.get(key) ?? []).map(row => ({...row, campaign: native?.campaign ?? row.campaign}));
    const anchor = native ?? rows[0];
    const observed = sumConversionMetrics(rows).sales;
    const estimated = assigned.has(key);
    const spend = estimated ? assigned.get(key) : mobileReportSpend(mobileSpend.get(key)?.spend ?? null);
    const source = clickSources.get(key);
    const clickWeights = source ? readClickWeights(source.row) : null;
    const remainder = unallocatedSales(native?.sales, observed);
    const noOrders = !rows.length && native?.purchase === "0" && native.sales === "0" && !pending.has(key);
    const noRevenueLeft = noOrders || (!pending.has(key) && remainder === "0" && rows.length > 0 &&
      rows.every(row => row.productId != null && row.sales != null && row.quantityOrdered != null));
    const unassigned = applyKlaviyoProductClicks(rows, anchor, spend, clickWeights, estimated, noRevenueLeft, noOrders);
    if (unassigned.spend !== null || unassigned.click !== null
      || (remainder !== null && (remainder !== "0" || rows.length === 0))) {
      const unknown = {...unknownProduct(anchor), ...unassigned, sales: remainder};
      if (estimated && unknown.spend !== null) unknown.spendBasis = "estimated";
      unknown.cpc = reportCpc(unknown.click, unknown.spend);
      unknown.roas = reportRoas(unknown.sales, unknown.spend);
      const index = rows.findIndex(row => row.productId === null);
      if (index >= 0) {
        const previous = rows[index];
        const mergedUnknown = sumConversionMetrics([previous, unknown]);
        rows[index] = {...previous, ...mergedUnknown, ...(estimated && mergedUnknown.spend !== null ? {spendBasis: "estimated"} : {}), cpc: reportCpc(mergedUnknown.click, mergedUnknown.spend),
          roas: reportRoas(mergedUnknown.sales, mergedUnknown.spend)};
      } else {
        rows.push(unknown);
      }
    }
    const merged = sumConversionMetrics(rows);
    productRows.push(...rows);
    const sameSalesScope = native?.sales != null && merged.sales === native.sales;
    channels.push({...channelIdentity(anchor), campaign: anchor.campaign, ...merged, purchase: native?.purchase ?? null,
      cpc: clickWeights ? reportCpc(merged.click, merged.spend) : null,
      roas: sameSalesScope ? reportRoas(merged.sales, merged.spend) : null,
      ...(estimated && spend !== null ? {spendBasis: "estimated"} : {})});
  }
  for (const row of unassigned) {
    const unknown = {...unknownProduct({...row, sales: null}), spend: row.spend, spendBasis: "estimated"};
    productRows.push(unknown);
    channels.push({...unknown});
  }
  return labelConversions("klaviyo", facts, {product: productRows, channel: channels});
}

export function projectOtherConversionFacts(provider, facts) {
  return provider === "meta" ? projectMeta(facts) : projectKlaviyo(facts);
}
