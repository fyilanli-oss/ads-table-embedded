begin;
set local role adstable_owner;
set local lock_timeout='5s';

-- Keep the exact settled denial on the job, beyond the rolling debit lifetime.
-- Existing pauses without an attempt receipt are never inferred from account alone.
alter table operations.refresh_work_stops add column klaviyo_denial jsonb;

create function operations.klaviyo_access_lifecycle() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  w uuid := new.workspace_id;
  g bigint := new.install_generation;
  c uuid := new.connection_id;
  ctx operations.refresh_quota_contexts%rowtype;
  s operations.refresh_work_stops%rowtype;
  op text;
  ts timestamptz;
  proof jsonb;
begin
  select * into ctx from operations.refresh_quota_contexts
   where workspace_id=w and install_generation=g and provider='klaviyo'
     and connection_id=c and enabled;
  if not found then return new; end if;
  select * into s from operations.refresh_work_stops
   where workspace_id=w and install_generation=g and provider='klaviyo'
     and account_id=ctx.account_id and reason='provider_permission_denied'
     and state='paused' and call_state='settled' and resolved_at is null;
  if not found or not exists (
    select 1 from operations.refresh_work_bindings b
    join operations.refresh_runs r using(workspace_id,install_generation,provider,account_id,job_id,fence)
    where b.workspace_id=w and b.install_generation=g and b.provider='klaviyo'
      and b.account_id=s.account_id and b.job_id=s.job_id and b.fence=s.fence
      and r.status='paused' and b.source->>'connectionId'=c::text
      and b.source->>'connectionVersion'=ctx.connection_version::text
  ) then return new; end if;

  proof:=jsonb_build_object('connection',c,'version',ctx.connection_version,
    'domain',ctx.connection_scope_key,'epoch',ctx.connection_epoch,
    'fence',s.fence,'stop',s.version);
  if new.event_type='reauthorization_required' then
    if new.version_before<>ctx.connection_version then return new; end if;
    -- The lifecycle event ID is the failed background HTTP attempt ID.
    select o.operation_key,o.stopped_at into op,ts
    from operations.api_quota_operations o
    join operations.api_quota_failure_bindings b using(operation_key)
    where b.domain_id=ctx.connection_scope_key and o.provider='klaviyo'
      and o.stopped and o.stop_kind='connection' and o.stopped_at<=s.observed_at
      and exists (select 1 from operations.api_quota_debits d
        where d.operation_key=o.operation_key and d.attempt_id=new.event_id
          and d.lane='background' and d.settled);
    if not found then return new; end if;
    update operations.refresh_work_stops set klaviyo_denial=proof ||
      jsonb_build_object('op',op,'at',ts,'attempt',new.event_id)
     where workspace_id=w and install_generation=g and provider='klaviyo'
       and account_id=s.account_id and job_id=s.job_id and fence=s.fence
       and version=s.version and state='paused';
    return new;
  end if;

  if s.klaviyo_denial is null or not (s.klaviyo_denial @> proof)
    or not exists (
      select 1 from integrations.provider_connections pc
      join integrations.provider_accounts a on a.connection_id=pc.id
      where pc.id=c and pc.workspace_id=w and pc.install_generation=g
        and pc.provider='klaviyo' and pc.lifecycle_status='connected'
        and pc.connection_version=new.version_after and pc.installation_id=ctx.installation_id
        and a.active and a.provider_account_id=s.account_id and a.provider_status='active'
    ) then return new; end if;

  perform 1 from operations.refresh_control where singleton for update;
  perform 1 from operations.refresh_quota_contexts q where q.workspace_id=w
    and q.install_generation=g and q.provider='klaviyo' and q=ctx for update;
  if not found then return new; end if;
  op:=s.klaviyo_denial->>'op';
  perform 1 from operations.api_quota_operations o
    join operations.api_quota_failure_bindings b using(operation_key)
    join operations.api_quota_failure_domains d on d.id=b.domain_id
    where o.operation_key=op and o.provider='klaviyo' and o.stopped
      and o.stop_kind='connection' and o.stopped_at=(s.klaviyo_denial->>'at')::timestamptz
      and d.id=ctx.connection_scope_key and d.provider='klaviyo' and d.stopped
    for update of o,b,d;
  if not found or exists (
    select 1 from operations.api_quota_operations other_op
    join operations.api_quota_failure_bindings b using(operation_key)
    where b.domain_id=ctx.connection_scope_key and other_op.operation_key<>op
      and other_op.stopped and other_op.stop_kind='connection'
  ) then return new; end if;
  if not operations.resolve_refresh_work_stop(w,g,'klaviyo',s.account_id,s.job_id,s.version)
    then return new; end if;
  -- Same account and quota pool. No changes to rate policies, debits or limits.
  update operations.api_quota_operations set stopped=false,stop_kind=null,stopped_at=null where operation_key=op;
  update operations.api_quota_failure_domains set stopped=false where id=ctx.connection_scope_key;
  update operations.refresh_quota_contexts set connection_version=new.version_after
    where workspace_id=w and install_generation=g and provider='klaviyo';
  return new;
end $$;

revoke all on function operations.klaviyo_access_lifecycle() from public,anon,authenticated,service_role;
create trigger klaviyo_access_lifecycle after insert on integrations.provider_connection_lifecycle_events
for each row when (new.provider='klaviyo' and (
  (new.event_type='reauthorization_required' and new.reason='klaviyo_reporting_authorization_rejected')
  or (new.event_type='account_selection_completed' and new.from_status='pending_account_selection' and new.to_status='connected')
)) execute function operations.klaviyo_access_lifecycle();
commit;
