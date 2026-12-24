begin;
set local role adstable_owner;

-- V1 policy. Take the previous calendar date in the reporting account's time zone.
create function operations.products_reconnect_day(observed timestamptz, zone_name text)
returns date language sql stable strict security invoker set search_path='' as $calendar$
  select (observed at time zone zone_name)::date - 1
$calendar$;
revoke all on function operations.products_reconnect_day(timestamptz,text)
  from public,anon,authenticated,service_role,adstable_runtime;

-- The caller has just re-read Products. Only the matching removal may resume.
-- Resolve the identities internally: no provider credentials or arbitrary dates from Settings.
create function shopify.resume_products_progress(w uuid,g bigint,shop text,removal uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  domain_name text;
  p text;
  identity_row record;
  account text;
  src jsonb;
  owner_key jsonb;
  scope_hash text;
  business_day date;
  observation jsonb;
  results jsonb := '{}'::jsonb;
begin
  select i.shop_domain into strict domain_name from shopify.installations i
    where i.workspace_id=w and i.install_generation=g and i.shop_id=shop and i.status='active'
    for share;
  delete from operations.product_access_blocks b
    where b.workspace_id=w and b.generation=g and b.token=removal and not b.removing;
  if not found then return null; end if;

  foreach p in array array['meta','google_ads','klaviyo'] loop
    select * into identity_row from integrations.load_provider_identity_authority(w,g,p,shop,domain_name);
    if not found then
      results:=results||jsonb_build_object(p,jsonb_build_object('state',
        case when exists(select from integrations.provider_connections c where c.workspace_id=w
          and c.install_generation=g and c.provider=p and c.lifecycle_status='connected')
          then 'review' else 'disconnected' end));
      continue;
    end if;
    account:=case when p<>'klaviyo' then identity_row.reporting_account_id
      when jsonb_array_length(identity_row.accounts)=1 and identity_row.accounts->0->>'kind'='account'
        and identity_row.accounts->0->>'status'='active' and identity_row.accounts->0->>'reporting_eligible'='true'
      then identity_row.accounts->0->>'id' end;
    src:=operations.refresh_preflight_source(w,g,p,account);
    if account is null or src is null or src->>'connectionId' is distinct from identity_row.connection_id::text
      or src->>'connectionVersion' is distinct from identity_row.connection_version::text
      or src->>'selectionId' is distinct from identity_row.reporting_selection_epoch
      or operations.refresh_account_is_held(w,g,p,account) then
      results:=results||jsonb_build_object(p,jsonb_build_object('state','blocked'));
      continue;
    end if;
    business_day:=operations.products_reconnect_day(statement_timestamp(),src->>'timezone');
    if business_day is null or src->>'eligibleFromMs' is null or
      extract(epoch from (business_day::timestamp at time zone (src->>'timezone')))*1000 < (src->>'eligibleFromMs')::bigint then
      results:=results||jsonb_build_object(p,jsonb_build_object('state','ineligible'));
      continue;
    end if;
    owner_key:=jsonb_build_object('workspaceId',w::text,'installationId',identity_row.installation_id,
      'generation',g::text,'shopId',shop,'shopDomain',domain_name,'provider',p,
      'connectionId',identity_row.connection_id,'connectionVersion',identity_row.connection_version::text,
      'credentialId',identity_row.credential_id,'accountId',account,'selectionEpoch',identity_row.reporting_selection_epoch);
    -- Same canonical array of three strings as sourcePayloadHash in the snapshot writer.
    scope_hash:=encode(sha256(convert_to('['||to_json(p)::text||','||to_json(identity_row.connection_id::text)::text||
      ','||to_json(account)::text||']','UTF8')),'hex');
    observation:=operations.inspect_daily_progress(owner_key,business_day,scope_hash);
    results:=results||jsonb_build_object(p,observation||jsonb_build_object(
      'accountId',account,'businessDate',to_char(business_day,'YYYY-MM-DD')));
  end loop;
  return results;
end $$;
revoke all on function shopify.resume_products_progress(uuid,bigint,text,uuid)
  from public,anon,authenticated,service_role;
grant execute on function shopify.resume_products_progress(uuid,bigint,text,uuid) to adstable_runtime;
commit;
