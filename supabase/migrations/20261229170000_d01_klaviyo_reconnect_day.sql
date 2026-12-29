begin;
set local role adstable_owner;
set local lock_timeout = '5s';

create or replace function operations.prepare_same_account_reconnect() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  last_disconnect timestamptz;
  disconnect_version bigint;
  prior_account text;
  chosen text;
begin
  -- Ignore first setup, token rotation, cost edits, and superseded selections.
  select d.occurred_at,d.version_before into last_disconnect,disconnect_version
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
    -- Disconnect erases the old cost periods. Match its verified request by
    -- version, then use only the account and period saved by this setup.
    if not exists (
      select from integrations.provider_connection_lifecycle_events r
      where r.connection_id=new.connection_id and r.workspace_id=new.workspace_id
        and r.install_generation=new.install_generation and r.provider=new.provider
        and r.event_type='disconnect_requested' and r.version_after=disconnect_version
        and r.erasure_verified_at is not null
    ) then return new; end if;
    select a.provider_account_id into chosen from integrations.provider_accounts a
    where a.connection_id=new.connection_id and a.workspace_id=new.workspace_id
      and a.install_generation=new.install_generation and a.provider=new.provider
      and a.active and a.reporting_eligible
      and a.account_kind='account' and a.provider_status='active'
      and exists (select from integrations.klaviyo_email_spend_periods s
        where s.connection_id=a.connection_id and s.account_id=a.id
          and s.provider_account_id=a.provider_account_id and s.created_at=new.occurred_at);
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
    if chosen is distinct from prior_account then return new; end if;
  end if;
  if chosen is null then return new; end if;
  perform operations.prepare_reporting_yesterday(new.workspace_id,new.install_generation,
    new.provider,new.connection_id,new.version_after,chosen);
  return new;
end $$;
revoke all on function operations.prepare_same_account_reconnect() from public;
commit;
