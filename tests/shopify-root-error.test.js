import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import ts from "typescript";

test("E10.10 root error screen directs users to reload without claiming a write outcome", () => {
  const file = new URL("../app/root.tsx", import.meta.url);
  const compiled = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: {jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022},
  });
  const root = {};
  new Function("require", "exports", compiled.outputText)(createRequire(file), root);
  const html = renderToStaticMarkup(createElement(root.ErrorBoundary)).replaceAll("&#x27;", "'");
  assert.match(html, /<s-page heading="Something went wrong">/);
  assert.ok(html.includes("<s-paragraph>We couldn't load this page. Please reload to check the current status.</s-paragraph>"));
  assert.doesNotMatch(html, /preview|nothing was changed|no connection or reporting data was modified/i);
});
