import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const readJson = (relativePath) => JSON.parse(fs.readFileSync(path.join(root, relativePath), "utf8"));
const manifest = readJson("package.json");
const registry = readJson("contracts/eo-01b-dependency-registry-v1.json");
const dependencyAddenda = [
  readJson("contracts/eo-01c-dependency-addendum-v1.json"),
  readJson("contracts/eo-02c-dependency-addendum-v1.json"),
];
const controls = readJson("contracts/eo-01b-negative-controls-v1.json");

function walk(directory) {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory, {withFileTypes: true}).flatMap((entry) => {
    const absolute = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(absolute) : [absolute];
  });
}

test("direct dependencies exactly match the approved registry", () => {
  const actual = {...manifest.dependencies, ...manifest.devDependencies};
  const decisions = [registry, ...dependencyAddenda].flatMap(({packages}) => packages);
  const approved = Object.fromEntries(decisions.map(({name, version}) => [name, version]));
  assert.equal(registry.packages.length, 16);
  assert.equal(decisions.length, 20);
  assert.deepEqual(actual, approved);
  for (const blocked of controls.forbiddenDirectDependencies) assert.equal(actual[blocked], undefined, blocked);
  for (const version of Object.values(actual)) assert.match(version, /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/);
});

test("every direct dependency decision has all mandatory fields", () => {
  const required = ["name", "version", "ownedCapability", "nativeAlternativeRationale", "scope", "execution", "secretAndTenantEffect", "license", "maintenance", "removalAndRollback"];
  for (const decision of [registry, ...dependencyAddenda].flatMap(({packages}) => packages)) {
    for (const field of required) assert.ok(decision[field], `${decision.name}: missing ${field}`);
  }
});

test("clean pnpm lockfile and package manager are pinned", () => {
  assert.equal(manifest.packageManager, "pnpm@11.25.0");
  const lock = fs.readFileSync(path.join(root, "pnpm-lock.yaml"), "utf8");
  const workspace = fs.readFileSync(path.join(root, "pnpm-workspace.yaml"), "utf8");
  assert.match(lock, /^lockfileVersion:/m);
  assert.doesNotMatch(lock, /ads-table-dev|file:\.\.\/|link:\.\.\//i);
  assert.match(workspace, /^allowBuilds:\s*\n\s+esbuild:\s+true\s*$/m);
  assert.doesNotMatch(workspace, /minimumReleaseAgeExclude/);
  assert.doesNotMatch(workspace, /dangerouslyAllowAllBuilds/);
});

// Compare the complete ordered list, including duplicate reads. Never exempt a whole file.
function checkRuntimeTokens(relative, text) {
  const source = text.toLowerCase();
  for (const token of controls.forbiddenRuntimeTokens) {
    if (token === "user_id" && Object.hasOwn(controls.metaUserIdProtocolLines, relative)) {
      const uses = text.split(/\r?\n/).filter(line => /user_id/i.test(line)).map(line => line.trim());
      assert.deepEqual(uses, controls.metaUserIdProtocolLines[relative], relative);
    } else {
      assert.equal(source.includes(token.toLowerCase()), false, `${relative}: ${token}`);
    }
  }
}

test("Meta user_id is limited to the four reviewed protocol uses", () => {
  assert.ok(controls.forbiddenRuntimeTokens.includes("user_id"));
  const paths = Object.keys(controls.metaUserIdProtocolLines).sort();
  assert.deepEqual(paths, ["app/lib/oauth/meta-deauthorize.server.js", "app/lib/providers/meta-graph.server.js"]);
  for (const file of paths) {
    const text = fs.readFileSync(path.join(root, file), "utf8");
    const lines = controls.metaUserIdProtocolLines[file];
    assert.equal(lines.length, file === paths[0] ? 3 : 1);
    checkRuntimeTokens(file, text);
    assert.throws(() => checkRuntimeTokens(file, text + "\n" + lines[0]), assert.AssertionError);
    assert.throws(() => checkRuntimeTokens(file, text.replace(lines[0], "return payload.user_id;")), assert.AssertionError);
  }
  assert.throws(() => checkRuntimeTokens("app/other.js", "payload.USER_ID"), assert.AssertionError);
});

test("legacy runtime, unknown env and obsolete Polaris references are rejected", () => {
  for (const forbiddenPath of controls.forbiddenPaths) assert.equal(fs.existsSync(path.join(root, forbiddenPath)), false, forbiddenPath);
  const files = controls.scanRoots.flatMap((scanRoot) => walk(path.join(root, scanRoot))).filter((file) => /\.(?:[cm]?[jt]sx?|json|toml|ya?ml)$/i.test(file));
  for (const file of files) {
    const text = fs.readFileSync(file, "utf8");
    const source = text.toLowerCase();
    const relative = path.relative(root, file).replaceAll("\\", "/");
    checkRuntimeTokens(relative, text);
    for (const token of controls.forbiddenRouteTokens) {
      const allowed = controls.allowedProviderProtocolTokenOccurrences?.some(
        (entry) => entry.file === relative && entry.token === token,
      );
      if (!allowed) assert.equal(source.includes(token.toLowerCase()), false, `${file}: route ${token}`);
    }
    assert.equal(source.includes(controls.forbiddenObsoletePolarisRuntime), false, `${file}: obsolete Polaris runtime`);
    for (const match of source.matchAll(/process\.env\.([a-z0-9_]+)/gi)) {
      assert.equal(controls.allowedEnvironmentKeys.includes(match[1].toUpperCase()), true, `${file}: unknown env ${match[1]}`);
    }
  }
});

test("product-owner-selected Polaris stable 2.0 runtime and types stay aligned", () => {
  const ui = readJson("contracts/shopify/shopify-embedded-ui-constitution-v1.json");
  const providerSource = fs.readFileSync(path.join(root, "app/lib/shopify/shopify-app-runtime.server.js"), "utf8");
  assert.equal(manifest.devDependencies["@shopify/polaris-types"], "2.0.0");
  assert.equal(ui.approved_runtime.polaris_script, "https://cdn.shopify.com/shopifycloud/polaris-2.0.js");
  assert.equal(ui.approved_runtime.polaris_types, "2.0.0");
  assert.equal(providerSource.match(/polaris-2\.0\.js/g)?.length, 1);
  assert.equal(providerSource.includes(controls.forbiddenObsoletePolarisRuntime), false);
  assert.equal(ui.approved_runtime.polaris_2_rc_selected, false);
  assert.equal(ui.approved_runtime.desktop_mobile_visual_acceptance, "pending");
  assert.equal(providerSource.includes("polaris-2.0-rc.js"), false);
  assert.equal(ui.historical_runtime_decisions[0].polaris_types, "2.0.0-rc.2");
});
