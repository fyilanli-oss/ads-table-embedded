begin;
set local role adstable_owner;

-- Read-only decision support. Never authorizes a claim, replay or external request.
create function operations.inspect_daily_progress(o jsonb, d date, scope_hash text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  w uuid := (o->>'workspaceId')::uuid;
  g bigint := (o->>'generation')::bigint;
  inst bigint := (o->>'installationId')::bigint;
  p text := o->>'provider';
  a text := o->>'accountId';
  src jsonb;
  j record;
  parts jsonb;
  head jsonb;
  checked_receipt jsonb;
  reports jsonb;
begin
  perform evidence.assert_source_owner(o);
  src := operations.refresh_preflight_source(w,g,p,a);
  if src is null or src->>'connectionId' is distinct from o->>'connectionId'
    or src->>'connectionVersion' is distinct from o->>'connectionVersion'
    or src->>'selectionId' is distinct from o->>'selectionEpoch'
    or d is null or not isfinite(d) or scope_hash is null or scope_hash !~ '^[0-9a-f]{64}$'
    or exists(select from operations.product_access_blocks where workspace_id=w and generation=g)
  then return jsonb_build_object('state','blocked'); end if;
  if exists(select from operations.refresh_runs r where r.workspace_id=w and r.install_generation=g
    and r.provider=p and r.account_id=a and (r.status='running' or exists(
      select from operations.refresh_publications x where x.workspace_id=w and x.generation=g and x.fence=r.fence)))
  then return jsonb_build_object('state','active'); end if;

  select b.*, r.status into j from operations.refresh_work_bindings b
    left join operations.refresh_runs r using(workspace_id,install_generation,provider,account_id,job_id,fence)
    where b.workspace_id=w and b.install_generation=g and b.provider=p and b.account_id=a
      and d between b.from_date and b.to_date order by b.fence desc limit 1;
  if not found then
    return jsonb_build_object('state',case when exists (
      select from evidence.source_batches s where s.workspace_id=w and s.installation_generation=g
      and s.primary_source=p and s.authority->>'accountId'=a and
        s.manifest->(case p when 'google_ads' then 'googleDatasetRead' else p||'DatasetRead' end)->'window'->>'from'=d::text
    ) then 'review' else 'not_started' end);
  end if;
  if j.status is null or j.from_date<>j.to_date or j.source->>'connectionId' is distinct from src->>'connectionId'
    or j.source->>'connectionVersion' is distinct from src->>'connectionVersion'
    or j.source->>'selectionId' is distinct from src->>'selectionId'
  then return jsonb_build_object('state','review'); end if;

  with raw as (
    select s.*,s.manifest->(case p when 'google_ads' then 'googleDatasetRead' else p||'DatasetRead' end) as binding
    from evidence.source_batches s
    where s.workspace_id=w and s.installation_id=inst and s.installation_generation=g
      and s.primary_source=p and s.authority=o
  )
  select jsonb_agg(jsonb_build_object('id',id::text,'attempt',attempt_id,'ordinal',batch_ordinal,
      'dataset',binding->>'dataset','count',coalesce(binding->'packageCount','1'::jsonb),
      'operation',binding->>'operationId','source',source_state,'handoff',handoff_state,'digest',handoff_receipt,
      'valid',storage_state='committed' and retain_until>statement_timestamp()
        and manifest->'privacyRedacted' is distinct from 'true'::jsonb and not (manifest ? 'datasetSupersededBy')
        and binding->'window'->>'from'=d::text and binding->'window'->>'to'=d::text)
      order by id) into parts
  from raw where binding->>'jobId'=j.job_id and binding->>'fence'=j.fence::text;
  if parts is null then return jsonb_build_object('state','review'); end if;

  select receipt into head from evidence.source_batches s
    cross join lateral (select coalesce(s.manifest->'googleDailyReceipt',s.manifest->'klaviyoDailyReceipt',
      s.manifest->'datasetReconciliation') as receipt) h
    where s.workspace_id=w and s.installation_generation=g and s.authority=o
      and receipt->>'businessDate'=d::text and not (s.manifest ? 'datasetSupersededBy')
    order by (receipt->>'revision')::bigint desc,s.id desc limit 1;
  if head is not null then
    checked_receipt := case head->>'version'
      when 'google-daily-receipt-v1' then analytics.inspect_google_daily_report(o,(head->>'operationId')::uuid)
      when 'klaviyo-daily-receipt-v1' then analytics.inspect_klaviyo_daily_report(o,(head->>'operationId')::uuid)
      else analytics.inspect_dataset_reconciliation(o,(head->>'operationId')::uuid) end;
    if checked_receipt is distinct from head or head->>'status'<>'consumed'
      or not (head @> '{"comparison":"matched","consumerReceipt":true,"checkpointAdvanced":true}'::jsonb)
    then return jsonb_build_object('state','review'); end if;
    with snapshots as (
      select event_handle,source_batch_id,row_count from operations.shopify_report_snapshots
      where workspace_id=w and installation_id=inst and installation_generation=g and business_date=d
        and publication_key=head->>'digest' and scope_key=scope_hash and retain_until>statement_timestamp()
    ), deliveries as (
      select event_handle,source_batch_id,count(*) filter(where state='received') as received,
        bool_or(state<>'received') as unresolved
      from operations.shopify_report_deliveries where workspace_id=w and installation_id=inst
        and installation_generation=g and business_date=d and publication_digest=head->>'digest'
      group by event_handle,source_batch_id
    )
    select jsonb_agg(jsonb_build_object('handle',event_handle,'anchor',source_batch_id::text,
      'expected',row_count,'received',coalesce(received,0),'unresolved',coalesce(unresolved,false)))
    into reports from snapshots full join deliveries using(event_handle,source_batch_id);
  end if;
  return jsonb_build_object('state',j.status,'jobId',j.job_id,'fence',j.fence::text,'parts',parts,
    'batchIds',head->'batchIds','digest',head->>'digest','reports',reports);
end $$;
revoke all on function operations.inspect_daily_progress(jsonb,date,text) from public,anon,authenticated,service_role;
grant execute on function operations.inspect_daily_progress(jsonb,date,text) to adstable_refresh_coordinator;
commit;
