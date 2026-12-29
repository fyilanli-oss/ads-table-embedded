begin;
set local role adstable_owner;
set local lock_timeout='5s';

-- Use the same short transaction lock as Products removal and work admission.
-- Do not hold it across provider calls. Both writes repeat the check after verification.
create or replace function integrations.google_merchant_refresh_busy(
 p_workspace uuid,p_generation bigint,p_connection uuid,p_version bigint,p_selection bigint)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not exists (
  select 1 from integrations.provider_connections c
  join integrations.reporting_account_bindings b on b.connection_id=c.id and b.effective_to is null
  join integrations.google_merchant_bindings m on m.reporting_binding_id=b.id and m.effective_to is null
  where c.workspace_id=p_workspace and c.install_generation=p_generation and c.id=p_connection
  and c.connection_version=p_version and c.lifecycle_status='connected' and c.provider='google_ads'
  and m.selection_id=p_selection
 ) then raise exception 'GOOGLE_MERCHANT_SETUP_CHANGED'; end if;
 -- Share the installation lock with unrelated work, but exclude Products removal.
 if not pg_catalog.pg_try_advisory_xact_lock_shared(pg_catalog.hashtextextended(p_workspace::text,p_generation))
 then return true; end if;
 return not integrations.try_provider_change(p_workspace,p_generation,'google_ads');
end $$;
commit;
