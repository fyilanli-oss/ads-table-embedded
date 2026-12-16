begin;

-- Prepared authority only. Restore the migration session's role before cluster DDL.
reset role;
create role adstable_google_report_link_runner nologin noinherit nosuperuser
  nocreatedb nocreaterole noreplication nobypassrls;
set local role adstable_owner;
grant usage on schema identity, evidence to adstable_google_report_link_runner;

create function identity.lookup_google_refresh_product_mapping(o jsonb, target jsonb) returns jsonb
language plpgsql security definer set search_path='' as $fn$
begin
  if o->>'provider' is distinct from 'google_ads' then
    raise exception 'GOOGLE_REFRESH_PRODUCT_LINK_SCOPE_INVALID';
  end if;
  return identity.lookup_verified_mapping(o,target);
exception when raise_exception then
  if sqlerrm='MAPPING_NOT_VERIFIED' then return jsonb_build_object('status','not_verified'); end if;
  raise;
end $fn$;

create function identity.register_google_refresh_product_link(o jsonb, proposed jsonb, context jsonb) returns jsonb
language plpgsql security definer set search_path='' as $fn$
begin
  perform 1 from operations.refresh_control where singleton for update;
  perform analytics.assert_google_daily_report_claim(o,context,(proposed->>'deadlineAt')::timestamptz);
  if context->>'businessDate' is distinct from proposed->>'businessDate' or not exists (
    select 1 from evidence.source_batches b
    where b.id=(proposed->>'sourceBatchId')::bigint and b.authority=o and b.storage_state='committed'
      and b.manifest->'googleDatasetRead'->>'jobId'=context->'sourceContext'->>'job_id'
      and b.manifest->'googleDatasetRead'->>'fence'=context->'sourceContext'->>'fence'
  ) then raise exception 'GOOGLE_REFRESH_PRODUCT_LINK_SCOPE_INVALID'; end if;
  return identity.register_google_report_product_link(o,proposed);
end $fn$;

revoke all on function identity.lookup_google_refresh_product_mapping(jsonb,jsonb),
  identity.register_google_refresh_product_link(jsonb,jsonb,jsonb)
  from public,anon,authenticated,service_role,adstable_runtime,adstable_refresh_coordinator,adstable_refresh_dataset_runner;
grant execute on function identity.lookup_google_refresh_product_mapping(jsonb,jsonb),
  identity.register_google_refresh_product_link(jsonb,jsonb,jsonb),
  evidence.assert_source_owner(jsonb),
  evidence.read_source_receipt(jsonb,uuid,integer),
  evidence.read_source_pages(jsonb,uuid,integer,bigint,integer),
  evidence.read_dataset_source_context(jsonb,text,bigint,date,date)
  to adstable_google_report_link_runner;
reset role;
commit;
