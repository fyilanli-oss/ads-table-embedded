begin;
set local role adstable_owner;
set local lock_timeout = '5s';

-- Labels belong to the same consumed publication as the sales and placements.
-- Resolve display names separately so a name never participates in attribution.
do $migration$
declare
  body text := pg_get_functiondef('analytics.read_shopify_report_dataset(uuid,bigint,bigint,text,text,uuid,text,date,text,uuid,text,jsonb,integer)'::regprocedure);
  sold text := $s$'soldProductTitle',case when verified.product_id is not null$s$;
  product text := $s$m.shopify_product_id as "productId",$s$;
  result text := $s$'placements',placements,$s$;
begin
  if strpos(body,sold)=0 or strpos(body,product)=0 or strpos(body,result)=0 then
    raise exception 'Unexpected Contribution label reader';
  end if;
  body := replace(body,sold,$s$'soldProductTitle',case
      when p_provider='google_ads' and sold.id is not null then f.provenance->>'google_product_title'
      when verified.product_id is not null$s$);
  body := replace(body,product,product||$s$
        case when p_provider='google_ads' then f.provenance->>'google_product_title' end as "productTitle",$s$);
  execute replace(body,result,result||$s$
    'googleChannels',case when p_provider='google_ads' then (
      select jsonb_agg(to_jsonb(c) order by c."campaignId",c."channelType",c."channelId")
      from (
        select pd.root_entity_type as "campaignType", pd.root_entity_id as "campaignId",
          pd.entity_type as "channelType", pd.entity_id as "channelId", min(pd.entity_name) as "channelName"
        from analytics.pd_facts pd
        where pd.workspace_id=p_workspace and pd.installation_id=p_installation
          and pd.installation_generation=p_generation and pd.platform=p_provider
          and pd.provider_connection_id=p_connection and pd.platform_account_id=p_account
          and pd.business_date=p_day and pd.source_batch_id=any(source_ids)
          and pd.source_completeness='complete'
          and (pd.campaign_type,pd.entity_type) in (('PERFORMANCE_MAX','asset_group'),('SHOPPING','ad_group'))
        group by pd.root_entity_type,pd.root_entity_id,pd.entity_type,pd.entity_id
        having count(distinct pd.entity_name)=1
      ) c
    ) end,$s$);
end $migration$;
commit;
