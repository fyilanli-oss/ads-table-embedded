begin;
set local role adstable_owner;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

-- Only expose the advertising offer for Google sales in the scoped reader.
-- The separate Funnel reader and the original source attribution stay intact.
do $migration$
declare
  ddl text := pg_catalog.pg_get_functiondef('analytics.read_conversions_facts(uuid,bigint,bigint,date,date,text)'::regprocedure);
  original text;
  replacement text;
begin
  for original, replacement in select * from (values
    ('null::text as native_sold_product_id,', 'null::text as native_sold_product_id, null::text as native_advertised_product_id,'),
    ('f.native_product_id, null, f.product_context,', 'f.native_product_id, null, null::text, f.product_context,'),
    ('null, f.native_sold_product_id, f.product_context,',
     $new$null, f.native_sold_product_id, case when p_provider = 'google_ads' then f.native_advertised_product_id end, f.product_context,$new$)
  ) as patches(before_sql, after_sql)
  loop
    if cardinality(string_to_array(ddl, original)) <> 2 then
      raise exception 'GOOGLE_CONVERSION_ADVERTISED_ID_LAYOUT_CHANGED';
    end if;
    ddl := replace(ddl, original, replacement);
  end loop;
  execute ddl;
end;
$migration$;
commit;
