begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
set local role adstable_owner;

create table analytics.shopify_product_campaign_labels (
  installation_id bigint not null references shopify.installations(id) on delete cascade,
  campaign_key text not null check (campaign_key ~ '^[0-9a-f]{64}$'),
  label text not null check (
    octet_length(label) between 20 and 128 and right(label,16) = left(campaign_key,16)
    and label !~ '[[:cntrl:]]'
  ),
  retain_until timestamptz not null check (isfinite(retain_until)),
  primary key (installation_id, campaign_key),
  unique (installation_id, label)
);

alter table analytics.shopify_product_campaign_labels enable row level security;
alter table analytics.shopify_product_campaign_labels force row level security;
create policy shopify_product_campaign_labels_owner on analytics.shopify_product_campaign_labels
  to adstable_owner using (true) with check (true);

create index shopify_product_campaign_labels_expiry on analytics.shopify_product_campaign_labels
  (retain_until, installation_id, campaign_key);

-- A separate read observes the winner of any concurrent first write.
-- Another verified report can keep the label needed by that report.
create function analytics.resolve_shopify_product_campaign_labels(
  p_workspace uuid, p_installation bigint, p_generation bigint, p_shop text, p_until timestamptz, p_labels jsonb
) returns jsonb language plpgsql volatile security invoker set search_path = '' as $fn$
declare
  labels jsonb;
begin
  if jsonb_typeof(p_labels) is distinct from 'object' or p_until is null
    or p_until <= statement_timestamp() or p_until > statement_timestamp() + interval '3 years 3 days'
  then return null; end if;
  if (select count(*) from jsonb_object_keys(p_labels)) > 10000 or exists (
    select 1 from jsonb_each(p_labels) as j(key, value)
    where j.key !~ '^[0-9a-f]{64}$' or jsonb_typeof(j.value) <> 'string'
      or octet_length(j.value #>> '{}') not between 20 and 128
      or right(j.value #>> '{}',16) <> left(j.key,16) or (j.value #>> '{}') ~ '[[:cntrl:]]'
  ) then return null; end if;

  perform 1 from shopify.installations i join app.workspaces w on w.id = i.workspace_id
  where i.id=p_installation and i.workspace_id=p_workspace and i.install_generation=p_generation
    and i.shop_id=p_shop and i.status='active' and w.status='active' for share of i, w;
  if not found or exists (
    select 1 from privacy.deletion_runs d where d.workspace_id=p_workspace and d.install_generation=p_generation
      and d.status in ('pending','running','failed')
  ) then return null; end if;

  insert into analytics.shopify_product_campaign_labels as previous (installation_id, campaign_key, label, retain_until)
    select p_installation, j.key, j.value, p_until from jsonb_each_text(p_labels) as j order by j.key
    on conflict (installation_id, campaign_key) do update set
      label = case when previous.retain_until <= statement_timestamp() then excluded.label else previous.label end,
      retain_until = excluded.retain_until
    where previous.retain_until < excluded.retain_until;

  select coalesce(jsonb_object_agg(campaign_key,label),'{}'::jsonb) into labels
  from analytics.shopify_product_campaign_labels
  where installation_id=p_installation and retain_until > statement_timestamp() and p_labels ? campaign_key;
  return labels;
end;
$fn$;

create function analytics.prune_shopify_product_campaign_labels(p_limit integer)
returns integer language plpgsql volatile security invoker set search_path = '' as $fn$
declare
  removed integer;
begin
  if p_limit is null or p_limit not between 1 and 1000 then
    raise exception 'SHOPIFY_CAMPAIGN_LABEL_PRUNE_LIMIT_INVALID';
  end if;
  with expired as (
    select installation_id, campaign_key from analytics.shopify_product_campaign_labels
    where retain_until <= statement_timestamp() order by retain_until, installation_id, campaign_key
    limit p_limit for update skip locked
  )
  delete from analytics.shopify_product_campaign_labels as labels using expired
  where labels.installation_id=expired.installation_id and labels.campaign_key=expired.campaign_key;
  get diagnostics removed = row_count;
  return removed;
end;
$fn$;

revoke all on analytics.shopify_product_campaign_labels
  from public, anon, authenticated, service_role, adstable_runtime, adstable_refresh_coordinator, adstable_refresh_dataset_runner;
revoke all on function analytics.resolve_shopify_product_campaign_labels(uuid,bigint,bigint,text,timestamptz,jsonb),
  analytics.prune_shopify_product_campaign_labels(integer)
  from public, anon, authenticated, service_role, adstable_runtime, adstable_refresh_coordinator, adstable_refresh_dataset_runner;
commit;
