-- Prepared for isolated replay after the Google Search Contribution reader.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
set local role adstable_owner;

-- A current same-store verification supports native Shopify Ordered Product
-- reporting independently of the canonical identity mapping registry.
alter table analytics.cpd_product_sales_facts add constraint klaviyo_sale_shopify_product_valid check (
  not (product_context ? 'shopify_sale_product') or coalesce((
    platform = 'klaviyo' and source_completeness = 'complete'
    and source_identity->>'kind' = 'event' and source_identity->>'namespace' = 'ordered_product'
    and jsonb_typeof(product_context->'shopify_sale_product') = 'object'
    and (product_context->'shopify_sale_product') ?& array['product_id','variant_id']
    and (product_context->'shopify_sale_product') - 'product_id' - 'variant_id' = '{}'::jsonb
    and jsonb_typeof(product_context->'shopify_sale_product'->'product_id') = 'string'
    and product_context->'shopify_sale_product'->>'product_id' ~ '^[1-9][0-9]{0,19}$'
    and product_context->'shopify_sale_product'->>'product_id' = native_sold_product_id
    and product_context->'product_id' = product_context->'shopify_sale_product'->'product_id'
    and product_context->'variant_id' = product_context->'shopify_sale_product'->'variant_id'
    and (product_context->'shopify_sale_product'->'variant_id' = 'null'::jsonb or
      (jsonb_typeof(product_context->'shopify_sale_product'->'variant_id') = 'string'
        and product_context->'shopify_sale_product'->>'variant_id' ~ '^[1-9][0-9]{0,19}$'))
  ),false)
);

-- A report loader reads one verified publication, including every source
-- batch in its receipt. A missing publication has a distinct result from an empty one.
create or replace function analytics.read_shopify_report_dataset(
  p_workspace uuid, p_installation bigint, p_generation bigint, p_shop text,
  p_provider text, p_connection uuid, p_account text, p_day date, p_timezone text,
  p_operation uuid, p_digest text, p_batches jsonb, p_revision integer
) returns jsonb language plpgsql stable security invoker set search_path = '' as $fn$
declare
  anchor bigint;
  receipt jsonb;
  bound_authority jsonb;
  source_ids bigint[];
  source_count bigint;
  matched_rows bigint;
  day_rows bigint;
  sales jsonb;
  placements jsonb;
  channel_sales jsonb;
  search_channel_sales jsonb;
