begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
set local role adstable_owner;

-- Admission still checks pg_timezone_names. Build the private reader from
-- the same source query, changing only the zone lookup for a bound job.
do $migration$
declare
  src text := pg_get_functiondef('operations.refresh_preflight_source(uuid,bigint,text,text)'::regprocedure);
  claim text := pg_get_functiondef('operations.refresh_claim_is_current_before_deadline(uuid,bigint,text,text,text,bigint)'::regprocedure);
  lookup text := 'exists(select 1 from pg_timezone_names tz where tz.name=a.timezone_name)';
  fallback text := 'else operations.refresh_preflight_source(p_workspace,p_generation,p_provider,p_account) end';
begin
  if array_length(string_to_array(src,lookup),1) is distinct from 2
     or array_length(string_to_array(claim,fallback),1) is distinct from 2
     or position('and b.fence=p_fence' in claim)=0
     or position('b.source=case' in claim)=0 then
    raise exception 'KLAVIYO_CLAIM_BASE_CHANGED';
  end if;
  src := replace(src,'CREATE OR REPLACE FUNCTION operations.refresh_preflight_source(p_workspace uuid, p_generation bigint, p_provider text, p_account text)',
    'CREATE FUNCTION operations.klaviyo_bound_source(p_workspace uuid, p_generation bigint, p_provider text, p_account text, checked_zone text)');
  if position('CREATE FUNCTION operations.klaviyo_bound_source' in src)<>1 then
    raise exception 'KLAVIYO_SOURCE_BASE_CHANGED';
  end if;
  execute replace(replace(src,'SECURITY DEFINER','SECURITY INVOKER'),lookup,
    $bound$(p_provider='klaviyo' and checked_zone is not null and a.timezone_name=checked_zone)$bound$);
  execute replace(claim,fallback,
    $bound$when p_provider='klaviyo' then operations.klaviyo_bound_source(p_workspace,p_generation,p_provider,p_account,b.source->>'timezone') $bound$ || fallback);
end $migration$;
revoke all on function operations.klaviyo_bound_source(uuid,bigint,text,text,text) from public,anon,authenticated,service_role;

-- The single-package writer validates the day, zone and retention deadline
-- before iterating. Each Klaviyo row must match that exact day, zone and
-- locked source context. Keep all owner, digest, manifest and reference checks.
do $migration$
declare
  ctx text := pg_get_functiondef('analytics.assert_report_source_context(jsonb,jsonb,timestamptz,jsonb)'::regprocedure);
  writer text := pg_get_functiondef('analytics._commit_dataset_reconciliation(jsonb,jsonb,jsonb,timestamptz)'::regprocedure);
  lookup text := $s$analytics.report_retention_until((c->'window'->>'from')::date,original->>'timezone') is distinct from u$s$;
  row_check text := $s$analytics.report_retention_until((r->>'business_date')::date,r->>'source_timezone') is distinct from (p->'policy'->>'until')::timestamptz$s$;
  row_call text := $s$perform analytics.assert_report_source_context(o,r->'provenance'->'source_context',(p->'policy'->>'until')::timestamptz,r->'provenance'->'sources');$s$;
  day_check text := $s$analytics.report_retention_until(scope_date,scope_tz) is distinct from (p->'policy'->>'until')::timestamptz$s$;
  day_call text := $s$perform analytics.assert_report_source_context(o,c->'sourceContext',(p->'policy'->>'until')::timestamptz,c->'sources');$s$;
begin
  if array_length(string_to_array(ctx,lookup),1) is distinct from 2
     or array_length(string_to_array(writer,row_check),1) is distinct from 2
     or array_length(string_to_array(writer,row_call),1) is distinct from 2
     or position(day_check in writer)=0 or position(day_call in writer)=0
     or position(day_check in writer)>=position(row_check in writer)
     or position(day_call in writer)>=position(row_call in writer)
     or position($s$r->'provenance'->'source_context' is distinct from c->'sourceContext'$s$ in writer)=0 then
    raise exception 'KLAVIYO_RETENTION_BASE_CHANGED';
  end if;
  ctx := replace(ctx,'CREATE OR REPLACE FUNCTION analytics.assert_report_source_context(o jsonb, c jsonb, u timestamp with time zone, refs jsonb)',
    'CREATE FUNCTION analytics.assert_klaviyo_bound_row(o jsonb, c jsonb, checked_day date, checked_zone text, refs jsonb)');
  if position('CREATE FUNCTION analytics.assert_klaviyo_bound_row' in ctx)<>1 then
    raise exception 'KLAVIYO_CONTEXT_BASE_CHANGED';
  end if;
  execute replace(replace(ctx,'SECURITY DEFINER','SECURITY INVOKER'),lookup,
    $s$o->>'provider' is distinct from 'klaviyo' or checked_day is null or checked_zone is null
       or (c->'window'->>'from')::date is distinct from checked_day
       or original->>'timezone' is distinct from checked_zone$s$);
  writer := replace(writer,row_check,
    $s$(case when o->>'provider'='klaviyo' then
       (r->>'business_date')::date is distinct from scope_date or r->>'source_timezone' is distinct from scope_tz
      else $s$ || row_check || ' end)');
  execute replace(writer,row_call,
    $s$if o->>'provider'='klaviyo' then
     perform analytics.assert_klaviyo_bound_row(o,r->'provenance'->'source_context',scope_date,scope_tz,r->'provenance'->'sources');
   else
     $s$ || row_call || ' end if;');
end $migration$;
revoke all on function analytics.assert_klaviyo_bound_row(jsonb,jsonb,date,text,jsonb) from public,anon,authenticated,service_role;
commit;
