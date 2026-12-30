import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("refresh inventory preserves existing reasons and adds only pending account selection", () => {
  const reasons = file => {
    const sql = readFileSync(file, "utf8");
    const clause = sql.match(/check\(reason in \(([^)]+)\)\)/i);
    assert.ok(clause, file);
    return clause[1].split(",").map(value => value.trim()).sort();
  };
  const existing = reasons("supabase/migrations/20261020124834_eo05a_refresh_native_inventory.sql");
  assert.deepEqual(reasons("supabase/migrations/20261227121000_d01_refresh_pending_account_selection.sql"),
    [...existing, "'pending_account_selection'"].sort());
});
