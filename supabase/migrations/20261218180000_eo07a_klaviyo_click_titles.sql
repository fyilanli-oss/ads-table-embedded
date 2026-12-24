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
    ($find$+(case when new.provenance ? 'pmax_purchase_asset_group' then 1 else 0 end)$find$, $new$+(case when new.provenance ? 'pmax_purchase_asset_group' then 1 else 0 end) +(case when new.provenance ? 'klaviyo_product_titles' then 1 else 0 end)$new$),
    ($find$or (new.provenance ? 'reporting_currency') is distinct from (new.provenance ? 'fx_policy')$find$, $new$or (new.provenance ? 'klaviyo_product_titles' and (
    new.platform is distinct from 'klaviyo' or tg_table_name <> 'pd_facts'
    or new.extension_schema_version is distinct from 'eo07a-klaviyo-send-day-clicks-v1'
    or jsonb_typeof(new.provenance->'klaviyo_product_titles') is distinct from 'object'
    or new.provenance->'klaviyo_product_titles' = '{}'::jsonb
    or exists (
      select 1 from jsonb_each(new.provenance->'klaviyo_product_titles') as label(pid,title)
      where jsonb_typeof(title) is distinct from 'string' or trim(title #>> '{}') = ''
        or octet_length(title #>> '{}') > 128 or title #>> '{}' ~ '[[:cntrl:]]'
        or not exists (select 1 from jsonb_array_elements(new.metric_extensions->'rows') as link
          where link->>'productId' = pid)
    )))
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
    ($find$f.metric_extensions->'rows' as rows,$find$, $new$f.metric_extensions->'rows' as rows, f.provenance->'klaviyo_product_titles' as product_titles,$new$),
    ($find$select jsonb_agg(jsonb_build_object('sendDate', click.value->>'sendDate',$find$, $new$select jsonb_agg(jsonb_build_object('sendDate', click.value->>'sendDate', 'productTitle', f.product_titles->>(click.value->>'productId'),$new$)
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
