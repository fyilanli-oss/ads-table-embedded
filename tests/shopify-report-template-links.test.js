import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {reportTemplates} from "../app/lib/reporting/shopify-report-templates.js";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");

test("the Reports view has the approved Product and Channel rows with only Product Intent enabled", () => {
  const settings = read("../app/routes/_admin.settings.tsx");
  const home = read("../app/routes/_admin._index.tsx");
  const navigation = read("../app/components/adstable-navigation.tsx");
  assert.doesNotMatch(settings, /heading="Reports"|reportTemplates|reports\/explore/);
  assert.match(settings, /<AdsTableNavigation active="Settings"/);
  assert.match(home, /title: "Product", reports: \["Intent", "Conversions", "Contributions", "Comparison"\]/);
  assert.match(home, /title: "Channel", reports: \["Intent", "Conversions", "Contributions"\]/);
  assert.match(home, /section === "Reports" && \(/);
  assert.match(home, /reportCards\.map/);
  assert.match(home, /<s-text>\{report\}<\/s-text>/);
  assert.match(home, /<s-button icon="page-add"[^>]+disabled/);
  assert.match(home, /title === "Product" && report === "Intent" \?\s*\([\s\S]*?href=\{productIntentHref\}\s+target="_top"[\s\S]*?\)\s*:\s*\(\s*<s-button icon="page-add"[^>]+disabled/);
  assert.equal([...home.matchAll(/href=/g)].length, 1);
  assert.doesNotMatch(home, /reportTemplates/);
  assert.deepEqual([...navigation.matchAll(/name: "(\w+)"/g)].map(([, name]) => name), ["Home", "Reports", "Settings", "Help"]);
  assert.match(navigation, /<s-button-group slot="secondary-actions"/);
  assert.match(home, /<s-page heading=\{section\} inlineSize="large">\s*<AdsTableNavigation/);
  assert.match(settings, /<s-page ref=\{settingsPage\} heading="Settings" inlineSize="large">\s*<AdsTableNavigation/);
  for (const route of [home, settings]) {
    assert.match(route, /<s-query-container>\s*<s-grid[^>]*gridTemplateColumns="@container \(inline-size > 720px\) 1fr 1fr, 1fr"/);
  }
  assert.deepEqual([...settings.matchAll(/<s-section heading="([^"]+)"/g)].map(([, heading]) => heading), ["Shopify", "Meta", "Google Ads", "Klaviyo"]);
  assert.match(navigation, /replace: active === "Settings" \|\| name === "Settings"/);
  assert.match(navigation, /aria-current=\{active === name \? "page" : undefined\}/);
});

test("Product Intent opens the current shop native exploration with the agreed query", () => {
  const home = read("../app/routes/_admin._index.tsx");
  assert.match(home, /const productIntentTitle = "Product level intent"/);
  const constants = home.slice(home.indexOf("const productIntentQuery"), home.indexOf("const reportCards"));
  const url = new URL(Function(constants + "return productIntentHref")());
  assert.equal(url.protocol, "shopify:");
  assert.equal(url.hostname, "admin");
  assert.equal(url.pathname, "/analytics/reports/explore");
  assert.deepEqual([...url.searchParams.keys()], ["ql"]);
  const query = url.searchParams.get("ql");
  const proof = read("../docs/evidence/eo07a-shopify-intent-drafts/product-intent-period.shopifyql").replace(/\r\n/g, "\n").trim();
  const dimensions = query.match(/^GROUP BY (.+)$/m)[1].split(", ").map(field => field.split(".").at(-1));
  assert.deepEqual(dimensions, ["product", "platform", "campaign", "channel"]);
  assert.doesNotMatch(query, /\b(?:WHERE|TIMESERIES|COMPARE|CVR)\b/);
  assert.match(query, /SINCE -7d\nUNTIL yesterday/);
  assert.match(query, /HAVING .*product != 'Unknown'\n  AND \(product_views IS NOT NULL[\s\S]*purchases IS NOT NULL\)/);
  assert.equal(query.split("\nGROUP BY")[0], proof.split("\nWHERE")[0]);
  assert.equal(query.split("\nORDER BY")[1], proof.split("\nORDER BY")[1]);
});

test("the two base Shopify templates remain available for the later report-link work", () => {
  assert.equal(reportTemplates.length, 2);
  for (const [index, [level, title]] of [
    ["product", "Product level ad analysis"],
    ["channel", "Channel level ad analysis"],
  ].entries()) {
    const template = reportTemplates[index];
    assert.equal(template.title, title);
    const {query} = template;
    const events = [...query.matchAll(/event\."adstable-1"\.(\w+)\./g)].map((match) => match[1]);
    assert.deepEqual([...new Set(events)], [`${level}_ad_analysis`]);
    assert.match(query, /DURING today/);
    assert.doesNotMatch(query, /\bCOMPARE\b/);
  }
});
