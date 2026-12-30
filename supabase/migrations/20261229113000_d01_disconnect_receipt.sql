begin;
set local role adstable_owner;
set local lock_timeout='5s';

-- No token or provider payload. Keep proof only until this pending period ends.
alter table integrations.provider_connections add column disconnect_outcome text
  check (disconnect_outcome in ('revoked','already_invalid'));

create function integrations.clear_disconnect_outcome() returns trigger
language plpgsql set search_path='' as $$
begin
  new.disconnect_outcome := null;
  return new;
end $$;
revoke all on function integrations.clear_disconnect_outcome() from public,anon,authenticated,service_role,adstable_runtime;
create trigger clear_disconnect_outcome before update of connection_version,lifecycle_status
  on integrations.provider_connections for each row
  when (old.disconnect_outcome is not null and
    (new.connection_version <> old.connection_version or new.lifecycle_status <> 'disconnect_pending'))
  execute function integrations.clear_disconnect_outcome();

-- Lock the exact pending generation before reading or recording a receipt.
create function integrations.disconnect_receipt(w uuid,g bigint,p text,c uuid,v bigint,result text)
returns text language plpgsql security definer set search_path='' as $$
declare receipt text;
begin
  select pc.disconnect_outcome into receipt
    from integrations.provider_connections pc
    join shopify.installations i on i.id=pc.installation_id
   where pc.id=c and pc.workspace_id=w and pc.install_generation=g and pc.provider=p
     and pc.connection_version=v and pc.lifecycle_status='disconnect_pending'
     and i.workspace_id=w and i.install_generation=g and i.status='active'
   for update of pc;
  if not found then raise exception 'DISCONNECT_PENDING_REQUIRED'; end if;
  if result is null then return receipt; end if;
  if receipt is not null or result not in ('revoked','already_invalid') then
    raise exception 'DISCONNECT_RECEIPT_INVALID';
  end if;
  update integrations.provider_connections set disconnect_outcome=result where id=c;
  return result;
end $$;
revoke all on function integrations.disconnect_receipt(uuid,bigint,text,uuid,bigint,text) from public,anon,authenticated,service_role;
grant execute on function integrations.disconnect_receipt(uuid,bigint,text,uuid,bigint,text) to adstable_runtime;
commit;
