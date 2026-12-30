import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const body = path => read(path).split('function analytics.commit_dataset_storage(')[1].split('$fn$')[1];
const digest = text => createHash('sha256').update(text).digest('hex');
const daily = read('supabase/migrations/20261230110000_eo05_klaviyo_daily_source_reuse.sql');
const staged = read('supabase/migrations/20261230111000_eo05_klaviyo_staged_bulk.sql');

test('Klaviyo daily rows reuse only exact references from the locked day', () => {
  const block = daily.split('$after$')[1];
  const [klaviyo, other] = block.split('   else\n');
  assert.match(klaviyo, /if o->>'provider'='klaviyo' then/);
  assert.match(klaviyo, /jsonb_array_length.*not between 1 and 300/);
  assert.match(klaviyo, /jsonb_array_elements\(r->'provenance'->'sources'\) row_ref/);
  assert.match(klaviyo, /not exists\(select 1 from jsonb_array_elements\(c->'sources'\) verified/);
  assert.match(klaviyo, /verified.value=row_ref.value/);
  assert.match(klaviyo, /raise exception 'DATASET_RECONCILIATION_ROW_SCOPE'/);
  assert.match(other, /assert_report_source_context[\s\S]+hold_report_source_batch/);
});

test('staged writer reproduces the reviewed SQL including conflict checks and receipt order', () => {
  let sql = body('supabase/migrations/20261117183725_eo05_klaviyo_report_package_staging.sql');
  const hashes = staged.match(/[a-f0-9]{64}/g);
  assert.equal(digest(sql), hashes[0]);
  for (const [, before, after] of staged.matchAll(/\$before\$([\s\S]*?)\$before\$, \$after\$([\s\S]*?)\$after\$/g)) {
    assert.equal(sql.split(before).length, 2);
    sql = sql.replace(before, () => after);
  }
  assert.equal(digest(sql), hashes[1]);
  assert.equal(sql, body('tests/fixtures/eo05-klaviyo-bulk-writer-378.sql'));
});

test('only a verified Klaviyo day reuses retention, with date and zone checked on every row', () => {
  const update = read('supabase/migrations/20261230112000_eo05_klaviyo_verified_day_retention.sql');
  const sql = body('tests/fixtures/eo05-klaviyo-bulk-writer-378.sql');
  const before = update.split('$before$')[1];
  const after = update.split('$after$')[1];
  const hashes = update.match(/[a-f0-9]{64}/g);
  assert.equal(sql.split(before).length, 2);
  assert.equal(digest(sql), hashes[0]);
  const writer = sql.replace(before, () => after);
  assert.equal(digest(writer), hashes[1]);
  assert.ok(after.startsWith('(case when staged_klaviyo and verified_day_sources then'));
  assert.ok(after.endsWith('else ' + before + ' end)'));
  assert.ok(writer.includes("or r->>'business_date' is distinct from r->'provenance'->'source_context'->'window'->>'from'"));
  assert.ok(writer.includes("or r->>'source_timezone' is distinct from r->'provenance'->'source_context'->'snapshot'->>'timezone'"));
  const stage = read('supabase/migrations/20261117183725_eo05_klaviyo_report_package_staging.sql');
  const publish = stage.split('create function analytics.publish_klaviyo_staged_report_day(')[1].split('end $fn$')[0];
  const checks = [
    "perform analytics.verify_klaviyo_daily_report_stage(",
    "perform analytics.assert_report_source_context(o,c->'sourceContext',(policy->>'until')::timestamptz,c->'sources')",
    "item->'row'->'provenance'->'source_context' is distinct from c->'sourceContext'",
    "set daily_sources_verified=true",
  ];
  let position = -1;
  for (const check of checks) {
    const next = publish.indexOf(check);
    assert.ok(next > position, check);
    position = next;
  }
});
