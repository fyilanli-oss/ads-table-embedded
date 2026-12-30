begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
set local role adstable_owner;

-- Return only the signal for this exact Settings snapshot, never a diagnosis
-- about a particular scope, token or account, nor another connection's stop.
create function integrations.has_meta_permission_stop(
  p_workspace uuid, p_generation bigint, p_shop text, p_domain text,
  p_connection uuid, p_version bigint, p_account text, p_selection text
) returns boolean language sql stable security definer set search_path='' as $fn$
  select exists (
    select 1
    from integrations.load_provider_identity_authority(p_workspace,p_generation,'meta',p_shop,p_domain) a
    join app.workspaces w on w.id=a.workspace_id and w.status='active'
    join operations.refresh_work_stops s on s.workspace_id=a.workspace_id
      and s.install_generation=a.install_generation and s.provider='meta'
      and s.account_id=a.reporting_account_id
    join operations.refresh_work_bindings b on b.workspace_id=s.workspace_id
      and b.install_generation=s.install_generation and b.provider=s.provider
      and b.account_id=s.account_id and b.job_id=s.job_id and b.fence=s.fence
    where a.connection_id=p_connection and a.connection_version=p_version
      and a.reporting_account_id=p_account and a.reporting_selection_epoch=p_selection
      and s.state='paused' and s.reason='provider_permission_denied' and s.resolved_at is null
      and b.source->>'connectionId'=a.connection_id::text
      and b.source->>'connectionVersion'=a.connection_version::text
      and b.source->>'selectionId'=a.reporting_selection_epoch
  )
$fn$;
revoke all on function integrations.has_meta_permission_stop(uuid,bigint,text,text,uuid,bigint,text,text)
  from public,anon,authenticated,service_role,adstable_refresh_coordinator;
grant execute on function integrations.has_meta_permission_stop(uuid,bigint,text,text,uuid,bigint,text,text)
  to adstable_runtime;
reset role;
commit;
