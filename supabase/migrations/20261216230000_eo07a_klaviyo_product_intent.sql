begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
set local role adstable_owner;

create or replace function evidence.commit_klaviyo_dataset_source(o jsonb,p_attempt uuid,p_ordinal integer,p jsonb,r jsonb)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare w uuid:=(o->>'workspaceId')::uuid; iid bigint:=(o->>'installationId')::bigint; g bigint:=(o->>'generation')::bigint;
 ctx jsonb; prior evidence.source_batches%rowtype; receipt jsonb; input_hash text; k text; allowed text[]; binding operations.refresh_work_bindings%rowtype; eligibility jsonb; day_start_ms bigint; eligible_ms bigint;
 closed_day_subset boolean; multipart boolean; package_count integer; event_pages integer; event_records integer;
begin
 multipart:=coalesce(r ? 'packageCount',false);
 if multipart then
  if jsonb_typeof(r->'packageCount') is distinct from 'number'
   or coalesce(r->>'packageCount','') !~ '^([2-9]|1[0-9]|20)$'
   or r->>'dataset' is distinct from 'product_performance'
   or p->>'sourceState' is distinct from 'partial'
   or octet_length(p::text)>1048576 then raise exception 'KLAVIYO_DATASET_PACKAGE_INVALID';end if;
  package_count:=(r->>'packageCount')::integer;
 else package_count:=1;
 end if;
 if o->>'provider' is distinct from 'klaviyo' or p_ordinal is null or p_ordinal<0 or p_ordinal>=package_count
 or jsonb_typeof(r) is distinct from 'object' or (select count(*) from jsonb_object_keys(r))<>(case when multipart then 11 else 10 end)
 or not r ?& array['jobId','fence','window','observedAt','operationId','quotaContext','completedAt','deadlineAt','dataset','coverage']
 or coalesce(r->>'dataset','') not in ('configuration','account_performance','product_performance')
 or coalesce(p->>'sourceState','') not in ('complete','partial') or p_attempt is null
 or (r->>'operationId')::uuid is null then raise exception 'KLAVIYO_DATASET_BINDING_INVALID';end if;
 foreach k in array array['orders','lines','journeys','claims','rules','mappings','links'] loop
  if jsonb_array_length(p->k) is distinct from 0 then raise exception 'KLAVIYO_DATASET_FAMILY_INVALID';end if;
 end loop;
 allowed:=case r->>'dataset' when 'configuration' then array['klaviyo_account','klaviyo_metrics']
 when 'account_performance' then array['klaviyo_account','klaviyo_metrics','klaviyo_campaign_report','klaviyo_flow_report','klaviyo_link_clicks','klaviyo_product_intent_events']
 else array['klaviyo_account','klaviyo_metrics','klaviyo_ordered_product_events'] end;
 if jsonb_typeof(p->'pages') is distinct from 'array' or jsonb_array_length(p->'pages') not between (case when multipart and p_ordinal>0 then 1 else 2 end) and 100
 or exists(select 1 from jsonb_array_elements(p->'pages') x where x->>'origin' is distinct from 'klaviyo'
  or not (x->>'family'=any(allowed)) or x->>'captureLayer' is distinct from 'native_response_projection'
  or x->>'schemaVersion' is distinct from 'klaviyo-raw-datasets-v1'
  or x->>'sanitizerVersion' is distinct from 'klaviyo-native-fields-v1'
  or x->>'numericFidelity' is distinct from 'lossless_token') then raise exception 'KLAVIYO_DATASET_FAMILY_INVALID';end if;
 if (not multipart or p_ordinal=0) and exists(select 1 from unnest(array['klaviyo_account','klaviyo_metrics']) f where not exists(select 1 from jsonb_array_elements(p->'pages') x where x->>'family'=f))
 then raise exception 'KLAVIYO_DATASET_INCOMPLETE';end if;
 if (select count(*) from jsonb_array_elements(p->'pages') x where x->>'family'='klaviyo_link_clicks')>1
 then raise exception 'KLAVIYO_CLICK_SOURCE_DUPLICATE';end if;
 if (select count(*) from jsonb_array_elements(p->'pages') x where x->>'family'='klaviyo_product_intent_events')>3
 then raise exception 'KLAVIYO_PRODUCT_INTENT_SOURCE_DUPLICATE';end if;
 if jsonb_typeof(r->'coverage') is distinct from 'array' then raise exception 'KLAVIYO_DATASET_COVERAGE_INVALID';end if;
 closed_day_subset:=r->>'dataset'='account_performance' and jsonb_array_length(r->'coverage')<6;
 allowed:=case r->>'dataset' when 'configuration' then array['accounts','metrics']
 when 'account_performance' then array['campaign:Placed Order','flow:Placed Order']
   || case when exists(select 1 from jsonb_array_elements(r->'coverage') x
      where x->>'family' in ('campaign:Added to Cart','flow:Added to Cart'))
      then array['campaign:Added to Cart','flow:Added to Cart'] else array[]::text[] end
   || case when exists(select 1 from jsonb_array_elements(r->'coverage') x
      where x->>'family' in ('campaign:Checkout Started','flow:Checkout Started'))
      then array['campaign:Checkout Started','flow:Checkout Started'] else array[]::text[] end
 else array['ordered_product_events'] end;
 if jsonb_typeof(r->'coverage') is distinct from 'array' or jsonb_array_length(r->'coverage')<>cardinality(allowed)
 or exists(select 1 from unnest(allowed) f where (select count(*) from jsonb_array_elements(r->'coverage') x where x->>'family'=f)<>1)
 or exists(select 1 from jsonb_array_elements(r->'coverage') x where jsonb_typeof(x) is distinct from 'object'
  or (select count(*) from jsonb_object_keys(x))<>5 or not x ?& array['family','metricId','state','pageCount','recordCount']
  or coalesce(x->>'state','') not in ('present','account_configuration_missing')
  or coalesce(x->>'pageCount','')!~ '^[0-9]{1,4}$' or coalesce(x->>'recordCount','')!~ '^[0-9]{1,4}$'
  or (x->>'pageCount')::integer>100 or (x->>'recordCount')::integer>1000
  or (x->>'state'='present' and ((x->>'pageCount')::integer<1 or (r->>'dataset'<>'configuration' and (coalesce(x->>'metricId','')!~ '^[A-Za-z0-9_-]+$' or length(x->>'metricId')>256))))
  or (x->>'state'='account_configuration_missing' and (x->'metricId'<>'null'::jsonb or x->>'pageCount'<>'0' or x->>'recordCount'<>'0')))
 or (not multipart and (p->>'sourceState'='complete') is distinct from (not exists(select 1 from jsonb_array_elements(r->'coverage') x where x->>'state'<>'present')))
 or (multipart and r->'coverage'->0->>'state' is distinct from 'present')
 or (r->>'dataset'='configuration' and p->>'sourceState'<>'complete')
 then raise exception 'KLAVIYO_DATASET_COVERAGE_INVALID';end if;
 if not multipart and exists(select 1 from jsonb_array_elements(r->'coverage') x where x->>'state'='present'
  and not exists(select 1 from jsonb_array_elements(p->'pages') y where y->>'family'=case
   when x->>'family'='accounts' then 'klaviyo_account' when x->>'family'='metrics' then 'klaviyo_metrics'
   when x->>'family'='ordered_product_events' then 'klaviyo_ordered_product_events'
   when x->>'family' like 'campaign:%' then 'klaviyo_campaign_report' else 'klaviyo_flow_report' end))
 then raise exception 'KLAVIYO_DATASET_INCOMPLETE';end if;
 perform 1 from operations.refresh_control where singleton for update;
 perform evidence.assert_source_owner(o);
 perform 1 from operations.refresh_quota_contexts where workspace_id=w and install_generation=g and provider='klaviyo' for share;
 perform 1 from billing.workspace_subscriptions where workspace_id=w and installation_id=iid and install_generation=g for share;
 perform 1 from billing.workspace_entitlements where workspace_id=w and install_generation=g for share;
 ctx:=operations.load_refresh_quota_context(w,g,'klaviyo',o->>'accountId',r->>'jobId',(r->>'fence')::bigint,
  (r->'window'->>'from')::date,(r->'window'->>'to')::date,'klaviyo',(r->>'observedAt')::timestamptz);
 if ctx is null or ctx is distinct from r->'quotaContext'
 or (r->>'completedAt')::timestamptz<(r->>'observedAt')::timestamptz
 or (r->>'completedAt')::timestamptz>clock_timestamp()
 or (r->>'deadlineAt')::timestamptz<=clock_timestamp()
 or (r->>'deadlineAt')::timestamptz>clock_timestamp()+interval '10 minutes'
 or r->>'completedAt' is null or r->>'deadlineAt' is null
 then raise exception 'KLAVIYO_DATASET_READ_NOT_CURRENT';end if;
 select * into binding from operations.refresh_work_bindings b where b.workspace_id=w and b.install_generation=g and b.provider='klaviyo'
  and b.account_id=o->>'accountId' and b.job_id=r->>'jobId' and b.fence=(r->>'fence')::bigint
  and b.from_date=(r->'window'->>'from')::date and b.to_date=(r->'window'->>'to')::date;
 if not found or binding.from_date<>binding.to_date
  or (closed_day_subset and binding.to_date>=(clock_timestamp() at time zone (binding.source->>'timezone'))::date) then raise exception 'KLAVIYO_RAW_ELIGIBILITY_REQUIRED';end if;
 eligible_ms:=(binding.source->>'eligibleFromMs')::bigint;
 day_start_ms:=floor(extract(epoch from (binding.from_date::timestamp at time zone (binding.source->>'timezone')))*1000)::bigint;
 if binding.from_date<(to_timestamp(eligible_ms::double precision/1000) at time zone (binding.source->>'timezone'))::date
  or (day_start_ms<eligible_ms and binding.partition_id is distinct from 'klaviyo-raw-capture:'||(r->>'operationId')::uuid::text)
 then raise exception 'KLAVIYO_RAW_ELIGIBILITY_REQUIRED';end if;
 eligibility:=jsonb_build_object('kind','klaviyo_raw_native_business_day_v1','businessDate',binding.from_date::text,
  'timezone',binding.source->>'timezone','eligibleFromMs',eligible_ms,'nativeDayStartMs',day_start_ms,
  'includesPreConnectionHours',day_start_ms<eligible_ms,'authorizesReportingDataset',false);
 perform pg_advisory_xact_lock(hashtextextended(w::text||iid::text||g::text||p_attempt::text||p_ordinal::text,0));
 input_hash:=evidence.source_hash(p);
 select * into prior from evidence.source_batches where workspace_id=w and installation_id=iid and installation_generation=g and attempt_id=p_attempt and batch_ordinal=p_ordinal;
 if found then
  if prior.authority is distinct from o or prior.manifest->>'klaviyoDatasetInputDigest' is distinct from input_hash
   or prior.manifest->'klaviyoDatasetRead' is distinct from r then raise exception 'KLAVIYO_DATASET_OPERATION_CONFLICT';end if;
  return evidence.read_source_receipt(o,p_attempt,p_ordinal);
 end if;
 if multipart then
  select count(*) into event_pages from jsonb_array_elements(p->'pages') x where x->>'family'='klaviyo_ordered_product_events';
  select count(*) into event_records from jsonb_array_elements(p->'references') ref
   join jsonb_array_elements(p->'pages') x on x->>'key'=ref->>'page'
   where x->>'family'='klaviyo_ordered_product_events';
  if p_ordinal>0 then
   select * into prior from evidence.source_batches where workspace_id=w and installation_id=iid and installation_generation=g
    and attempt_id=p_attempt and batch_ordinal=p_ordinal-1 and authority=o and storage_state='committed'
    and handoff_state='pending' and source_state='partial' and retain_until>clock_timestamp();
   if not found or prior.manifest->'klaviyoDatasetRead' is distinct from r or prior.manifest->'klaviyoPackageCoverage' is null
    then raise exception 'KLAVIYO_DATASET_PACKAGE_PREDECESSOR_INVALID';end if;
   event_pages:=event_pages+(prior.manifest->'klaviyoPackageCoverage'->>'pages')::integer;
   event_records:=event_records+(prior.manifest->'klaviyoPackageCoverage'->>'events')::integer;
  end if;
  if event_pages>(r->'coverage'->0->>'pageCount')::integer or event_records>(r->'coverage'->0->>'recordCount')::integer
   or (p_ordinal=package_count-1 and (event_pages<>(r->'coverage'->0->>'pageCount')::integer
    or event_records<>(r->'coverage'->0->>'recordCount')::integer))
   then raise exception 'KLAVIYO_DATASET_PACKAGE_COUNTS_INVALID';end if;
 end if;
 receipt:=evidence.commit_source_batch(o,p_attempt,p_ordinal,p);
 update evidence.source_batches set manifest=manifest||jsonb_build_object('klaviyoDatasetRead',r,'klaviyoDatasetInputDigest',input_hash,'klaviyoRawEligibility',eligibility)
 || case when multipart then jsonb_build_object('klaviyoPackageCoverage',jsonb_build_object('pages',event_pages,'events',event_records)) else '{}'::jsonb end
 where id=(receipt->>'batchId')::bigint and workspace_id=w and installation_id=iid and installation_generation=g;
 if (r->>'deadlineAt')::timestamptz<=clock_timestamp() then raise exception 'KLAVIYO_DATASET_READ_EXPIRED';end if;
 return evidence.read_source_receipt(o,p_attempt,p_ordinal);
