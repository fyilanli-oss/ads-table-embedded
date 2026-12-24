begin;
set local role adstable_owner;
set local lock_timeout = '5s';

-- Extend the page validation without changing the existing metric proofs.
do $migration$
declare
  body text := pg_get_functiondef('analytics.validate_dataset_fact()'::regprocedure);
  entry text := $s$+(case when new.provenance ? 'pmax_click_asset_group' then 1 else 0 end)$s$;
  a int := strpos(body, $s$if new.provenance ? 'pmax_click_asset_group' then$s$);
  b int := strpos(body, $s$if new.provenance ? 'pmax_purchase_asset_group' then$s$);
  proof text;
begin
  if a=0 or b<=a or strpos(body,entry)=0 then raise exception 'Unexpected PMax validator'; end if;
  proof := substring(body from a for b-a);
  proof := replace(replace(proof,'pmax_click_asset_group','pmax_impression_asset_group'),
    'PMAX_CLICK_ASSET_GROUP','PMAX_IMPRESSION_ASSET_GROUP');
  proof := replace(replace(proof,'metrics.clicks','metrics.impressions'),
    $s$or j->>'click' is null$s$,$s$or coalesce((j->>'impression')::numeric,0)<=0$s$);
  if strpos(proof,'metrics.impressions')=0 or strpos(proof,'<=0')=0 then raise exception 'Unexpected PMax fields'; end if;
  body := overlay(body placing proof from b for 0);
  execute replace(body,entry,entry||' '||replace(entry,'pmax_click_asset_group','pmax_impression_asset_group'));
end $migration$;

-- Both queries already share the publication receipts, account and business day.
-- Keep this offer identity internal to Contribution and never change sale facts.
do $migration$
declare
  body text := pg_get_functiondef('analytics.read_shopify_report_dataset(uuid,bigint,bigint,text,text,uuid,text,date,text,uuid,text,jsonb,integer)'::regprocedure);
  sale text := $s$'advertisedProductId',advertised.shopify_product_id$s$;
  fields text := $s$f.channel_type as "channelType", f.channel_id as "channelId", m.shopify_product_id as "productId"$s$;
  condition text := $s$f.channel_resolution = 'verified' and f.source_completeness = 'complete' and f.impression > 0$s$;
begin
  if strpos(body,sale)=0 or strpos(body,fields)=0 or strpos(body,condition)=0 then
    raise exception 'Unexpected Contribution reader';
  end if;
  body := replace(body,sale,sale||$s$,
    'pmaxOffer',case when p_provider='google_ads' and f.campaign_type='PERFORMANCE_MAX'
      then jsonb_build_array(f.product_context,f.native_advertised_product_id) end$s$);
  body := replace(body,fields,$s$
        case when f.channel_resolution='verified' then f.channel_type
          when f.provenance ? 'pmax_impression_asset_group' then 'asset_group' end as "channelType",
        case when f.channel_resolution='verified' then f.channel_id
          else f.provenance->'pmax_impression_asset_group'->>'channelId' end as "channelId",
        m.shopify_product_id as "productId",
        case when p_provider='google_ads' and f.campaign_type='PERFORMANCE_MAX'
          then jsonb_build_array(f.product_context,f.native_product_id) end as "pmaxOffer"$s$);
  execute replace(body,condition,$s$(f.channel_resolution='verified'
          or (p_provider='google_ads' and f.campaign_type='PERFORMANCE_MAX'))
          and f.source_completeness='complete' and f.impression>0$s$);
end $migration$;
commit;
