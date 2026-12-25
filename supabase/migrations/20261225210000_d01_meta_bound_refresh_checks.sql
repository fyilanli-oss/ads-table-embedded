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
     or position('b.source=case' in claim)=0
     or position('operations.google_bound_source(' in claim)=0
     or position('operations.klaviyo_bound_source(' in claim)=0 then
    raise exception 'META_CLAIM_BASE_CHANGED';
  end if;
  src := replace(src,'CREATE OR REPLACE FUNCTION operations.refresh_preflight_source(p_workspace uuid, p_generation bigint, p_provider text, p_account text)',
    'CREATE FUNCTION operations.meta_bound_source(p_workspace uuid, p_generation bigint, p_provider text, p_account text, checked_zone text)');
  if position('CREATE FUNCTION operations.meta_bound_source' in src)<>1 then
    raise exception 'META_SOURCE_BASE_CHANGED';
  end if;
  execute replace(replace(src,'SECURITY DEFINER','SECURITY INVOKER'),lookup,
    $bound$(p_provider='meta' and checked_zone is not null and a.timezone_name=checked_zone)$bound$);
  execute replace(claim,fallback,
    $bound$when p_provider='meta' then operations.meta_bound_source(p_workspace,p_generation,p_provider,p_account,b.source->>'timezone') $bound$ || fallback);
end $migration$;
revoke all on function operations.meta_bound_source(uuid,bigint,text,text,text) from public,anon,authenticated,service_role;

commit;