end $fn$;

-- The exact interaction IDs remain inside the encrypted page.
create function evidence.read_klaviyo_click_history(o jsonb,p_day date,p_timezone text,p_after bigint)
returns jsonb language plpgsql security definer set search_path='' as $fn$
begin
 if o->>'provider' is distinct from 'klaviyo' or p_day is null or not isfinite(p_day)
  or p_timezone is null or p_after is null or p_after<0 then raise exception 'KLAVIYO_CLICK_HISTORY_INVALID'; end if;
 perform evidence.assert_source_owner(o);
 return coalesce((select jsonb_agg(jsonb_build_object('attemptId',x.attempt_id,'ordinal',0,'day',x.day,'page',
  evidence.read_source_pages(o,x.attempt_id,0,x.page_id-1,1)->0))
 from (select b.attempt_id,b.manifest->'klaviyoDatasetRead'->'window'->>'from' as day,p.id as page_id
  from evidence.source_batches b join evidence.source_pages p on p.batch_id=b.id
   and p.workspace_id=b.workspace_id and p.installation_id=b.installation_id and p.installation_generation=b.installation_generation
  where b.workspace_id=(o->>'workspaceId')::uuid and b.installation_id=(o->>'installationId')::bigint
   and b.installation_generation=(o->>'generation')::bigint and b.authority=o and b.primary_source='klaviyo'
   and b.batch_ordinal=0 and b.storage_state='committed' and b.source_state='complete' and b.retain_until>statement_timestamp()
   and b.manifest->>'privacyRedacted' is distinct from 'true' and b.manifest->>'retentionPruned' is distinct from 'true'
   and b.manifest->'klaviyoDatasetRead'->>'dataset'='account_performance'
   and b.manifest->'klaviyoDatasetRead'->'window'->>'from'<p_day::text
   and b.manifest->'klaviyoRawEligibility'->>'timezone'=p_timezone
   and b.manifest->'klaviyoRawEligibility'->>'includesPreConnectionHours'='false'
   and p.origin='klaviyo' and p.family='klaviyo_link_clicks' and p.field_coverage ? 'interactionSends'
   and p.purged_at is null and p.retain_until>statement_timestamp() and (p_after=0 or p.id<p_after)
  order by p.id desc limit 1) x),'[]'::jsonb);
