begin;
set local role adstable_owner;
set local lock_timeout='5s';

-- Use the same short transaction lock as Products removal and work admission.
-- Do not hold it across provider calls. Both writes repeat the check after verification.
create function integrations.google_merchant_refresh_busy(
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
 if not pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended(p_workspace::text,p_generation))
 then return true; end if;
 return exists(select 1 from operations.refresh_runs where workspace_id=p_workspace
    and install_generation=p_generation and status='running')
  or exists(select 1 from operations.refresh_publications where workspace_id=p_workspace and generation=p_generation)
  or exists(select 1 from operations.shopify_report_deliveries where workspace_id=p_workspace
    and installation_generation=p_generation and state='dispatching');
end $$;
revoke all on function integrations.google_merchant_refresh_busy(uuid,bigint,uuid,bigint,bigint)
 from public,anon,authenticated,service_role;
grant execute on function integrations.google_merchant_refresh_busy(uuid,bigint,uuid,bigint,bigint) to adstable_runtime;

alter function integrations.change_google_merchant(uuid,bigint,uuid,bigint,text,bigint,text,text,text) rename to change_google_merchant_after_refresh_check;
revoke all on function integrations.change_google_merchant_after_refresh_check(uuid,bigint,uuid,bigint,text,bigint,text,text,text)
 from public,anon,authenticated,service_role,adstable_runtime;
create function integrations.change_google_merchant(
 p_workspace uuid,p_generation bigint,p_connection uuid,p_version bigint,
 p_advertiser text,p_selection bigint,p_merchant text,p_name text,p_link text)
returns text language plpgsql security definer set search_path='' as $$
begin
 if integrations.google_merchant_refresh_busy(p_workspace,p_generation,p_connection,p_version,p_selection)
 then return 'refresh_in_progress'; end if;
 return integrations.change_google_merchant_after_refresh_check($1,$2,$3,$4,$5,$6,$7,$8,$9);
end $$;
revoke all on function integrations.change_google_merchant(uuid,bigint,uuid,bigint,text,bigint,text,text,text) from public,anon,authenticated,service_role;
grant execute on function integrations.change_google_merchant(uuid,bigint,uuid,bigint,text,bigint,text,text,text) to adstable_runtime;

alter function integrations.switch_google_reporting_pair(uuid,bigint,uuid,bigint,bigint,text,text,text,text,timestamptz) rename to switch_google_reporting_pair_after_refresh_check;
revoke all on function integrations.switch_google_reporting_pair_after_refresh_check(uuid,bigint,uuid,bigint,bigint,text,text,text,text,timestamptz)
 from public,anon,authenticated,service_role,adstable_runtime;
create function integrations.switch_google_reporting_pair(
 p_workspace uuid,p_generation bigint,p_connection uuid,p_version bigint,
 p_selection bigint,p_advertiser text,p_merchant text,p_name text,p_link text,p_verified timestamptz)
returns text language plpgsql security definer set search_path='' as $$
begin
 if integrations.google_merchant_refresh_busy(p_workspace,p_generation,p_connection,p_version,p_selection)
 then return 'refresh_in_progress'; end if;
 return integrations.switch_google_reporting_pair_after_refresh_check($1,$2,$3,$4,$5,$6,$7,$8,$9,$10);
end $$;
revoke all on function integrations.switch_google_reporting_pair(uuid,bigint,uuid,bigint,bigint,text,text,text,text,timestamptz) from public,anon,authenticated,service_role;
grant execute on function integrations.switch_google_reporting_pair(uuid,bigint,uuid,bigint,bigint,text,text,text,text,timestamptz) to adstable_runtime;
commit;
