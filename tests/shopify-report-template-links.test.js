import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {reportTemplates} from "../app/lib/reporting/shopify-report-templates.js";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");

test("the Reports view has the approved Product and Channel rows without report targets", () => {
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
  assert.doesNotMatch(home, /href=|shopify:\/\/|reportTemplates/);
  assert.deepEqual([...navigation.matchAll(/name: "(\w+)"/g)].map(([, name]) => name), ["Home", "Reports", "Settings", "Help"]);
  assert.match(navigation, /<s-button-group slot="secondary-actions"/);
  assert.match(home, /<s-page heading=\{section\} inlineSize="large">\s*<AdsTableNavigation/);
  assert.match(settings, /<s-page ref=\{settingsPage\} heading="Settings" inlineSize="large">\s*<AdsTableNavigation/);
  for (const route of [home, settings]) {
    assert.match(route, /<s-query-container>\s*<s-grid[^>]*gridTemplateColumns="@container \(inline-size > 720px\) minmax\(0, 1fr\) minmax\(0, 1fr\), minmax\(0, 1fr\)"/);
  }
  assert.deepEqual([...settings.matchAll(/<s-section heading="([^"]+)"/g)].map(([, heading]) => heading), ["Shopify", "Meta", "Google Ads", "Klaviyo"]);
  assert.match(navigation, /replace: active === "Settings" \|\| name === "Settings"/);
  assert.match(navigation, /aria-current=\{active === name \? "page" : undefined\}/);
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
