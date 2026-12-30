begin;
set local role adstable_owner;
set local lock_timeout='5s';

-- Keep the Reporting Account period stable across Merchant changes.
alter table integrations.google_merchant_bindings
  drop constraint google_merchant_bindings_pkey,
  add column selection_id bigint generated always as identity primary key,
  add column merchant_name text check (length(btrim(merchant_name)) between 1 and 512),
  add column effective_to timestamptz check (effective_to >= verified_at);
create unique index google_merchant_one_current on integrations.google_merchant_bindings
  (reporting_binding_id) where effective_to is null;

create or replace function integrations.save_google_merchant_setup(
  p_workspace uuid,p_generation bigint,p_connection uuid,p_version bigint,p_advertiser text,
  p_single jsonb,p_result jsonb,p_verified timestamptz)
returns table(connection_id uuid,connection_version bigint,lifecycle_status text,
  connected_account_count smallint,reporting_account_id text)
language plpgsql security definer set search_path='' as $$
declare
  c integrations.provider_connections%rowtype;
  r record;
  binding_id bigint;
  stage_name text := p_result->>'stage';
begin
  perform 1 from shopify.installations i where i.workspace_id=p_workspace
    and i.install_generation=p_generation and i.status='active' for update;
  if not found then raise exception 'ACTIVE_INSTALLATION_REQUIRED'; end if;
  select * into c from integrations.provider_connections a where a.id=p_connection
    and a.workspace_id=p_workspace and a.install_generation=p_generation and a.provider='google_ads'
    and a.connection_version=p_version and a.lifecycle_status='pending_account_selection'
    and a.credential_id is not null and a.granted_scopes @> array['https://www.googleapis.com/auth/content','https://www.googleapis.com/auth/adwords']
    for update;
  if not found or p_verified is null or abs(extract(epoch from statement_timestamp()-p_verified))>600
    or coalesce(p_advertiser,'') !~ '^[0-9]+$' or stage_name is null then
    raise exception 'GOOGLE_SETUP_CHANGED';
  end if;
  if p_single is null then
    if not exists(select 1 from integrations.provider_accounts a where a.connection_id=c.id
      and a.active and a.reporting_eligible and a.provider_account_id=p_advertiser) then
      raise exception 'GOOGLE_SETUP_ACCOUNT_INVALID';
    end if;
  elsif p_single->>'id' is distinct from p_advertiser or exists(
    select 1 from integrations.provider_accounts a where a.connection_id=c.id and a.active) then
    raise exception 'GOOGLE_SETUP_ACCOUNT_INVALID';
  end if;
  if exists(select 1 from integrations.google_merchant_setup d where d.connection_id=c.id
    and d.version=p_version and d.advertiser_id<>p_advertiser) then raise exception 'GOOGLE_SETUP_CHANGED'; end if;
  delete from integrations.google_merchant_setup d where d.connection_id=c.id;
  if stage_name <> 'verified' then
    if (stage_name='select_merchant') is distinct from (jsonb_array_length(p_result->'choices')>1)
      then raise exception 'GOOGLE_SETUP_CHOICES_INVALID'; end if;
    update integrations.provider_connections set connection_version=p_version+1,updated_at=p_verified where id=c.id;
    insert into integrations.google_merchant_setup values(c.id,p_version+1,p_advertiser,stage_name,p_result->'choices');
    return query select c.id,p_version+1,'pending_account_selection'::text,null::smallint,null::text;
    return;
  end if;
  if coalesce(p_result->>'link','') !~ ('^customers/'||p_advertiser||'/productLinks/[1-9][0-9]*$')
    then raise exception 'GOOGLE_SETUP_LINK_INVALID'; end if;
  if p_single is null then
    select * into strict r from integrations.complete_pending_reporting_account_selection(
      c.id,p_workspace,p_generation,'google_ads',p_version,p_advertiser,p_verified);
  else
    select * into strict r from integrations.complete_pending_provider_account_selection(
      c.id,p_workspace,p_generation,'google_ads',p_version,jsonb_build_array(p_single),p_verified);
  end if;
  select b.id into strict binding_id from integrations.reporting_account_bindings b
    join integrations.provider_accounts a on a.id=b.account_id
    where b.connection_id=c.id and b.effective_to is null and a.provider_account_id=p_advertiser and a.active;
  if coalesce(p_result->>'name','')='' then raise exception 'GOOGLE_MERCHANT_NAME_REQUIRED'; end if;
  insert into integrations.google_merchant_bindings(reporting_binding_id,merchant_id,link_resource,verified_at,merchant_name)
    values(binding_id,p_result->>'id',p_result->>'link',p_verified,p_result->>'name');
  return query select c.id,r.connection_version,r.lifecycle_status,
    case when p_single is not null then 1::smallint end,case when p_single is null then p_advertiser end;
