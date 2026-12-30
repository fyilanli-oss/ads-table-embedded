begin;
set local role adstable_owner;
set local lock_timeout = '5s';
-- Keep the existing account, retention, receipt and sales scopes. Email clicks
-- belong to the activity date even when the send is outside the report.
do $migration$
declare
  ddl text := pg_catalog.pg_get_functiondef('analytics.read_conversions_facts(uuid,bigint,bigint,date,date,text)'::regprocedure);
  original text;
  replacement text;
begin
  for original, replacement in select * from (values
    ($old$f.coverage, f.klaviyo_medium,
      coalesce(($old$, $new$f.coverage, f.klaviyo_medium,
      case when f.klaviyo_medium = 'email' then (
        select period.estimated_30_day_email_spend::text
        from integrations.klaviyo_email_spend_periods period
        where period.connection_id = selected_connection and period.provider_account_id = selected_account
          and period.workspace_id = p_workspace and period.install_generation = p_generation
          and period.source_currency = f.source_currency and period.effective_from <= f.business_date
        order by period.effective_from desc limit 1
      ) end as klaviyo_monthly_estimate,
      coalesce(($new$),
    ($old$'sendDate', click.value->>'sendDate', 'productTitle'$old$, $new$'sendDate', click.value->>'sendDate',
          'message', case when f.klaviyo_medium = 'email' then (
            select jsonb_build_object('campaignType', min(p.root_entity_type), 'campaignId', min(p.root_entity_id),
              'campaign', min(p.root_entity_name), 'channel', min(p.entity_name))
            from scoped_performance p
            where p.business_date = (click.value->>'sendDate')::date and p.entity_id = click.value->>'messageId'
              and p.root_entity_type in ('campaign','flow') and p.entity_type = p.root_entity_type || '_message'
              and p.root_entity_id is not null and p.source_completeness = 'complete'
              and p.reporting_scope->'native_breakdowns'->>'provider_medium' = 'email'
              and p.source_currency = f.source_currency and p.source_timezone = f.source_timezone
            having count(distinct (p.root_entity_type, p.root_entity_id)) = 1
          ) end, 'productTitle'$new$),
    ($old$where click.value->>'sendDate' is null or (click.value->>'sendDate')::date between p_start and p_end$old$,
     $new$where f.klaviyo_medium = 'email' or click.value->>'sendDate' is null or (click.value->>'sendDate')::date between p_start and p_end$new$),
    ($old$from scoped_klaviyo_clicks f
  ), klaviyo_intent_clicks_for_report$old$,
     $new$from scoped_klaviyo_clicks f
    where f.klaviyo_medium <> 'email' or f.business_date between p_start and p_end
  ), klaviyo_intent_clicks_for_report$new$)
  ) as patches(before_sql, after_sql)
  loop
    if cardinality(string_to_array(ddl, original)) <> 2 then
      raise exception 'KLAVIYO_CLICK_DAY_READER_LAYOUT_CHANGED';
    end if;
    ddl := replace(ddl, original, replacement);
  end loop;
  execute ddl;
end;
$migration$;
commit;
