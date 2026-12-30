begin;
set local role adstable_owner;
set local lock_timeout='5s';

-- A draft is scoped to one pending connection version. It grants no reporting authority.
create table integrations.google_merchant_setup (
  connection_id uuid primary key references integrations.provider_connections(id) on delete cascade,
  version bigint not null,
  advertiser_id text not null,
  stage text not null check(stage in ('select_merchant','merchant_missing','merchant_denied')),
  choices jsonb not null check(jsonb_typeof(choices)='array')
);
-- The reporting binding already owns the installation, account and effective period.
create table integrations.google_merchant_bindings (
  reporting_binding_id bigint primary key references integrations.reporting_account_bindings(id) on delete cascade,
  merchant_id text not null check(merchant_id ~ '^[1-9][0-9]{0,18}$'),
  link_resource text not null,
  verified_at timestamptz not null
);
alter table integrations.google_merchant_bindings enable row level security;
alter table integrations.google_merchant_setup enable row level security;
revoke all on integrations.google_merchant_setup, integrations.google_merchant_bindings
  from public, anon, authenticated, service_role, adstable_runtime;

create function integrations.pending_google_merchant(p_workspace uuid,p_generation bigint,p_connection uuid,p_version bigint)
returns table(advertiser_id text,stage text,choices jsonb)
language sql stable security definer set search_path='' as $$
  select d.advertiser_id,d.stage,d.choices
  from integrations.google_merchant_setup d
  join integrations.provider_connections c on c.id=d.connection_id and c.connection_version=d.version
  join shopify.installations i on i.id=c.installation_id and i.status='active'
  where c.id=p_connection and c.workspace_id=p_workspace and c.install_generation=p_generation
    and d.version=p_version and c.provider='google_ads' and c.lifecycle_status='pending_account_selection'
$$;

create function integrations.save_google_merchant_setup(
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
  insert into integrations.google_merchant_bindings values(binding_id,p_result->>'id',p_result->>'link',p_verified);
  return query select c.id,r.connection_version,r.lifecycle_status,
    case when p_single is not null then 1::smallint end,case when p_single is null then p_advertiser end;
end $$;

-- Existing completion functions may be called only as part of the same verified setup transaction.
create function integrations.check_google_initial_merchant() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if not exists(select 1 from integrations.reporting_account_bindings b
    join integrations.google_merchant_bindings m on m.reporting_binding_id=b.id
    where b.connection_id=new.id and b.effective_to is null) then
    raise exception 'GOOGLE_MERCHANT_REQUIRED';
  end if;
  return null;
end $$;
create constraint trigger google_initial_merchant after update on integrations.provider_connections
  deferrable initially deferred for each row
  when (new.provider='google_ads' and old.lifecycle_status='pending_account_selection'
    and new.lifecycle_status='connected' and 'https://www.googleapis.com/auth/content'=any(new.granted_scopes))
  execute function integrations.check_google_initial_merchant();
revoke all on function integrations.check_google_initial_merchant() from public,anon,authenticated,service_role,adstable_runtime;
revoke all on function integrations.pending_google_merchant(uuid,bigint,uuid,bigint),
  integrations.save_google_merchant_setup(uuid,bigint,uuid,bigint,text,jsonb,jsonb,timestamptz)
  from public,anon,authenticated,service_role;
grant execute on function integrations.pending_google_merchant(uuid,bigint,uuid,bigint),
  integrations.save_google_merchant_setup(uuid,bigint,uuid,bigint,text,jsonb,jsonb,timestamptz)
  to adstable_runtime;
commit;
