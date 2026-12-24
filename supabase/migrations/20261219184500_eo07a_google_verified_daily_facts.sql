-- A verified Google daily handoff covers every physical package. Keep the
-- raw receipts unchanged and use the existing complete-only report readers.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
set local role adstable_owner;
do $migration$
declare
  ddl text := pg_catalog.pg_get_functiondef('analytics.validate_dataset_fact()'::regprocedure);
  original text := $find$if new.source_completeness is distinct from (case when all_complete then 'complete' else 'partial' end) then raise exception 'DATASET_COMPLETENESS_INVALID';end if;$find$;
  writer regprocedure;
  call_sql text;
  build_index text := $build$
 if pg_catalog.to_regclass('pg_temp.adstable_verified_google_facts') is not null then
   raise exception 'GOOGLE_VERIFIED_LOOKUP_EXISTS';
 end if;
 if exists (select 1 from evidence.source_batches
   where id in (select value::bigint from jsonb_array_elements_text(c->'batchIds'))
     and source_state='partial') then
   create temporary table pg_temp.adstable_verified_google_facts (
     fact_table text, batch_id bigint, native_hash text, digest text not null,
     provenance jsonb not null, primary key(fact_table,batch_id,native_hash)
   ) on commit drop;
   insert into pg_temp.adstable_verified_google_facts
   select item->>'table',(item->'row'->>'source_batch_id')::bigint,
     item->'row'->>'native_key_hash',item->'row'->>'payload_digest',item->'row'->'provenance'
   from pg_temp.adstable_google_daily_report_stage stage
   cross join lateral jsonb_array_elements(stage.body->'rows') item
   where stage.daily_sources_verified and item->'row'->>'source_completeness'='complete';
 end if;
 $build$;
  verified text := $body$
 -- The owner-created stage is marked only after assert_google_daily_packages
 -- verifies the source groups, scope and every page used by the staged rows.
 if not all_complete and new.source_completeness='complete' and new.platform='google_ads'
    and b.handoff_state='pending' and new.source_identity->>'kind'='daily'
    and exists(select 1 from pg_catalog.pg_class
      where oid=pg_catalog.to_regclass('pg_temp.adstable_verified_google_facts')
        and relnamespace=pg_catalog.pg_my_temp_schema() and relowner=current_user::regrole
        and relpersistence='t' and relkind='r') then
   select exists (
     select 1 from pg_temp.adstable_verified_google_facts v
     where v.fact_table=tg_table_name and v.batch_id=new.source_batch_id
       and v.native_hash=new.native_key_hash and v.digest=new.payload_digest
       and v.provenance=new.provenance
   ) into all_complete;
 end if;
 $body$;
begin
  if cardinality(string_to_array(ddl,original)) <> 2
     or position('adstable_google_daily_report_stage' in ddl)>0 then
    raise exception 'GOOGLE_VERIFIED_DAILY_LAYOUT_CHANGED';
  end if;
  execute replace(ddl, original, verified || original);
  -- Build the lookup once per verified handoff, never once per fact.
  foreach writer in array array[
    'analytics.publish_google_staged_report_day(jsonb,jsonb,timestamptz,uuid,jsonb,jsonb)'::regprocedure,
    'analytics.correct_google_staged_report_day(jsonb,jsonb,timestamptz,uuid,jsonb,jsonb)'::regprocedure
  ] loop
    ddl:=pg_catalog.pg_get_functiondef(writer);
    call_sql:='proof:=analytics.' || case when position('proof:=analytics.write_google_staged_first_report_day' in ddl)>0
      then 'write_google_staged_first_report_day' else 'replace_google_staged_report_day' end || '(o,c,d,operation,policy,digests);';
    if cardinality(string_to_array(ddl,call_sql))<>2
       or position('update pg_temp.adstable_google_daily_report_stage set daily_sources_verified=true;' in ddl)=0
       or position('adstable_verified_google_facts' in ddl)>0 then
      raise exception 'GOOGLE_VERIFIED_WRITER_LAYOUT_CHANGED';
    end if;
    execute replace(ddl,call_sql,build_index || call_sql || $cleanup$
 if pg_catalog.to_regclass('pg_temp.adstable_verified_google_facts') is not null then
   drop table pg_temp.adstable_verified_google_facts;
 end if;
 $cleanup$);
  end loop;
end;
$migration$;
reset role;
commit;
