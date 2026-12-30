begin;

-- Keep Settings and refresh finalization visible while blocking new Meta reads.
create function integrations.meta_reporting_read_allowed(
  w uuid, g bigint, cid uuid, cred uuid
) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select from integrations.provider_connections c
    where c.workspace_id=w and c.install_generation=g and c.id=cid
      and c.provider='meta' and c.credential_id=cred
      and c.lifecycle_status='connected' and c.meta_removal_at is null
  );
$$;

revoke all on function integrations.meta_reporting_read_allowed(uuid,bigint,uuid,uuid)
  from public,anon,authenticated,service_role;
grant execute on function integrations.meta_reporting_read_allowed(uuid,bigint,uuid,uuid)
  to adstable_runtime;
commit;
