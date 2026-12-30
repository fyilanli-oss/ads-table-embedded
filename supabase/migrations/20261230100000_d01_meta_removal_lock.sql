begin;
set local role adstable_owner;

create or replace function integrations.defer_meta_removal(d bytea, cid uuid, v bigint, cred uuid, issued bigint)
returns text language plpgsql security definer set search_path='' as $$
declare c integrations.provider_connections; ts timestamptz;
begin
  if issued is null or issued<=0 or issued>extract(epoch from clock_timestamp()) then return 'rejected'; end if;
  ts := to_timestamp(issued);
  select * into c from integrations.provider_connections where id=cid and connection_version=v
    and provider='meta' and credential_id=cred and lifecycle_status='connected'
    and lifecycle_changed_at<ts for update;
  if not found or not exists(select from integrations.resolve_meta_deauthorization(d) s
       where s.connection_id=cid and s.connection_version=v and s.credential_id=cred
         and s.workspace_id=c.workspace_id and s.installation_id=c.installation_id
         and s.install_generation=c.install_generation) then return 'rejected'; end if;
  update integrations.provider_connections set meta_removal_at=ts where id=cid and meta_removal_at is null;
  -- Commit the marker before waiting. Never block on the work lock under a row lock.
  if not pg_catalog.pg_try_advisory_xact_lock(operations.provider_work_key(c.workspace_id,c.install_generation,'meta'))
    then return 'contended'; end if;
  if integrations.finish_meta_removal(c.workspace_id,c.install_generation) then return 'disconnected'; end if;
  return 'pending';
end $$;

-- A new transaction takes the work lock first. Only the original, still
-- pending connection may be handled. Reuse the full post-wait validation.
create function integrations.resume_meta_removal(d bytea, cid uuid, v bigint, cred uuid, issued bigint)
returns text language plpgsql security definer set search_path='' as $$
declare w uuid; g bigint;
begin
  select s.workspace_id,s.install_generation into w,g
    from integrations.resolve_meta_deauthorization(d) s
    join integrations.provider_connections c on c.id=s.connection_id
    where s.connection_id=cid and s.connection_version=v and s.credential_id=cred
      and c.meta_removal_at is not null;
  if not found then return 'rejected'; end if;
  perform pg_catalog.pg_advisory_xact_lock(operations.provider_work_key(w,g,'meta'));
  if not exists(select from integrations.provider_connections
      where id=cid and workspace_id=w and install_generation=g and connection_version=v
        and credential_id=cred and provider='meta' and meta_removal_at is not null for update)
    then return 'rejected'; end if;
  return integrations.defer_meta_removal(d,cid,v,cred,issued);
end $$;

revoke all on function integrations.resume_meta_removal(bytea,uuid,bigint,uuid,bigint)
  from public,anon,authenticated,service_role;
grant execute on function integrations.resume_meta_removal(bytea,uuid,bigint,uuid,bigint)
  to adstable_runtime;
commit;
