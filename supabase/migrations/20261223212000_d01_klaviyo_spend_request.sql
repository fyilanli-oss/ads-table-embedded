-- Old periods and initial setup do not have update request IDs.
alter table integrations.klaviyo_email_spend_periods add column spend_request_id uuid;
create unique index klaviyo_spend_update_request_once
  on integrations.klaviyo_email_spend_periods (workspace_id, install_generation, spend_request_id)
  where spend_request_id is not null;

create or replace function integrations.append_klaviyo_spend_period(
  p_connection_id uuid,
  p_workspace_id uuid,
  p_install_generation bigint,
  p_expected_version bigint,
  p_account jsonb,
  p_estimated_spend numeric,
  p_verified_at timestamptz
)
returns table (
  spend_period_id uuid,
  effective_from date,
  correction_version bigint
)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  current_connection integrations.provider_connections%rowtype;
  current_account integrations.provider_accounts%rowtype;
  request_key uuid := (p_account ->> 'spend_request_id')::uuid;
  prior_period integrations.klaviyo_email_spend_periods%rowtype;
  target_period_id uuid;
  target_effective_from date;
  recorded_at timestamptz := statement_timestamp();
begin
  if request_key is null or p_connection_id is null or p_workspace_id is null
     or p_install_generation is null or p_install_generation < 1
     or p_expected_version is null or p_expected_version < 1
     or p_account is null or jsonb_typeof(p_account) <> 'object'
     or coalesce(p_account ->> 'billing_currency', '') not in ('USD', 'CAD')
     or p_estimated_spend is null or p_estimated_spend < 0
     or p_estimated_spend > 99999999.99
     or round(p_estimated_spend, 2) <> p_estimated_spend
     or p_verified_at is null
     or p_verified_at < statement_timestamp() - interval '10 minutes'
     or p_verified_at > statement_timestamp() + interval '1 minute' then
    raise exception 'INVALID_KLAVIYO_SPEND_UPDATE';
  end if;

  if p_account ?| array[
       'credential_id', 'workspace_id', 'install_generation',
       'access_token', 'refresh_token', 'token'
     ] then raise exception 'KLAVIYO_ACCOUNT_EVIDENCE_MISMATCH'; end if;

  select connection.* into current_connection
    from integrations.provider_connections as connection
    join shopify.installations as installation
      on installation.id = connection.installation_id
   where connection.id = p_connection_id
     and connection.workspace_id = p_workspace_id
     and connection.install_generation = p_install_generation
     and connection.provider = 'klaviyo'
     and installation.status = 'active'
   for update of connection;

  if not found or current_connection.lifecycle_status <> 'connected' then
    raise exception 'CONNECTED_KLAVIYO_CONNECTION_REQUIRED';
  end if;

  select account.* into current_account
    from integrations.provider_accounts as account
   where account.connection_id = p_connection_id
     and account.active
     and account.account_kind = 'account'
     and account.reporting_eligible
   for update;

  if not found
     or p_account ->> 'id' is distinct from current_account.provider_account_id
     or p_account ->> 'kind' is distinct from 'account'
     or p_account ->> 'reporting_eligible' is distinct from 'true'
     or coalesce(p_account ->> 'currency', '') !~ '^[A-Z]{3}$'
     or coalesce(length(btrim(p_account ->> 'name')), 0) not between 1 and 255
     or coalesce(length(p_account ->> 'timezone'), 0) not between 1 and 100
     or not exists (
       select 1 from pg_catalog.pg_timezone_names as zone
        where zone.name = p_account ->> 'timezone'
     ) then
    raise exception 'KLAVIYO_ACCOUNT_EVIDENCE_MISMATCH';
  end if;

  -- The connection lock serializes deliveries. Recognize a committed retry
  -- before testing the version advanced by the first delivery.
  select period.* into prior_period
    from integrations.klaviyo_email_spend_periods as period
   where period.workspace_id = p_workspace_id
     and period.install_generation = p_install_generation
     and period.spend_request_id = request_key;
  if found then
    if prior_period.connection_id is distinct from p_connection_id
       or prior_period.account_id is distinct from current_account.id
       or prior_period.provider_account_id is distinct from current_account.provider_account_id
       or prior_period.source_currency is distinct from (p_account ->> 'billing_currency')
       or prior_period.estimated_30_day_email_spend is distinct from p_estimated_spend then
      raise exception 'KLAVIYO_SPEND_REQUEST_CONFLICT';
    end if;
    return query select prior_period.id, prior_period.effective_from, prior_period.correction_version;
    return;
  end if;
  if current_connection.connection_version <> p_expected_version then
    raise exception 'PROVIDER_CONNECTION_VERSION_CONFLICT';
  end if;

  -- The connection and account are locked. Legacy periods keep their original currency.
  if exists (
    select 1 from (
      select period.source_currency, period.billing_confirmed
      from integrations.klaviyo_email_spend_periods as period
      where period.connection_id = p_connection_id and period.account_id = current_account.id
      order by period.effective_from desc, period.created_at desc, period.id desc
      limit 1
    ) as latest
    where latest.billing_confirmed
      and latest.source_currency is distinct from (p_account ->> 'billing_currency')
  ) then
    raise exception 'KLAVIYO_BILLING_CURRENCY_MISMATCH';
  end if;

  update integrations.provider_accounts as account
     set display_name = p_account ->> 'name',
         provider_status = nullif(p_account ->> 'status', ''),
         currency_code = p_account ->> 'currency',
         timezone_name = p_account ->> 'timezone',
         verified_at = p_verified_at,
         updated_at = recorded_at
   where account.id = current_account.id;

  target_effective_from := (
    p_verified_at at time zone (p_account ->> 'timezone')
  )::date;

  insert into integrations.klaviyo_email_spend_periods (
    connection_id, account_id, workspace_id, install_generation, provider,
    provider_account_id, source_currency, billing_confirmed, estimated_30_day_email_spend,
    effective_from, created_at, updated_at, spend_request_id
  ) values (
    p_connection_id, current_account.id, p_workspace_id, p_install_generation,
    'klaviyo',
    current_account.provider_account_id, p_account ->> 'billing_currency', true,
    p_estimated_spend, target_effective_from, recorded_at, recorded_at, request_key
  ) returning id into target_period_id;

  update integrations.provider_connections as connection
     set connection_version = connection.connection_version + 1,
         last_verified_at = p_verified_at,
         updated_at = recorded_at
   where connection.id = p_connection_id;

  return query select target_period_id, target_effective_from, 1::bigint;
end
$function$;
