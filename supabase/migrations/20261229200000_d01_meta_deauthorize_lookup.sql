-- G03.7. Never expose a list or choose between multiple live installations.
begin;
create function integrations.resolve_meta_deauthorization(p_subject bytea)
returns table(workspace_id uuid, installation_id bigint, install_generation bigint,
              connection_id uuid, connection_version bigint, credential_id uuid)
language sql stable security definer set search_path = '' as $$
  with candidates as materialized (
    select s.workspace_id, s.installation_id, s.install_generation,
           s.connection_id, s.connection_version, s.credential_id
    from integrations.current_meta_oauth_subjects s
    where octet_length(p_subject) = 32 and s.meta_subject_digest = p_subject
    limit 2
  )
  select c.* from candidates c where (select count(*) from candidates) = 1
$$;
revoke all on function integrations.resolve_meta_deauthorization(bytea)
  from public, anon, authenticated, service_role;
grant execute on function integrations.resolve_meta_deauthorization(bytea) to adstable_runtime;
commit;