end $fn$;
revoke all on function evidence.read_klaviyo_click_history(jsonb,date,text,bigint)
 from public,anon,authenticated,service_role,adstable_runtime,adstable_refresh_coordinator;
do $grant$
begin
 if exists(select 1 from pg_catalog.pg_roles where rolname='adstable_klaviyo_source_runner') then
  grant execute on function evidence.read_klaviyo_click_history(jsonb,date,text,bigint) to adstable_klaviyo_source_runner;
 end if;
end $grant$;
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
     or jsonb_typeof(x->'campaignId') is distinct from 'string' or coalesce(x->>'campaignId','') !~ '^[A-Za-z0-9_-]{1,256}$'
     or jsonb_typeof(x->'channelId') is distinct from 'string' or coalesce(x->>'channelId','') !~ '^[A-Za-z0-9_-]{1,256}$'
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
  klaviyo_channel_products jsonb;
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
      null::jsonb as intent_counts, null::text as pmax_spend_asset_group_id, null::text as pmax_purchase_asset_group_id, false as pmax_purchase_report, null::text as pmax_click_asset_group_id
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
        then f.provenance->'pmax_click_asset_group'->>'channelId' end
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
      case when p_provider = 'klaviyo' and f.source_completeness = 'complete' and f.channel_resolution = 'verified'
        and f.channel_type in ('campaign_message','flow_message') and f.native_sold_product_id is not null
        and f.native_sales_metrics ? 'klaviyo_purchase_event_count'
        then jsonb_build_object('purchase', f.native_sales_metrics->>'klaviyo_purchase_event_count') end, null::text, null::text, false, null::text
    from analytics.cpd_product_sales_facts f join available b on b.id = f.source_batch_id
    where f.workspace_id = p_workspace and f.installation_id = p_installation and f.installation_generation = p_generation
      and f.provider_connection_id = selected_connection and f.platform = p_provider and f.platform_account_id = selected_account
      and (p_provider = 'klaviyo' or f.canonical_reporting_account_id = selected_account) and f.business_date between p_start and p_end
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
    select 'klaviyo_link_clicks'::text as table_name, f.business_date, f.source_currency, f.source_timezone, f.coverage,
      coalesce((
        select jsonb_agg(jsonb_build_object('sendDate', click.value->>'sendDate',
          'messageId', click.value->>'messageId', 'productId', click.value->>'productId', 'clicks', click.value->>'clicks'))
        from jsonb_array_elements(f.rows) as click(value)
        where click.value->>'sendDate' is null or (click.value->>'sendDate')::date between p_start and p_end
      ), '[]'::jsonb) as rows
    from scoped_klaviyo_clicks f
  ), klaviyo_intent_clicks_for_report as (
    select 'klaviyo_product_intent_clicks'::text as table_name, f.business_date, f.source_currency, f.source_timezone,
      f.coverage, coalesce((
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
            and p.reporting_scope->'native_breakdowns'->>'provider_medium' = 'email'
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
  ), klaviyo_channel_intent_for_report as (
    select 'klaviyo_channel_intent_product'::text as table_name,
      send.key as send_date, f.source_currency, f.source_timezone, f.metric_extensions->>'metric' as metric,
      item.value->>'campaignType' as campaign_type, item.value->>'campaignId' as campaign_id,
      item.value->>'channelId' as channel_id, item.value->>'productId' as product_id, send.value as count
    from analytics.pd_facts f join available b on b.id=f.source_batch_id
    cross join lateral jsonb_array_elements(f.metric_extensions->'rows') item(value)
    cross join lateral jsonb_each_text(item.value->'sendDays') send
    where p_provider='klaviyo' and f.platform='klaviyo'
      and f.workspace_id=p_workspace and f.installation_id=p_installation and f.installation_generation=p_generation
      and f.provider_connection_id=selected_connection and f.platform_account_id=selected_account
      and f.business_date>=p_start and f.retain_until>statement_timestamp()
      and f.source_completeness='complete' and f.entity_type='klaviyo_product_intent_events'
      and f.extension_schema_version='eo07a-klaviyo-product-intent-v1'
      and f.reporting_scope->>'conversion_scope'='klaviyo_product_intent'
      and f.metric_extensions->>'metric' in ('add_to_cart','checkout')
      and send.key between p_start::text and p_end::text
    union all
    select 'klaviyo_channel_intent_product', f.native_sales_metrics->>'klaviyo_intent_send_date',
      f.source_currency, f.source_timezone, 'purchase', f.root_entity_type, f.root_entity_id,
      f.channel_id, f.native_sold_product_id, f.native_sales_metrics->>'klaviyo_purchase_event_count'
    from analytics.cpd_product_sales_facts f join available b on b.id=f.source_batch_id
    where p_provider='klaviyo' and f.platform='klaviyo'
      and f.workspace_id=p_workspace and f.installation_id=p_installation and f.installation_generation=p_generation
      and f.provider_connection_id=selected_connection and f.platform_account_id=selected_account
      and f.business_date>=p_start and f.retain_until>statement_timestamp()
      and f.source_completeness='complete' and f.channel_resolution='verified' and f.native_sold_product_id is not null
      and f.reporting_scope->>'conversion_scope'='normal'
      and f.reporting_scope->>'time_basis'='native_query_business_date'
      and f.native_sales_metrics ? 'klaviyo_purchase_event_count'
      and f.native_sales_metrics->>'klaviyo_intent_send_date' between p_start::text and p_end::text
  )
  select (select coalesce(jsonb_agg(to_jsonb(row)), '[]'::jsonb) from (select * from facts_for_report limit 20001) row),
    (select coalesce(jsonb_agg(to_jsonb(row)), '[]'::jsonb) from (select * from intent_for_report limit 20001) row),
    (select coalesce(jsonb_agg(to_jsonb(row)), '[]'::jsonb) from (select * from klaviyo_clicks_for_report limit 20001) row),
    (select coalesce(jsonb_agg(to_jsonb(row)), '[]'::jsonb) from (select * from klaviyo_product_intent_for_report limit 20001) row),
    (select coalesce(jsonb_agg(to_jsonb(row)), '[]'::jsonb) from (select * from klaviyo_intent_clicks_for_report limit 20001) row),
    (select coalesce(jsonb_agg(to_jsonb(row)), '[]'::jsonb) from (select * from klaviyo_channel_intent_for_report limit 20001) row)
  into facts, channel_intent, klaviyo_clicks, klaviyo_product_intent, klaviyo_intent_clicks, klaviyo_channel_products;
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
  if jsonb_array_length(klaviyo_channel_products) > 20000 then
    klaviyo_channel_products := '[]'::jsonb;
  end if;
  return facts || channel_intent || klaviyo_clicks || klaviyo_product_intent || klaviyo_intent_clicks || klaviyo_channel_products;
end;
$reader$;

comment on function analytics.read_conversions_facts(uuid,bigint,bigint,date,date,text) is 'eo07a-pmax-intent-asset-group-v1';

comment on function evidence.commit_klaviyo_dataset_source(jsonb,uuid,integer,jsonb,jsonb) is 'klaviyo-product-intent-v1';

commit;
