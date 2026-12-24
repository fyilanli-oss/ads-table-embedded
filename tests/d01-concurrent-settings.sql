-- Run only against an isolated migrated test database. No committed fixtures.
begin;
set local role adstable_owner;
do $probe$
declare
  shop constant text := 'gid://shopify/Shop/990005506';
  domain_name constant text := 'd01-concurrent.myshopify.com';
  identity_hash constant bytea := decode(repeat('ab', 32), 'hex');
  observed constant timestamptz := statement_timestamp();
  earlier constant timestamptz := observed - interval '1 second';
  first_install record;
  result record;
  original jsonb;
  actual jsonb;
begin
  select * into strict first_install from shopify.bootstrap_installation(
    shop, domain_name, identity_hash, observed - interval '2 seconds');
  if first_install.disposition <> 'created' then raise exception 'FIXTURE_NOT_NEW'; end if;
  perform * from shopify.bootstrap_installation(shop, domain_name, identity_hash, observed);
  perform * from billing.apply_shopify_app_pricing_snapshot(
    shop, domain_name, first_install.install_generation, true, 'active', 'EVERY_30_DAYS', false,
    null, observed - interval '1 day', observed + interval '29 days',
    array['ads_table_monthly'], '{}'::text[], observed, repeat('a',64));

  select jsonb_build_array(i,s,e) into strict original
    from shopify.installations i join billing.workspace_subscriptions s on s.installation_id=i.id
    join billing.workspace_entitlements e on e.workspace_id=i.workspace_id
    where i.workspace_id=first_install.workspace_id;

  select * into strict result from shopify.bootstrap_installation(shop, domain_name, identity_hash, earlier);
  if result.workspace_id is distinct from first_install.workspace_id
     or result.install_generation is distinct from first_install.install_generation
     or result.disposition is distinct from 'existing' then raise exception 'LATE_INSTALL_FAILED'; end if;

  select * into strict result from billing.apply_shopify_app_pricing_snapshot(
    shop, domain_name, first_install.install_generation, true, 'active', 'EVERY_30_DAYS', false,
    null, observed - interval '1 day', observed + interval '29 days',
    array['ads_table_monthly'], '{}'::text[], earlier, repeat('b',64));
  if result.source_observed_at is distinct from observed
     or result.entitlement_status is distinct from 'active'
     or result.workspace_id is distinct from first_install.workspace_id then
    raise exception 'LATE_PRICING_FAILED';
  end if;

  -- Existing safety conditions must still reject earlier installations and different billing facts.
  begin
    perform * from shopify.bootstrap_installation(shop, domain_name, identity_hash, observed - interval '3 seconds');
    raise exception 'PRE_INSTALL_ACCEPTED';
  exception when raise_exception then
    if sqlerrm <> 'STALE_SHOP_VERIFICATION' then raise; end if;
  end;
  begin
    perform * from billing.apply_shopify_app_pricing_snapshot(
      shop, domain_name, first_install.install_generation, true, 'active', 'EVERY_30_DAYS', true,
      null, observed - interval '1 day', observed + interval '29 days',
      array['ads_table_monthly'], '{}'::text[], earlier, repeat('c',64));
    raise exception 'OLD_CANCELLATION_ACCEPTED';
  exception when raise_exception then
    if sqlerrm <> 'STALE_APP_PRICING_SNAPSHOT' then raise; end if;
  end;

  select jsonb_build_array(i,s,e) into strict actual
    from shopify.installations i join billing.workspace_subscriptions s on s.installation_id=i.id
    join billing.workspace_entitlements e on e.workspace_id=i.workspace_id
    where i.workspace_id=first_install.workspace_id;
  if original is distinct from actual then raise exception 'LATE_CALL_MUTATED_CURRENT_STATE'; end if;
end
$probe$;
rollback;
