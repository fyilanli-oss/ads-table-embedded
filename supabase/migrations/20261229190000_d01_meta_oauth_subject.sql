-- G03.5. The subject belongs to the exact credential, not an advertiser.
begin;

alter table integrations.provider_credential_envelopes
  add column meta_subject_digest bytea,
  add constraint meta_subject_only_for_meta check (
    meta_subject_digest is null or
    (provider = 'meta' and octet_length(meta_subject_digest) = 32)
  );

-- Multiple stores may legitimately authorize the same Meta user.
create index meta_subject_lookup on integrations.provider_credential_envelopes(meta_subject_digest)
  where meta_subject_digest is not null;

-- Account selection advances the version without replacing the credential.
-- A pending, disconnected or replaced credential cannot resolve a current link.
create view integrations.current_meta_oauth_subjects as
select e.meta_subject_digest, c.installation_id, c.workspace_id, c.install_generation,
       c.id as connection_id, c.connection_version, c.credential_id
from integrations.provider_connections c
join integrations.provider_credential_envelopes e
  on e.id = c.credential_id and e.installation_id = c.installation_id
 and e.workspace_id = c.workspace_id and e.install_generation = c.install_generation
 and e.provider = c.provider
join shopify.installations i
  on i.id = c.installation_id and i.workspace_id = c.workspace_id
 and i.install_generation = c.install_generation and i.status = 'active'
where c.provider = 'meta' and c.lifecycle_status = 'connected'
  and c.disconnect_attempt is null and e.meta_subject_digest is not null;

revoke all on integrations.current_meta_oauth_subjects from public, anon, authenticated, service_role, adstable_runtime;

-- Keep the original validation, version checks, encrypted write and receipt
-- inside the same transaction. An unmatched envelope rolls everything back.
create function integrations.commit_identity_oauth_credential_meta(
  p_transaction uuid,p_workspace uuid,p_generation bigint,p_provider text,
  p_connection uuid,p_expected_connection uuid,p_expected_version bigint,
  p_credential uuid,p_scopes text[],p_accounts jsonb,p_verified_at timestamptz,
  p_ciphertext bytea,p_nonce bytea,p_tag bytea,p_key smallint,p_expires timestamptz,
  p_subject bytea
) returns table(connection_id uuid,lifecycle_status text,connection_version bigint,credential_id uuid)
language plpgsql security definer set search_path = '' as $$
declare
  committed record;
begin
  if p_provider is distinct from 'meta' or octet_length(p_subject) is distinct from 32 then
    raise exception 'META_SUBJECT_BINDING_INVALID';
  end if;
  select * into strict committed from integrations.commit_identity_oauth_credential(
    p_transaction,p_workspace,p_generation,p_provider,p_connection,p_expected_connection,p_expected_version,
    p_credential,p_scopes,p_accounts,p_verified_at,p_ciphertext,p_nonce,p_tag,p_key,p_expires);
  update integrations.provider_credential_envelopes e
     set meta_subject_digest = p_subject
    from integrations.provider_connections c
   where e.id = p_credential and e.id = committed.credential_id and e.provider = 'meta'
     and e.workspace_id = p_workspace and e.install_generation = p_generation
     and e.meta_subject_digest is null
     and c.id = committed.connection_id and c.connection_version = committed.connection_version
     and c.credential_id = e.id and c.provider = e.provider
     and c.installation_id = e.installation_id and c.workspace_id = e.workspace_id
     and c.install_generation = e.install_generation;
  if not found then raise exception 'META_SUBJECT_BINDING_FAILED'; end if;
  return query select committed.connection_id,committed.lifecycle_status,
                      committed.connection_version,committed.credential_id;
end $$;

revoke all on function integrations.commit_identity_oauth_credential_meta(uuid,uuid,bigint,text,uuid,uuid,bigint,uuid,text[],jsonb,timestamptz,bytea,bytea,bytea,smallint,timestamptz,bytea)
  from public,anon,authenticated,service_role;
grant execute on function integrations.commit_identity_oauth_credential_meta(uuid,uuid,bigint,text,uuid,uuid,bigint,uuid,text[],jsonb,timestamptz,bytea,bytea,bytea,smallint,timestamptz,bytea)
  to adstable_runtime;
commit;
