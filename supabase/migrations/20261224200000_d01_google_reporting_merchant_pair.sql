begin;
set local role adstable_owner;
set local lock_timeout='5s';

-- The existing reporting function owns the advertiser period and eligibility rules.
-- Lock the old Merchant selection too, so a stale dialog cannot replace a newer pair.
create function integrations.switch_google_reporting_pair(
  p_workspace uuid,p_generation bigint,p_connection uuid,p_version bigint,
  p_selection bigint,p_advertiser text,p_merchant text,p_name text,p_link text,p_verified timestamptz)
returns text language plpgsql security definer set search_path='' as $$
declare
  previous integrations.google_merchant_bindings%rowtype;
  binding_id integrations.reporting_account_bindings.id%type;
  new_selection bigint;
  receipt record;
begin
  perform 1 from shopify.installations i where i.workspace_id=p_workspace
    and i.install_generation=p_generation and i.status='active' for update;
  if not found then raise exception 'ACTIVE_INSTALLATION_REQUIRED'; end if;
  perform 1 from integrations.provider_connections c where c.id=p_connection
    and c.workspace_id=p_workspace and c.install_generation=p_generation
    and c.provider='google_ads' and c.lifecycle_status='connected' and c.connection_version=p_version for update;
  if not found or coalesce(p_advertiser,'') !~ '^[1-9][0-9]{0,18}$'
    or coalesce(p_merchant,'') !~ '^[1-9][0-9]{0,18}$' or coalesce(btrim(p_name),'')=''
    or coalesce(p_link,'') !~ ('^customers/'||p_advertiser||'/productLinks/[1-9][0-9]*$')
    then raise exception 'GOOGLE_PAIR_INVALID'; end if;
  select m.* into strict previous from integrations.google_merchant_bindings m
    join integrations.reporting_account_bindings b on b.id=m.reporting_binding_id
    where b.connection_id=p_connection and b.effective_to is null and m.effective_to is null
      and m.selection_id=p_selection for update of b,m;
  select * into strict receipt from integrations.select_reporting_account(
    p_connection,p_workspace,p_generation,'google_ads',p_advertiser,p_verified);
  if receipt.changed is not true then raise exception 'GOOGLE_PAIR_UNCHANGED'; end if;
  select b.id into strict binding_id from integrations.reporting_account_bindings b
    join integrations.provider_accounts a on a.id=b.account_id
    where b.connection_id=p_connection and b.effective_to is null and a.active
      and a.provider_account_id=p_advertiser;
  update integrations.google_merchant_bindings set effective_to=p_verified where selection_id=p_selection;
  insert into integrations.google_merchant_bindings(reporting_binding_id,merchant_id,merchant_name,link_resource,verified_at)
    values(binding_id,p_merchant,p_name,p_link,p_verified) returning selection_id into new_selection;
  return new_selection::text;
end $$;
revoke all on function integrations.switch_google_reporting_pair(uuid,bigint,uuid,bigint,bigint,text,text,text,text,timestamptz)
  from public,anon,authenticated,service_role;
grant execute on function integrations.switch_google_reporting_pair(uuid,bigint,uuid,bigint,bigint,text,text,text,text,timestamptz)
  to adstable_runtime;
commit;
