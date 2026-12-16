import test from "node:test";
import assert from "node:assert/strict";
import {createDatasetWriteQueue} from "../app/lib/refresh/dataset-write-queue.server.js";

const claim = provider => ({workspaceId: "shop", installGeneration: "1", provider, accountId: "account", id: "original", fence: 1});

test("ready Meta, Google and Klaviyo jobs publish and close in arrival order", async () => {
  const enqueue = createDatasetWriteQueue(), operations = [];
  const {promise, resolve} = Promise.withResolvers();
  const deadlineAt = Date.now() + 10_000;
  const meta = enqueue({claim: claim("meta"), deadlineAt, async write() {
    operations.push("Meta write");
    await promise;
    operations.push("Meta close");
  }});
  const google = enqueue({claim: claim("google_ads"), deadlineAt, async write() {
    operations.push("Google write", "Google close");
  }});
  const klaviyo = enqueue({claim: claim("klaviyo"), deadlineAt, async write() {
    operations.push("Klaviyo write", "Klaviyo close");
  }});
  await Promise.resolve();
  assert.deepEqual(operations, ["Meta write"]);
  await assert.rejects(enqueue({claim: claim("google_ads"), deadlineAt, write() {
    assert.fail("duplicate write");
  }}), /dataset_queue_duplicate/);
  resolve();
  await Promise.all([meta, google, klaviyo]);
  assert.deepEqual(operations, ["Meta write", "Meta close", "Google write", "Google close", "Klaviyo write", "Klaviyo close"]);
});

test("expiry and cancellation while waiting perform no write and do not block later jobs", async () => {
  const enqueue = createDatasetWriteQueue(), {promise, resolve} = Promise.withResolvers();
  const deadlineAt = Date.now() + 10_000, abort = new AbortController();
  const meta = enqueue({claim: claim("meta"), deadlineAt, write: () => promise});
  const google = enqueue({claim: claim("google_ads"), deadlineAt: Date.now() + 30, write() {
    assert.fail("expired job must not write");
  }});
  const klaviyo = enqueue({claim: claim("klaviyo"), deadlineAt, signal: abort.signal, write() {
    assert.fail("aborted job must not write");
  }});
  abort.abort();
  await Promise.all([assert.rejects(google, /dataset_queue_expired/), assert.rejects(klaviyo, /dataset_queue_aborted/)]);
  const next = enqueue({claim: {...claim("klaviyo"), fence: 2}, deadlineAt, write: () => "closed"});
  resolve();
  await meta;
  assert.equal(await next, "closed");
});

test("a failed Dataset operation releases the next writer", async () => {
  const enqueue = createDatasetWriteQueue(), deadlineAt = Date.now() + 10_000;
  const first = enqueue({claim: claim("meta"), deadlineAt, async write() {throw Error("unconfirmed");}});
  const next = enqueue({claim: claim("google_ads"), deadlineAt, write: () => "closed"});
  await assert.rejects(first, /unconfirmed/);
  assert.equal(await next, "closed");
});
