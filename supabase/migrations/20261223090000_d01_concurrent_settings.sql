begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';
set local role adstable_owner;

create or replace function shopify.bootstrap_installation(
  p_shop_id text,
  p_shop_domain text,
  p_shop_identity_sha256 bytea,
  p_verified_at timestamptz
)
returns table (
  workspace_id uuid,
  install_generation bigint,
  installation_status text,
  disposition text
)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  current_installation shopify.installations%rowtype;
  created_workspace_id uuid;
  next_generation bigint;
begin
  if p_shop_id is null
     or p_shop_id !~ '^gid://shopify/Shop/[1-9][0-9]*$'
     or p_shop_domain is null
     or p_shop_domain !~ '^[a-z0-9][a-z0-9-]*\.myshopify\.com$'
     or p_shop_identity_sha256 is null
     or octet_length(p_shop_identity_sha256) <> 32
     or p_verified_at is null
     or p_verified_at > statement_timestamp() + interval '1 minute' then
    raise exception 'INVALID_VERIFIED_SHOP_IDENTITY';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('shopify-install:' || p_shop_id, 0)
  );

  select installation.*
    into current_installation
    from shopify.installations as installation
   where installation.shop_id = p_shop_id
     and installation.status in ('active', 'uninstall_pending_redaction', 'deletion_pending')
   order by installation.install_generation desc
   limit 1
   for update;

  if found then
    if current_installation.shop_identity_sha256 is not null
       and current_installation.shop_identity_sha256 <> p_shop_identity_sha256 then
      raise exception 'SHOP_IDENTITY_HASH_MISMATCH';
    end if;
    if current_installation.status = 'deletion_pending' then
      raise exception 'INSTALLATION_DELETION_PENDING';
    end if;
    if p_verified_at < current_installation.last_verified_at then
      -- The installation lock is held. A late observation may only read
      -- the same active identity within its current installation lifetime.
      if current_installation.status = 'active'
         and current_installation.shop_domain = p_shop_domain
         and current_installation.shop_identity_sha256 = p_shop_identity_sha256
         and p_verified_at >= current_installation.installed_at then
        return query
          select current_installation.workspace_id, current_installation.install_generation,
                 'active'::text, 'existing'::text;
        return;
      end if;
      raise exception 'STALE_SHOP_VERIFICATION';
    end if;

    if current_installation.shop_domain <> p_shop_domain then
      insert into shopify.installation_domain_history (
        installation_id, previous_shop_domain, replacement_shop_domain, changed_at
      ) values (
        current_installation.id, current_installation.shop_domain, p_shop_domain, p_verified_at
      );
    end if;

    update shopify.installations as installation
       set shop_domain = p_shop_domain,
           shop_identity_sha256 = p_shop_identity_sha256,
           status = 'active',
           last_verified_at = p_verified_at,
           updated_at = statement_timestamp()
     where installation.id = current_installation.id;

    update app.workspaces
       set status = 'active',
           version = version + 1,
           updated_at = statement_timestamp()
     where id = current_installation.workspace_id
       and status <> 'active';

    return query
      select current_installation.workspace_id,
             current_installation.install_generation,
             'active'::text,
             case when current_installation.status = 'uninstall_pending_redaction'
               then 'reactivated' else 'existing' end::text;
    return;
  end if;

  select coalesce(max(manifest.install_generation), 0) + 1
    into next_generation
    from privacy.deletion_manifests as manifest
   where manifest.shop_identity_sha256 = p_shop_identity_sha256;

  insert into app.workspaces (status) values ('active')
  returning id into created_workspace_id;

  insert into shopify.installations (
    shop_id, shop_domain, workspace_id, install_generation, status,
    installed_at, last_verified_at, updated_at, shop_identity_sha256
  ) values (
    p_shop_id, p_shop_domain, created_workspace_id, next_generation, 'active',
    p_verified_at, p_verified_at, statement_timestamp(), p_shop_identity_sha256
  );

  return query
    select created_workspace_id, next_generation, 'active'::text,
           case when next_generation = 1 then 'created' else 'new_generation' end::text;
end
$function$;

