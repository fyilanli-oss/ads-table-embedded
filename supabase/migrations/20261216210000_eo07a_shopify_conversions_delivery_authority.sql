begin;
reset role;
create role adstable_shopify_conversions_runner nologin noinherit nosuperuser
  nocreatedb nocreaterole noreplication nobypassrls;
set local role adstable_owner;
grant usage on schema analytics, operations to adstable_shopify_conversions_runner;

create function operations.is_closed_conversions_source(
  p_workspace uuid, p_installation bigint, p_generation bigint, p_source_batch bigint
) returns boolean language sql stable security invoker set search_path = '' as $fn$
  select exists (
    select 1 from evidence.source_batches source
    cross join lateral (select case source.primary_source
      when 'google_ads' then source.manifest->'googleDatasetRead'
      when 'klaviyo' then source.manifest->'klaviyoDatasetRead'
    end as receipt) binding
    join operations.refresh_runs run on run.workspace_id=source.workspace_id
      and run.install_generation=source.installation_generation and run.provider=source.primary_source
      and run.account_id=source.authority->>'accountId'
      and run.job_id=binding.receipt->>'jobId'
      and run.fence::text=binding.receipt->>'fence'
    where source.id=p_source_batch and source.workspace_id=p_workspace
      and source.installation_id=p_installation and source.installation_generation=p_generation
      and run.status='completed' and run.finished_at is not null
  );
$fn$;

create function analytics.read_closed_shopify_conversions(
  p_workspace uuid, p_installation bigint, p_generation bigint, p_shop text, p_connection uuid,
  p_account text, p_day date, p_timezone text, p_operation uuid, p_digest text, p_batches jsonb, p_provider text
) returns table ("sourceBatchId" text, facts jsonb)
language sql stable security definer set search_path = '' as $fn$
  with publication as materialized (
    select analytics.read_shopify_report_dataset(
      p_workspace,p_installation,p_generation,p_shop,p_provider,p_connection,p_account,
      p_day,p_timezone,p_operation,p_digest,p_batches,1
    ) as result where p_provider in ('google_ads','klaviyo')
  )
  select result->>'sourceBatchId',
    case when operations.is_closed_conversions_source(p_workspace,p_installation,p_generation,(result->>'sourceBatchId')::bigint)
      and exists (
        select 1 from integrations.load_provider_account_authority(p_workspace,p_generation,p_provider) selected
        where selected.connection_id=p_connection and case p_provider
          when 'google_ads' then selected.reporting_account_id=p_account
          when 'klaviyo' then jsonb_array_length(selected.accounts)=1 and selected.accounts->0->>'id'=p_account
            and selected.accounts->0->>'kind'='account' and selected.accounts->0->>'status'='active'
            and selected.accounts->0->'reporting_eligible'='true'::jsonb
        end
      )
      then analytics.read_conversions_facts(p_workspace,p_installation,p_generation,p_day,p_day,p_provider)
    end
  from publication;
$fn$;

create function operations.is_conversions_event(p_handle text) returns boolean
language sql immutable strict security invoker set search_path = '' as $fn$
  select p_handle in ('adstable-1.product_conversions_usd','adstable-1.channel_conversions_usd');
$fn$;

create function operations.store_shopify_report_snapshot_for_conversions(p_snapshot jsonb) returns text
language sql security definer set search_path = '' as $fn$
  select case when operations.is_conversions_event(b->>'eventHandle') and operations.is_closed_conversions_source(
    (b->>'workspaceId')::uuid,(b->>'installationId')::bigint,(b->>'installationGeneration')::bigint,(b->>'sourceBatchId')::bigint
  ) then operations.store_shopify_report_snapshot(p_snapshot) else 'source_unavailable' end
  from (select p_snapshot->'binding' b) binding;
$fn$;

create function operations.read_shopify_report_snapshot_for_conversions(p_binding jsonb, p_digest text) returns jsonb
language sql stable security definer set search_path = '' as $fn$
  select case when operations.is_conversions_event(p_binding->>'eventHandle') and operations.is_closed_conversions_source(
    (p_binding->>'workspaceId')::uuid,(p_binding->>'installationId')::bigint,
    (p_binding->>'installationGeneration')::bigint,(p_binding->>'sourceBatchId')::bigint
  ) then operations.read_shopify_report_snapshot(p_binding,p_digest) end;
$fn$;

create function operations.claim_shopify_report_delivery_for_conversions(
  p_workspace uuid, p_installation bigint, p_generation bigint, p_shop text, p_source_batch bigint,
  p_day date, p_digest text, p_handle text, p_row_key text, p_idempotency_key text, p_payload_hash text
) returns table (decision text, new_claim_id uuid, send_state text)
language plpgsql security definer set search_path = '' as $fn$
begin
  if operations.is_conversions_event(p_handle) is not true
    or not operations.is_closed_conversions_source(p_workspace,p_installation,p_generation,p_source_batch) then
    return query select 'source_unavailable'::text,null::uuid,null::text;
    return;
  end if;
  return query select c.* from operations.claim_shopify_report_delivery(
    p_workspace,p_installation,p_generation,p_shop,p_source_batch,p_day,p_digest,p_handle,p_row_key,p_idempotency_key,p_payload_hash
  ) c;
end;
$fn$;

create function operations.record_shopify_report_delivery_for_conversions(
  p_workspace uuid, p_installation bigint, p_generation bigint, p_key text, p_claim uuid, p_state text, p_status integer
) returns boolean language sql security definer set search_path = '' as $fn$
  select case when exists (
    select 1 from operations.shopify_report_deliveries d where d.workspace_id=p_workspace
      and d.installation_id=p_installation and d.installation_generation=p_generation
      and d.idempotency_key=p_key and d.claim_id=p_claim and operations.is_conversions_event(d.event_handle)
      and operations.is_closed_conversions_source(p_workspace,p_installation,p_generation,d.source_batch_id)
  ) then operations.record_shopify_report_delivery(p_workspace,p_installation,p_generation,p_key,p_claim,p_state,p_status)
    else false end;
$fn$;

revoke all on function operations.is_closed_conversions_source(uuid,bigint,bigint,bigint),
  operations.is_conversions_event(text),
  analytics.read_closed_shopify_conversions(uuid,bigint,bigint,text,uuid,text,date,text,uuid,text,jsonb,text),
  operations.store_shopify_report_snapshot_for_conversions(jsonb),
  operations.read_shopify_report_snapshot_for_conversions(jsonb,text),
  operations.claim_shopify_report_delivery_for_conversions(uuid,bigint,bigint,text,bigint,date,text,text,text,text,text),
  operations.record_shopify_report_delivery_for_conversions(uuid,bigint,bigint,text,uuid,text,integer)
  from public,anon,authenticated,service_role,adstable_runtime,adstable_refresh_coordinator,adstable_refresh_dataset_runner;
grant execute on function
  analytics.read_closed_shopify_conversions(uuid,bigint,bigint,text,uuid,text,date,text,uuid,text,jsonb,text),
  operations.store_shopify_report_snapshot_for_conversions(jsonb),
  operations.read_shopify_report_snapshot_for_conversions(jsonb,text),
  operations.claim_shopify_report_delivery_for_conversions(uuid,bigint,bigint,text,bigint,date,text,text,text,text,text),
  operations.record_shopify_report_delivery_for_conversions(uuid,bigint,bigint,text,uuid,text,integer)
  to adstable_shopify_conversions_runner;
reset role;
commit;
