import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {reportTemplates} from "../app/lib/reporting/shopify-report-templates.js";

test("Settings links open the two base templates in a fresh Shopify exploration", () => {
  const settings = readFileSync(new URL("../app/routes/_admin.settings.tsx", import.meta.url), "utf8");
  const reportSection = settings.match(/<s-section heading="Reports">[\s\S]*?<\/s-section>/)?.[0];
  assert.ok(reportSection);
  assert.match(reportSection, /reportTemplates\.map/);
  assert.ok(reportSection.includes("shopify://admin/analytics/reports/explore?ql=${encodeURIComponent(query.trim())}"));
  assert.match(reportSection, /<s-link\b[\s\S]*target="_top"/);

  const catalogPath = "../lib/reporting/shopify-report-templates.js";
  assert.ok(settings.includes(`import {reportTemplates} from "${catalogPath}"`));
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
