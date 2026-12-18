begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
set local role adstable_owner;

alter table analytics.cpd_product_sales_facts add constraint klaviyo_open_send_date_valid check (
  not (native_sales_metrics ? 'klaviyo_open_send_date') or coalesce((
    platform = 'klaviyo' and channel_resolution = 'unresolved'
    and native_sales_metrics ? 'klaviyo_open_sale'
    and jsonb_typeof(native_sales_metrics->'klaviyo_open_send_date') = 'string'
    and native_sales_metrics->>'klaviyo_open_send_date' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    and (native_sales_metrics->>'klaviyo_open_send_date')::date <= business_date
  ), false)
);

create or replace function analytics.read_conversions_facts(
  p_workspace uuid, p_installation bigint, p_generation bigint, p_start date, p_end date, p_provider text
) returns jsonb language plpgsql stable security definer set search_path = '' as $reader$
declare
  selected_connection uuid;
  selected_account text;
  facts jsonb;
  channel_intent jsonb;
  klaviyo_clicks jsonb;
  klaviyo_intent_clicks jsonb;
  klaviyo_open_purchases jsonb;
  klaviyo_product_intent jsonb;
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
    select b.id, b.manifest->'googleDatasetRead'->>'reportPlan' as google_plan from evidence.source_batches b
    where b.workspace_id = p_workspace and b.installation_id = p_installation
      and b.installation_generation = p_generation and b.primary_source = p_provider
      and b.authority->>'connectionId' = selected_connection::text and b.authority->>'accountId' = selected_account
      and b.storage_state = 'committed' and b.handoff_state = 'consumed'
      and b.retain_until > statement_timestamp() and b.manifest->'privacyRedacted' is distinct from 'true'::jsonb
      and not (b.manifest ?| array['datasetReconciliationMismatch','datasetSupersededBy'])
  ), scoped_performance as not materialized (
    select f.*
    from analytics.pd_facts f join available b on b.id = f.source_batch_id
    where f.workspace_id = p_workspace and f.installation_id = p_installation and f.installation_generation = p_generation
      and f.provider_connection_id = selected_connection and f.platform = p_provider and f.platform_account_id = selected_account
      and (p_provider = 'klaviyo' or f.canonical_reporting_account_id = selected_account)
      and f.retain_until > statement_timestamp()
      and f.reporting_scope->>'conversion_scope' = 'normal'
      and f.reporting_scope->>'time_basis' = 'native_query_business_date'
  ), native_performance as not materialized (
    select * from scoped_performance where business_date between p_start and p_end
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
      estimated.amount as klaviyo_monthly_estimate,
      case when f.source_completeness = 'complete' and p_provider <> 'klaviyo'
        then f.provenance->'catalog_evidence' end as catalog_evidence,
      null::jsonb as intent_counts, null::text as pmax_spend_asset_group_id, null::text as pmax_purchase_asset_group_id, false as pmax_purchase_report, null::text as pmax_click_asset_group_id,
      case when p_provider = 'klaviyo' then f.reporting_scope->'native_breakdowns'->>'provider_medium' end as klaviyo_medium
    from native_performance f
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
    where ((p_provider = 'google_ads' and f.campaign_type = 'SEARCH' and f.entity_type = 'ad'
          and f.parent_entity_type = 'ad_group' and f.root_entity_id is not null and f.parent_entity_id is not null)
        or (p_provider = 'meta' and f.entity_type = 'ad')
        or (p_provider = 'klaviyo' and f.entity_type in ('campaign_message','flow_message')))
    union all
    select 'cpd_product_performance_facts', f.platform, f.business_date, coalesce(f.campaign_type,f.root_entity_type), f.root_entity_id, f.root_entity_name,
      f.channel_id, f.channel_type, f.channel_resolution, f.native_product_id, null, f.product_context,
      f.source_currency, f.source_timezone, f.source_completeness, f.spend_value::text, null, null,
      f.click::text, null, null, null, f.provenance->'catalog_evidence',
      case when p_provider = 'google_ads' and
        f.extension_schema_version = 'eo07a-google-product-intent-v1' then f.metric_extensions ||
          case when f.provenance ? 'pmax_intent_asset_group'
            then jsonb_build_object('asset_group_id', f.provenance->'pmax_intent_asset_group'->>'channelId')
            else '{}'::jsonb end end,
      case when p_provider = 'google_ads' and f.campaign_type = 'PERFORMANCE_MAX' and f.source_completeness = 'complete'
        then f.provenance->'pmax_spend_asset_group'->>'channelId' end,
      case when p_provider = 'google_ads' and f.campaign_type = 'PERFORMANCE_MAX'
        then f.provenance->'pmax_purchase_asset_group'->>'channelId' end,
      coalesce(p_provider = 'google_ads' and f.campaign_type = 'PERFORMANCE_MAX'
        and b.google_plan = 'google-daily-product-purchase-v3',false),
      case when p_provider = 'google_ads' and f.campaign_type = 'PERFORMANCE_MAX' and f.source_completeness = 'complete'
        then f.provenance->'pmax_click_asset_group'->>'channelId' end, null::text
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
      null, case when p_provider <> 'meta' then f.sales_quantity::text end, null, null, f.provenance->'catalog_evidence',
      case when p_provider = 'klaviyo' then jsonb_strip_nulls(jsonb_build_object(
        'purchase', case when f.source_completeness = 'complete' and f.channel_resolution = 'verified'
          and f.channel_type in ('campaign_message','flow_message') and f.native_sold_product_id is not null
          then f.native_sales_metrics->>'klaviyo_purchase_event_count' end,
        'open_sale', f.native_sales_metrics->'klaviyo_open_sale',
        'open_purchase', case when f.native_sales_metrics->'klaviyo_open_purchase' = f.native_sales_metrics->'klaviyo_open_sale' then '1' end,
        'send_date', attribution.send_day,
        'conversion_in_range', coalesce(attribution.send_day,f.business_date) between p_start and p_end,
        'action_in_range', f.business_date between p_start and p_end,
        'attribution_reason', f.sales_role_evidence->>'reason'
      )) end, null::text, null::text, false, null::text, null::text
    from analytics.cpd_product_sales_facts f join available b on b.id = f.source_batch_id
    cross join lateral (select case when f.platform = 'klaviyo' then
      coalesce(f.native_sales_metrics->>'klaviyo_open_send_date',f.native_sales_metrics->>'klaviyo_intent_send_date')::date
      end as send_day) attribution
    where f.workspace_id = p_workspace and f.installation_id = p_installation and f.installation_generation = p_generation
      and f.provider_connection_id = selected_connection and f.platform = p_provider and f.platform_account_id = selected_account
      and (p_provider = 'klaviyo' or f.canonical_reporting_account_id = selected_account)
      and (f.business_date between p_start and p_end or attribution.send_day between p_start and p_end)
      and (p_provider <> 'klaviyo' or f.sales_role_evidence->>'reason' is distinct from 'attribution_not_observed')
      and f.retain_until > statement_timestamp() and
      (p_provider <> 'google_ads' or f.campaign_type in ('SHOPPING','PERFORMANCE_MAX')
        or (f.campaign_type = 'SEARCH' and f.channel_type = 'ad_group' and f.channel_resolution = 'verified'
          and f.source_completeness = 'complete' and f.native_sold_product_id is not null
          and f.source_identity->'native'->>'campaign_id' = f.root_entity_id
          and f.source_identity->'native'->>'ad_group_id' = f.channel_id
          and exists (
            select 1 from evidence.source_pages p
            join lateral jsonb_array_elements(f.provenance->'sources') s on s->>'page_id' = p.id::text
              and s->>'batch_id' = p.batch_id::text
            where p.batch_id = f.source_batch_id and p.workspace_id = f.workspace_id
              and p.installation_id = f.installation_id and p.installation_generation = f.installation_generation
              and p.origin = 'google_ads' and p.family = 'search_cart_data_product_sales_daily'
          )))
      and f.reporting_scope->>'conversion_scope' = 'normal'
      and f.reporting_scope->>'time_basis' = 'native_query_business_date'
  ), intent_for_report as (
    select 'channel_intent'::text as table_name, f.business_date, coalesce(f.campaign_type,f.root_entity_type) as campaign_type,
      f.root_entity_id, f.root_entity_name,
      case when p_provider = 'google_ads' and f.campaign_type = 'SEARCH' then f.parent_entity_id else f.entity_id end as channel_id,
      case when p_provider = 'google_ads' and f.campaign_type = 'SEARCH' then f.parent_entity_name else f.entity_name end as channel_name,
      case when p_provider = 'google_ads' and f.campaign_type = 'SEARCH' then 'ad_group' else f.entity_type end as channel_type,
      f.source_currency, f.source_timezone, f.source_completeness,
      f.ad_click::text as click, f.add_to_cart::text as add_to_cart, f.checkout::text as checkout, f.purchase::text as purchase
    from native_performance f
    where f.root_entity_id is not null and (
      (p_provider = 'meta' and f.entity_type = 'ad' and f.entity_id is not null)
      or (p_provider = 'klaviyo' and f.entity_type in ('campaign_message','flow_message')
        and f.entity_id is not null)
      or (p_provider = 'google_ads' and (
        (f.campaign_type = 'SEARCH' and f.entity_type = 'ad' and f.parent_entity_type = 'ad_group' and f.parent_entity_id is not null)
        or (f.campaign_type = 'SHOPPING' and f.entity_type = 'ad_group' and f.entity_id is not null)
        or (f.campaign_type = 'PERFORMANCE_MAX' and f.entity_type = 'asset_group' and f.entity_id is not null)
      ))
    )
  ), scoped_klaviyo_clicks as not materialized (
    select f.business_date, f.source_currency, f.source_timezone, f.metric_extensions->'rows' as rows,
      coalesce(f.reporting_scope->'native_breakdowns'->>'provider_medium','email') as klaviyo_medium,
      case when f.source_completeness = 'complete' and f.metric_extensions->>'coverage' = 'complete'
        then 'complete' else 'partial' end as coverage
    from analytics.pd_facts f join available b on b.id = f.source_batch_id
    where p_provider = 'klaviyo' and f.platform = 'klaviyo'
      and f.workspace_id = p_workspace and f.installation_id = p_installation and f.installation_generation = p_generation
      and f.provider_connection_id = selected_connection and f.platform_account_id = selected_account
      and f.business_date >= p_start and f.retain_until > statement_timestamp()
      and f.entity_type = 'klaviyo_link_clicks'
      and f.reporting_scope->>'conversion_scope' = 'klaviyo_click_evidence'
      and f.extension_schema_version = 'eo07a-klaviyo-send-day-clicks-v1'
  ), klaviyo_clicks_for_report as (
    select 'klaviyo_link_clicks'::text as table_name, f.business_date, f.source_currency, f.source_timezone, f.coverage, f.klaviyo_medium,
      coalesce((
        select jsonb_agg(jsonb_build_object('sendDate', click.value->>'sendDate',
          'messageId', click.value->>'messageId', 'productId', click.value->>'productId', 'clicks', click.value->>'clicks'))
        from jsonb_array_elements(f.rows) as click(value)
        where click.value->>'sendDate' is null or (click.value->>'sendDate')::date between p_start and p_end
      ), '[]'::jsonb) as rows
    from scoped_klaviyo_clicks f
  ), klaviyo_intent_clicks_for_report as (
    select 'klaviyo_product_intent_clicks'::text as table_name, f.business_date, f.source_currency, f.source_timezone,
      f.coverage, f.klaviyo_medium, coalesce((
        select jsonb_agg(jsonb_build_object('campaignType', m.campaign_type, 'campaignId', m.campaign_id,
          'campaign', m.campaign_name, 'messageId', click.value->>'messageId', 'channel', m.message_name,
          'productId', click.value->>'productId', 'clicks', click.value->>'clicks'))
        from jsonb_array_elements(f.rows) as click(value)
        cross join lateral (
          select min(p.root_entity_type) as campaign_type, min(p.root_entity_id) as campaign_id,
            min(p.root_entity_name) as campaign_name, min(p.entity_name) as message_name
          from scoped_performance p
          where p.business_date = (click.value->>'sendDate')::date and p.entity_id = click.value->>'messageId'
            and p.entity_type in ('campaign_message','flow_message') and p.root_entity_type in ('campaign','flow')
            and p.root_entity_id is not null and p.source_completeness = 'complete'
            and p.reporting_scope->'native_breakdowns'->>'provider_medium' = f.klaviyo_medium
            and p.source_currency = f.source_currency and p.source_timezone = f.source_timezone
          having count(distinct (p.root_entity_type, p.root_entity_id)) = 1
        ) m
        where click.value->>'clickDate' = f.business_date::text and click.value->>'productId' is not null
      ), '[]'::jsonb) as rows
    from scoped_klaviyo_clicks f
    where f.business_date between p_start and p_end
  ), klaviyo_product_intent_for_report as (
    select 'klaviyo_product_intent_events'::text as table_name,
      f.business_date, f.source_currency, f.source_timezone,
      f.metric_extensions->>'metric' as metric, f.metric_extensions->'rows' as rows
    from analytics.pd_facts f join available b on b.id = f.source_batch_id
    where p_provider = 'klaviyo' and f.platform = 'klaviyo'
      and f.workspace_id = p_workspace and f.installation_id = p_installation and f.installation_generation = p_generation
      and f.provider_connection_id = selected_connection and f.platform_account_id = selected_account
      and f.business_date between p_start and p_end and f.retain_until > statement_timestamp()
      and f.source_completeness = 'complete' and f.entity_type = 'klaviyo_product_intent_events'
      and f.reporting_scope->>'conversion_scope' = 'klaviyo_product_intent'
      and f.extension_schema_version = 'eo07a-klaviyo-product-intent-v1'
  ), klaviyo_open_purchases_for_report as (
    select 'klaviyo_open_purchase'::text as table_name, f.business_date, f.source_currency, f.source_timezone,
      f.native_sales_metrics->'klaviyo_open_purchase'->>'campaignId' as campaign_id,
      f.native_sales_metrics->'klaviyo_open_purchase'->>'messageId' as channel_id, f.native_sold_product_id as product_id
    from analytics.cpd_product_sales_facts f join available b on b.id=f.source_batch_id
    where p_provider='klaviyo' and f.platform='klaviyo'
      and f.workspace_id=p_workspace and f.installation_id=p_installation and f.installation_generation=p_generation
      and f.provider_connection_id=selected_connection and f.platform_account_id=selected_account
      and f.business_date between p_start and p_end and f.retain_until>statement_timestamp()
      and f.source_completeness='complete' and f.channel_resolution='unresolved' and f.native_sold_product_id is not null
      and f.reporting_scope->>'conversion_scope'='normal'
      and f.reporting_scope->>'time_basis'='native_query_business_date'
      and f.native_sales_metrics ? 'klaviyo_open_purchase'
  )
  select (select coalesce(jsonb_agg(to_jsonb(row)), '[]'::jsonb) from (select * from facts_for_report limit 20001) row),
    (select coalesce(jsonb_agg(to_jsonb(row)), '[]'::jsonb) from (select * from intent_for_report limit 20001) row),
    (select coalesce(jsonb_agg(to_jsonb(row)), '[]'::jsonb) from (select * from klaviyo_clicks_for_report limit 20001) row),
    (select coalesce(jsonb_agg(to_jsonb(row)), '[]'::jsonb) from (select * from klaviyo_product_intent_for_report limit 20001) row),
    (select coalesce(jsonb_agg(to_jsonb(row)), '[]'::jsonb) from (select * from klaviyo_intent_clicks_for_report limit 20001) row),
    (select coalesce(jsonb_agg(to_jsonb(row)), '[]'::jsonb) from (select * from klaviyo_open_purchases_for_report limit 20001) row)
  into facts, channel_intent, klaviyo_clicks, klaviyo_product_intent, klaviyo_intent_clicks, klaviyo_open_purchases;
  if jsonb_array_length(facts) > 20000 then
    raise exception 'GOOGLE_CONVERSIONS_TOO_MANY_FACTS' using errcode = '54000';
  end if;
  if jsonb_array_length(channel_intent) > 20000 then
    channel_intent := '[{"table_name":"channel_intent_range_too_wide"}]'::jsonb;
  end if;
  if jsonb_array_length(klaviyo_clicks) > 20000 or (
    select coalesce(sum(jsonb_array_length(x.value->'rows')), 0) from jsonb_array_elements(klaviyo_clicks) as x(value)
  ) > 20000 then
    klaviyo_clicks := '[]'::jsonb;
  end if;
  if jsonb_array_length(klaviyo_product_intent) > 20000 or (
    select coalesce(sum(jsonb_array_length(x.value->'rows')), 0) from jsonb_array_elements(klaviyo_product_intent) as x(value)
  ) > 20000 then
    klaviyo_product_intent := '[]'::jsonb;
  end if;
  if jsonb_array_length(klaviyo_intent_clicks) > 20000 or (
    select coalesce(sum(jsonb_array_length(x.value->'rows')), 0) from jsonb_array_elements(klaviyo_intent_clicks) as x(value)
  ) > 20000 then
    klaviyo_intent_clicks := '[]'::jsonb;
  end if;
  if jsonb_array_length(klaviyo_open_purchases) > 20000 then
    klaviyo_open_purchases := '[]'::jsonb;
  end if;
  return facts || channel_intent || klaviyo_clicks || klaviyo_product_intent || klaviyo_intent_clicks || klaviyo_open_purchases;
end;
$reader$;

comment on function analytics.read_conversions_facts(uuid,bigint,bigint,date,date,text) is 'eo07a-pmax-intent-asset-group-v1';

commit;
