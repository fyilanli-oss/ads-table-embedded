begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
set local role adstable_owner;

-- #378: batch only owner-staged Klaviyo rows. Preserve row triggers and receipt order.
do $migration$
declare
  target regprocedure := 'analytics.commit_dataset_storage(jsonb,jsonb)'::regprocedure;
  original text := pg_get_functiondef(target);
  body text;
begin
  -- Fail closed if an earlier migration changed the writer we reviewed.
  select prosrc into strict body from pg_proc where oid = target;
  if encode(sha256(convert_to(body,'UTF8')),'hex') <> 'cc687af0015aa214016351d28f17d0c0fa8fa3f7c7739017b810aca387c51b09' then
    raise exception 'KLAVIYO_BULK_WRITER_BASE_CHANGED';
  end if;
  original := replace(original, $before$ staged_klaviyo boolean:=false; verified_day_sources boolean:=false; grouped record;
$before$, $after$ bulk_rows jsonb:='{}'; bulk_ids jsonb:='{}'; stored record;
 staged_klaviyo boolean:=false; verified_day_sources boolean:=false; grouped record;
$after$);
  original := replace(original, $before$  -- Serialize all accepted writes against current installation/control authority.
$before$, $after$  if staged_klaviyo then
   bulk_rows:=jsonb_set(bulk_rows,array[name],coalesce(bulk_rows->name,'[]')||jsonb_build_array(injected));
   continue;
  end if;
  -- Serialize all accepted writes against current installation/control authority.
$after$);
  original := replace(original, $before$ result:=jsonb_build_object('status','stored','operationId',operation,'digest',h,'rows',ids,'consumerReceipt',false);
$before$, $after$ if staged_klaviyo then
  -- Table names and input columns come from the checks above. Keep the existing
  -- per-row triggers and receipt semantics while issuing one insert per table.
  for name in select jsonb_object_keys(bulk_rows) order by 1 loop
   select string_agg(quote_ident(key),',' order by key) into cols from jsonb_object_keys(bulk_rows->name->0) key;
   for stored in execute format($bulk$
    with incoming as materialized (
     select * from jsonb_populate_recordset(null::analytics.%1$I,$1)
    ), existing as materialized (
     select target.id,target.native_key_hash,
      target.native_key_canonical is distinct from candidate.native_key_canonical
        or target.payload_digest is distinct from candidate.payload_digest
        or target.retain_until<=clock_timestamp() as native_conflict,
      target.retention_policy_version is distinct from candidate.retention_policy_version
        or target.retain_until is distinct from candidate.retain_until as retention_conflict
     from analytics.%1$I target join incoming candidate
      using (workspace_id,installation_id,installation_generation,platform,platform_account_id,grain_version,native_key_hash)
     for update of target
    ), inserted as (
     insert into analytics.%1$I (%2$s)
     select %2$s from incoming candidate
     where not exists(select 1 from existing prior where prior.native_key_hash=candidate.native_key_hash)
       and not exists(select 1 from existing prior where prior.native_conflict or ($2 and prior.retention_conflict))
     returning id,native_key_hash
    )
    select id,native_key_hash,native_conflict,retention_conflict from existing
    union all
    select id,native_key_hash,false,false from inserted
   $bulk$,name,cols) using bulk_rows->name,p->'policy'->>'version'='report-source-3y-v1'
   loop
    if stored.native_conflict then raise exception 'DATASET_NATIVE_CONFLICT';end if;
    if p->'policy'->>'version'='report-source-3y-v1' and stored.retention_conflict then raise exception 'DATASET_RETENTION_POLICY_CONFLICT';end if;
    bulk_ids:=bulk_ids||jsonb_build_object(name||':'||stored.native_key_hash,stored.id::text);
   end loop;
  end loop;
  if (select count(*) from jsonb_object_keys(bulk_ids))<>jsonb_array_length(p->'rows') then
   raise exception 'KLAVIYO_REPORT_FACT_READBACK_MISMATCH';
  end if;
  -- Return the stored IDs in the same order as the bounded input package.
  select jsonb_agg(jsonb_build_object('table',entry.value->>'table',
    'id',bulk_ids->>((entry.value->>'table')||':'||(entry.value->'row'->>'native_key_hash')),
    'nativeKeyHash',entry.value->'row'->>'native_key_hash') order by entry.ordinality)
   into ids from jsonb_array_elements(p->'rows') with ordinality entry;
 end if;
 result:=jsonb_build_object('status','stored','operationId',operation,'digest',h,'rows',ids,'consumerReceipt',false);
$after$);
  execute original;
  if (select encode(sha256(convert_to(prosrc,'UTF8')),'hex') from pg_proc where oid=target)
     is distinct from '27e71aa39731f4e11b2957f16d48715c43769b55bb1bb811e62e515dd5c63bd2' then
    raise exception 'KLAVIYO_WRITER_UPDATE_MISMATCH';
  end if;
end $migration$;
commit;
