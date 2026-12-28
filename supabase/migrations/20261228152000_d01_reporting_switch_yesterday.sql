begin;
set local role adstable_owner;

-- Coverage is an authorization for a business day, never a backdated OAuth event.
create table operations.reporting_switch_coverage (
  connection_id uuid primary key references integrations.provider_connections(id) on delete cascade,
  provider text not null, account_id text not null, effective_at timestamptz not null,
  zone_name text not null, business_day date not null
);
alter table operations.reporting_switch_coverage enable row level security;
alter table operations.reporting_switch_coverage force row level security;
create policy switch_owner on operations.reporting_switch_coverage to adstable_owner using(true) with check(true);
revoke all on operations.reporting_switch_coverage from public;

create function operations.reporting_coverage_ms(cid uuid,p text,a text,z text,t timestamptz)
returns bigint language sql stable set search_path='' as $$
  select floor(extract(epoch from coalesce((
    select business_day::timestamp at time zone zone_name from operations.reporting_switch_coverage
    where connection_id=cid and provider=p and account_id=a and zone_name=z and effective_at=t
  ),t))*1000)::bigint
$$;
revoke all on function operations.reporting_coverage_ms(uuid,text,text,text,timestamptz) from public;

-- Compare the completed read by account, including previous reporting selections.
-- Do not replay old credentials or claim that a Shopify delivery was acknowledged.
create function operations.switch_day_stored(w uuid,g bigint,p text,a text,d date)
returns boolean language sql stable set search_path='' as $$
  select exists(
    select from operations.refresh_work_bindings b
    join operations.refresh_runs r using(workspace_id,install_generation,provider,account_id,job_id,fence)
    join evidence.source_batches s on s.workspace_id=b.workspace_id and s.installation_generation=g
      and s.primary_source=p and s.authority->>'accountId'=a
      and s.authority->>'connectionId'=b.source->>'connectionId'
      and s.authority->>'connectionVersion'=b.source->>'connectionVersion'
      and s.authority->>'selectionEpoch' is not distinct from b.source->>'selectionId'
    cross join lateral (select coalesce(s.manifest->'googleDailyReceipt',s.manifest->'klaviyoDailyReceipt',
      s.manifest->'datasetReconciliation') as receipt,
      s.manifest->(case p when 'google_ads' then 'googleDatasetRead' else p||'DatasetRead' end) as binding) x
    where b.workspace_id=w and b.install_generation=g and b.provider=p and b.account_id=a
      and b.from_date=d and b.to_date=d and r.status='completed'
      and binding->>'jobId'=b.job_id and binding->>'fence'=b.fence::text
      and s.storage_state='committed' and not (s.manifest ? 'datasetSupersededBy')
      and receipt->>'businessDate'=d::text and receipt->>'digest' is not null
      and receipt @> '{"status":"consumed","comparison":"matched","consumerReceipt":true,"checkpointAdvanced":true}'::jsonb
  )
$$;
revoke all on function operations.switch_day_stored(uuid,bigint,text,text,date) from public;

create function operations.queue_reporting_switch() returns trigger
language plpgsql set search_path='' as $$
declare
  src jsonb;
  d date;
  t timestamptz;
  stored boolean;
