import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";

const sql = readFileSync(new URL("../supabase/migrations/20261130193237_eo06e_shopify_report_delivery_ledger.sql", import.meta.url), "utf8");
const claim = sql.slice(sql.indexOf("create function operations.claim_shopify_report_delivery("),
  sql.indexOf("create function operations.record_shopify_report_delivery("));
const receipt = sql.slice(sql.indexOf("create function operations.record_shopify_report_delivery("),
  sql.indexOf("create function operations.record_shopify_report_visibility("));
const visibility = sql.slice(sql.indexOf("create function operations.record_shopify_report_visibility("));

test("the ledger stays private and retains only identifiers and receipt metadata", () => {
  assert.match(sql, /force row level security;/);
  assert.match(sql, /to adstable_owner using \(true\) with check \(true\)/);
  assert.doesNotMatch(sql, /security definer|\bgrant\b|\bpayload\s+jsonb\b/i);
  assert.equal(sql.match(/from public, anon, authenticated, service_role, adstable_runtime, adstable_refresh_coordinator, adstable_refresh_dataset_runner;/g)?.length, 2);
  assert.match(sql, /foreign key \(workspace_id, installation_id, installation_generation, source_batch_id\)\s+references evidence\.source_batches[^\n]+\s+on delete cascade/);
});

test("claiming requires a current publication and reserves a logical row only once", () => {
  assert.match(claim, /i\.status = 'active' and w\.status = 'active'/);
  assert.match(claim, /publication\.receipt->>'businessDate' = to_char\(p_business_date, 'YYYY-MM-DD'\)/);
  assert.match(claim, /b\.handoff_receipt = p_publication_digest/);
  assert.match(claim, /not \(b\.manifest \? 'datasetSupersededBy'\)/);
  assert.match(claim, /on conflict do nothing returning d\.\* into existing/);
  assert.match(claim, /existing\.payload_hash = p_payload_hash/);
  assert.match(claim, /'already_recorded'::text, null::uuid, existing\.state/);
});

test("claiming recognizes the same provider-specific or shared receipt as the snapshot", () => {
  assert.match(claim, /when 'google_ads' then coalesce\(b\.manifest->'googleDailyReceipt', b\.manifest->'datasetReconciliation'\)/);
  assert.match(claim, /when 'klaviyo' then coalesce\(b\.manifest->'klaviyoDailyReceipt', b\.manifest->'datasetReconciliation'\)/);
  assert.match(claim, /when 'meta' then b\.manifest->'datasetReconciliation'/);
  assert.match(claim, /publication\.receipt->>'digest' = p_publication_digest/);
  assert.match(claim, /b\.manifest->'privacyRedacted' is distinct from 'true'::jsonb/);
});

test("the receipt and report visibility follow distinct writes", () => {
  assert.match(receipt, /d\.claim_id = p_claim and d\.state = 'dispatching'/);
  assert.doesNotMatch(receipt, /visible_at\s*=/);
  assert.match(visibility, /d\.state = 'received' and d\.visible_at is null/);
  assert.match(sql, /check \(state <> 'received' or response_status is not distinct from 202\)/);
});
