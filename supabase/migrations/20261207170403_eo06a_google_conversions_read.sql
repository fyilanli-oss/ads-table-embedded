begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
set local role adstable_owner;

-- Internal report read. Resolve the current account and its rows in one snapshot.
create function analytics.read_google_conversions_facts(
  p_workspace uuid, p_installation bigint, p_generation bigint, p_start date, p_end date
) returns jsonb language plpgsql stable security definer set search_path = '' as $reader$
declare
  selected_connection uuid;
  selected_account text;
  facts jsonb;
begin
  if p_start is null or p_end is null or not isfinite(p_start) or not isfinite(p_end)
    or p_end < p_start or p_end - p_start >= 90 then
    raise exception 'GOOGLE_CONVERSIONS_RANGE_INVALID' using errcode = '22023';
  end if;
  if not exists (
    select 1 from shopify.installations i join app.workspaces w on w.id = i.workspace_id
    where i.workspace_id = p_workspace and i.id = p_installation and i.install_generation = p_generation
      and i.status = 'active' and w.status = 'active'
  ) or exists (
    select 1 from privacy.deletion_runs d
    where d.workspace_id = p_workspace and d.install_generation = p_generation
      and d.status in ('pending','running','failed')
  ) then
    raise exception 'GOOGLE_CONVERSIONS_SCOPE_UNAVAILABLE' using errcode = '42501';
  end if;
  select a.connection_id, a.reporting_account_id into selected_connection, selected_account
  from integrations.load_provider_account_authority(p_workspace, p_generation, 'google_ads') a
  where a.reporting_account_id ~ '^[1-9][0-9]{0,29}$' and exists (
    select 1 from jsonb_array_elements(a.accounts) selected
    where selected->>'id' = a.reporting_account_id and selected->>'kind' = 'advertiser'
      and selected->'reporting_eligible' = 'true'::jsonb
  );
  if selected_connection is null then return null; end if;

  with available as (
    select b.id from evidence.source_batches b
    where b.workspace_id = p_workspace and b.installation_id = p_installation
      and b.installation_generation = p_generation and b.primary_source = 'google_ads'
      and b.authority->>'connectionId' = selected_connection::text and b.authority->>'accountId' = selected_account
      and b.storage_state = 'committed' and b.handoff_state = 'consumed'
      and b.retain_until > statement_timestamp() and b.manifest->'privacyRedacted' is distinct from 'true'::jsonb
      and not (b.manifest ?| array['datasetReconciliationMismatch','datasetSupersededBy'])
  ), facts_for_report as (
    select 'pd_facts'::text as table_name, f.business_date, f.campaign_type,
      f.root_entity_id, f.root_entity_name, f.parent_entity_id as channel_id,
      'ad_group'::text as channel_type, 'verified'::text as channel_resolution,
      null::text as native_product_id, null::text as native_sold_product_id, '{}'::jsonb as product_context,
      f.source_currency, f.source_timezone, f.source_completeness,
      f.spend_value::text as spend_value, f.purchase::text as sales_quantity, f.purchase_value::text as sales_value
    from analytics.pd_facts f join available b on b.id = f.source_batch_id
    where f.workspace_id = p_workspace and f.installation_id = p_installation and f.installation_generation = p_generation
      and f.provider_connection_id = selected_connection and f.platform = 'google_ads' and f.platform_account_id = selected_account
      and f.canonical_reporting_account_id = selected_account and f.business_date between p_start and p_end
      and f.retain_until > statement_timestamp() and f.root_entity_type = 'campaign'
      and f.campaign_type = 'SEARCH' and f.entity_type = 'ad' and f.parent_entity_type = 'ad_group'
      and f.root_entity_id is not null and f.parent_entity_id is not null
      and f.reporting_scope->>'conversion_scope' = 'normal'
      and f.reporting_scope->>'time_basis' = 'native_query_business_date'
    union all
    select 'cpd_product_performance_facts', f.business_date, f.campaign_type, f.root_entity_id, f.root_entity_name,
      f.channel_id, f.channel_type, f.channel_resolution, f.native_product_id, null, f.product_context,
      f.source_currency, f.source_timezone, f.source_completeness, f.spend_value::text, null, null
    from analytics.cpd_product_performance_facts f join available b on b.id = f.source_batch_id
    where f.workspace_id = p_workspace and f.installation_id = p_installation and f.installation_generation = p_generation
      and f.provider_connection_id = selected_connection and f.platform = 'google_ads' and f.platform_account_id = selected_account
      and f.canonical_reporting_account_id = selected_account and f.business_date between p_start and p_end
      and f.retain_until > statement_timestamp() and f.root_entity_type = 'campaign'
      and f.campaign_type in ('SHOPPING','PERFORMANCE_MAX') and f.root_entity_id is not null
      and f.reporting_scope->>'conversion_scope' = 'normal'
      and f.reporting_scope->>'time_basis' = 'native_query_business_date'
    union all
    select 'cpd_product_sales_facts', f.business_date, f.campaign_type, f.root_entity_id, f.root_entity_name,
      f.channel_id, f.channel_type, f.channel_resolution, null, f.native_sold_product_id, f.product_context,
      f.source_currency, f.source_timezone, f.source_completeness, null, f.sales_quantity::text, f.sales_value::text
    from analytics.cpd_product_sales_facts f join available b on b.id = f.source_batch_id
    where f.workspace_id = p_workspace and f.installation_id = p_installation and f.installation_generation = p_generation
      and f.provider_connection_id = selected_connection and f.platform = 'google_ads' and f.platform_account_id = selected_account
      and f.canonical_reporting_account_id = selected_account and f.business_date between p_start and p_end
      and f.retain_until > statement_timestamp() and f.root_entity_type = 'campaign'
      and f.campaign_type in ('SHOPPING','PERFORMANCE_MAX') and f.root_entity_id is not null
      and f.reporting_scope->>'conversion_scope' = 'normal'
      and f.reporting_scope->>'time_basis' = 'native_query_business_date'
  )
  select coalesce(jsonb_agg(to_jsonb(row)), '[]'::jsonb) into facts
  from (select * from facts_for_report limit 20001) row;
  if jsonb_array_length(facts) > 20000 then
    raise exception 'GOOGLE_CONVERSIONS_TOO_MANY_FACTS' using errcode = '54000';
  end if;
  return facts;
end;
$reader$;

revoke all on function analytics.read_google_conversions_facts(uuid,bigint,bigint,date,date)
  from public, anon, authenticated, service_role, adstable_refresh_coordinator;
do $permissions$
begin
  if to_regrole('adstable_refresh_dataset_runner') is not null then
    revoke all on function analytics.read_google_conversions_facts(uuid,bigint,bigint,date,date)
      from adstable_refresh_dataset_runner;
  end if;
end;
$permissions$;
grant execute on function analytics.read_google_conversions_facts(uuid,bigint,bigint,date,date)
  to adstable_runtime;
commit;
