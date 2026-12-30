-- G03.11. Only the time of a verified notice survives on the exact connection.
begin;
set local lock_timeout='5s';
grant execute on function integrations.resolve_meta_deauthorization(bytea) to adstable_owner;
set local role adstable_owner;
alter table integrations.provider_connections add column meta_removal_at timestamptz,
  add constraint meta_removal_scope check (meta_removal_at is null or
    (provider='meta' and lifecycle_status='connected' and credential_id is not null));

create function integrations.reset_meta_removal() returns trigger
language plpgsql set search_path='' as $$
begin
  if (new.connection_version,new.credential_id,new.lifecycle_status,new.installation_id,
      new.install_generation,new.workspace_id,new.provider) is distinct from
     (old.connection_version,old.credential_id,old.lifecycle_status,old.installation_id,
      old.install_generation,old.workspace_id,old.provider) then
    new.meta_removal_at := null;
  end if;
  return new;
end $$;
create trigger reset_meta_removal before update on integrations.provider_connections
  for each row when (old.meta_removal_at is not null) execute function integrations.reset_meta_removal();

-- Runs that were already admitted may finish. Never admit a new run during the wait.
-- Lock before provider_refresh_admission. A concurrent notice must win over
-- a new start, without waiting on the same connection in reverse lock order.
create function operations.check_meta_removal() returns trigger
language plpgsql security definer set search_path='' as $$
declare blocked boolean;
begin
  select c.meta_removal_at is not null or c.lifecycle_status in ('disconnect_pending','disconnected')
    into blocked from integrations.provider_connections c where c.workspace_id=new.workspace_id
      and c.install_generation=new.install_generation and c.provider='meta' for share nowait;
  if blocked then raise exception 'META_DISCONNECT_IN_PROGRESS'; end if;
  return new;
end $$;
create trigger admit_meta_refresh before insert or update of status on operations.refresh_runs
  for each row when (new.provider='meta' and new.status='running') execute function operations.check_meta_removal();

-- Serialize callback and last-work completion on the same connection row.
-- Keep the existing run/publication/delivery checks and G04 erasure receipt.
create function integrations.finish_meta_removal(w uuid,g bigint) returns boolean
language plpgsql set search_path='' as $$
declare c integrations.provider_connections; v bigint; d bytea;
begin
  select * into c from integrations.provider_connections
   where workspace_id=w and install_generation=g and provider='meta' and meta_removal_at is not null
   for update;
  if not found or c.lifecycle_status <> 'connected' or c.meta_removal_at <= c.lifecycle_changed_at
     or not integrations.try_provider_change(w,g,'meta') then return false; end if;
  select meta_subject_digest into d from integrations.provider_credential_envelopes where id=c.credential_id;
  if not exists(select from integrations.resolve_meta_deauthorization(d) s
      where s.workspace_id=w and s.install_generation=g and s.installation_id=c.installation_id
        and s.connection_id=c.id and s.connection_version=c.connection_version and s.credential_id=c.credential_id)
    then return false; end if;
  select connection_version into strict v from integrations.transition_provider_connection_lifecycle(
    gen_random_uuid(),c.id,w,g,'meta',c.connection_version,'disconnect_requested',
    'meta_deauthorize_callback',null,clock_timestamp()) where lifecycle_status='disconnect_pending';
  perform integrations.disconnect_receipt(w,g,'meta',c.id,v,'already_invalid');
  -- An erasure error must not roll back a completed refresh or reopen collection.
  begin
    return exists(select from integrations.finalize_provider_disconnect(
      gen_random_uuid(),c.id,w,g,'meta',v,'already_invalid','meta_deauthorize_callback',clock_timestamp())
      where lifecycle_status='disconnected');
  exception when others then
    raise warning 'META_ERASURE_PENDING SQLSTATE %', SQLSTATE;
    return false;
  end;
end $$;

create function integrations.defer_meta_removal(d bytea, cid uuid, v bigint, cred uuid, issued bigint)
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
  if integrations.finish_meta_removal(c.workspace_id,c.install_generation) then return 'disconnected'; end if;
  return 'pending';
end $$;

create function operations.drain_meta_removal() returns trigger
language plpgsql security definer set search_path='' as $$
declare w uuid; g bigint;
begin
  w := old.workspace_id;
  if tg_table_name='refresh_runs' then g := old.install_generation;
  elsif tg_table_name='refresh_publications' then
    g := old.generation;
    if exists(select from operations.refresh_runs where workspace_id=w and install_generation=g
        and fence=old.fence and provider<>'meta') then return null; end if;
  else
    g := old.installation_generation;
    if not exists(select from evidence.source_batches where workspace_id=w
        and installation_id=old.installation_id and installation_generation=g
        and id=old.source_batch_id and primary_source='meta') then return null; end if;
  end if;
  -- Wait for any uncommitted callback marker before the final eligibility read.
  perform 1 from integrations.provider_connections where workspace_id=w
    and install_generation=g and provider='meta' for update;
  if found then perform integrations.finish_meta_removal(w,g); end if;
  return null;
end $$;
create constraint trigger drain_meta_run after update of status on operations.refresh_runs
  deferrable initially deferred for each row
  when (old.provider='meta' and old.status='running' and new.status<>'running')
  execute function operations.drain_meta_removal();
create constraint trigger drain_meta_publication after delete on operations.refresh_publications
  deferrable initially deferred for each row execute function operations.drain_meta_removal();
create constraint trigger drain_meta_delivery after update of state on operations.shopify_report_deliveries
  deferrable initially deferred for each row when (old.state='dispatching' and new.state<>'dispatching')
  execute function operations.drain_meta_removal();

revoke all on function integrations.reset_meta_removal(),operations.check_meta_removal(),
  integrations.finish_meta_removal(uuid,bigint),integrations.defer_meta_removal(bytea,uuid,bigint,uuid,bigint),
  operations.drain_meta_removal() from public,anon,authenticated,service_role,adstable_runtime;
grant execute on function integrations.defer_meta_removal(bytea,uuid,bigint,uuid,bigint) to adstable_runtime;
commit;
