begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
set local role adstable_owner;

-- #368: reuse the day proof only inside the same locked Klaviyo reconciliation.
do $migration$
declare
  target regprocedure := 'analytics._commit_dataset_reconciliation(jsonb,jsonb,jsonb,timestamptz)'::regprocedure;
  original text := pg_get_functiondef(target);
  body text;
begin
  -- Fail closed if an earlier migration changed the writer we reviewed.
  select prosrc into strict body from pg_proc where oid = target;
  if encode(sha256(convert_to(body,'UTF8')),'hex') <> 'f4f6ed5bcb18d037bf9399195ac71e79d49e47d546062699a581006c3957b76a' then
    raise exception 'KLAVIYO_DAILY_WRITER_BASE_CHANGED';
  end if;
  original := replace(original, $before$   if o->>'provider'='klaviyo' then
     perform analytics.assert_klaviyo_bound_row(o,r->'provenance'->'source_context',scope_date,scope_tz,r->'provenance'->'sources');
   else
     perform analytics.assert_report_source_context(o,r->'provenance'->'source_context',(p->'policy'->>'until')::timestamptz,r->'provenance'->'sources'); end if;
   for k in select distinct x->>'batch_id' from jsonb_array_elements(r->'provenance'->'sources') x loop
    perform analytics.hold_report_source_batch(o,k::bigint,(p->'policy'->>'until')::timestamptz);
   end loop;
$before$, $after$   if o->>'provider'='klaviyo' then
    -- The locked day already verified each source and pinned every batch.
    -- Require exact membership, not JSON containment of a partial reference.
    if jsonb_typeof(r->'provenance'->'sources') is distinct from 'array'
     or jsonb_array_length(r->'provenance'->'sources') not between 1 and 300
     or exists(select 1 from jsonb_array_elements(r->'provenance'->'sources') row_ref(value)
       where not exists(select 1 from jsonb_array_elements(c->'sources') verified(value)
        where verified.value=row_ref.value))
    then raise exception 'DATASET_RECONCILIATION_ROW_SCOPE';end if;
   else
    perform analytics.assert_report_source_context(o,r->'provenance'->'source_context',(p->'policy'->>'until')::timestamptz,r->'provenance'->'sources');
    for k in select distinct x->>'batch_id' from jsonb_array_elements(r->'provenance'->'sources') x loop
     perform analytics.hold_report_source_batch(o,k::bigint,(p->'policy'->>'until')::timestamptz);
    end loop;
   end if;
$after$);
  execute original;
  if (select encode(sha256(convert_to(prosrc,'UTF8')),'hex') from pg_proc where oid=target)
     is distinct from 'd8a9fd98ab0f8ab899c7b8840e31997861d21239ccf7c4c924a972a5e2075049' then
    raise exception 'KLAVIYO_WRITER_UPDATE_MISMATCH';
  end if;
end $migration$;
commit;
