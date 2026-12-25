import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

test("Meta bound source reuses the admitted timezone only for the same fenced job",()=>{
  const sql=readFileSync(new URL("../supabase/migrations/20261225210000_d01_meta_bound_refresh_checks.sql",import.meta.url),"utf8");
  for(const clause of [
    "pg_get_functiondef('operations.refresh_preflight_source(",
    "position('and b.fence=p_fence' in claim)=0",
    "position('b.source=case' in claim)=0",
    "when p_provider='meta' then operations.meta_bound_source(p_workspace,p_generation,p_provider,p_account,b.source->>'timezone')",
    "p_provider='meta' and checked_zone is not null and a.timezone_name=checked_zone",
    "replace(src,'SECURITY DEFINER','SECURITY INVOKER')",
    "revoke all on function operations.meta_bound_source",
    "operations.google_bound_source(", "operations.klaviyo_bound_source(",
    "|| fallback"
  ]) assert.ok(sql.includes(clause),clause);
  assert.doesNotMatch(sql,/\bgrant\b|\bupdate\b|\bdelete\b|\bdrop\b/i);
});
