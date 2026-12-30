-- Keep the existing scoped reader (including any intervening Klaviyo attribution changes).
-- Extend only the three aligned SELECT lists. Abort on a changed or ambiguous layout.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
set local role adstable_owner;
do $migration$
declare
  ddl text := pg_catalog.pg_get_functiondef('analytics.read_conversions_facts(uuid,bigint,bigint,date,date,text)'::regprocedure);
  original text;
  replacement text;
begin
  if position('verified_shopify_product_id' in ddl) > 0 then
    raise exception 'GOOGLE_CONVERSION_PARENT_ALREADY_PRESENT';
  end if;
  for original, replacement in select * from (values
    ($find$null::text as native_product_id, null::text as native_sold_product_id, '{}'::jsonb as product_context$find$, $new$null::text as native_product_id, null::text as native_sold_product_id, '{}'::jsonb as product_context,
      null::text as verified_shopify_product_id$new$),
    ($find$f.native_product_id, null, f.product_context$find$, $new$f.native_product_id, null, f.product_context,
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
      ) end$new$),
    ($find$null, f.native_sold_product_id, f.product_context$find$, $new$null, f.native_sold_product_id, f.product_context,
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
      ) end$new$)
  ) as patches(before_sql, after_sql)
  loop
    if cardinality(string_to_array(ddl, original)) <> 2 then
      raise exception 'GOOGLE_CONVERSION_READER_LAYOUT_CHANGED';
    end if;
    ddl := replace(ddl, original, replacement);
  end loop;
  execute ddl;
end;
$migration$;
commit;
