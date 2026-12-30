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
    and (product_context->'shopify_sale_product') - 'product_id' - 'variant_id' - 'product_title' = '{}'::jsonb
    and (not (product_context->'shopify_sale_product' ? 'product_title') or (
      jsonb_typeof(product_context->'shopify_sale_product'->'product_title') = 'string'
      and length(trim(product_context->'shopify_sale_product'->>'product_title')) > 0
      and octet_length(product_context->'shopify_sale_product'->>'product_title') <= 128
      and product_context->'shopify_sale_product'->>'product_title' !~ '[[:cntrl:]]'))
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

-- Store the verified message on each open-attributed sale. Purchase counting
-- remains deduplicated separately by order and product.
alter table analytics.cpd_product_sales_facts add constraint klaviyo_open_sale_valid check (
  not (native_sales_metrics ? 'klaviyo_open_sale') or coalesce((
    platform = 'klaviyo' and source_completeness = 'complete' and channel_resolution = 'unresolved'
    and native_sold_product_id is not null
    and jsonb_typeof(native_sales_metrics->'klaviyo_open_sale') = 'object'
    and (native_sales_metrics->'klaviyo_open_sale') ?& array['campaignId','messageId']
    and (native_sales_metrics->'klaviyo_open_sale') - 'campaignId' - 'messageId' = '{}'::jsonb
    and jsonb_typeof(native_sales_metrics->'klaviyo_open_sale'->'campaignId') = 'string'
    and jsonb_typeof(native_sales_metrics->'klaviyo_open_sale'->'messageId') = 'string'
    and length(native_sales_metrics->'klaviyo_open_sale'->>'campaignId') between 1 and 256
    and native_sales_metrics->'klaviyo_open_sale'->>'campaignId' ~ '^[A-Za-z0-9_-]+$'
    and length(native_sales_metrics->'klaviyo_open_sale'->>'messageId') between 1 and 256
    and native_sales_metrics->'klaviyo_open_sale'->>'messageId' ~ '^[A-Za-z0-9_-]+$'
  ),false)
);

-- PostgreSQL ARE repetition bounds are at most 255. Preserve the existing
-- 256-character ID contract using a separate character-length check.
create or replace function analytics.validate_dataset_fact() returns trigger
language plpgsql security definer set search_path='' as $fn$
declare j jsonb:=to_jsonb(new); b evidence.source_batches%rowtype; o jsonb; ref jsonb; m identity.product_identity_mappings%rowtype;
 f analytics.fx_rates%rowtype; k text; keys text[]; expected jsonb; identity_kind text; native jsonb; all_complete boolean:=true; context jsonb; original_source jsonb; native_read jsonb; permit jsonb; catalog_proof jsonb; spend_proof jsonb;
