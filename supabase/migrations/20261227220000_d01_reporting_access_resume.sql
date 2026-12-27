begin;
set local role adstable_owner;
set local lock_timeout='5s';

alter table operations.refresh_work_stops add column reporting_denial jsonb;

-- Keep the stop even when the exact HTTP receipt cannot be reconstructed.
create function operations.record_reporting_access_stop(
 w uuid,g bigint,p text,a text,j text,f bigint,why text,r bigint,attempt uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare receipt jsonb;
begin
 if p not in ('google_ads','meta') or why <> 'provider_permission_denied' then
   raise exception 'INVALID_REPORTING_STOP';
 end if;
 receipt:=operations.record_refresh_work_stop(w,g,p,a,j,f,why,r);
 if receipt->>'recorded'='true' and receipt->>'state'='paused' then
   update operations.refresh_work_stops s set reporting_denial=jsonb_build_object(
     'version',s.version,'fence',f,'job',j,'attempt',attempt,'op',o.operation_key,'at',o.stopped_at,
     'connection',c.id,'credential',c.credential_id,'selection',rb.id,
     'domain',d.id,'epoch',ctx.connection_epoch,'revision',ctx.connection_version)
   from operations.refresh_work_bindings b
   join operations.refresh_quota_contexts ctx using(workspace_id,install_generation,provider,account_id)
   join integrations.provider_connections c on c.id=ctx.connection_id and c.installation_id=ctx.installation_id
   join integrations.reporting_account_bindings rb on rb.connection_id=c.id and rb.effective_to is null
   join operations.api_quota_failure_domains d on d.id=ctx.connection_scope_key
   join operations.api_quota_failure_bindings fb on fb.domain_id=d.id
   join operations.api_quota_operations o on o.operation_key=fb.operation_key
   where b.workspace_id=w and b.install_generation=g and b.provider=p and b.account_id=a
     and b.job_id=j and b.fence=f and b.source->>'connectionId'=c.id::text
     and b.source->>'selectionId'=rb.id::text and b.source->>'connectionVersion'=ctx.connection_version::text
     and ctx.enabled and d.provider=p and d.stopped and o.provider=p and o.stopped
     and o.stop_kind='connection' and o.stopped_at<=s.observed_at
     and exists(select 1 from operations.api_quota_debits x where x.operation_key=o.operation_key
       and x.attempt_id=attempt and x.lane='background' and x.settled)
     and s.workspace_id=w and s.install_generation=g and s.provider=p and s.account_id=a
     and s.job_id=j and s.fence=f and s.version=(receipt->>'version')::bigint and s.state='paused';
 end if;
 return receipt;
end $$;

-- Snapshot before the report request. No locks across HTTP.
create function integrations.reporting_pause(w uuid,g bigint,p text,c uuid,k uuid,a text)
returns bigint language sql stable security definer set search_path='' as $$
 select s.version from operations.refresh_work_stops s
 join integrations.provider_connections pc on pc.workspace_id=w and pc.install_generation=g and pc.provider=p
 join shopify.installations i on i.id=pc.installation_id and i.status='active'
 join integrations.reporting_account_bindings rb on rb.connection_id=pc.id and rb.effective_to is null
 join integrations.provider_accounts pa on pa.id=rb.account_id and pa.active and pa.reporting_eligible
 where pc.id=c and pc.credential_id=k and pc.lifecycle_status='connected' and pa.provider_account_id=a
   and p in ('meta','google_ads') and s.workspace_id=w and s.install_generation=g
   and s.provider=p and s.account_id=a and s.state='paused' and s.resolved_at is null
   and s.call_state='settled' and s.reason='provider_permission_denied'
   and s.reporting_denial @> jsonb_build_object('version',s.version,'job',s.job_id,'fence',s.fence,
     'connection',c,'credential',k,'selection',rb.id,'revision',pc.connection_version)
$$;

create function integrations.resume_reporting_access(w uuid,g bigint,p text,c uuid,k uuid,a text,v bigint)
returns boolean language plpgsql security definer set search_path='' as $$
declare s operations.refresh_work_stops%rowtype; op text; domain_key text;
begin
 perform 1 from operations.refresh_control where singleton for update;
 perform 1 from integrations.provider_connections pc join integrations.reporting_account_bindings rb
   on rb.connection_id=pc.id and rb.effective_to is null
   where pc.id=c and pc.workspace_id=w and pc.install_generation=g and pc.provider=p for update of pc,rb;
 if not found or v is null or integrations.reporting_pause(w,g,p,c,k,a) is distinct from v then return false; end if;
 select * into strict s from operations.refresh_work_stops where workspace_id=w and install_generation=g
   and provider=p and account_id=a and version=v and state='paused' for update;
 op:=s.reporting_denial->>'op';
 domain_key:=s.reporting_denial->>'domain';
 perform 1 from operations.api_quota_operations o
 join operations.api_quota_failure_bindings fb using(operation_key)
 join operations.api_quota_failure_domains d on d.id=fb.domain_id
 join operations.refresh_quota_contexts ctx on ctx.connection_scope_key=d.id
 where o.operation_key=op and o.provider=p and o.stopped and o.stop_kind='connection'
   and o.stopped_at=(s.reporting_denial->>'at')::timestamptz and d.id::text=domain_key and d.stopped and d.provider=p
   and ctx.workspace_id=w and ctx.install_generation=g and ctx.provider=p and ctx.account_id=a
   and ctx.connection_id=c and ctx.enabled and ctx.connection_epoch::text=s.reporting_denial->>'epoch'
   and ctx.connection_version::text=s.reporting_denial->>'revision'
 for update of o,fb,d,ctx;
 if not found or exists(select 1 from operations.api_quota_operations x
    join operations.api_quota_failure_bindings fb using(operation_key)
    where fb.domain_id::text=domain_key and x.operation_key<>op and x.stopped and x.stop_kind='connection')
   then return false; end if;
 if not operations.resolve_refresh_work_stop(w,g,p,a,s.job_id,v) then return false; end if;
 update operations.api_quota_operations set stopped=false,stop_kind=null,stopped_at=null where operation_key=op;
 update operations.api_quota_failure_domains set stopped=false where id::text=domain_key;
 if p='google_ads' then
   update integrations.reporting_account_bindings set google_access_denied=false
    where connection_id=c and id::text=s.reporting_denial->>'selection' and effective_to is null;
 end if;
 return true;
end $$;

revoke all on function operations.record_reporting_access_stop(uuid,bigint,text,text,text,bigint,text,bigint,uuid),
 integrations.reporting_pause(uuid,bigint,text,uuid,uuid,text),
 integrations.resume_reporting_access(uuid,bigint,text,uuid,uuid,text,bigint)
 from public,anon,authenticated,service_role,adstable_runtime,adstable_refresh_coordinator;
grant execute on function operations.record_reporting_access_stop(uuid,bigint,text,text,text,bigint,text,bigint,uuid)
 to adstable_refresh_coordinator;
grant execute on function integrations.reporting_pause(uuid,bigint,text,uuid,uuid,text),
 integrations.resume_reporting_access(uuid,bigint,text,uuid,uuid,text,bigint) to adstable_runtime;
create or replace function integrations.set_google_reporting_access(uuid,bigint,uuid,uuid,text,text,boolean)
returns boolean language plpgsql security definer set search_path='' as $fn$
declare prior boolean;
begin
  perform 1 from integrations.provider_connections c where c.id=$3 and c.workspace_id=$1
    and c.install_generation=$2 and c.provider='google_ads' and c.credential_id=$4
    and c.lifecycle_status='connected' for update;
  if not found or $7 is null then return false; end if;
  select a.denied into prior from integrations.google_reporting_access($1,$2,$3,$4,$5) a
    where a.binding_id=$6;
  if not found then return false; end if;
  -- A report started before a background denial cannot dismiss that warning.
  if not $7 and exists (
    select 1 from operations.refresh_work_stops s
    join operations.refresh_work_bindings b using(workspace_id,install_generation,provider,account_id,job_id,fence)
    where s.workspace_id=$1 and s.install_generation=$2 and s.provider='google_ads'
      and s.account_id=$5 and s.state='paused' and s.reason='provider_permission_denied'
      and b.source->>'connectionId'=$3::text and b.source->>'selectionId'=$6
  ) then return false; end if;
  if prior=$7 then return true; end if;
  update integrations.reporting_account_bindings b set google_access_denied=$7
    where b.id=$6::bigint and b.connection_id=$3 and b.effective_to is null;
  return found;
end
$fn$;

commit;
