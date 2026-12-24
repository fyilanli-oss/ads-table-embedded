-- Change only the spend lookups. Keep the installed reader's product identities,
-- channel evidence, account scoping and any other provider-specific columns.
begin;
set local role adstable_owner;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

do $migration$
declare
  ddl text := pg_catalog.pg_get_functiondef('analytics.read_conversions_facts(uuid,bigint,bigint,date,date,text)'::regprocedure);
  previous text := $old$    left join lateral (
      select period.estimated_30_day_email_spend::text as amount
      from integrations.klaviyo_email_spend_periods period
      where p_provider = 'klaviyo' and f.reporting_scope->'native_breakdowns'->>'provider_medium' = 'email'
        and period.connection_id = selected_connection and period.provider_account_id = selected_account
        and period.workspace_id = p_workspace and period.install_generation = p_generation
        and period.source_currency = f.source_currency and period.effective_from <= f.business_date
      order by period.effective_from desc
      limit 1
    ) estimated on true$old$;
  updated text := $new$    left join lateral (
      -- Select the applicable period before testing currency. Never fall back to a superseded amount.
      select case when period.source_currency = f.source_currency
        then period.estimated_30_day_email_spend::text end as amount
      from integrations.klaviyo_email_spend_periods period
      where p_provider = 'klaviyo' and f.reporting_scope->'native_breakdowns'->>'provider_medium' = 'email'
        and period.connection_id = selected_connection and period.provider_account_id = selected_account
        and period.workspace_id = p_workspace and period.install_generation = p_generation
        and period.effective_from <= f.business_date
      order by period.effective_from desc, period.created_at desc, period.id desc
      limit 1
    ) estimated on true$new$;
begin
  if cardinality(string_to_array(ddl, previous)) <> 2 then
    raise exception 'D01_KLAVIYO_SPEND_READER_LAYOUT_CHANGED';
  end if;
  ddl := replace(ddl, previous, updated);

  -- Readers with email activity-day allocation also look up the period on the click day.
  if position('from scoped_klaviyo_clicks f' in ddl) > 0 and
     position('select period.estimated_30_day_email_spend::text' in ddl) > 0 then
    previous := $old$        select period.estimated_30_day_email_spend::text
        from integrations.klaviyo_email_spend_periods period
        where period.connection_id = selected_connection and period.provider_account_id = selected_account
          and period.workspace_id = p_workspace and period.install_generation = p_generation
          and period.source_currency = f.source_currency and period.effective_from <= f.business_date
        order by period.effective_from desc limit 1$old$;
    updated := $new$        select case when period.source_currency = f.source_currency
          then period.estimated_30_day_email_spend::text end
        from integrations.klaviyo_email_spend_periods period
        where period.connection_id = selected_connection and period.provider_account_id = selected_account
          and period.workspace_id = p_workspace and period.install_generation = p_generation
          and period.effective_from <= f.business_date
        order by period.effective_from desc, period.created_at desc, period.id desc limit 1$new$;
    if cardinality(string_to_array(ddl, previous)) <> 2 then
      raise exception 'D01_KLAVIYO_CLICK_SPEND_READER_LAYOUT_CHANGED';
    end if;
    ddl := replace(ddl, previous, updated);
  end if;
  execute ddl;
end;
$migration$;
commit;
