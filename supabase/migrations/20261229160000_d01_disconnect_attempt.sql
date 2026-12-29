begin;
set local role adstable_owner;
set local lock_timeout='5s';

-- The connection lock covers one transaction. This attempt spans the gaps
-- between the request, provider receipt and erasure commits.
alter table integrations.provider_connections
  add column disconnect_attempt uuid,
  add column disconnect_check_after timestamptz,
  add constraint disconnect_attempt_shape check (
    (disconnect_attempt is null and disconnect_check_after is null)
    or (disconnect_attempt is not null and disconnect_check_after is not null
        and lifecycle_status='disconnect_pending')
  );

create function integrations.reset_disconnect_attempt()
returns trigger language plpgsql set search_path='' as $$
begin
  if new.connection_version <> old.connection_version or new.lifecycle_status <> 'disconnect_pending' then
    new.disconnect_attempt := null;
    new.disconnect_check_after := null;
  elsif new.disconnect_outcome is distinct from old.disconnect_outcome and new.disconnect_attempt is not null then
    -- Give the next phase a fresh handoff window after the external response.
    new.disconnect_check_after := clock_timestamp() + interval '1 minute';
  end if;
  return new;
end $$;
revoke all on function integrations.reset_disconnect_attempt()
  from public,anon,authenticated,service_role,adstable_runtime;
create trigger reset_disconnect_attempt before update of connection_version,lifecycle_status,disconnect_outcome
  on integrations.provider_connections for each row execute function integrations.reset_disconnect_attempt();

-- No session locks, token access or change to the revocation/erasure receipts.
-- Expiry can recover a crashed worker only when the transaction guard is free.
create function integrations.disconnect_attempt_state(
  w uuid,g bigint,p text,c uuid,v bigint,op text,attempt uuid
) returns boolean language plpgsql security definer set search_path='' as $$
declare
  running uuid;
  check_after timestamptz;
  available boolean;
begin
  if op is null or op not in ('inspect','claim','owns','release')
     or (op='inspect') <> (attempt is null) then
    raise exception 'INVALID_DISCONNECT_ATTEMPT';
  end if;
  if not integrations.try_provider_change(w,g,p) then return false; end if;
  select pc.disconnect_attempt,pc.disconnect_check_after into running,check_after
    from integrations.provider_connections pc
    join shopify.installations i on i.id=pc.installation_id
   where pc.id=c and pc.workspace_id=w and pc.install_generation=g and pc.provider=p
     and pc.connection_version=v and pc.lifecycle_status='disconnect_pending'
     and i.workspace_id=w and i.install_generation=g and i.status='active';
  if not found then return false; end if;
  available := running is null or check_after <= clock_timestamp();
  if op='inspect' then return available; end if;
  if op='owns' then return running is not distinct from attempt; end if;
  if op='claim' and not available then return false; end if;
  if op='release' and running is distinct from attempt then return false; end if;
  update integrations.provider_connections pc
     set disconnect_attempt=case when op='claim' then attempt end,
         disconnect_check_after=case when op='claim' then clock_timestamp()+interval '1 minute' end
   where pc.id=c and pc.workspace_id=w and pc.install_generation=g and pc.provider=p
     and pc.connection_version=v and pc.lifecycle_status='disconnect_pending'
     and pc.disconnect_attempt is not distinct from running;
  return found;
end $$;
revoke all on function integrations.disconnect_attempt_state(uuid,bigint,text,uuid,bigint,text,uuid)
  from public,anon,authenticated,service_role;
grant execute on function integrations.disconnect_attempt_state(uuid,bigint,text,uuid,bigint,text,uuid)
  to adstable_runtime;
commit;
