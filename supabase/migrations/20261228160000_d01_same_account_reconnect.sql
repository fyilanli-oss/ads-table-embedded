begin;
set local role adstable_owner;
set local lock_timeout = '5s';

-- Both verified transitions use the same coverage, receipt and ticket rules.
-- This private function does not grant quota or dispatch any provider request.
create function operations.prepare_reporting_yesterday(
  w uuid, g bigint, p text, cid uuid, v bigint, target text
) returns void language plpgsql set search_path='' as $$
declare
  src jsonb;
  d date;
  t timestamptz;
  stored boolean;
begin
  src:=operations.refresh_preflight_source(w,g,p,target);
  if src is null or (src->>'connectionId')::uuid is distinct from cid
    or (src->>'connectionVersion')::bigint is distinct from v then return; end if;
  select greatest(c.connected_at,b.effective_from) into strict t
    from integrations.provider_connections c left join integrations.reporting_account_bindings b
    on b.connection_id=c.id and b.id::text=src->>'selectionId' where c.id=cid;
  d:=operations.products_reconnect_day(statement_timestamp(),src->>'timezone');
  insert into operations.reporting_switch_coverage values
    (cid,p,target,t,src->>'timezone',d)
  on conflict(connection_id) do update set account_id=excluded.account_id,
    effective_at=excluded.effective_at,zone_name=excluded.zone_name,business_day=excluded.business_day;

  stored:=operations.switch_day_stored(w,g,p,target,d);
  insert into operations.products_resume_work as prior(workspace_id,generation,provider,connection_id,
    connection_version,account_id,selection_id,business_day,state,outcome)
  values(w,g,p,cid,v,
    target,src->>'selectionId',d,case when stored then 'finished' else 'pending' end,
    case when stored then 'previously_stored' end)
  on conflict(workspace_id,generation,provider) do update set
    id=excluded.id,connection_id=excluded.connection_id,connection_version=excluded.connection_version,
    account_id=excluded.account_id,selection_id=excluded.selection_id,business_day=excluded.business_day,
    state=excluded.state,claimed_at=null,created_at=excluded.created_at,outcome=excluded.outcome
  where prior.state<>'claimed';
  if not found then raise exception 'REPORTING_SWITCH_IN_PROGRESS'; end if;
  if not stored then perform pg_catalog.pg_notify('adstable_products_resume',''); end if;
end $$;
revoke all on function operations.prepare_reporting_yesterday(uuid,bigint,text,uuid,bigint,text) from public;

create or replace function operations.queue_reporting_switch() returns trigger
language plpgsql set search_path='' as $$
begin
  perform operations.prepare_reporting_yesterday(new.workspace_id,new.install_generation,
    new.provider,new.connection_id,new.connection_version,new.account_id);
  return new;
end $$;

-- Selection completion can precede Merchant persistence inside the transaction.
-- Defer until the final selection is visible and verify the current version again.
create function operations.prepare_same_account_reconnect() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  last_disconnect timestamptz;
  prior_account text;
  chosen text;
begin
  -- Ignore first setup, token rotation, cost edits, and superseded selections.
  select d.occurred_at into last_disconnect
  from integrations.provider_connection_lifecycle_events d
  where d.connection_id=new.connection_id and d.workspace_id=new.workspace_id
    and d.install_generation=new.install_generation and d.provider=new.provider
    and d.event_type='disconnect_finalized' and d.to_status='disconnected'
    and d.version_after<new.version_after
    and not exists (
      select from integrations.provider_connection_lifecycle_events e
      where e.connection_id=d.connection_id and e.to_status='connected'
        and e.version_after>d.version_after and e.version_after<new.version_after)
  order by d.version_after desc limit 1;
  if not found then return new; end if;

  if new.provider='klaviyo' then
    -- The prior account's period is retained across disconnect. No old amount
    -- is copied to the new period or assigned to yesterday.
    select s.provider_account_id into prior_account
    from integrations.klaviyo_email_spend_periods s
    where s.connection_id=new.connection_id and s.workspace_id=new.workspace_id
      and s.install_generation=new.install_generation and s.created_at<=last_disconnect
    order by s.created_at desc,s.id desc limit 1;
    select a.provider_account_id into chosen from integrations.provider_accounts a
    where a.connection_id=new.connection_id and a.active and a.reporting_eligible
      and a.account_kind='account' and a.provider_status='active'
      and exists (select from integrations.klaviyo_email_spend_periods s
        where s.connection_id=a.connection_id and s.account_id=a.id and s.created_at=new.occurred_at);
  else
    select a.provider_account_id into prior_account
    from integrations.reporting_account_bindings b
    join integrations.provider_accounts a on a.connection_id=b.connection_id and a.id=b.account_id
    where b.connection_id=new.connection_id and b.effective_to=last_disconnect
      and b.provider=new.provider;
    select a.provider_account_id into chosen
    from integrations.reporting_account_bindings b
    join integrations.provider_accounts a on a.connection_id=b.connection_id and a.id=b.account_id
    where b.connection_id=new.connection_id and b.effective_to is null and b.provider=new.provider
      and a.active and a.reporting_eligible;
    if new.provider='google_ads' and not exists (
      select from integrations.current_google_merchant(new.workspace_id,new.install_generation,
        new.connection_id,new.version_after,chosen)) then return new; end if;
  end if;
  if chosen is null or chosen is distinct from prior_account then return new; end if;
  perform operations.prepare_reporting_yesterday(new.workspace_id,new.install_generation,
    new.provider,new.connection_id,new.version_after,chosen);
  return new;
end $$;
revoke all on function operations.prepare_same_account_reconnect() from public;

create constraint trigger prepare_same_account_reconnect
after insert on integrations.provider_connection_lifecycle_events
deferrable initially deferred for each row
when (new.provider in ('meta','google_ads','klaviyo')
  and new.event_type='account_selection_completed'
  and new.from_status='pending_account_selection' and new.to_status='connected')
execute function operations.prepare_same_account_reconnect();
commit;
