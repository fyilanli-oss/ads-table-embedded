begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
set local role adstable_owner;

-- The private server supplies the installed-shop scope and selected Google account.
-- A Product row repeats the Channel's sales for display and is never additive.
create function analytics.read_google_search_conversions(
  p_workspace uuid, p_installation bigint, p_generation bigint,
  p_connection uuid, p_account text, p_start date, p_end date
) returns table (
  campaign_id text, campaign_name text, ad_group_id text, ad_group_name text,
  currency text, source_timezone text, coverage text, row_level text, product text,
  counts_toward_total boolean, spend text, purchase text, sales text, roas text
)
language plpgsql stable security definer set search_path = '' as $reader$
begin
  if p_start is null or p_end is null or not isfinite(p_start) or not isfinite(p_end)
    or p_end < p_start or p_end - p_start >= 90 then
    raise exception 'SEARCH_CONVERSIONS_RANGE_INVALID' using errcode = '22023';
  end if;
  if p_connection is null or p_account is null or p_account !~ '^[1-9][0-9]{0,29}$' then
    raise exception 'SEARCH_CONVERSIONS_ACCOUNT_INVALID' using errcode = '22023';
  end if;
  if not exists (
    select 1 from shopify.installations i join app.workspaces w on w.id = i.workspace_id
    where i.workspace_id = p_workspace and i.id = p_installation
      and i.install_generation = p_generation and i.status = 'active' and w.status = 'active'
  ) or exists (
    select 1 from privacy.deletion_runs d
    where d.workspace_id = p_workspace and d.install_generation = p_generation
      and d.status in ('pending','running','failed')
  ) then
    raise exception 'SEARCH_CONVERSIONS_SCOPE_UNAVAILABLE' using errcode = '42501';
  end if;

  return query
  with channel as (
    select f.root_entity_id as campaign, f.parent_entity_id as ad_group,
      case when min(f.root_entity_name) = max(f.root_entity_name) then min(f.root_entity_name) end as campaign_label,
      case when min(f.parent_entity_name) = max(f.parent_entity_name) then min(f.parent_entity_name) end as ad_group_label,
      f.source_currency as money, f.source_timezone as zone,
      bool_and(f.source_completeness = 'complete' and b.source_state = 'complete') as complete,
      case when count(f.spend_value) = count(*) then sum(f.spend_value) end as cost,
      case when count(f.purchase) = count(*) then sum(f.purchase) end as orders,
      case when count(f.purchase_value) = count(*) then sum(f.purchase_value) end as revenue
    from analytics.pd_facts f
    join evidence.source_batches b on (b.workspace_id, b.installation_id, b.installation_generation, b.id) =
      (f.workspace_id, f.installation_id, f.installation_generation, f.source_batch_id)
    where f.workspace_id = p_workspace and f.installation_id = p_installation
      and f.installation_generation = p_generation and f.provider_connection_id = p_connection
      and f.platform = 'google_ads' and f.platform_account_id = p_account
      and f.canonical_reporting_account_id = p_account
      and f.business_date between p_start and p_end and f.retain_until > statement_timestamp()
      and f.campaign_type = 'SEARCH' and f.entity_type = 'ad' and f.root_entity_type = 'campaign'
      and f.parent_entity_type = 'ad_group' and f.root_entity_id is not null and f.parent_entity_id is not null
      and f.reporting_scope->>'conversion_scope' = 'normal'
      and f.reporting_scope->>'time_basis' = 'native_query_business_date'
      and b.primary_source = 'google_ads' and b.storage_state = 'committed' and b.handoff_state = 'consumed'
      and b.retain_until > statement_timestamp()
      and b.manifest->'privacyRedacted' is distinct from 'true'::jsonb
      and not (b.manifest ? 'datasetReconciliationMismatch')
    group by f.root_entity_id, f.parent_entity_id, f.source_currency, f.source_timezone
  )
  select c.campaign, c.campaign_label, c.ad_group, c.ad_group_label, c.money, c.zone,
    case when c.complete and c.money is not null and c.zone is not null
      and c.cost is not null and c.orders is not null and c.revenue is not null
      then 'complete' else 'partial' end,
    row.level, row.product_label, row.additive,
    case when row.additive then c.cost::text end, c.orders::text, c.revenue::text,
    case when row.additive and c.complete and c.money is not null and c.zone is not null and c.cost > 0
      then round(c.revenue / c.cost, 6)::text end
  from channel c
  cross join (values ('channel'::text, null::text, true), ('product', 'Unknown', false))
    as row(level, product_label, additive)
  order by c.campaign, c.ad_group, c.money, c.zone, row.additive desc;
end;
$reader$;

revoke all on function analytics.read_google_search_conversions(uuid,bigint,bigint,uuid,text,date,date)
  from public, anon, authenticated, service_role, adstable_refresh_coordinator;
do $permissions$
begin
  if to_regrole('adstable_refresh_dataset_runner') is not null then
    revoke all on function analytics.read_google_search_conversions(uuid,bigint,bigint,uuid,text,date,date)
      from adstable_refresh_dataset_runner;
  end if;
end;
$permissions$;
grant execute on function analytics.read_google_search_conversions(uuid,bigint,bigint,uuid,text,date,date)
  to adstable_runtime;

commit;