begin
  if p_digest is null or p_digest !~ '^[a-f0-9]{64}$' or p_day is null or not isfinite(p_day)
    or p_provider is null or p_provider not in ('google_ads','meta','klaviyo')
    or p_revision is null or p_revision not in (1, 2)
    or jsonb_typeof(p_batches) is distinct from 'array' then return null; end if;
  if not exists (
    select 1 from shopify.installations i join app.workspaces w on w.id = i.workspace_id
    where i.id = p_installation and i.workspace_id = p_workspace and i.install_generation = p_generation
      and i.shop_id = p_shop and i.status = 'active' and w.status = 'active'
  ) or exists (
    select 1 from privacy.deletion_runs d where d.workspace_id = p_workspace and d.install_generation = p_generation
      and d.status in ('pending','running','failed')
  ) then return null; end if;

  select b.id, r.receipt, b.authority into anchor, receipt, bound_authority
  from evidence.source_batches b cross join lateral (select case p_provider
    when 'google_ads' then coalesce(b.manifest->'googleDailyReceipt', b.manifest->'datasetReconciliation')
    when 'klaviyo' then coalesce(b.manifest->'klaviyoDailyReceipt', b.manifest->'datasetReconciliation')
    when 'meta' then b.manifest->'datasetReconciliation' end as receipt) r
  where b.workspace_id = p_workspace and b.installation_id = p_installation and b.installation_generation = p_generation
    and b.primary_source = p_provider and b.shop_id = p_shop and b.authority->>'accountId' = p_account
    and b.authority->>'connectionId' = p_connection::text and b.handoff_receipt = p_digest
    and r.receipt->>'digest' = p_digest and r.receipt->>'operationId' = p_operation::text
    and r.receipt->>'businessDate' = to_char(p_day,'YYYY-MM-DD') and r.receipt->>'timeZone' = p_timezone
    and r.receipt->>'status' = 'consumed' and r.receipt->>'comparison' = 'matched' and r.receipt->>'revision' = p_revision::text
    and r.receipt->'consumerReceipt' = 'true'::jsonb and r.receipt->'checkpointAdvanced' = 'true'::jsonb
    and r.receipt->'batchIds' = p_batches and not (b.manifest ? 'datasetSupersededBy')
  order by b.id limit 1;
  if not found or jsonb_typeof(receipt->'rowCount') is distinct from 'number' then return null; end if;

  select array_agg(value::bigint order by value::bigint) into source_ids from jsonb_array_elements_text(receipt->'batchIds');
  if not coalesce(anchor = any(source_ids),false) then return null; end if;
  select count(*) into source_count from evidence.source_batches s
  where s.workspace_id = p_workspace and s.installation_id = p_installation and s.installation_generation = p_generation
    and s.id = any(source_ids) and s.shop_id = p_shop and s.primary_source = p_provider and s.authority = bound_authority
    and s.storage_state = 'committed' and s.handoff_state = 'consumed' and s.handoff_receipt = p_digest
    and s.retain_until > statement_timestamp() and s.manifest->'privacyRedacted' is distinct from 'true'::jsonb
    and not (s.manifest ? 'datasetSupersededBy');
  if source_count <> cardinality(source_ids) then return null; end if;

  -- The receipt covers account, product-performance and product-sale facts.
  -- Verify membership for the whole day's publication before returning only the necessary fields.
  select count(*), count(*) filter (where fact.source_batch_id = any(source_ids)
    and fact.source_timezone = p_timezone and fact.retain_until > statement_timestamp())
  into day_rows, matched_rows
  from (
    select source_batch_id, source_timezone, retain_until from analytics.pd_facts f
    where f.workspace_id = p_workspace and f.installation_id = p_installation and f.installation_generation = p_generation
      and f.platform = p_provider and f.provider_connection_id = p_connection and f.platform_account_id = p_account and f.business_date = p_day
    union all
    select source_batch_id, source_timezone, retain_until from analytics.cpd_product_performance_facts f
    where f.workspace_id = p_workspace and f.installation_id = p_installation and f.installation_generation = p_generation
      and f.platform = p_provider and f.provider_connection_id = p_connection and f.platform_account_id = p_account and f.business_date = p_day
    union all
    select source_batch_id, source_timezone, retain_until from analytics.cpd_product_sales_facts f
    where f.workspace_id = p_workspace and f.installation_id = p_installation and f.installation_generation = p_generation
      and f.platform = p_provider and f.provider_connection_id = p_connection and f.platform_account_id = p_account and f.business_date = p_day
  ) fact;
  if day_rows <> matched_rows or matched_rows <> (receipt->>'rowCount')::bigint then return null; end if;

  -- A Sales-only Channel is complete only when all its ad facts carry
  -- explicit day-bound source evidence. A missing product row is never evidence.
  with ad_facts as (
    select f.*,
      case when p_provider = 'google_ads' then 'ad_group' else 'ad' end as report_channel_type,
      case when p_provider = 'google_ads' then f.parent_entity_id else f.entity_id end as report_channel_id,
      case when p_provider = 'google_ads' then 'google_ad_product_data'
        else 'meta_ad_configuration' end as expected_catalog_basis
    from analytics.pd_facts f
    where f.workspace_id = p_workspace and f.installation_id = p_installation
      and f.installation_generation = p_generation and f.platform = p_provider
      and f.provider_connection_id = p_connection and f.platform_account_id = p_account
      and f.canonical_reporting_account_id = p_account
      and f.business_date = p_day and f.source_batch_id = any(source_ids)
      and f.reporting_scope->>'conversion_scope' = 'normal'
      and f.reporting_scope->>'time_basis' = 'native_query_business_date'
      and f.entity_type = 'ad' and f.root_entity_type is not null and f.root_entity_id is not null
      and (p_provider = 'meta' or (p_provider = 'google_ads' and f.campaign_type = 'SEARCH'
        and f.parent_entity_type = 'ad_group' and f.parent_entity_id is not null))
  ), eligible_channels as (
    select f.root_entity_type, f.root_entity_id, min(f.root_entity_name) as campaign_name,
      f.report_channel_type, f.report_channel_id, f.expected_catalog_basis,
      min(f.source_currency) as currency, sum(f.purchase_value) as sales_value
    from ad_facts f
    group by f.root_entity_type, f.root_entity_id, f.report_channel_type, f.report_channel_id,
      f.expected_catalog_basis
    having count(distinct f.source_currency) = 1 and bool_and(coalesce(
      f.source_completeness = 'complete' and f.source_currency is not null and f.purchase_value is not null
      and f.metric_support->>'purchase_value' = 'supported'
      and f.observation_state->>'purchase_value' = 'present'
      and (p_provider = 'google_ads' or (f.provenance->'catalog_evidence'->>'basis' = f.expected_catalog_basis
      and f.provenance->'catalog_evidence'->>'businessDate' = to_char(p_day,'YYYY-MM-DD')
      and f.provenance->'catalog_evidence'->'usesProductCatalog' = 'false'::jsonb)),
      false))
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'campaignId', c.root_entity_id, 'campaignType', c.root_entity_type, 'campaignName', c.campaign_name,
    'channelId', c.report_channel_id, 'channelType', c.report_channel_type,
    'sourceCompleteness', 'complete', 'currency', c.currency, 'salesValue', c.sales_value::text,
    'catalogEvidence', jsonb_build_object('basis', c.expected_catalog_basis, 'businessDate', to_char(p_day,'YYYY-MM-DD'), 'usesProductCatalog', false)
  ) order by c.root_entity_type, c.root_entity_id, c.report_channel_type, c.report_channel_id)
  filter (where p_provider = 'meta' and not exists (
    select 1 from analytics.cpd_product_performance_facts f
    where f.workspace_id = p_workspace and f.installation_id = p_installation
      and f.installation_generation = p_generation and f.platform = p_provider
      and f.provider_connection_id = p_connection and f.platform_account_id = p_account
      and f.business_date = p_day and f.source_batch_id = any(source_ids)
      and f.root_entity_type = c.root_entity_type and f.root_entity_id = c.root_entity_id
      and f.channel_resolution = 'verified' and f.channel_type = c.report_channel_type
      and f.channel_id = c.report_channel_id and f.native_product_id is not null
  )), '[]'::jsonb),
  coalesce(jsonb_agg(jsonb_build_object(
    'campaignId', c.root_entity_id, 'campaignType', c.root_entity_type, 'campaignName', c.campaign_name,
    'channelId', c.report_channel_id, 'channelType', c.report_channel_type,
    'sourceCompleteness', 'complete', 'currency', c.currency, 'salesValue', c.sales_value::text
  ) order by c.root_entity_type, c.root_entity_id, c.report_channel_type, c.report_channel_id)
  filter (where p_provider = 'google_ads'), '[]'::jsonb)
  into channel_sales, search_channel_sales from eligible_channels c;

  select coalesce(jsonb_agg(jsonb_build_object(
    'rowKey',f.native_key_hash,'campaignId',f.root_entity_id,'campaignType',f.root_entity_type,'campaignName',f.root_entity_name,
    'channelId',f.channel_id,'channelType',f.channel_type,'channelResolution',f.channel_resolution,
    'advertisedProductId',advertised.shopify_product_id,'soldProductId',coalesce(sold.shopify_product_id,verified.product_id),
    'advertisedMappingMissing',advertised.id is null
      and (f.advertised_product_mapping_id is not null or f.native_advertised_product_id is not null),
    'soldMappingMissing',sold.id is null and verified.product_id is null,
    'salesRole',f.sales_role,'sourceCompleteness',f.source_completeness,
    'salesQuantity',f.sales_quantity::text,'salesValue',f.sales_value::text,'currency',f.source_currency,
    'quantitySupport',f.metric_support->>'sales_quantity','quantityObservation',f.observation_state->>'sales_quantity',
    'valueSupport',f.metric_support->>'sales_value','valueObservation',f.observation_state->>'sales_value')
    || case when f.platform = 'meta' and f.native_sales_metrics ? 'meta_purchase_event_count'
      then jsonb_build_object('purchaseEvents', f.native_sales_metrics->>'meta_purchase_event_count')
      else '{}'::jsonb end
    order by f.native_key_hash),'[]'::jsonb) into sales
  from analytics.cpd_product_sales_facts f
  left join identity.product_identity_mappings advertised on advertised.id = f.advertised_product_mapping_id
    and advertised.workspace_id = f.workspace_id and advertised.installation_id = f.installation_id
    and advertised.installation_generation = f.installation_generation and advertised.mapping_state = 'verified'
    and advertised.retain_until > statement_timestamp()
  left join identity.product_identity_mappings sold on sold.id = f.sold_product_mapping_id
    and sold.workspace_id = f.workspace_id and sold.installation_id = f.installation_id
    and sold.installation_generation = f.installation_generation and sold.mapping_state = 'verified'
    and sold.retain_until > statement_timestamp()
  cross join lateral (select case when f.platform = 'klaviyo' and f.source_completeness = 'complete'
    and f.sold_product_mapping_id is null and f.product_context ? 'shopify_sale_product'
    then 'gid://shopify/Product/' || (f.product_context->'shopify_sale_product'->>'product_id') end as product_id) verified
  where f.workspace_id = p_workspace and f.installation_id = p_installation and f.installation_generation = p_generation
    and f.platform = p_provider and f.provider_connection_id = p_connection and f.platform_account_id = p_account
    and f.business_date = p_day and f.source_batch_id = any(source_ids);

  select coalesce(jsonb_agg(to_jsonb(p) order by p."campaignType",p."campaignId",p."channelType",p."channelId",p."productId"),'[]'::jsonb)
    into placements from (
      select distinct f.root_entity_type as "campaignType", f.root_entity_id as "campaignId", f.root_entity_name as "campaignName",
        f.channel_type as "channelType", f.channel_id as "channelId", m.shopify_product_id as "productId"
      from analytics.cpd_product_performance_facts f
      join identity.product_identity_mappings m on m.id = f.product_mapping_id and m.workspace_id = f.workspace_id
        and m.installation_id = f.installation_id and m.installation_generation = f.installation_generation
        and m.mapping_state = 'verified' and m.retain_until > statement_timestamp()
      where f.workspace_id = p_workspace and f.installation_id = p_installation and f.installation_generation = p_generation
        and f.platform = p_provider and f.provider_connection_id = p_connection and f.platform_account_id = p_account
        and f.business_date = p_day and f.source_batch_id = any(source_ids)
        and f.channel_resolution = 'verified' and f.source_completeness = 'complete' and f.impression > 0
    ) p;

  return jsonb_build_object('publicationKey',p_digest,'sourceBatchId',anchor::text,'businessDate',p_day,
    'provider',p_provider,'accountId',p_account,'sales',sales,'placements',placements,'channelSales',channel_sales,'searchChannelSales',search_channel_sales);
end;
$fn$;

revoke all on function analytics.read_shopify_report_dataset(uuid,bigint,bigint,text,text,uuid,text,date,text,uuid,text,jsonb,integer)
  from public, anon, authenticated, service_role, adstable_runtime, adstable_refresh_coordinator, adstable_refresh_dataset_runner;

commit;
