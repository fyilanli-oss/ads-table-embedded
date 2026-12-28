begin;
set local role adstable_owner;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

-- Called only from the verified selection transaction. No new quota authority:
-- account-specific route keys still have to resolve against enabled profiles.
-- Never copy a policy, clear a stop, reset a debit or retarget a queued job.
create function operations.sync_refresh_account(
  cid uuid, platform text, target text, previous_version bigint default null
) returns void language plpgsql security invoker set search_path='' as $sync$
declare
  c integrations.provider_connections%rowtype;
  q operations.refresh_quota_contexts%rowtype;
  merchant text;
  pool text;
begin
  select * into strict c from integrations.provider_connections
    where id=cid and provider=platform and lifecycle_status='connected' and credential_id is not null;
  select * into q from operations.refresh_quota_contexts
    where workspace_id=c.workspace_id and install_generation=c.install_generation
      and installation_id=c.installation_id and provider=c.provider and connection_id=c.id
      and enabled for update;
  if not found or q.connection_version > c.connection_version then return; end if;

  if not exists (
    select 1 from integrations.provider_accounts a
    where a.connection_id=c.id and a.workspace_id=c.workspace_id
      and a.install_generation=c.install_generation and a.provider=c.provider
      and a.active and a.reporting_eligible and a.provider_account_id=target
      and ((platform='klaviyo' and a.account_kind='account' and a.provider_status='active')
        or (platform in ('meta','google_ads') and a.account_kind='advertiser' and exists (
          select 1 from integrations.reporting_account_bindings b
          where b.connection_id=c.id and b.account_id=a.id and b.provider=c.provider
            and b.workspace_id=c.workspace_id and b.install_generation=c.install_generation
            and b.effective_to is null)))
  ) then return; end if;

  if previous_version is not null then
    -- Update spend advances just this version. Never repair a pre-existing mismatch.
    if platform='klaviyo' and q.account_id=target and q.connection_version=previous_version
      and c.connection_version=previous_version+1 then
      update operations.refresh_quota_contexts set connection_version=c.connection_version
        where workspace_id=c.workspace_id and install_generation=c.install_generation and provider=c.provider;
    end if;
    return;
  end if;

  -- Same-account reauthorization remains subject to the existing access recovery checks.
  if q.account_id=target then return; end if;
  if platform='google_ads' then
    if not q.merchant_enabled or q.connection_version<>c.connection_version
      or q.merchant_credential_id is distinct from c.credential_id then return; end if;
    select m.merchant_id,r.quota_account_id into merchant,pool
      from integrations.current_google_merchant(c.workspace_id,c.install_generation,c.id,c.connection_version,target) m
      join operations.google_merchant_quota_routes r on r.merchant_id=m.merchant_id
        and r.workspace_id=c.workspace_id and r.install_generation=c.install_generation
        and r.connection_id=c.id and r.connection_version=c.connection_version
        and r.credential_id=c.credential_id and r.account_id=target
      for share of r;
    if not found then return; end if;
    update operations.refresh_quota_contexts set account_id=target,
      merchant_target_account_id=merchant, merchant_quota_account_id=pool,
      merchant_binding_epoch=merchant_binding_epoch+1
      where workspace_id=c.workspace_id and install_generation=c.install_generation and provider=c.provider;
  elsif platform='klaviyo' or (platform='meta' and q.connection_version=c.connection_version) then
    update operations.refresh_quota_contexts set account_id=target,connection_version=c.connection_version
      where workspace_id=c.workspace_id and install_generation=c.install_generation and provider=c.provider;
  end if;
end
$sync$;
revoke all on function operations.sync_refresh_account(uuid,text,text,bigint)
  from public,anon,authenticated,service_role,adstable_runtime,adstable_refresh_coordinator;

-- Preserve the installed RPC signatures, locks, permissions and early returns.
-- Only the success path of each RPC is extended. Abort if any anchor drifted.
do $migration$
declare
  hook record;
  body text;
begin
  for hook in select * from (values
    ('integrations.select_reporting_account(uuid,uuid,bigint,text,text,timestamptz)',
     'return query
    select p_connection_id, p_provider_account_id, true;',
     $call$if p_provider='meta' then
    perform operations.sync_refresh_account(p_connection_id,p_provider,p_provider_account_id);
  end if;$call$),
    ('integrations.switch_google_reporting_pair_after_refresh_check(uuid,bigint,uuid,bigint,bigint,text,text,text,text,timestamptz)',
     'return new_selection::text;',
     $call$perform operations.sync_refresh_account(p_connection,'google_ads',p_advertiser);$call$),
    ('integrations.complete_klaviyo_setup_with_spend(uuid,uuid,bigint,bigint,jsonb,numeric,timestamptz)',
     'return query
    select connection.id, connection.lifecycle_status,',
     $call$perform operations.sync_refresh_account(p_connection_id,'klaviyo',p_account->>'id');$call$),
    ('integrations.append_klaviyo_spend_period(uuid,uuid,bigint,bigint,jsonb,numeric,timestamptz)',
     'return query select target_period_id, target_effective_from, 1::bigint;',
     $call$perform operations.sync_refresh_account(p_connection_id,'klaviyo',current_account.provider_account_id,p_expected_version);$call$)
  ) as hooks(signature,anchor,addition) loop
    body:=replace(pg_get_functiondef(hook.signature::regprocedure),E'\r\n',E'\n');
    if array_length(string_to_array(body,hook.anchor),1) is distinct from 2
      or position('operations.sync_refresh_account(' in body)>0 then
      raise exception 'REFRESH_ACCOUNT_RPC_CHANGED %',hook.signature;
    end if;
    execute replace(body,hook.anchor,hook.addition || E'\n  ' || hook.anchor);
  end loop;
end
$migration$;
commit;
