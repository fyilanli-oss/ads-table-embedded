begin;
set local role adstable_owner;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

-- The period remains authoritative. Only superseded values go into history.
create table integrations.klaviyo_email_spend_history (
  period_id uuid not null references integrations.klaviyo_email_spend_periods(id) on delete cascade,
  correction_version bigint not null check (correction_version > 0),
  workspace_id uuid not null,
  install_generation bigint not null,
  amount numeric(10,2) not null check (amount >= 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  effective_from date not null,
  replaced_at timestamptz not null,
  retain_until timestamptz not null,
  primary key (period_id, correction_version)
);
create index klaviyo_email_spend_history_expiry on integrations.klaviyo_email_spend_history
  (workspace_id, install_generation, retain_until);
alter table integrations.klaviyo_email_spend_history enable row level security;
revoke all on integrations.klaviyo_email_spend_history from public, anon, authenticated, service_role, adstable_runtime;

create function integrations.archive_klaviyo_spend() returns trigger
language plpgsql security invoker set search_path = '' as $fn$
declare zone text; last_day date; expires timestamptz;
begin
  if new.correction_version <> old.correction_version + 1 then
    raise exception 'KLAVIYO_SPEND_VERSION_REQUIRED';
  end if;
  select a.timezone_name into strict zone from integrations.provider_accounts a
    where a.id = old.account_id and a.connection_id = old.connection_id
      and a.workspace_id = old.workspace_id and a.install_generation = old.install_generation;
  -- An estimate can serve many years. Use the last applicable local report day,
  -- never the insertion date. The correction day may already have been published.
  select least((statement_timestamp() at time zone zone)::date, min(p.effective_from) - 1)
    into last_day from integrations.klaviyo_email_spend_periods p
    where p.connection_id = old.connection_id and p.account_id = old.account_id
      and (p.effective_from,p.created_at,p.id) > (old.effective_from,old.created_at,old.id);
  expires := analytics.report_retention_until(greatest(last_day,old.effective_from), zone);
  if expires > statement_timestamp() then
    insert into integrations.klaviyo_email_spend_history
      (period_id, correction_version, workspace_id, install_generation, amount, currency,
       effective_from, replaced_at, retain_until)
    values (old.id, old.correction_version, old.workspace_id, old.install_generation,
      old.estimated_30_day_email_spend, old.source_currency, old.effective_from, statement_timestamp(), expires);
  end if;
  return new;
end $fn$;
revoke all on function integrations.archive_klaviyo_spend() from public, anon, authenticated, service_role, adstable_runtime;
create trigger archive_klaviyo_spend after update of estimated_30_day_email_spend, correction_version
  on integrations.klaviyo_email_spend_periods for each row
  when (old.estimated_30_day_email_spend is distinct from new.estimated_30_day_email_spend
     or old.correction_version is distinct from new.correction_version)
  execute function integrations.archive_klaviyo_spend();

-- Share the existing bounded, installation-scoped cleanup and its replay protection.
do $migration$
declare
  ddl text := pg_get_functiondef('analytics.cleanup_dataset_retention(uuid,bigint,bigint,uuid,text,bigint,integer,timestamptz,jsonb)'::regprocedure);
  marker text := ' receipt:=jsonb_build_object(''status'',''completed'',''scope'',''bounded_scan_only''';
begin
  if cardinality(string_to_array(ddl,marker)) <> 2 then raise exception 'RETENTION_LAYOUT_CHANGED'; end if;
  ddl := replace(ddl,marker,$body$
 if t='pd_facts' then
   delete from integrations.klaviyo_email_spend_history h
    where (h.period_id,h.correction_version) in (
      select x.period_id,x.correction_version from integrations.klaviyo_email_spend_history x
       where x.workspace_id=w and x.install_generation=g and x.retain_until<=statement_timestamp()
       order by x.retain_until,x.period_id,x.correction_version limit n for update skip locked
    );
   if clock_timestamp()>=d then raise exception 'DATASET_RETENTION_DEADLINE';end if;
 end if;
$body$ || marker);
  execute ddl;
end $migration$;

-- Both lookups bind identity, amount and revision to the same selected row.
do $migration$
declare
  ddl text := pg_get_functiondef('analytics.read_conversions_facts(uuid,bigint,bigint,date,date,text)'::regprocedure);
  original text; replacement text; marker text;
  basis text := $basis$case when period.source_currency = f.source_currency
        then period.estimated_30_day_email_spend::text end as amount,
        period.id as spend_period_id, period.correction_version::text as correction_version,
        period.effective_from as spend_effective_from$basis$;
begin
  for original,replacement in select * from (values
    ($old$select case when period.source_currency = f.source_currency
        then period.estimated_30_day_email_spend::text end as amount$old$, 'select ' || basis),
    ('end as klaviyo_medium
    from native_performance f', 'end as klaviyo_medium, estimated.spend_period_id, estimated.correction_version, estimated.spend_effective_from
    from native_performance f'),
    ('    from analytics.cpd_product_performance_facts f join available', '      , null::uuid, null::text, null::date
    from analytics.cpd_product_performance_facts f join available'),
    ('    from analytics.cpd_product_sales_facts f join available b on b.id = f.source_batch_id', '      , null::uuid, null::text, null::date
    from analytics.cpd_product_sales_facts f join available b on b.id = f.source_batch_id'),
    ($old$case when f.klaviyo_medium = 'email' then (
        select case when period.source_currency = f.source_currency
          then period.estimated_30_day_email_spend::text end
        from integrations.klaviyo_email_spend_periods period
        where period.connection_id = selected_connection and period.provider_account_id = selected_account
          and period.workspace_id = p_workspace and period.install_generation = p_generation
          and period.effective_from <= f.business_date
        order by period.effective_from desc, period.created_at desc, period.id desc limit 1
      ) end as klaviyo_monthly_estimate,$old$,
      $new$estimated.amount as klaviyo_monthly_estimate, estimated.spend_period_id, estimated.correction_version, estimated.spend_effective_from,$new$),
    ($old$from scoped_klaviyo_clicks f
    where f.klaviyo_medium <> 'email'$old$,
     $new$from scoped_klaviyo_clicks f
    left join lateral (
      select $new$ || basis || $new$
      from integrations.klaviyo_email_spend_periods period
      where f.klaviyo_medium = 'email' and period.connection_id = selected_connection
        and period.provider_account_id = selected_account and period.workspace_id = p_workspace
        and period.install_generation = p_generation and period.effective_from <= f.business_date
      order by period.effective_from desc, period.created_at desc, period.id desc limit 1
    ) estimated on true
    where f.klaviyo_medium <> 'email'$new$)
  ) changes(a,b) loop
    if cardinality(string_to_array(ddl,original)) <> 2 then
      raise exception 'KLAVIYO_SPEND_HISTORY_LAYOUT_CHANGED %',left(original,75);
    end if;
    ddl := replace(ddl,original,replacement);
  end loop;
  -- Keep the original result shape for rows without a matching email estimate.
  foreach original in array array['facts_for_report','klaviyo_clicks_for_report'] loop
    marker := 'jsonb_agg(to_jsonb(row)), ''[]''::jsonb) from (select * from ' || original || ' ';
    if cardinality(string_to_array(ddl,marker)) <> 2 then raise exception 'KLAVIYO_BASIS_PROJECTION_CHANGED'; end if;
    ddl := replace(ddl,marker,replace(marker,'to_jsonb(row)', $project$case when row.klaviyo_monthly_estimate is null
      then to_jsonb(row) - array['spend_period_id','correction_version','spend_effective_from']
      else to_jsonb(row) end$project$));
  end loop;
  execute ddl;
end $migration$;
commit;