begin
 if tg_op='UPDATE' then
  select coalesce(manifest->'datasetRevisionPermit',
    case new.platform when 'google_ads' then manifest->'googleDailyRevisionPermits'->(tg_table_name||':'||old.id::text)
     when 'meta' then manifest->'metaDailyRevisionPermits'->(tg_table_name||':'||old.id::text) end)
   into permit from evidence.source_batches where workspace_id=new.workspace_id and installation_id=new.installation_id
   and installation_generation=new.installation_generation and id=new.source_batch_id and storage_state='committed'
   and handoff_state='pending'
   and (source_state='complete' or (
    source_state='partial' and new.platform='google_ads' and primary_source='google_ads'
    and manifest->'googleDatasetRead' ? 'packageCount'
    and manifest->'googleDailyRevisionPermits'->(tg_table_name||':'||old.id::text)->'googleVerifiedPackage'=
      jsonb_build_object('jobId',new.provenance->'source_context'->>'job_id',
        'fence',new.provenance->'source_context'->>'fence',
        'window',new.provenance->'source_context'->'window')
    and manifest->'googleDatasetRead'->>'jobId'=new.provenance->'source_context'->>'job_id'
    and manifest->'googleDatasetRead'->>'fence'=new.provenance->'source_context'->>'fence'
    and manifest->'googleDatasetRead'->'window'=new.provenance->'source_context'->'window')
    or (source_state='partial' and new.platform='klaviyo' and primary_source='klaviyo'
      and analytics.klaviyo_staged_revision_allowed(authority,manifest->'klaviyoDatasetRead',
        manifest->'datasetRevisionPermit',j,tg_table_name)));
  if permit is null or permit->>'transactionId' is distinct from pg_catalog.txid_current()::text or permit->>'table' is distinct from tg_table_name
   or permit->>'id' is distinct from new.id::text or permit->>'fromRevision' is distinct from old.revision::text
   or permit->>'toRevision' is distinct from new.revision::text or new.revision<>old.revision+1
   or permit->>'before' is distinct from old.payload_digest or permit->>'after' is distinct from new.payload_digest
   or new.workspace_id is distinct from old.workspace_id or new.installation_id is distinct from old.installation_id
   or new.installation_generation is distinct from old.installation_generation or new.provider_connection_id is distinct from old.provider_connection_id
   or new.platform is distinct from old.platform or new.platform_account_id is distinct from old.platform_account_id
   or new.native_key_canonical is distinct from old.native_key_canonical or new.native_key_hash is distinct from old.native_key_hash
   or new.business_date is distinct from old.business_date or new.source_timezone is distinct from old.source_timezone or new.created_at is distinct from old.created_at
  then raise exception 'DATASET_REVISION_PROTOCOL_REQUIRED';end if;
 end if;
 select * into strict b from evidence.source_batches where workspace_id=new.workspace_id and installation_id=new.installation_id
 and installation_generation=new.installation_generation and id=new.source_batch_id for share;
 o:=b.authority; perform evidence.assert_source_owner(o);
 if o->>'provider'='shopify' or new.platform is distinct from o->>'provider' or new.platform_account_id is distinct from o->>'accountId'
 or new.provider_connection_id::text is distinct from o->>'connectionId'
 or new.retain_until>b.retain_until or new.retain_until<=clock_timestamp() then raise exception 'DATASET_OWNER_OR_POLICY_INVALID';end if;
 if new.platform<>'klaviyo' and new.canonical_reporting_account_id is distinct from o->>'accountId' then raise exception 'DATASET_ACCOUNT_INVALID';end if;
 if octet_length(analytics.dataset_json(j))>65536 or jsonb_typeof(new.provenance->'sources') is distinct from 'array'
 or jsonb_array_length(new.provenance->'sources') not between 1 and 32
 or (select count(*) from jsonb_object_keys(new.provenance))<>2+(case when new.provenance ? 'source_context' then 1 else 0 end)+(case when new.provenance ? 'reporting_currency' then 2 else 0 end)
   +(case when new.provenance ? 'catalog_evidence' then 1 else 0 end)
   +(case when new.provenance ? 'pmax_intent_asset_group' then 1 else 0 end)
   +(case when new.provenance ? 'pmax_spend_asset_group' then 1 else 0 end)
   +(case when new.provenance ? 'pmax_click_asset_group' then 1 else 0 end)
   +(case when new.provenance ? 'pmax_purchase_asset_group' then 1 else 0 end)
 or (new.provenance ? 'reporting_currency') is distinct from (new.provenance ? 'fx_policy')
 or not new.provenance ?& array['projection_version','sources'] or coalesce(new.provenance->>'projection_version','')=''
 then raise exception 'DATASET_PROVENANCE_INVALID';end if;
 if new.provenance ? 'pmax_spend_asset_group' then
  spend_proof:=new.provenance->'pmax_spend_asset_group';
  if jsonb_typeof(spend_proof) is distinct from 'object'
    or (select count(*) from jsonb_object_keys(spend_proof))<>2
    or tg_table_name<>'cpd_product_performance_facts' or new.platform<>'google_ads'
    or j->>'campaign_type' is distinct from 'PERFORMANCE_MAX'
    or j->>'channel_resolution' is distinct from 'unresolved'
    or new.source_identity->>'kind' is distinct from 'daily' or new.source_completeness is distinct from 'complete'
    or coalesce((j->>'spend_value')::numeric,0)<=0
    or jsonb_typeof(spend_proof->'channelId') is distinct from 'string'
    or jsonb_typeof(spend_proof->'sourcePageId') is distinct from 'string'
    or coalesce(spend_proof->>'channelId','') !~ '^[1-9][0-9]{0,18}$'
    or coalesce(spend_proof->>'sourcePageId','') !~ '^[1-9][0-9]{0,18}$'
    or not exists(select 1 from jsonb_array_elements(new.provenance->'sources') s
      join evidence.source_pages p on p.id::text=s->>'page_id' and p.batch_id::text=s->>'batch_id'
      where p.id::text=spend_proof->>'sourcePageId' and p.workspace_id=new.workspace_id
        and p.installation_id=new.installation_id and p.installation_generation=new.installation_generation
        and p.origin='google_ads' and p.family='pmax_product_group_aggregate_daily'
        and p.field_coverage ?& array['metrics.cost_micros','segments.date','asset_group.id',
          'asset_group_listing_group_filter.case_value.product_item_id.value'])
  then raise exception 'DATASET_PMAX_SPEND_ASSET_GROUP_INVALID';end if;
 end if;
 if new.provenance ? 'pmax_click_asset_group' then
  spend_proof:=new.provenance->'pmax_click_asset_group';
  if jsonb_typeof(spend_proof) is distinct from 'object'
    or (select count(*) from jsonb_object_keys(spend_proof))<>2
    or tg_table_name<>'cpd_product_performance_facts' or new.platform<>'google_ads'
    or j->>'campaign_type' is distinct from 'PERFORMANCE_MAX'
    or j->>'channel_resolution' is distinct from 'unresolved'
    or new.source_identity->>'kind' is distinct from 'daily' or new.source_completeness is distinct from 'complete'
    or j->>'click' is null
    or jsonb_typeof(spend_proof->'channelId') is distinct from 'string'
    or jsonb_typeof(spend_proof->'sourcePageId') is distinct from 'string'
    or coalesce(spend_proof->>'channelId','') !~ '^[1-9][0-9]{0,18}$'
    or coalesce(spend_proof->>'sourcePageId','') !~ '^[1-9][0-9]{0,18}$'
    or not exists(select 1 from jsonb_array_elements(new.provenance->'sources') s
      join evidence.source_pages p on p.id::text=s->>'page_id' and p.batch_id::text=s->>'batch_id'
      where p.id::text=spend_proof->>'sourcePageId' and p.workspace_id=new.workspace_id
        and p.installation_id=new.installation_id and p.installation_generation=new.installation_generation
        and p.origin='google_ads' and p.family='pmax_product_group_aggregate_daily'
        and p.field_coverage ?& array['metrics.clicks','segments.date','asset_group.id',
          'asset_group_listing_group_filter.case_value.product_item_id.value'])
  then raise exception 'DATASET_PMAX_CLICK_ASSET_GROUP_INVALID';end if;
 end if;
 if new.provenance ? 'pmax_purchase_asset_group' then
  spend_proof:=new.provenance->'pmax_purchase_asset_group';
  if jsonb_typeof(spend_proof) is distinct from 'object'
    or (select count(*) from jsonb_object_keys(spend_proof))<>2
    or tg_table_name<>'cpd_product_performance_facts' or new.platform<>'google_ads'
    or j->>'campaign_type' is distinct from 'PERFORMANCE_MAX'
    or j->>'channel_resolution' is distinct from 'unresolved'
    or new.source_identity->>'kind' is distinct from 'daily'
    or new.extension_schema_version is distinct from 'eo07a-google-product-intent-v1'
    or coalesce((new.metric_extensions->>'purchase')::numeric,0)<=0
    or jsonb_typeof(spend_proof->'channelId') is distinct from 'string'
    or jsonb_typeof(spend_proof->'sourcePageId') is distinct from 'string'
    or coalesce(spend_proof->>'channelId','') !~ '^[1-9][0-9]{0,18}$'
    or coalesce(spend_proof->>'sourcePageId','') !~ '^[1-9][0-9]{0,18}$'
    or not exists(select 1 from jsonb_array_elements(new.provenance->'sources') s
      join evidence.source_pages p on p.id::text=s->>'page_id' and p.batch_id::text=s->>'batch_id'
      where p.id::text=spend_proof->>'sourcePageId' and p.workspace_id=new.workspace_id
        and p.installation_id=new.installation_id and p.installation_generation=new.installation_generation
        and p.origin='google_ads' and p.family='pmax_product_group_purchase_daily'
        and exists (select 1 from evidence.source_batches purchase_batch
          where purchase_batch.id=p.batch_id and purchase_batch.workspace_id=new.workspace_id
            and purchase_batch.installation_id=new.installation_id and purchase_batch.installation_generation=new.installation_generation
            and purchase_batch.manifest->'googleDatasetRead'->>'reportPlan'='google-daily-product-purchase-v3'
            and purchase_batch.manifest->'googleDatasetRead'->'window'
              =jsonb_build_object('from',new.business_date::text,'to',new.business_date::text)
            and (purchase_batch.source_state='complete' or (
              coalesce(purchase_batch.manifest->'googleDatasetRead'->>'packageCount','') ~ '^([2-9]|1[0-9]|20)$'
              and (select count(*) from evidence.source_batches member
                where member.workspace_id=purchase_batch.workspace_id and member.installation_id=purchase_batch.installation_id
                  and member.installation_generation=purchase_batch.installation_generation and member.attempt_id=purchase_batch.attempt_id
                  and member.authority=purchase_batch.authority and member.storage_state='committed'
                  and member.manifest->'googleDatasetRead'=purchase_batch.manifest->'googleDatasetRead'
                  and member.batch_ordinal < (purchase_batch.manifest->'googleDatasetRead'->>'packageCount')::int)
                = (purchase_batch.manifest->'googleDatasetRead'->>'packageCount')::int
            )))
        and p.field_coverage ?& array['metrics.conversions','segments.conversion_action_category','segments.date','asset_group.id',
          'asset_group_listing_group_filter.case_value.product_item_id.value'])
  then raise exception 'DATASET_PMAX_PURCHASE_ASSET_GROUP_INVALID';end if;
 end if;
 if new.provenance ? 'pmax_intent_asset_group' then
  spend_proof:=new.provenance->'pmax_intent_asset_group';
  if jsonb_typeof(spend_proof) is distinct from 'object'
    or (select count(*) from jsonb_object_keys(spend_proof))<>5
    or tg_table_name<>'cpd_product_performance_facts' or new.platform<>'google_ads'
    or j->>'campaign_type' is distinct from 'PERFORMANCE_MAX'
    or j->>'channel_resolution' is distinct from 'unresolved'
    or new.source_identity->>'kind' is distinct from 'daily' or new.source_completeness is distinct from 'complete'
    or new.extension_schema_version is distinct from 'eo07a-google-product-intent-v1'
    or j->>'click' is null or new.metric_extensions->>'add_to_cart' is null
    or new.metric_extensions->>'checkout' is null or new.metric_extensions->>'purchase' is null
    or jsonb_typeof(spend_proof->'channelId') is distinct from 'string'
    or coalesce(spend_proof->>'channelId','') !~ '^[1-9][0-9]{0,18}$'
    or spend_proof->>'channelId' is distinct from new.provenance->'pmax_click_asset_group'->>'channelId'
    or jsonb_typeof(spend_proof->'clickPageId') is distinct from 'string'
    or spend_proof->>'clickPageId' is distinct from new.provenance->'pmax_click_asset_group'->>'sourcePageId'
    or exists (
      select 1 from unnest(array['addToCartPageId','checkoutPageId','purchasePageId']) key
      where jsonb_typeof(spend_proof->key) is distinct from 'string'
        or coalesce(spend_proof->>key,'') !~ '^[1-9][0-9]{0,18}$'
        or not exists (
          select 1 from jsonb_array_elements(new.provenance->'sources') s
          join evidence.source_pages p on p.id::text=s->>'page_id' and p.batch_id::text=s->>'batch_id'
          join evidence.source_batches pb on pb.id=p.batch_id and pb.workspace_id=p.workspace_id
            and pb.installation_id=p.installation_id and pb.installation_generation=p.installation_generation
          where p.id::text=spend_proof->>key and p.workspace_id=new.workspace_id
            and p.installation_id=new.installation_id and p.installation_generation=new.installation_generation
            and p.origin='google_ads' and p.family='pmax_product_group_purchase_daily'
            and pb.authority=b.authority
            and pb.manifest->'googleDatasetRead'->>'reportPlan'='google-daily-product-purchase-v3'
            and pb.manifest->'googleDatasetRead'->'window'=jsonb_build_object('from',new.business_date::text,'to',new.business_date::text)
            and p.field_coverage ?& array['metrics.conversions','segments.conversion_action_category','segments.date','asset_group.id',
              'asset_group_listing_group_filter.case_value.product_item_id.value']
        )
    )
  then raise exception 'DATASET_PMAX_INTENT_ASSET_GROUP_INVALID';end if;
 end if;
 if new.provenance ? 'catalog_evidence' then
  catalog_proof:=new.provenance->'catalog_evidence';
  if jsonb_typeof(catalog_proof) is distinct from 'object'
    or (select count(*) from jsonb_object_keys(catalog_proof))<>4
    or not catalog_proof ?& array['basis','businessDate','usesProductCatalog','sourcePageId']
    or new.source_identity->>'kind' is distinct from 'daily' or new.source_completeness is distinct from 'complete'
    or new.business_date is null or catalog_proof->>'businessDate' is distinct from to_char(new.business_date,'YYYY-MM-DD')
    or jsonb_typeof(catalog_proof->'usesProductCatalog') is distinct from 'boolean'
    or coalesce(catalog_proof->>'sourcePageId','') !~ '^[1-9][0-9]{0,18}$'
    or not exists(select 1 from jsonb_array_elements(new.provenance->'sources') s
      where s->>'page_id'=catalog_proof->>'sourcePageId')
    or not exists(select 1 from evidence.source_pages p
      where p.id::text = catalog_proof->>'sourcePageId' and p.workspace_id = new.workspace_id
        and p.installation_id = new.installation_id and p.installation_generation = new.installation_generation
        and p.origin = new.platform and case catalog_proof->>'basis'
          when 'meta_product_delivery' then catalog_proof->'usesProductCatalog' = 'true'::jsonb and new.platform = 'meta' and p.family = 'ad_product_breakdown_daily_insights'
          when 'google_campaign_feed' then catalog_proof->'usesProductCatalog' = 'true'::jsonb and new.platform = 'google_ads' and p.family = 'pmax_asset_group_channel_daily'
          when 'google_search_campaign_feed' then catalog_proof->'usesProductCatalog' = 'true'::jsonb
            and new.platform = 'google_ads' and new.campaign_type = 'SEARCH' and p.family = 'campaign_context'
            and p.field_coverage ? 'campaign.feed_types'
            and exists (select 1 from evidence.source_batches config
              where config.id = p.batch_id and config.workspace_id = new.workspace_id
                and config.installation_id = new.installation_id and config.installation_generation = new.installation_generation
                and ((config.manifest->'googleDatasetRead'->>'observedAt')::timestamptz at time zone new.source_timezone)::date = new.business_date
                and ((config.manifest->'googleDatasetRead'->>'completedAt')::timestamptz at time zone new.source_timezone)::date = new.business_date)
          when 'google_product_delivery' then catalog_proof->'usesProductCatalog' = 'true'::jsonb and new.platform = 'google_ads' and p.family in ('shopping_product_daily','pmax_product_daily')
          when 'meta_ad_configuration' then catalog_proof->'usesProductCatalog' = 'false'::jsonb and new.platform = 'meta' and p.family = 'meta_ad_catalog_configuration_daily'
          when 'google_ad_product_data' then catalog_proof->'usesProductCatalog' = 'false'::jsonb and new.platform = 'google_ads' and p.family = 'search_campaign_catalog_usage_daily'
          else false end)
  then raise exception 'DATASET_CATALOG_EVIDENCE_INVALID';end if;
 end if;
 if new.provenance ? 'source_context' then
  context:=new.provenance->'source_context';
  if jsonb_typeof(context) is distinct from 'object' or (select count(*) from jsonb_object_keys(context))<>6
  or not context ?& array['version','snapshot','digest','job_id','fence','window'] or context->>'version'<>'eo05b-source-context-v1'
  then raise exception 'DATASET_CONTEXT_INVALID';end if;
  select source into original_source from operations.refresh_work_bindings where workspace_id=new.workspace_id and install_generation=new.installation_generation
   and provider=new.platform and account_id=new.platform_account_id and job_id=context->>'job_id' and fence=(context->>'fence')::bigint
   and from_date=(context->'window'->>'from')::date and to_date=(context->'window'->>'to')::date for share;
  if not found or original_source is distinct from context->'snapshot' or evidence.source_hash(original_source) is distinct from context->>'digest'
  or original_source->>'currency' is distinct from new.source_currency or original_source->>'timezone' is distinct from new.source_timezone
  or original_source->>'connectionId' is distinct from new.provider_connection_id::text
  or original_source->>'connectionVersion' is distinct from o->>'connectionVersion'
  or context->'window'->>'from' is distinct from context->'window'->>'to'
  or (new.business_date is not null and new.business_date::text is distinct from context->'window'->>'from')
  then raise exception 'DATASET_CONTEXT_MISMATCH';end if;
  for ref in select value from jsonb_array_elements(new.provenance->'sources') loop
   select manifest->(case new.platform when 'google_ads' then 'googleDatasetRead' when 'meta' then 'metaDatasetRead' else 'klaviyoDatasetRead' end) into native_read
   from evidence.source_batches where workspace_id=new.workspace_id and installation_id=new.installation_id and installation_generation=new.installation_generation and id=(ref->>'batch_id')::bigint;
   if native_read is null or native_read->>'jobId' is distinct from context->>'job_id' or native_read->>'fence' is distinct from context->>'fence'
   or native_read->'window' is distinct from context->'window' then raise exception 'DATASET_CONTEXT_SOURCE_MISMATCH';end if;
  end loop;
 end if;
 if new.provenance ? 'reporting_currency' or new.fx_engine_version='frankfurter-ecb-weekend-v1' then perform analytics.assert_dataset_fx_context(to_jsonb(new));end if;
 for ref in select value from jsonb_array_elements(new.provenance->'sources') loop
  perform analytics.assert_dataset_source(o,ref);
  if exists(select 1 from evidence.source_batches x where x.id=(ref->>'batch_id')::bigint and x.source_state<>'complete') then all_complete:=false;end if;
  if exists(select 1 from evidence.source_batches x where x.id=(ref->>'batch_id')::bigint and x.retain_until<new.retain_until) then raise exception 'DATASET_SOURCE_POLICY_INVALID';end if;
 end loop;
 if new.source_completeness is distinct from (case when all_complete then 'complete' else 'partial' end) then raise exception 'DATASET_COMPLETENESS_INVALID';end if;
 if not exists(select 1 from jsonb_array_elements(new.provenance->'sources') r where r->>'batch_id'=new.source_batch_id::text)
 then raise exception 'DATASET_PRIMARY_SOURCE_REQUIRED';end if;
 -- Registry changes replace this validator; the tables retain their generic
 -- same-grain JSONB shape and do not need a new per-provider column/table.
 if new.extension_schema_version='eo07a-google-product-intent-v1' then
  if tg_table_name<>'cpd_product_performance_facts' or new.platform<>'google_ads'
     or coalesce(j->>'campaign_type','') not in ('SHOPPING','PERFORMANCE_MAX')
     or new.source_identity->>'kind' is distinct from 'daily'
     or jsonb_typeof(new.metric_extensions) is distinct from 'object' or new.metric_extensions='{}'::jsonb then
   raise exception 'DATASET_EXTENSION_UNREGISTERED';
  end if;
  if exists (
   select 1 from jsonb_each(new.metric_extensions) metric
   where metric.key not in ('add_to_cart','checkout','purchase')
    or jsonb_typeof(metric.value)<>'string' or length(metric.value #>> '{}')>128
    or (metric.value #>> '{}') !~ '^(0|[1-9][0-9]*)([.][0-9]*[1-9])?$'
  ) then raise exception 'DATASET_EXTENSION_UNREGISTERED';end if;
  if not exists (
    select 1
    from jsonb_array_elements(new.provenance->'sources') as intent_ref(value)
    join evidence.source_pages p on p.id=(intent_ref.value->>'page_id')::bigint
     and p.batch_id=(intent_ref.value->>'batch_id')::bigint
    where p.workspace_id=new.workspace_id and p.installation_id=new.installation_id
      and p.installation_generation=new.installation_generation and p.origin='google_ads'
      and p.capture_layer='native_response_projection'
      and exists (
        select 1 from evidence.source_batches intent_batch
        where intent_batch.id=p.batch_id and intent_batch.workspace_id=new.workspace_id and intent_batch.installation_id=new.installation_id
          and intent_batch.installation_generation=new.installation_generation
          and intent_batch.manifest->'googleDatasetRead'->>'reportPlan' in ('google-daily-product-intent-v2','google-daily-product-purchase-v3')
          and (
            intent_batch.source_state='complete' or (
              coalesce(intent_batch.manifest->'googleDatasetRead'->>'packageCount','') ~ '^([2-9]|1[0-9]|20)$'
              and (select count(*) from evidence.source_batches member
                where member.workspace_id=intent_batch.workspace_id and member.installation_id=intent_batch.installation_id
                  and member.installation_generation=intent_batch.installation_generation and member.attempt_id=intent_batch.attempt_id
                  and member.authority=intent_batch.authority and member.storage_state='committed'
                  and member.manifest->'googleDatasetRead'=intent_batch.manifest->'googleDatasetRead'
                  and member.batch_ordinal < (intent_batch.manifest->'googleDatasetRead'->>'packageCount')::int)
                = (intent_batch.manifest->'googleDatasetRead'->>'packageCount')::int
            )
          )
      )
      and p.family=case j->>'campaign_type' when 'SHOPPING' then 'shopping_product_intent_daily'
        else 'pmax_product_intent_daily' end
  ) then raise exception 'DATASET_EXTENSION_UNREGISTERED';end if;
 elsif new.extension_schema_version='eo07a-meta-product-intent-v1' then
  if tg_table_name<>'cpd_product_performance_facts' or new.platform<>'meta'
     or new.source_identity->>'kind' is distinct from 'daily'
     or jsonb_typeof(new.metric_extensions) is distinct from 'object' or new.metric_extensions='{}'::jsonb then
   raise exception 'DATASET_EXTENSION_UNREGISTERED';
  end if;
  if exists (
   select 1 from jsonb_each(new.metric_extensions) metric
   where metric.key not in ('product_views','add_to_cart','checkout','purchase')
    or jsonb_typeof(metric.value)<>'string' or length(metric.value #>> '{}')>128
    or (metric.value #>> '{}') !~ '^(0|[1-9][0-9]*)([.][0-9]*[1-9])?$'
  ) then raise exception 'DATASET_EXTENSION_UNREGISTERED';end if;
 elsif new.extension_schema_version='eo07a-klaviyo-send-day-clicks-v1' then
  if tg_table_name<>'pd_facts' or new.platform<>'klaviyo'
   or j->>'entity_type' is distinct from 'klaviyo_link_clicks'
   or new.source_identity->>'kind' is distinct from 'daily'
   or new.reporting_scope->>'conversion_scope' is distinct from 'klaviyo_click_evidence'
   or jsonb_typeof(new.metric_extensions) is distinct from 'object'
   or (select count(*) from jsonb_object_keys(new.metric_extensions))<>2
   or coalesce(new.metric_extensions->>'coverage','') not in ('complete','partial')
   or jsonb_typeof(new.metric_extensions->'rows') is distinct from 'array'
   or jsonb_array_length(new.metric_extensions->'rows')>50
   or exists(select 1 from unnest(array['impression','ad_click','spend_value','add_to_cart','add_to_cart_value','checkout','checkout_value','purchase','purchase_value']) as metric(name)
    where j->>metric.name is not null)
   then raise exception 'DATASET_EXTENSION_UNREGISTERED';end if;
  if exists(select 1 from jsonb_array_elements(new.metric_extensions->'rows') x
    where jsonb_typeof(x) is distinct from 'object'
     or (select count(*) from jsonb_object_keys(x #- '{productId}'))<>5
     or (x ? 'productId' and (new.source_completeness is distinct from 'complete'
       or new.metric_extensions->>'coverage' is distinct from 'complete'
       or (x->>'productId' is not null and (x->>'destinationDigest' is null
         or jsonb_typeof(x->'productId')<>'string' or x->>'productId' !~ '^[1-9][0-9]{0,19}$'
         or (x->>'productId')::numeric>18446744073709551615))))
     or not x ?& array['messageId','sendDate','clickDate','destinationDigest','clicks']
     or x->>'clickDate' is distinct from new.business_date::text
     or (x->>'sendDate' is not null and (x->>'sendDate' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or (x->>'sendDate')::date>new.business_date))
     or (x->>'messageId' is null and x->>'sendDate' is not null)
     or (x->>'messageId' is not null and (jsonb_typeof(x->'messageId')<>'string' or length(x->>'messageId')>256 or x->>'messageId' !~ '^[A-Za-z0-9_-]+$'))
     or (x->>'destinationDigest' is not null and (jsonb_typeof(x->'destinationDigest')<>'string' or x->>'destinationDigest' !~ '^[a-f0-9]{64}$'))
     or jsonb_typeof(x->'clicks') is distinct from 'string'
     or coalesce(x->>'clicks','') !~ '^[1-9][0-9]{0,15}$'
     or (x->>'clicks')::numeric>9007199254740991
  ) or not exists (
    select 1 from jsonb_array_elements(new.provenance->'sources') as click_ref(value)
    join evidence.source_pages p on p.id=(click_ref.value->>'page_id')::bigint and p.batch_id=(click_ref.value->>'batch_id')::bigint
    where p.workspace_id=new.workspace_id and p.installation_id=new.installation_id
      and p.installation_generation=new.installation_generation and p.origin='klaviyo'
      and p.family='klaviyo_link_clicks' and p.batch_id=new.source_batch_id
      and case coalesce(new.reporting_scope->'native_breakdowns'->>'provider_medium','email')
        when 'email' then not (p.field_coverage ?| array['medium:sms','medium:whatsapp'])
        when 'sms' then p.field_coverage ? 'medium:sms'
        when 'whatsapp' then p.field_coverage ? 'medium:whatsapp'
        else false end
  ) then raise exception 'DATASET_EXTENSION_UNREGISTERED';end if;
 elsif new.extension_schema_version='eo07a-klaviyo-product-intent-v1' then
  if tg_table_name<>'pd_facts' or new.platform<>'klaviyo'
   or j->>'entity_type' is distinct from 'klaviyo_product_intent_events'
   or new.source_identity->>'kind' is distinct from 'daily'
   or new.reporting_scope->>'conversion_scope' is distinct from 'klaviyo_product_intent'
   or jsonb_typeof(new.metric_extensions) is distinct from 'object'
   or (select count(*) from jsonb_object_keys(new.metric_extensions))<>2
   or coalesce(new.metric_extensions->>'metric','') not in ('product_views','add_to_cart','checkout')
   or jsonb_typeof(new.metric_extensions->'rows') is distinct from 'array'
   or jsonb_array_length(new.metric_extensions->'rows') not between 1 and 50
   or exists(select 1 from unnest(array['impression','ad_click','spend_value','add_to_cart','add_to_cart_value','checkout','checkout_value','purchase','purchase_value']) as metric(name)
    where j->>metric.name is not null)
   then raise exception 'DATASET_EXTENSION_UNREGISTERED';end if;
  if exists(select 1 from jsonb_array_elements(new.metric_extensions->'rows') x
    where jsonb_typeof(x) is distinct from 'object'
     or (select count(*) from jsonb_object_keys(x))<>5+(case when x ? 'sendDays' then 1 else 0 end)
     or not x ?& array['campaignType','campaignId','channelId','productId','count']
     or (x ? 'sendDays' and (
       jsonb_typeof(x->'sendDays') is distinct from 'object' or x->'sendDays'='{}'::jsonb
       or exists(select 1 from jsonb_each(x->'sendDays') send
         where send.key !~ '^\d{4}-\d{2}-\d{2}$' or send.key::date > new.business_date
           or jsonb_typeof(send.value) is distinct from 'string' or (send.value#>>'{}') !~ '^[1-9][0-9]{0,4}$')
       or (select sum(value::numeric) from jsonb_each_text(x->'sendDays')) > (x->>'count')::numeric
     ))
     or coalesce(x->>'campaignType','') not in ('campaign','flow')
     or jsonb_typeof(x->'campaignId') is distinct from 'string' or coalesce(x->>'campaignId','') !~ '^[A-Za-z0-9_-]+$' or length(coalesce(x->>'campaignId','')) > 256
     or jsonb_typeof(x->'channelId') is distinct from 'string' or coalesce(x->>'channelId','') !~ '^[A-Za-z0-9_-]+$' or length(coalesce(x->>'channelId','')) > 256
     or jsonb_typeof(x->'productId') is distinct from 'string' or coalesce(x->>'productId','') !~ '^[1-9][0-9]{0,19}$'
     or jsonb_typeof(x->'count') is distinct from 'string' or coalesce(x->>'count','') !~ '^[1-9][0-9]{0,4}$'
  ) or not exists (
    select 1 from jsonb_array_elements(new.provenance->'sources') as intent_ref(value)
    join evidence.source_pages p on p.id=(intent_ref.value->>'page_id')::bigint and p.batch_id=(intent_ref.value->>'batch_id')::bigint
    where p.workspace_id=new.workspace_id and p.installation_id=new.installation_id
      and p.installation_generation=new.installation_generation and p.origin='klaviyo'
      and p.family='klaviyo_product_intent_events' and p.batch_id=new.source_batch_id
  ) then raise exception 'DATASET_EXTENSION_UNREGISTERED';end if;
 elsif new.extension_schema_version<>'eo05b-extensions-v1' or new.metric_extensions<>'{}'::jsonb then
  raise exception 'DATASET_EXTENSION_UNREGISTERED';
 end if;
 if (j->'native_sales_metrics') ? 'klaviyo_intent_send_date' and (
  tg_table_name<>'cpd_product_sales_facts' or new.platform<>'klaviyo'
  or j->>'channel_resolution' is distinct from 'verified'
  or jsonb_typeof(j->'native_sales_metrics'->'klaviyo_intent_send_date') is distinct from 'string'
  or coalesce(j->'native_sales_metrics'->>'klaviyo_intent_send_date','') !~ '^\d{4}-\d{2}-\d{2}$'
  or (j->'native_sales_metrics'->>'klaviyo_intent_send_date')::date > new.business_date
 ) then raise exception 'DATASET_KLAVIYO_INTENT_SEND_DATE_INVALID';end if;
 if (j->'native_sales_metrics') ? 'klaviyo_open_purchase' and (
  tg_table_name<>'cpd_product_sales_facts' or new.platform<>'klaviyo' or new.source_completeness<>'complete'
  or j->>'channel_resolution' is distinct from 'unresolved' or j->>'native_sold_product_id' is null
  or jsonb_typeof(j->'native_sales_metrics'->'klaviyo_open_purchase') is distinct from 'object'
  or (select count(*) from jsonb_object_keys(j->'native_sales_metrics'->'klaviyo_open_purchase'))<>2
  or coalesce(j->'native_sales_metrics'->'klaviyo_open_purchase'->>'campaignId','') !~ '^[A-Za-z0-9_-]+$' or length(coalesce(j->'native_sales_metrics'->'klaviyo_open_purchase'->>'campaignId','')) > 256
  or coalesce(j->'native_sales_metrics'->'klaviyo_open_purchase'->>'messageId','') !~ '^[A-Za-z0-9_-]+$' or length(coalesce(j->'native_sales_metrics'->'klaviyo_open_purchase'->>'messageId','')) > 256
  or jsonb_typeof(j->'native_sales_metrics'->'klaviyo_open_purchase'->'campaignId') is distinct from 'string'
  or jsonb_typeof(j->'native_sales_metrics'->'klaviyo_open_purchase'->'messageId') is distinct from 'string'
 ) then raise exception 'DATASET_KLAVIYO_INTENT_OPEN_INVALID';end if;
 keys:=case tg_table_name when 'pd_facts' then array['impression','ad_click','spend_value','add_to_cart','add_to_cart_value','checkout','checkout_value','purchase','purchase_value']
 when 'cpd_product_performance_facts' then array['impression','click','spend_value'] else array['sales_quantity','sales_value'] end;
 if (select count(*) from jsonb_object_keys(new.metric_support))<>cardinality(keys)
 or (select count(*) from jsonb_object_keys(new.observation_state))<>cardinality(keys)
 or not new.metric_support ?& keys or not new.observation_state ?& keys then raise exception 'DATASET_METRIC_STATE_INVALID';end if;
 foreach k in array keys loop
  if not coalesce(new.metric_support->>k in ('supported','unsupported','unknown') and new.observation_state->>k in ('present','missing','unknown','unsupported'),false) then raise exception 'DATASET_METRIC_STATE_INVALID';end if;
  if new.metric_support->>k='unsupported' and new.observation_state->>k<>'unsupported' then raise exception 'DATASET_METRIC_STATE_INVALID';end if;
 end loop;
 identity_kind:=new.source_identity->>'kind';native:=new.source_identity->'native';
 if jsonb_typeof(native) is distinct from 'object' or native='{}' or (select count(*) from jsonb_object_keys(native))>16
 or (select count(*) from jsonb_object_keys(new.source_identity))<>3 or not new.source_identity ?& array['kind','namespace','native']
 or coalesce(new.source_identity->>'namespace','')='' or identity_kind not in ('daily','event') or identity_kind is null
 or exists(select 1 from jsonb_each(native) where key !~ '^[a-z][a-z0-9_]{0,63}$' or key ~ 'amount|value|name|mapping|role|channel|currency|version|epoch|connection|credential|job|attempt|receipt|cursor'
 or key not in ('entity_type','entity_id','campaign_id','ad_group_id','asset_group_id','merchant_id','catalog_id','feed_label','language','product_id','sold_product_id','advertised_product_id','event_id')
 or jsonb_typeof(value) not in ('string','null')) then raise exception 'DATASET_IDENTITY_INVALID';end if;
 if (tg_table_name='pd_facts' and (native->>'entity_id' is distinct from j->>'entity_id' or native->>'entity_type' is distinct from j->>'entity_type'))
 or (tg_table_name='cpd_product_performance_facts' and native->>'product_id' is distinct from j->>'native_product_id')
 or (tg_table_name='cpd_product_sales_facts' and identity_kind='daily' and native->>'sold_product_id' is distinct from j->>'native_sold_product_id')
 or (identity_kind='event' and new.platform<>'klaviyo') then raise exception 'DATASET_IDENTITY_INVALID';end if;
 expected:=jsonb_build_array(new.grain_version,new.workspace_id::text,new.installation_id::text,new.installation_generation::text,new.platform,new.platform_account_id,tg_table_name,
 identity_kind,new.source_identity->>'namespace',native);
 if identity_kind='daily' then
  if new.source_identity->>'namespace' is distinct from (case tg_table_name when 'pd_facts' then 'entity_performance' when 'cpd_product_performance_facts' then 'product_performance' else 'product_sales' end) then raise exception 'DATASET_IDENTITY_INVALID';end if;
  if new.business_date is null or coalesce(new.source_timezone,'')='' or new.reporting_scope='{}' then raise exception 'DATASET_DAILY_SCOPE_REQUIRED';end if;
  expected:=expected||jsonb_build_array(new.business_date::text,new.source_timezone,new.reporting_scope,new.source_currency);
 else
  if tg_table_name<>'cpd_product_sales_facts' or new.source_identity->>'namespace'<>'ordered_product' or (select count(*) from jsonb_object_keys(native))<>1
  or coalesce(native->>'event_id','')='' or native->>'event_id' is distinct from j->>'provider_event_id'
  then raise exception 'DATASET_EVENT_IDENTITY_INVALID';end if;
 end if;
 if new.native_key_canonical is distinct from analytics.dataset_json(expected) or new.native_key_hash is distinct from analytics.dataset_digest(expected)
 then raise exception 'DATASET_KEY_INVALID';end if;
 if new.platform='klaviyo' and tg_table_name='cpd_product_sales_facts' and (identity_kind<>'event' or j->>'occurred_at' is null)
 then raise exception 'DATASET_EVENT_TIME_REQUIRED';end if;
 foreach k in array array['product_mapping_id','sold_product_mapping_id','advertised_product_mapping_id'] loop
  if j->>k is not null then
   select * into strict m from identity.product_identity_mappings where workspace_id=new.workspace_id and installation_id=new.installation_id
   and installation_generation=new.installation_generation and id=(j->>k)::bigint for share;
   if m.mapping_state<>'verified' or m.source_rule_version_id is null or m.native_context is distinct from j->'product_context'
   or m.native_product_id is distinct from j->>(case k when 'product_mapping_id' then 'native_product_id' when 'sold_product_mapping_id' then 'native_sold_product_id' else 'native_advertised_product_id' end)
   then raise exception 'DATASET_MAPPING_INVALID';end if;
   perform identity.mapping_review_state(o,m.id,m.source_rule_version_id,false);
  end if;
 end loop;
 if new.fx_state='verified' then
  select * into strict f from analytics.fx_rates where id=new.fx_rate_id for share;
  if f.fx_provider='frankfurter_ecb_v2' and not new.provenance ? 'reporting_currency' then raise exception 'DATASET_FX_PROOF_REQUIRED';end if;
  if f.source_currency is distinct from new.source_currency or f.target_currency is distinct from new.target_currency
  or f.fx_rate_date is distinct from (case when new.provenance ? 'fx_policy' then analytics.dataset_fx_publication_date(new.business_date) else new.business_date end) or coalesce(new.fx_engine_version,'')='' then raise exception 'DATASET_FX_CONTEXT_INVALID';end if;
 end if;
 return new;
end $fn$;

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
    'rowKey',f.native_key_hash,'campaignId',effective.campaign_id,'campaignType',effective.campaign_type,
    'campaignName',coalesce(f.root_entity_name,labels.campaign_name),
    'channelId',effective.channel_id,'channelType',effective.channel_type,'channelResolution',effective.channel_resolution,
    'channelName',labels.channel_name,'soldProductTitle',case when verified.product_id is not null
      then f.product_context->'shopify_sale_product'->>'product_title' end,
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
  cross join lateral (select case when f.platform = 'klaviyo' then f.native_sales_metrics->'klaviyo_open_sale' end as proof) opened
  cross join lateral (select
    coalesce(opened.proof->>'campaignId', f.root_entity_id) as campaign_id,
    case when opened.proof is not null then 'campaign' else f.root_entity_type end as campaign_type,
    coalesce(opened.proof->>'messageId', f.channel_id) as channel_id,
    case when opened.proof is not null then 'campaign_message' else f.channel_type end as channel_type,
    case when opened.proof is not null then 'verified' else f.channel_resolution end as channel_resolution
  ) effective
  left join lateral (select
    case when count(distinct pd.root_entity_name) = 1 then min(pd.root_entity_name) end as campaign_name,
    case when count(distinct pd.entity_name) = 1 then min(pd.entity_name) end as channel_name
    from analytics.pd_facts pd
    where p_provider = 'klaviyo' and pd.workspace_id = f.workspace_id and pd.installation_id = f.installation_id
      and pd.installation_generation = f.installation_generation and pd.platform = f.platform
      and pd.provider_connection_id = f.provider_connection_id and pd.platform_account_id = f.platform_account_id
      and pd.business_date = p_day and pd.source_batch_id = any(source_ids) and pd.source_completeness = 'complete'
      and pd.root_entity_type = effective.campaign_type and pd.root_entity_id = effective.campaign_id
      and pd.entity_type = effective.channel_type and pd.entity_id = effective.channel_id
  ) labels on true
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