end $$;

create function integrations.current_google_merchant(
  p_workspace uuid,p_generation bigint,p_connection uuid,p_version bigint,p_advertiser text)
returns table(selection_id text,merchant_id text,merchant_name text)
language sql stable security definer set search_path='' as $$
  select m.selection_id::text,m.merchant_id,m.merchant_name
    from integrations.provider_connections c
    join shopify.installations i on i.id=c.installation_id and i.status='active'
    join integrations.reporting_account_bindings b on b.connection_id=c.id and b.effective_to is null
    join integrations.provider_accounts a on a.id=b.account_id and a.active and a.reporting_eligible
    join integrations.google_merchant_bindings m on m.reporting_binding_id=b.id and m.effective_to is null
   where c.id=p_connection and c.workspace_id=p_workspace and c.install_generation=p_generation
     and c.provider='google_ads' and c.lifecycle_status='connected' and c.connection_version=p_version
     and a.provider_account_id=p_advertiser
$$;

create function integrations.change_google_merchant(
  p_workspace uuid,p_generation bigint,p_connection uuid,p_version bigint,p_advertiser text,
  p_selection bigint,p_merchant text,p_name text,p_link text)
returns text language plpgsql security definer set search_path='' as $$
declare
  prior integrations.google_merchant_bindings%rowtype;
  next_id bigint;
  changed_at timestamptz;
begin
  perform 1 from shopify.installations i where i.workspace_id=p_workspace
    and i.install_generation=p_generation and i.status='active' for update;
  if not found then raise exception 'ACTIVE_INSTALLATION_REQUIRED'; end if;
  perform 1 from integrations.provider_connections c where c.id=p_connection
    and c.workspace_id=p_workspace and c.install_generation=p_generation
    and c.provider='google_ads' and c.lifecycle_status='connected' and c.connection_version=p_version for update;
  if not found or coalesce(p_name,'')='' or coalesce(p_advertiser,'') !~ '^[0-9]+$'
    or coalesce(p_link,'') !~ ('^customers/'||p_advertiser||'/productLinks/[1-9][0-9]*$')
    then raise exception 'GOOGLE_MERCHANT_CHANGE_INVALID'; end if;
  select m.* into strict prior from integrations.google_merchant_bindings m
    join integrations.reporting_account_bindings b on b.id=m.reporting_binding_id
    join integrations.provider_accounts a on a.id=b.account_id
   where b.connection_id=p_connection and b.effective_to is null and a.active and a.reporting_eligible
     and a.provider_account_id=p_advertiser and m.selection_id=p_selection and m.effective_to is null
   for update of b,m;
  changed_at := clock_timestamp();
  if prior.merchant_id=p_merchant and prior.link_resource=p_link then
    update integrations.google_merchant_bindings set merchant_name=p_name where selection_id=p_selection;
    return p_selection::text;
  end if;
  update integrations.google_merchant_bindings set effective_to=changed_at where selection_id=p_selection;
  insert into integrations.google_merchant_bindings(reporting_binding_id,merchant_id,merchant_name,link_resource,verified_at)
    values(prior.reporting_binding_id,p_merchant,p_name,p_link,changed_at) returning selection_id into next_id;
  return next_id::text;
end $$;

revoke all on function integrations.current_google_merchant(uuid,bigint,uuid,bigint,text),
  integrations.change_google_merchant(uuid,bigint,uuid,bigint,text,bigint,text,text,text)
  from public,anon,authenticated,service_role;
grant execute on function integrations.current_google_merchant(uuid,bigint,uuid,bigint,text),
  integrations.change_google_merchant(uuid,bigint,uuid,bigint,text,bigint,text,text,text)
  to adstable_runtime;
commit;
