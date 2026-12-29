begin;
set local role adstable_owner;
set local lock_timeout='5s';

-- One existing lifecycle event identifies the request. Never reinterpret older
-- disconnects as consent to delete. Only the future trusted eraser may attest it.
alter table integrations.provider_connection_lifecycle_events
  add column erasure_requested_at timestamptz,
  add column erasure_verified_at timestamptz,
  add constraint disconnect_erasure_event_shape check (
    (erasure_requested_at is null and erasure_verified_at is null)
    or (erasure_requested_at is not null and event_type='disconnect_requested'
        and to_status='disconnect_pending'
        and (erasure_verified_at is null or erasure_verified_at >= erasure_requested_at))
  );
create unique index provider_erasure_once_per_version
  on integrations.provider_connection_lifecycle_events(connection_id, version_after)
  where erasure_requested_at is not null;

create function integrations.record_disconnect_erasure_request()
returns trigger language plpgsql set search_path='' as $$
begin
  new.erasure_requested_at := statement_timestamp();
  new.erasure_verified_at := null;
  return new;
end $$;
revoke all on function integrations.record_disconnect_erasure_request()
  from public,anon,authenticated,service_role,adstable_runtime;
create trigger record_disconnect_erasure_request
  before insert on integrations.provider_connection_lifecycle_events
  for each row when (new.event_type='disconnect_requested')
  execute function integrations.record_disconnect_erasure_request();

-- The existing finalizer and any competing lifecycle transition share this guard.
-- Rejection rolls back all local finalization writes, not the previously committed
-- pending event or provider revocation receipt. No deletion or verifier in this step.
create function integrations.guard_pending_disconnect_erasure()
returns trigger language plpgsql set search_path='' as $$
begin
  if new.lifecycle_status is distinct from 'disconnected'
     or old.disconnect_outcome is null
     or not exists (
       select 1 from integrations.provider_connection_lifecycle_events e
        where e.connection_id=old.id and e.workspace_id=old.workspace_id
          and e.install_generation=old.install_generation and e.provider=old.provider
          and e.version_after=old.connection_version and e.event_type='disconnect_requested'
          and e.erasure_requested_at is not null and e.erasure_verified_at is not null
     ) then
    raise exception 'DISCONNECT_ERASURE_PENDING';
  end if;
  return new;
end $$;
revoke all on function integrations.guard_pending_disconnect_erasure()
  from public,anon,authenticated,service_role,adstable_runtime;
create trigger guard_pending_disconnect_erasure
  before update on integrations.provider_connections for each row
  when (old.lifecycle_status='disconnect_pending' and
        (new.lifecycle_status is distinct from old.lifecycle_status
         or new.connection_version is distinct from old.connection_version))
  execute function integrations.guard_pending_disconnect_erasure();

-- Do not touch accounts, periods or credentials during a pending erasure.
-- Keep the existing authority checks, row lock, idempotency and success path.
do $migration$
declare
  ddl text := pg_get_functiondef('integrations.finalize_provider_disconnect(uuid,uuid,uuid,bigint,text,bigint,text,text,timestamptz)'::regprocedure);
  marker text := '  -- Close only the Merchant selection owned by the current reporting period.';
begin
  if cardinality(string_to_array(ddl,marker)) <> 2 then
    raise exception 'DISCONNECT_FINALIZER_LAYOUT_CHANGED';
  end if;
  execute replace(ddl,marker,$guard$
  if current_connection.disconnect_outcome is null
     or current_connection.disconnect_outcome is distinct from p_outcome
     or not exists (
       select 1 from integrations.provider_connection_lifecycle_events e
        where e.connection_id=current_connection.id and e.workspace_id=current_connection.workspace_id
          and e.install_generation=current_connection.install_generation and e.provider=current_connection.provider
          and e.version_after=current_connection.connection_version and e.event_type='disconnect_requested'
          and e.erasure_requested_at is not null and e.erasure_verified_at is not null
     ) then
    return query select current_connection.id, current_connection.lifecycle_status,
                        current_connection.connection_version;
    return;
  end if;
$guard$ || marker);
end
$migration$;

commit;
