import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), "utf8");
const contract = JSON.parse(read("contracts/eo-01c-three-route-preview-shell-v1.json"));
const routeFiles = [
  "app/routes/_admin._index.tsx",
  "app/routes/_admin.ad-analysis.tsx",
  "app/routes/_admin.settings.tsx",
];

test("AdsTable opens Home while preserving Shopify authentication and the Settings route", () => {
  assert.deepEqual(
    contract.routes.map(({path: routePath}) => routePath),
    ["/", "/ad-analysis", "/settings"],
  );
  const entry = read("app/routes/_admin._index.tsx");
  const analysis = read("app/routes/_admin.ad-analysis.tsx");
  const settings = read("app/routes/_admin.settings.tsx");
  assert.equal(contract.currentNavigation.entry, "/");
  assert.equal(contract.currentNavigation.destination, "/");
  assert.equal(contract.currentNavigation.settingsView, "/settings");
  assert.deepEqual(contract.currentNavigation.tabs, ["Home", "Reports", "Settings", "Help"]);
  assert.match(entry, /await authenticate\.admin\(request\);/);
  assert.doesNotMatch(entry, /redirect\(/);
  assert.match(entry, /<AdsTableNavigation active=\{section\}/);
  assert.match(analysis, /heading="Ad Analysis"/);
  assert.ok(analysis.includes(contract.exactCopy.adAnalysis));
  assert.match(settings, /heading="Settings"/);
  assert.match(settings, /createGoogleOAuthRuntime/);
});

test("the embedded screens omit the retired three-link navigation", () => {
  assert.deepEqual(contract.currentNavigation.legacyMenuLinks, []);
  const source = [
    "app/routes/_admin.tsx",
    "app/components/preview-shell.tsx",
    ...routeFiles,
  ].map(read).join("\n");
  assert.doesNotMatch(source, /<s-link\s+href="\/(?:ad-analysis|settings)?"/);
  assert.doesNotMatch(source, /<Navigation\s*\/\s*>|heading="Preview navigation"/);
});

test("embedded UI uses only approved Shopify components without custom styling", () => {
  const source = [
    "app/root.tsx",
    "app/components/preview-shell.tsx",
    "app/components/adstable-navigation.tsx",
    "app/components/permission-explanation.tsx",
    "app/components/product-access-removal.tsx",
    "app/components/order-access-removal.tsx",
    "app/components/use-permission-settings.tsx",
    "app/components/permission-setup-selection.tsx",
    "app/components/permission-provider-disconnect.tsx",
    ...routeFiles,
  ].map(read).join("\n");
  assert.match(source, /<s-page\b/);
  assert.match(source, /<s-section\b/);
  assert.match(source, /<s-paragraph\b/);
  assert.doesNotMatch(source, /<(?:button|input|select|form|dialog)\b/i);
  assert.doesNotMatch(
    source,
    /\bstyle=|<style\b|#[0-9a-f]{3,8}\b|\brgb\(|\bhsl\(/i,
  );
  assert.doesNotMatch(source, /className=|<s-clickable\b/i);
});

test("Vercel preset is preview-capable and production remains unauthorized", () => {
  const config = read("react-router.config.ts");
  assert.match(config, /vercelPreset\(\)/);
  assert.equal(contract.deployment.target, "preview_only");
  assert.equal(contract.deployment.productionDeploymentAuthorized, false);
  assert.equal(contract.deployment.productionDomainAuthorized, false);
});
