begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
set local role adstable_owner;

-- Freeze the scoped reader at this migration. Keep the existing function, its
-- grants and result unchanged. Extra columns are private to the Funnel reader.
do $migration$
declare
  ddl text := pg_catalog.pg_get_functiondef('analytics.read_conversions_facts(uuid,bigint,bigint,date,date,text)'::regprocedure);
  original text;
  replacement text;
begin
  for original, replacement in select * from (values
    ('CREATE OR REPLACE FUNCTION analytics.read_conversions_facts(', 'CREATE FUNCTION analytics.read_product_funnel_facts('),
    ($old$p_provider not in ('google_ads','meta','klaviyo')$old$, $new$p_provider not in ('google_ads','klaviyo')$new$),
    ($old$f.native_product_id, null, f.product_context,$old$,
     $new$f.native_product_id, null, f.product_context, null::text, null::text,$new$),
    ($old$null, f.native_sold_product_id, f.product_context,$old$,
     $new$null, f.native_sold_product_id, f.product_context,
      f.native_advertised_product_id, f.native_sales_metrics->>'metrics.lead_units_sold',$new$),
    ($old$null::text as verified_shopify_product_id, null::text as verified_shopify_product_title,$old$,
     $new$null::text as advertised_id, null::text as lead_units, null::text as verified_shopify_product_id, null::text as verified_shopify_product_title,$new$),
    ($old$'send_date', attribution.send_day,$old$,
     $new$'send_date', attribution.send_day,
        'message_labels', (
          select jsonb_build_object('campaign', min(p.root_entity_name), 'channel', min(p.entity_name))
          from scoped_performance p
          where p.business_date = coalesce(attribution.send_day, f.business_date)
            and p.root_entity_type = case when f.channel_resolution = 'verified' then f.root_entity_type else 'campaign' end
            and p.root_entity_id = case when f.channel_resolution = 'verified' then f.root_entity_id
              else f.native_sales_metrics->'klaviyo_open_sale'->>'campaignId' end
            and p.entity_type = case when f.channel_resolution = 'verified' then f.channel_type else 'campaign_message' end
            and p.entity_id = case when f.channel_resolution = 'verified' then f.channel_id
              else f.native_sales_metrics->'klaviyo_open_sale'->>'messageId' end
            and p.source_completeness = 'complete' and p.source_currency = f.source_currency
            and p.source_timezone = f.source_timezone
          having count(distinct p.root_entity_name) = 1 and count(distinct p.entity_name) = 1
        ),$new$),
    ($old$'channel', m.message_name,
          'productId', click.value->>'productId'$old$,
     $new$'channel', m.message_name,
          'productTitle', f.product_titles->>(click.value->>'productId'), 'productId', click.value->>'productId'$new$)
  ) as patches(before_sql, after_sql)
  loop
    if cardinality(string_to_array(ddl, original)) <> 2 then
      raise exception 'FUNNEL_READER_LAYOUT_CHANGED %', original;
    end if;
    ddl := replace(ddl, original, replacement);
  end loop;
  execute ddl;
end;
$migration$;
revoke all on function analytics.read_product_funnel_facts(uuid,bigint,bigint,date,date,text) from public;
grant execute on function analytics.read_product_funnel_facts(uuid,bigint,bigint,date,date,text) to adstable_runtime;
commit;
