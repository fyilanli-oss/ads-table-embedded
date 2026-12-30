begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
set local role adstable_owner;

-- publish_klaviyo_staged_report_day verifies the retention policy against
-- the locked source snapshot, then matches every row context before setting
-- daily_sources_verified. The stage lookup matches the full body except its
-- operationId, including the policy. Keep both row-to-context checks below.
do $migration$
declare
  target regprocedure := 'analytics.commit_dataset_storage(jsonb,jsonb)'::regprocedure;
  original text := pg_get_functiondef(target);
begin
  if (select encode(sha256(convert_to(prosrc,'UTF8')),'hex') from pg_proc where oid=target)
     is distinct from '27e71aa39731f4e11b2957f16d48715c43769b55bb1bb811e62e515dd5c63bd2' then
    raise exception 'KLAVIYO_BULK_RETENTION_BASE_CHANGED';
  end if;
  original := replace(original, $before$analytics.report_retention_until((r->>'business_date')::date,r->>'source_timezone') is distinct from (p->'policy'->>'until')::timestamptz$before$, $after$(case when staged_klaviyo and verified_day_sources then
         r->>'business_date' is null or r->>'source_timezone' is null
       else analytics.report_retention_until((r->>'business_date')::date,r->>'source_timezone') is distinct from (p->'policy'->>'until')::timestamptz end)$after$);
  execute original;
  if (select encode(sha256(convert_to(prosrc,'UTF8')),'hex') from pg_proc where oid=target)
     is distinct from '1259989abc49c808ba49d7c30ce2b6b49da0ebfae12e7880f40f7180e7766a16' then
    raise exception 'KLAVIYO_BULK_RETENTION_UPDATE_MISMATCH';
  end if;
end $migration$;
commit;
