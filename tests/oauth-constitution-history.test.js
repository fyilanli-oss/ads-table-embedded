import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {execFileSync} from "node:child_process";
import {verifyHistory} from "../tools/verify-constitution-history.mjs";
import * as oauth from "../tools/check-oauth-constitution.mjs";
import * as raw from "../tools/check-raw-source-constitution.mjs";

test("both guards check every append, repeated paths, working changes and PR merge trees", t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "guard-history-"));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  const env = {...process.env};
  for (const key of Object.keys(env)) if (key.startsWith("GIT_")) delete env[key];
  const git = (...args) => execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.invalid",
    "-c", "commit.gpgSign=false", ...args], {cwd:root, env, encoding:"utf8"}).trim();
  git("init", "-q");
  const file = "tools/records.json", code = "tools/example.js";
  fs.mkdirSync(path.join(root,"tools"));
  const write = (p, value) => fs.writeFileSync(path.join(root,p),value);
  const row = (id, changed_paths = [file,code]) => ({
    date:"2026-12-25", owner_approval:{explicit:true,source:"test fixture"},
    rationale:"test fixture", tests:["history"], scope:{runtime_code:false,live_database:false,live_provider:false,merge:false,deploy:false},
    id, changed_paths, acceptance_required:["native_desktop_mobile_owner_review","required_CI","separate_merge_approval"]
  });
  const commit = (doc, value) => {
    write(file, JSON.stringify(doc));
    write(code, value);
    git("add", ".");
    git("commit", "-qm", value);
    return git("rev-parse","HEAD");
  };
  const initial = row("initial");
  const previous = {revisions:[initial]};
  const base = commit(previous,"initial");
  const one = row("one"), two = row("two");
  const current = {revisions:[initial,one,two]};
  const check = (api, doc = current) => verifyHistory({root,base,file,current:doc,previous,
    parseChangedPaths:api.parseChangedPaths, verifyRevision:api.verifyRevision, verifyModel:()=>{}});
  const expect = (regex, doc) => {
    for (const api of [oauth,raw]) {
      if (regex) assert.throws(()=>check(api,doc),regex);
      else check(api,doc);
    }
  };
  commit({revisions:[initial,one]},"first");
  const tip = commit(current,"second");
  expect();
  write(code,"unrecorded");
  expect(/REVISION_APPEND_REQUIRED/);
  write(code,"second");
  const merge = tree => git("update-ref","HEAD",git("commit-tree",tree,"-p",base,"-p",tip,"-m","PR"));
  merge(tip+"^{tree}");
  expect();
  merge(base+"^{tree}");
  expect(/MERGE_TREE_CHANGED/);
  git("update-ref","HEAD",base);
  commit(previous,"unrecorded");
  commit(current,"second");
  expect(/REVISION_APPEND_REQUIRED/);
  git("update-ref","HEAD",base);
  commit({revisions:[initial,row("one",[file])]},"wrong-path");
  commit(current,"second");
  expect(/CHANGED_PATHS_MISMATCH/);
  git("update-ref","HEAD",base);
  commit({revisions:[initial,one]},"first");
  const rewritten = {revisions:[initial,row("rewrite"),two]};
  commit(rewritten,"second");
  expect(/REVISION_APPEND_REQUIRED/,rewritten);
});
