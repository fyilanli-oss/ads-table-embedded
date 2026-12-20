-- Google only. Keep full timezone validation at admission and reuse the
-- bound timezone only while comparing the entire source for this fenced job.

begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
set local role adstable_owner;

CREATE FUNCTION operations.google_bound_source(p_workspace uuid, p_generation bigint, p_provider text, p_account text, checked_zone text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY INVOKER
 SET search_path TO ''
AS $function$
  select jsonb_build_object('workspaceId',w.id::text,'installGeneration',i.install_generation::text,'provider',c.provider,
    'accountId',a.provider_account_id,'connectionId',c.id::text,'connectionVersion',c.connection_version,
    'accountRowId',a.id::text,'selectionId',b.id::text,'eligibleFromMs',floor(extract(epoch from greatest(c.connected_at,b.effective_from))*1000)::bigint,
    'timezone',a.timezone_name,'currency',a.currency_code)
  from app.workspaces w join shopify.installations i on i.workspace_id=w.id
    join integrations.provider_connections c on c.installation_id=i.id and c.workspace_id=w.id and c.install_generation=i.install_generation
    join integrations.provider_accounts a on a.connection_id=c.id and a.workspace_id=w.id and a.install_generation=i.install_generation and a.provider=c.provider
    left join integrations.reporting_account_bindings b on b.connection_id=c.id and b.workspace_id=w.id and b.install_generation=i.install_generation
      and b.provider=c.provider and b.account_id=a.id and b.effective_to is null
  where w.id=p_workspace and i.install_generation=p_generation and c.provider=p_provider and a.provider_account_id=p_account
    and w.status='active' and i.status='active' and c.lifecycle_status='connected' and a.active
    and c.connected_at<=statement_timestamp() and (b.effective_from is null or b.effective_from<=statement_timestamp())
    and exists(select 1 from integrations.provider_credential_envelopes ce where ce.id=c.credential_id and ce.installation_id=i.id
      and ce.workspace_id=w.id and ce.install_generation=i.install_generation and ce.provider=c.provider)
    and a.currency_code is not null and (p_provider='google_ads' and checked_zone is not null and a.timezone_name=checked_zone)
    and ((c.provider='meta' and b.id is not null and a.account_kind='advertiser' and a.reporting_eligible and a.provider_account_id ~ '^act_[0-9]+$' and c.granted_scopes @> array['ads_read'])
      or (c.provider='google_ads' and b.id is not null and a.account_kind='advertiser' and a.reporting_eligible and a.provider_account_id ~ '^[0-9]+$' and c.granted_scopes @> array['https://www.googleapis.com/auth/adwords'])
      or (c.provider='klaviyo' and a.account_kind='account' and a.provider_status='active'
        and c.granted_scopes @> array['campaigns:read','events:read','flows:read','metrics:read']
        and (select count(*) from (select 1 from integrations.provider_accounts ka where ka.connection_id=c.id and ka.active limit 2) k)=1))
$function$;

revoke all on function operations.google_bound_source(uuid,bigint,text,text,text) from public,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION operations.refresh_claim_is_current_before_deadline(p_workspace uuid, p_generation bigint, p_provider text, p_account text, p_job text, p_fence bigint)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select operations.refresh_claim_is_current_before_binding(p_workspace,p_generation,p_provider,p_account,p_job,p_fence)
    and (not exists(select 1 from operations.refresh_work_bindings b where b.workspace_id=p_workspace and b.install_generation=p_generation
      and b.provider=p_provider and b.account_id=p_account and b.job_id=p_job)
    or exists(select 1 from operations.refresh_work_bindings b where b.workspace_id=p_workspace and b.install_generation=p_generation
      and b.provider=p_provider and b.account_id=p_account and b.job_id=p_job and b.fence=p_fence
      and b.source=case when p_provider='google_ads' then operations.google_bound_source(p_workspace,p_generation,p_provider,p_account,b.source->>'timezone') else operations.refresh_preflight_source(p_workspace,p_generation,p_provider,p_account) end))
$function$;
-- One claim per Google quota check. Retain all authority, installation,
-- entitlement and final deadline checks. The outer function still checks Merchant.

CREATE FUNCTION operations.google_bound_quota_context(p_workspace uuid, p_generation bigint, p_provider text, p_account text, p_job text, p_fence bigint, p_from date, p_to date, p_target text, p_observed timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY INVOKER
 SET search_path TO ''
AS $function$
declare authority jsonb; installation jsonb; cfg operations.refresh_quota_contexts%rowtype;
begin
  if p_target is null or (p_target not in ('shopify_partner','shopify_admin') and p_target<>p_provider) then return null; end if;
  if p_target='shopify_admin' and (p_provider is null or p_provider not in ('meta','google_ads','klaviyo')) then return null; end if;
  -- Original provider job/account/window/fence and current connection/selection remain mandatory.
  if p_provider is distinct from 'google_ads' or p_target is distinct from 'google_ads' then return null; end if;
  authority:=(select b.source||jsonb_build_object('installationVerified',true,'connected',true,'setupComplete',true,'allowedWindow',true)
  from operations.refresh_work_bindings b where b.workspace_id=p_workspace and b.install_generation=p_generation
    and b.provider=p_provider and b.account_id=p_account and b.job_id=p_job and b.fence=p_fence and b.from_date=p_from and b.to_date=p_to);
  installation:=(select jsonb_build_object('workspaceId',i.workspace_id::text,'installGeneration',i.install_generation::text,
    'shopId',i.shop_id,'shopDomain',i.shop_domain,'status',i.status,'observedAt',date_trunc('milliseconds',statement_timestamp()))
  from shopify.installations i join app.workspaces w on w.id=i.workspace_id
  where i.workspace_id=p_workspace and i.install_generation=p_generation and i.status='active' and w.status='active'
    and exists(select 1 from operations.refresh_work_progress p where p.workspace_id=p_workspace and p.install_generation=p_generation
      and p.provider=p_provider and p.account_id=p_account and p.job_id=p_job and p.fence=p_fence and p.stage='request_intent'));
  if authority is null or installation is null then return null; end if;
  select q.* into cfg from operations.refresh_quota_contexts q join shopify.installations i on i.id=q.installation_id
    and i.workspace_id=q.workspace_id and i.install_generation=q.install_generation and i.status='active'
    where q.workspace_id=p_workspace and q.install_generation=p_generation and q.provider=p_target and q.enabled;
  if not found then return null; end if;
  if p_target<>'shopify_partner' and not (select p_observed is not null and p_observed<=statement_timestamp() and exists(
    select 1 from operations.refresh_runs r
    join shopify.installations i on i.workspace_id=r.workspace_id and i.install_generation=r.install_generation and i.status='active'
    join app.workspaces w on w.id=i.workspace_id and w.status='active'
    join billing.workspace_subscriptions s on s.workspace_id=i.workspace_id and s.install_generation=i.install_generation
      and s.installation_id=i.id and s.shop_id=i.shop_id and s.shop_domain=i.shop_domain
    join billing.workspace_entitlements e on e.workspace_id=s.workspace_id and e.install_generation=s.install_generation
      and e.source_hash=s.source_hash and e.source_observed_at=s.source_observed_at
    where r.workspace_id=p_workspace and r.install_generation=p_generation and r.provider=p_provider and r.account_id=p_account
      and r.job_id=p_job and r.fence=p_fence and r.status='running'
      and p_observed>=date_trunc('milliseconds',r.started_at) and s.source_observed_at>=p_observed and s.source_observed_at<=statement_timestamp()
      and s.provider_status='active'
      and ((e.entitlement_status='trial' and s.trial_ends_at>statement_timestamp())
        or (e.entitlement_status='active' and s.current_cycle_start<=statement_timestamp() and s.current_cycle_end>statement_timestamp()))
  )) then return null; end if;
  if p_target='shopify_admin' then
    -- Admin is installation-owned, not an ad connection or fourth reporting provider.
    if cfg.account_id is distinct from installation->>'shopDomain' then return null; end if;
  elsif p_target<>'shopify_partner' then
    if cfg.connection_id::text is distinct from authority->>'connectionId'
      or cfg.connection_version is distinct from (authority->>'connectionVersion')::bigint
      or cfg.account_id is distinct from authority->>'accountId' then return null; end if;
  end if;
  -- Run the volatile check last so that a stop, revocation or fence change
  -- during the read-only lookups can still block release of the context.
  if operations.refresh_claim_is_current(p_workspace,p_generation,p_provider,p_account,p_job,p_fence)
    is distinct from true then return null; end if;
  if not exists(select 1 from operations.refresh_work_bindings b
    where b.workspace_id=p_workspace and b.install_generation=p_generation and b.provider=p_provider
      and b.account_id=p_account and b.job_id=p_job and b.fence=p_fence
      and b.deadline_at_ms>floor(extract(epoch from clock_timestamp())*1000)::bigint) then return null; end if;
  return jsonb_build_object('provider',cfg.provider,'clientScopeKey',cfg.client_scope_key,'connectionScopeKey',cfg.connection_scope_key,
    'connectionEpoch',cfg.connection_epoch,'accountId',cfg.account_id,'organizationId',cfg.organization_id,'apiVersion',cfg.api_version);
end
$function$;

revoke all on function operations.google_bound_quota_context(uuid,bigint,text,text,text,bigint,date,date,text,timestamptz) from public,anon,authenticated,service_role;

-- Keep the role-pinned public entry point and Merchant wrapper unchanged.
do $migration$
declare
  ddl text := pg_catalog.pg_get_functiondef('operations.load_refresh_quota_context_before_merchant(uuid,bigint,text,text,text,bigint,date,date,text,timestamptz)'::regprocedure);
  anchor text := '  authority:=operations.load_refresh_bound_authority(';
begin
  if array_length(string_to_array(ddl,anchor),1) is distinct from 2 or position('operations.google_bound_quota_context' in ddl)>0 then
    raise exception 'GOOGLE_QUOTA_BASE_CHANGED';
  end if;
  execute replace(ddl,anchor,$route$  if p_provider='google_ads' and p_target='google_ads' then
    return operations.google_bound_quota_context(p_workspace,p_generation,p_provider,p_account,p_job,p_fence,p_from,p_to,p_target,p_observed);
  end if;
$route$||anchor);
end
$migration$;
commit;
