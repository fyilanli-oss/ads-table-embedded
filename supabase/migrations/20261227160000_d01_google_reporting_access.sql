begin;
set local role adstable_owner;
set local lock_timeout='5s';
set local statement_timeout='30s';

-- Access belongs to this reporting selection, independently of Merchant warnings.
alter table integrations.reporting_account_bindings
  add column google_access_denied boolean not null default false;

create function integrations.google_reporting_access(uuid,bigint,uuid,uuid,text)
returns table(binding_id text, denied boolean)
language sql stable security definer set search_path='' as $fn$
  select b.id::text, b.google_access_denied
    from integrations.provider_connections c
    join shopify.installations i on i.id=c.installation_id and i.status='active'
    join integrations.reporting_account_bindings b on b.connection_id=c.id and b.effective_to is null
    join integrations.provider_accounts a on a.id=b.account_id and a.active and a.reporting_eligible
   where c.workspace_id=$1 and c.install_generation=$2 and c.id=$3 and c.credential_id=$4
     and c.provider='google_ads' and c.lifecycle_status='connected' and a.provider_account_id=$5
$fn$;

create function integrations.set_google_reporting_access(uuid,bigint,uuid,uuid,text,text,boolean)
returns boolean language plpgsql security definer set search_path='' as $fn$
declare prior boolean;
begin
  perform 1 from integrations.provider_connections c where c.id=$3 and c.workspace_id=$1
    and c.install_generation=$2 and c.provider='google_ads' and c.credential_id=$4
    and c.lifecycle_status='connected' for update;
  if not found or $7 is null then return false; end if;
  select a.denied into prior from integrations.google_reporting_access($1,$2,$3,$4,$5) a
    where a.binding_id=$6;
  if not found then return false; end if;
  if prior=$7 then return true; end if;
  update integrations.reporting_account_bindings b set google_access_denied=$7
    where b.id=$6::bigint and b.connection_id=$3 and b.effective_to is null;
  return found;
end
$fn$;

revoke all on function integrations.google_reporting_access(uuid,bigint,uuid,uuid,text),
  integrations.set_google_reporting_access(uuid,bigint,uuid,uuid,text,text,boolean)
  from public,anon,authenticated,service_role;
grant execute on function integrations.google_reporting_access(uuid,bigint,uuid,uuid,text),
  integrations.set_google_reporting_access(uuid,bigint,uuid,uuid,text,text,boolean)
  to adstable_runtime;
commit;