create or replace function billing.apply_shopify_app_pricing_snapshot(
  p_shop_id text,
  p_shop_domain text,
  p_install_generation bigint,
  p_provider_active boolean,
  p_entitlement_status text,
  p_billing_period text,
  p_cancel_at_end_of_cycle boolean,
  p_trial_ends_at timestamptz,
  p_current_cycle_start timestamptz,
  p_current_cycle_end timestamptz,
  p_item_handles text[],
  p_pending_item_handles text[],
  p_observed_at timestamptz,
  p_source_hash text
)
returns table (
  workspace_id uuid,
  shop_id text,
  shop_domain text,
  install_generation bigint,
  entitlement_status text,
  source_observed_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  current_installation shopify.installations%rowtype;
  previous_observed_at timestamptz;
begin
  if p_shop_id is null
     or p_shop_id !~ '^gid://shopify/Shop/[1-9][0-9]*$'
     or p_shop_domain is null
     or p_shop_domain !~ '^[a-z0-9][a-z0-9-]*\.myshopify\.com$'
     or p_install_generation is null
     or p_install_generation < 1
     or p_observed_at is null
     or p_observed_at > statement_timestamp() + interval '1 minute'
     or p_source_hash is null
     or p_source_hash !~ '^[0-9a-f]{64}$'
     or p_item_handles is null
     or p_pending_item_handles is null
     or p_cancel_at_end_of_cycle is null
     or p_provider_active is null then
    raise exception 'INVALID_APP_PRICING_SNAPSHOT';
  end if;

  if cardinality(p_item_handles) <> (
    select count(distinct item_handle)
      from unnest(p_item_handles) as item_handle
     where item_handle ~ '^[a-z0-9][a-z0-9_-]{0,127}$'
  ) then
    raise exception 'INVALID_APP_PRICING_ITEM_HANDLES';
  end if;

  if cardinality(p_pending_item_handles) <> (
    select count(distinct item_handle)
      from unnest(p_pending_item_handles) as item_handle
     where item_handle ~ '^[a-z0-9][a-z0-9_-]{0,127}$'
  ) then
    raise exception 'INVALID_APP_PRICING_PENDING_ITEMS';
  end if;

  if (
    p_provider_active
    and p_entitlement_status = 'trial'
    and p_billing_period is not null
    and cardinality(p_item_handles) > 0
    and p_trial_ends_at > p_observed_at
    and p_current_cycle_start is null
    and p_current_cycle_end is null
  ) is not true
  and (
    p_provider_active
    and p_entitlement_status = 'active'
    and p_billing_period is not null
    and cardinality(p_item_handles) > 0
    and p_trial_ends_at is null
    and p_current_cycle_start is not null
    and p_current_cycle_end > p_current_cycle_start
  ) is not true
  and (
    not p_provider_active
    and p_entitlement_status = 'subscription_required'
    and p_billing_period is null
    and cardinality(p_item_handles) = 0
    and cardinality(p_pending_item_handles) = 0
    and p_trial_ends_at is null
    and p_current_cycle_start is null
    and p_current_cycle_end is null
    and not p_cancel_at_end_of_cycle
  ) is not true then
    raise exception 'INCONSISTENT_APP_PRICING_SNAPSHOT';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      'shopify-billing:' || p_shop_id || ':' || p_install_generation::text,
      0
    )
  );

  select installation.*
    into current_installation
    from shopify.installations as installation
   where installation.shop_id = p_shop_id
     and installation.shop_domain = p_shop_domain
     and installation.install_generation = p_install_generation
     and installation.status = 'active'
   for update;

  if not found then
    raise exception 'ACTIVE_INSTALLATION_REQUIRED';
  end if;

  select subscription.source_observed_at
    into previous_observed_at
    from billing.workspace_subscriptions as subscription
   where subscription.workspace_id = current_installation.workspace_id
     and subscription.install_generation = p_install_generation;

  if previous_observed_at is not null and p_observed_at < previous_observed_at then
    -- The incoming hash includes observedAt. Compare the business fields
    -- instead, and require the persisted subscription and entitlement to agree.
    return query
      select s.workspace_id, s.shop_id, current_installation.shop_domain,
             s.install_generation, e.entitlement_status, s.source_observed_at
        from billing.workspace_subscriptions as s
        join billing.workspace_entitlements as e
          on e.workspace_id = s.workspace_id
         and e.install_generation = s.install_generation
         and e.source_observed_at = s.source_observed_at
         and e.source_hash = s.source_hash
       where s.workspace_id = current_installation.workspace_id
         and s.installation_id = current_installation.id
         and s.install_generation = p_install_generation
         and s.shop_id = p_shop_id
         and p_observed_at >= current_installation.installed_at
         and s.source_observed_at = previous_observed_at
         and e.entitlement_status = p_entitlement_status
         and s.provider_status = case when p_provider_active then 'active' else 'no_active_subscription' end
         and s.billing_period is not distinct from p_billing_period
         and s.cancel_at_end_of_cycle = p_cancel_at_end_of_cycle
         and s.trial_ends_at is not distinct from p_trial_ends_at
         and s.current_cycle_start is not distinct from p_current_cycle_start
         and s.current_cycle_end is not distinct from p_current_cycle_end
         and s.item_handles = p_item_handles
         and s.pending_item_handles = p_pending_item_handles;
    if found then
      return;
    end if;
    raise exception 'STALE_APP_PRICING_SNAPSHOT';
  end if;

  insert into billing.workspace_subscriptions (
    workspace_id,
    install_generation,
    installation_id,
    shop_id,
    shop_domain,
    provider_status,
    billing_period,
    cancel_at_end_of_cycle,
    trial_ends_at,
    current_cycle_start,
    current_cycle_end,
    item_handles,
    pending_item_handles,
    source_observed_at,
    source_hash,
    updated_at
  ) values (
    current_installation.workspace_id,
    p_install_generation,
    current_installation.id,
    p_shop_id,
    p_shop_domain,
    case when p_provider_active then 'active' else 'no_active_subscription' end,
    p_billing_period,
    p_cancel_at_end_of_cycle,
    p_trial_ends_at,
    p_current_cycle_start,
    p_current_cycle_end,
    p_item_handles,
    p_pending_item_handles,
    p_observed_at,
    p_source_hash,
    statement_timestamp()
  )
  on conflict on constraint workspace_subscriptions_pkey do update
    set provider_status = excluded.provider_status,
        billing_period = excluded.billing_period,
        cancel_at_end_of_cycle = excluded.cancel_at_end_of_cycle,
        trial_ends_at = excluded.trial_ends_at,
        current_cycle_start = excluded.current_cycle_start,
        current_cycle_end = excluded.current_cycle_end,
        item_handles = excluded.item_handles,
        pending_item_handles = excluded.pending_item_handles,
        source_observed_at = excluded.source_observed_at,
        source_hash = excluded.source_hash,
        updated_at = statement_timestamp();

  insert into billing.workspace_entitlements (
    workspace_id,
    install_generation,
    entitlement_status,
    source_observed_at,
    source_hash,
    updated_at
  ) values (
    current_installation.workspace_id,
    p_install_generation,
    p_entitlement_status,
    p_observed_at,
    p_source_hash,
    statement_timestamp()
  )
  on conflict on constraint workspace_entitlements_pkey do update
    set entitlement_status = excluded.entitlement_status,
        source_observed_at = excluded.source_observed_at,
        source_hash = excluded.source_hash,
        updated_at = statement_timestamp();

  if p_entitlement_status = 'trial' then
    insert into billing.trial_ledger (
      workspace_id,
      install_generation,
      trial_ends_at,
      item_handles,
      source_observed_at,
      source_hash
    ) values (
      current_installation.workspace_id,
      p_install_generation,
      p_trial_ends_at,
      p_item_handles,
      p_observed_at,
      p_source_hash
    )
    on conflict on constraint trial_ledger_snapshot_unique do nothing;
  end if;

  return query
    select current_installation.workspace_id,
           p_shop_id,
           p_shop_domain,
           p_install_generation,
           p_entitlement_status,
           p_observed_at;
end
$function$;

commit;
