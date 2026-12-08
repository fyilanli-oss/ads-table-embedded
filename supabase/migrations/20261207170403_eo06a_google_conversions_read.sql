begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
set local role adstable_owner;

-- Internal report read. Resolve the current account and its rows in one snapshot.
create function analytics.read_conversions_facts(
  p_workspace uuid, p_installation bigint, p_generation bigint, p_start date, p_end date, p_provider text
) returns jsonb language plpgsql stable security definer set search_path = '' as $reader$
declare
  selected_connection uuid;
  selected_account text;
  facts jsonb;
begin
  if p_provider is null or p_provider not in ('google_ads','meta','klaviyo') then
    raise exception 'CONVERSIONS_PROVIDER_INVALID' using errcode = '22023';
  end if;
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
  select a.connection_id, selected->>'id' into selected_connection, selected_account
  from integrations.load_provider_account_authority(p_workspace, p_generation, p_provider) a
  cross join lateral jsonb_array_elements(a.accounts) selected
  where selected->'reporting_eligible' = 'true'::jsonb
    and ((p_provider = 'klaviyo' and selected->>'kind' = 'account' and selected->>'status' = 'active'
        and jsonb_array_length(a.accounts) = 1)
      or (p_provider <> 'klaviyo' and selected->>'kind' = 'advertiser' and selected->>'id' = a.reporting_account_id));
  if selected_connection is null then return null; end if;

  with available as (
    select b.id from evidence.source_batches b
    where b.workspace_id = p_workspace and b.installation_id = p_installation
      and b.installation_generation = p_generation and b.primary_source = p_provider
      and b.authority->>'connectionId' = selected_connection::text and b.authority->>'accountId' = selected_account
      and b.storage_state = 'committed' and b.handoff_state = 'consumed'
      and b.retain_until > statement_timestamp() and b.manifest->'privacyRedacted' is distinct from 'true'::jsonb
      and not (b.manifest ?| array['datasetReconciliationMismatch','datasetSupersededBy'])
  ), facts_for_report as (
    select 'pd_facts'::text as table_name, f.platform, f.business_date, coalesce(f.campaign_type,f.root_entity_type) as campaign_type,
      f.root_entity_id, f.root_entity_name, case when p_provider = 'google_ads' then f.parent_entity_id else f.entity_id end as channel_id,
      case when p_provider = 'google_ads' then 'ad_group' else f.entity_type end as channel_type, 'verified'::text as channel_resolution,
      null::text as native_product_id, null::text as native_sold_product_id, '{}'::jsonb as product_context,
      f.source_currency, f.source_timezone, f.source_completeness,
      f.spend_value::text as spend_value, f.purchase::text as sales_quantity, f.purchase_value::text as sales_value,
      f.ad_click::text as ad_click, null::text as quantity_ordered,
      case when p_provider = 'klaviyo' and f.reporting_scope->'native_breakdowns'->>'provider_medium' = 'email'
        then f.impression::text end as klaviyo_email_delivered,
      estimated.amount as klaviyo_monthly_estimate
    from analytics.pd_facts f join available b on b.id = f.source_batch_id
    left join lateral (
      select period.estimated_30_day_email_spend::text as amount
      from integrations.klaviyo_email_spend_periods period
      where p_provider = 'klaviyo' and f.reporting_scope->'native_breakdowns'->>'provider_medium' = 'email'
        and period.connection_id = selected_connection and period.provider_account_id = selected_account
        and period.workspace_id = p_workspace and period.install_generation = p_generation
        and period.source_currency = f.source_currency and period.effective_from <= f.business_date
      order by period.effective_from desc
      limit 1
    ) estimated on true
    where f.workspace_id = p_workspace and f.installation_id = p_installation and f.installation_generation = p_generation
      and f.provider_connection_id = selected_connection and f.platform = p_provider and f.platform_account_id = selected_account
      and (p_provider = 'klaviyo' or f.canonical_reporting_account_id = selected_account) and f.business_date between p_start and p_end
      and f.retain_until > statement_timestamp()
      and ((p_provider = 'google_ads' and f.campaign_type = 'SEARCH' and f.entity_type = 'ad'
          and f.parent_entity_type = 'ad_group' and f.root_entity_id is not null and f.parent_entity_id is not null)
        or (p_provider = 'meta' and f.entity_type = 'ad')
        or (p_provider = 'klaviyo' and f.entity_type in ('campaign_message','flow_message')))
      and f.reporting_scope->>'conversion_scope' = 'normal'
      and f.reporting_scope->>'time_basis' = 'native_query_business_date'
    union all
    select 'cpd_product_performance_facts', f.platform, f.business_date, coalesce(f.campaign_type,f.root_entity_type), f.root_entity_id, f.root_entity_name,
      f.channel_id, f.channel_type, f.channel_resolution, f.native_product_id, null, f.product_context,
      f.source_currency, f.source_timezone, f.source_completeness, f.spend_value::text, null, null,
      f.click::text, null, null, null
    from analytics.cpd_product_performance_facts f join available b on b.id = f.source_batch_id
    where f.workspace_id = p_workspace and f.installation_id = p_installation and f.installation_generation = p_generation
      and f.provider_connection_id = selected_connection and f.platform = p_provider and f.platform_account_id = selected_account
      and (p_provider = 'klaviyo' or f.canonical_reporting_account_id = selected_account) and f.business_date between p_start and p_end
      and f.retain_until > statement_timestamp() and
      (p_provider = 'meta' or p_provider = 'google_ads' and f.campaign_type in ('SHOPPING','PERFORMANCE_MAX'))
      and f.reporting_scope->>'conversion_scope' = 'normal'
      and f.reporting_scope->>'time_basis' = 'native_query_business_date'
    union all
    select 'cpd_product_sales_facts', f.platform, f.business_date, coalesce(f.campaign_type,f.root_entity_type), f.root_entity_id, f.root_entity_name,
      f.channel_id, f.channel_type, f.channel_resolution, null, f.native_sold_product_id, f.product_context,
      f.source_currency, f.source_timezone, f.source_completeness, null,
      case when p_provider = 'meta' then f.native_sales_metrics->>'meta_purchase_event_count' else f.sales_quantity::text end, f.sales_value::text,
      null, case when p_provider <> 'meta' then f.sales_quantity::text end, null, null
    from analytics.cpd_product_sales_facts f join available b on b.id = f.source_batch_id
    where f.workspace_id = p_workspace and f.installation_id = p_installation and f.installation_generation = p_generation
      and f.provider_connection_id = selected_connection and f.platform = p_provider and f.platform_account_id = selected_account
      and (p_provider = 'klaviyo' or f.canonical_reporting_account_id = selected_account) and f.business_date between p_start and p_end
      and f.retain_until > statement_timestamp() and
      (p_provider <> 'google_ads' or f.campaign_type in ('SHOPPING','PERFORMANCE_MAX'))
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

revoke all on function analytics.read_conversions_facts(uuid,bigint,bigint,date,date,text)
  from public, anon, authenticated, service_role, adstable_refresh_coordinator;
do $permissions$
begin
  if to_regrole('adstable_refresh_dataset_runner') is not null then
    revoke all on function analytics.read_conversions_facts(uuid,bigint,bigint,date,date,text)
      from adstable_refresh_dataset_runner;
  end if;
end;
$permissions$;
grant execute on function analytics.read_conversions_facts(uuid,bigint,bigint,date,date,text)
  to adstable_runtime;
commit;
