-- Isolated replay only. Preserve the existing owner, grants and provider scoping.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
set local role adstable_owner;
do $migration$
declare
  ddl text := pg_catalog.pg_get_functiondef('analytics.validate_dataset_fact()'::regprocedure);
  original text;
  replacement text;
begin
  for original, replacement in select * from (values
    ($find$or (new.provenance ? 'reporting_currency') is distinct from (new.provenance ? 'fx_policy')$find$, $new$  +(case when new.provenance ? 'google_product_title' then 1 else 0 end)
 or (new.provenance ? 'google_product_title' and not coalesce((
    new.platform = 'google_ads'
    and ((tg_table_name = 'cpd_product_performance_facts' and j->>'product_mapping_id' is not null)
      or (tg_table_name = 'cpd_product_sales_facts' and j->>'sold_product_mapping_id' is not null))
    and jsonb_typeof(new.provenance->'google_product_title') = 'string'
    and length(trim(new.provenance->>'google_product_title')) > 0
    and octet_length(new.provenance->>'google_product_title') <= 128
    and new.provenance->>'google_product_title' !~ '[[:cntrl:]]'), false))
 or (new.provenance ? 'reporting_currency') is distinct from (new.provenance ? 'fx_policy')$new$)
  ) as patches(before_sql, after_sql)
  loop
    if cardinality(string_to_array(ddl, original)) <> 2 then
      raise exception 'CONVERSION_TITLE_LAYOUT_CHANGED';
    end if;
    ddl := replace(ddl, original, replacement);
  end loop;
  execute ddl;
end;
$migration$;
do $migration$
declare
  ddl text := pg_catalog.pg_get_functiondef('analytics.read_conversions_facts(uuid,bigint,bigint,date,date,text)'::regprocedure);
  original text;
  replacement text;
begin
  for original, replacement in select * from (values
    ($find$null::text as verified_shopify_product_id$find$, $new$null::text as verified_shopify_product_id, null::text as verified_shopify_product_title$new$),
    ($find$f.native_product_id, null, f.product_context,
      case when p_provider = 'google_ads' then (
        select m.shopify_product_id
        from identity.product_identity_mappings m
        where m.id = f.product_mapping_id
          and m.workspace_id = f.workspace_id and m.installation_id = f.installation_id
          and m.installation_generation = f.installation_generation
          and m.mapping_state = 'verified' and m.retain_until > statement_timestamp()
          and m.native_product_id = f.native_product_id and m.native_context = f.product_context
          and m.identity_key_canonical::jsonb->>'provider' = 'google_ads'
          and m.identity_key_canonical::jsonb->>'accountId' = f.platform_account_id
      ) end$find$, $new$f.native_product_id, null, f.product_context,
      case when p_provider = 'google_ads' then (
        select m.shopify_product_id
        from identity.product_identity_mappings m
        where m.id = f.product_mapping_id
          and m.workspace_id = f.workspace_id and m.installation_id = f.installation_id
          and m.installation_generation = f.installation_generation
          and m.mapping_state = 'verified' and m.retain_until > statement_timestamp()
          and m.native_product_id = f.native_product_id and m.native_context = f.product_context
          and m.identity_key_canonical::jsonb->>'provider' = 'google_ads'
          and m.identity_key_canonical::jsonb->>'accountId' = f.platform_account_id
      ) end, case when p_provider = 'google_ads' then f.provenance->>'google_product_title' end$new$),
    ($find$null, f.native_sold_product_id, f.product_context,
      case when p_provider = 'google_ads' then (
        select m.shopify_product_id
        from identity.product_identity_mappings m
        where m.id = f.sold_product_mapping_id
          and m.workspace_id = f.workspace_id and m.installation_id = f.installation_id
          and m.installation_generation = f.installation_generation
          and m.mapping_state = 'verified' and m.retain_until > statement_timestamp()
          and m.native_product_id = f.native_sold_product_id and m.native_context = f.product_context
          and m.identity_key_canonical::jsonb->>'provider' = 'google_ads'
          and m.identity_key_canonical::jsonb->>'accountId' = f.platform_account_id
      ) end$find$, $new$null, f.native_sold_product_id, f.product_context,
      case when p_provider = 'google_ads' then (
        select m.shopify_product_id
        from identity.product_identity_mappings m
        where m.id = f.sold_product_mapping_id
          and m.workspace_id = f.workspace_id and m.installation_id = f.installation_id
          and m.installation_generation = f.installation_generation
          and m.mapping_state = 'verified' and m.retain_until > statement_timestamp()
          and m.native_product_id = f.native_sold_product_id and m.native_context = f.product_context
          and m.identity_key_canonical::jsonb->>'provider' = 'google_ads'
          and m.identity_key_canonical::jsonb->>'accountId' = f.platform_account_id
      ) end, case when p_provider = 'google_ads' then f.provenance->>'google_product_title' end$new$)
  ) as patches(before_sql, after_sql)
  loop
    if cardinality(string_to_array(ddl, original)) <> 2 then
      raise exception 'CONVERSION_TITLE_LAYOUT_CHANGED';
    end if;
    ddl := replace(ddl, original, replacement);
  end loop;
  execute ddl;
end;
$migration$;
commit;