begin
  src:=operations.refresh_preflight_source(new.workspace_id,new.install_generation,new.provider,new.account_id);
  if src is null or (src->>'connectionId')::uuid is distinct from new.connection_id
    or (src->>'connectionVersion')::bigint is distinct from new.connection_version then return new; end if;
  select greatest(c.connected_at,b.effective_from) into strict t
    from integrations.provider_connections c left join integrations.reporting_account_bindings b
    on b.connection_id=c.id and b.id::text=src->>'selectionId' where c.id=new.connection_id;
  d:=operations.products_reconnect_day(statement_timestamp(),src->>'timezone');
  insert into operations.reporting_switch_coverage values
    (new.connection_id,new.provider,new.account_id,t,src->>'timezone',d)
  on conflict(connection_id) do update set account_id=excluded.account_id,
    effective_at=excluded.effective_at,zone_name=excluded.zone_name,business_day=excluded.business_day;

  stored:=operations.switch_day_stored(new.workspace_id,new.install_generation,new.provider,new.account_id,d);
  insert into operations.products_resume_work as prior(workspace_id,generation,provider,connection_id,
    connection_version,account_id,selection_id,business_day,state,outcome)
  values(new.workspace_id,new.install_generation,new.provider,new.connection_id,new.connection_version,
    new.account_id,src->>'selectionId',d,case when stored then 'finished' else 'pending' end,
    case when stored then 'previously_stored' end)
  on conflict(workspace_id,generation,provider) do update set
    id=excluded.id,connection_id=excluded.connection_id,connection_version=excluded.connection_version,
    account_id=excluded.account_id,selection_id=excluded.selection_id,business_day=excluded.business_day,
    state=excluded.state,claimed_at=null,created_at=excluded.created_at,outcome=excluded.outcome
  where prior.state<>'claimed';
  if not found then raise exception 'REPORTING_SWITCH_IN_PROGRESS'; end if;
  if not stored then perform pg_catalog.pg_notify('adstable_products_resume',''); end if;
  return new;
end $$;
revoke all on function operations.queue_reporting_switch() from public;
create trigger queue_reporting_switch after update of account_id on operations.refresh_quota_contexts
  for each row when (new.enabled and old.account_id is distinct from new.account_id)
  execute function operations.queue_reporting_switch();

-- Keep inventory, admission and the three bound projections on the same boundary.
do $patch$
declare
  n text;
  body text;
  anchor text;
  replacement text;
begin
  foreach n in array array['build_refresh_native_inventory','refresh_preflight_source',
    'meta_bound_source','google_bound_source','klaviyo_bound_source','commit_refresh_queue_check','commit_refresh_preflight',
    'commit_meta_raw_preflight_with_deadline','commit_klaviyo_raw_preflight_with_deadline'] loop
    select pg_get_functiondef(oid) into strict body from pg_proc
      where pronamespace='operations'::regnamespace and proname=n;
    if n='build_refresh_native_inventory' then
      anchor:='floor(extract(epoch from greatest(connected_at,effective_from))*1000)::bigint';
      replacement:='operations.reporting_coverage_ms(connection_id,provider,provider_account_id,timezone_name,greatest(connected_at,effective_from))';
    elsif n='commit_refresh_queue_check' then
      anchor:='if due_hour >= first_hour and due_hour >= 0 then';
      replacement:='if old.first_due_hour_ms is null and exists (
        select from operations.reporting_switch_coverage sw
        where sw.connection_id::text=a->>''connectionId'' and sw.provider=a->>''provider''
          and sw.account_id=a->>''accountId'' and sw.business_day=operations.products_reconnect_day(statement_timestamp(),sw.zone_name)
          and eligible_from=floor(extract(epoch from (sw.business_day::timestamp at time zone sw.zone_name))*1000)::bigint
      ) then first_hour:=due_hour; end if;
      '||anchor;
    elsif n like 'commit%' then
      anchor:=case when n='commit_refresh_preflight' then 'if end_day<start_day' else 'if start_day<' end;
      replacement:='if '||case when n='commit_refresh_preflight' then 'p_partition like ''google-raw-capture:%'' and ' else '' end||
        'exists(select from operations.reporting_switch_coverage c where c.connection_id=q.connection_id::uuid
          and c.account_id=q.account_id and c.provider=q.provider and c.business_day=start_day)
        and operations.switch_day_stored(q.workspace_id,q.install_generation,q.provider,q.account_id,start_day)
        then return false; end if;
  '||anchor;
    else
      anchor:='floor(extract(epoch from greatest(c.connected_at,b.effective_from))*1000)::bigint';
      replacement:='operations.reporting_coverage_ms(c.id,c.provider,a.provider_account_id,a.timezone_name,greatest(c.connected_at,b.effective_from))';
    end if;
    if cardinality(string_to_array(body,anchor))<>2 then raise exception 'Unexpected switch boundary in %',n; end if;
    execute replace(body,anchor,replacement);
  end loop;
end $patch$;
commit;
