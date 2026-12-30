begin;
set local role adstable_owner;
set local lock_timeout='5s';

create or replace function integrations.prepare_google_merchant_refresh(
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
 and installation_id=c.installation_id and connection_id=c.id
 and account_id=p_account and enabled and merchant_enabled for update;
 if found then
  -- A reconnect is not a token renewal. Only a reviewed route for this new
  -- credential may rebind the same advertiser, Merchant and quota pool.
  if q.connection_version < p_version and q.merchant_credential_id <> c.credential_id
     and q.merchant_target_account_id=target then
   select r.quota_account_id into pool from operations.google_merchant_quota_routes r
   where r.workspace_id=p_workspace and r.install_generation=p_generation
     and r.connection_id=c.id and r.connection_version=p_version
     and r.credential_id=c.credential_id and r.account_id=p_account
     and r.merchant_id=target and r.quota_account_id=q.merchant_quota_account_id for share;
   if found then
    update operations.refresh_quota_contexts set connection_version=p_version,
      merchant_credential_id=c.credential_id,merchant_binding_epoch=merchant_binding_epoch+1
    where workspace_id=p_workspace and install_generation=p_generation and provider='google_ads'
    returning * into q;
   end if;
  elsif q.connection_version is distinct from p_version
     or q.merchant_credential_id is distinct from c.credential_id then
   pool:=null;
  elsif q.merchant_target_account_id=target then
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
 update integrations.google_merchant_bindings set refresh_warning=null
 where selection_id=p_selection and refresh_warning='merchant_quota_missing';
 return jsonb_build_object('targetAccountId',target,'quotaAccountId',pool,
  'bindingEpoch',q.merchant_binding_epoch,'apiVersion',q.merchant_api_version);
end
$$;
commit;
