begin;
set local role adstable_owner;
set local lock_timeout = '5s';

-- Keep the sale on its original receipt. Only look up labels on the verified send day.
do $migration$
declare
  body text := pg_get_functiondef('analytics.read_shopify_report_dataset(uuid,bigint,bigint,text,text,uuid,text,date,text,uuid,text,jsonb,integer)'::regprocedure);
  resolution text := $s$case when opened.proof is not null then 'verified' else f.channel_resolution end as channel_resolution$s$;
  label_day text := $s$and pd.business_date = p_day and pd.source_batch_id = any(source_ids) and pd.source_completeness = 'complete'$s$;
  channel text := $s$'channelName',labels.channel_name$s$;
  campaign text := $s$coalesce(f.root_entity_name,labels.campaign_name)$s$;
begin
  if strpos(body,resolution)=0 or strpos(body,label_day)=0 or strpos(body,channel)=0 or strpos(body,campaign)=0 then
    raise exception 'Unexpected Klaviyo Contribution reader';
  end if;
  body := replace(body,resolution,resolution||$s$,
    case when f.platform='klaviyo' and (opened.proof is not null or f.channel_resolution='verified')
      then coalesce(f.native_sales_metrics->>'klaviyo_open_send_date',
                    f.native_sales_metrics->>'klaviyo_intent_send_date')::date end as send_day$s$);
  body := replace(body,channel,channel||$s$,'attributionDate',effective.send_day$s$);
  body := replace(body,campaign,'coalesce(labels.campaign_name,f.root_entity_name)');
  execute replace(body,label_day,$s$and pd.business_date=coalesce(effective.send_day,p_day)
      and pd.source_completeness='complete' and pd.retain_until>statement_timestamp() and pd.source_timezone=p_timezone
      and ((pd.business_date=p_day and pd.source_batch_id=any(source_ids))
        or (pd.business_date<p_day and exists (
          select 1 from evidence.source_batches b
          where b.id=pd.source_batch_id and b.workspace_id=p_workspace and b.installation_id=p_installation
            and b.installation_generation=p_generation and b.primary_source=p_provider and b.shop_id=p_shop
            and b.authority->>'accountId'=p_account and b.authority->>'connectionId'=p_connection::text
            and b.storage_state='committed' and b.handoff_state='consumed' and b.handoff_receipt is not null
            and b.retain_until>statement_timestamp() and b.manifest->'privacyRedacted' is distinct from 'true'::jsonb
            and not (b.manifest ?| array['datasetReconciliationMismatch','datasetSupersededBy'])
        )))$s$);
end $migration$;
commit;
