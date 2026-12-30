begin;
set local role adstable_owner;
set local lock_timeout='5s';

alter table integrations.google_merchant_bindings add column refresh_warning text
 check(refresh_warning in ('merchant_target_not_linked','merchant_quota_missing'));

-- A quota pool can belong to a parent. Only the owner can provision these routes.
create table operations.google_merchant_quota_routes(
 workspace_id uuid not null references app.workspaces(id) on delete cascade,
 install_generation bigint not null check(install_generation>0),
 connection_id uuid not null references integrations.provider_connections(id) on delete cascade,
 connection_version bigint not null check(connection_version>0),
 credential_id uuid not null,
 account_id text not null check(account_id ~ '^[0-9]+$'),
 merchant_id text not null check(merchant_id ~ '^[1-9][0-9]{0,18}$' and merchant_id::numeric<=9223372036854775807),
 quota_account_id text not null check(quota_account_id ~ '^[1-9][0-9]{0,18}$' and quota_account_id::numeric<=9223372036854775807),
 primary key(workspace_id,install_generation,connection_id,connection_version,credential_id,account_id,merchant_id)
);
alter table operations.google_merchant_quota_routes enable row level security;
alter table operations.google_merchant_quota_routes force row level security;
create policy google_merchant_routes_owner on operations.google_merchant_quota_routes to adstable_owner using(true) with check(true);
revoke all on operations.google_merchant_quota_routes from public,anon,authenticated,service_role,adstable_runtime,adstable_refresh_coordinator;

create function integrations.google_merchant_warning(uuid,bigint,uuid,bigint,text,bigint)
returns text language sql stable security definer set search_path='' as $$
 select m.refresh_warning from integrations.google_merchant_bindings m
 join integrations.current_google_merchant($1,$2,$3,$4,$5) a on a.selection_id=m.selection_id::text
 where m.selection_id=$6 and m.effective_to is null
$$;

create function integrations.set_google_merchant_warning(uuid,bigint,uuid,bigint,text,bigint,text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 update integrations.google_merchant_bindings m set refresh_warning=$7
 where m.selection_id=$6 and m.effective_to is null and exists(
  select 1 from integrations.current_google_merchant($1,$2,$3,$4,$5) a where a.selection_id=$6::text);
 return found;
end
$$;

create function integrations.prepare_google_merchant_refresh(
 p_workspace uuid,p_generation bigint,p_connection uuid,p_version bigint,p_account text,p_selection bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 c integrations.provider_connections%rowtype;
 q operations.refresh_quota_contexts%rowtype;
 target text;
 pool text;
begin
 select * into c from integrations.provider_connections
 where id=p_connection and workspace_id=p_workspace and install_generation=p_generation
 and connection_version=p_version and provider='google_ads' and lifecycle_status='connected'
 and granted_scopes @> array['https://www.googleapis.com/auth/content']::text[] for update;
 if not found then return null; end if;
 select m.merchant_id into target from integrations.google_merchant_bindings m
 join integrations.current_google_merchant(p_workspace,p_generation,p_connection,p_version,p_account) a
 on a.selection_id=m.selection_id::text
 where m.selection_id=p_selection and m.effective_to is null for update of m;
 if not found then return null; end if;
 select * into q from operations.refresh_quota_contexts
 where workspace_id=p_workspace and install_generation=p_generation and provider='google_ads'
 and installation_id=c.installation_id and connection_id=c.id and connection_version=p_version
 and account_id=p_account and enabled and merchant_enabled and merchant_credential_id=c.credential_id for update;
 if found then
  if q.merchant_target_account_id=target then
   pool:=q.merchant_quota_account_id;
  else
   select quota_account_id into pool from operations.google_merchant_quota_routes
   where workspace_id=p_workspace and install_generation=p_generation and connection_id=c.id
   and connection_version=p_version and credential_id=c.credential_id and account_id=p_account
   and merchant_id=target for share;
   if found then
    update operations.refresh_quota_contexts set merchant_target_account_id=target,
     merchant_quota_account_id=pool,merchant_binding_epoch=merchant_binding_epoch+1
    where workspace_id=p_workspace and install_generation=p_generation and provider='google_ads'
    returning * into q;
   end if;
  end if;
 end if;
 if pool is null then
  update integrations.google_merchant_bindings set refresh_warning='merchant_quota_missing'
  where selection_id=p_selection and refresh_warning is null;
  return null;
 end if;
 return jsonb_build_object('targetAccountId',target,'quotaAccountId',pool,
  'bindingEpoch',q.merchant_binding_epoch,'apiVersion',q.merchant_api_version);
end
$$;
revoke all on function
 integrations.google_merchant_warning(uuid,bigint,uuid,bigint,text,bigint),
 integrations.set_google_merchant_warning(uuid,bigint,uuid,bigint,text,bigint,text),
 integrations.prepare_google_merchant_refresh(uuid,bigint,uuid,bigint,text,bigint)
 from public,anon,authenticated,service_role,adstable_runtime,adstable_refresh_coordinator;
grant execute on function
 integrations.google_merchant_warning(uuid,bigint,uuid,bigint,text,bigint),
 integrations.set_google_merchant_warning(uuid,bigint,uuid,bigint,text,bigint,text),
 integrations.prepare_google_merchant_refresh(uuid,bigint,uuid,bigint,text,bigint)
 to adstable_runtime;
commit;
