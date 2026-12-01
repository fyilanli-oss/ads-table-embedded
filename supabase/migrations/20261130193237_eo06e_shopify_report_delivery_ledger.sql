begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
set local role adstable_owner;

create table operations.shopify_report_deliveries (
  idempotency_key text primary key check (idempotency_key ~ '^[0-9a-f]{64}$'),
  workspace_id uuid not null,
  installation_id bigint not null,
  installation_generation bigint not null check (installation_generation > 0),
  source_batch_id bigint not null,
  business_date date not null check (isfinite(business_date)),
  publication_digest text not null check (publication_digest ~ '^[0-9a-f]{64}$'),
  event_handle text not null check (event_handle ~ '^[A-Za-z0-9_./-]{1,128}$' and event_handle not like 'shopify.%'),
  logical_row_hash text not null check (logical_row_hash ~ '^[0-9a-f]{64}$'),
  payload_hash text not null check (payload_hash ~ '^[0-9a-f]{64}$'),
  claim_id uuid not null default pg_catalog.gen_random_uuid(),
  state text not null default 'dispatching' check (state in ('dispatching', 'received', 'refused', 'unconfirmed')),
  claimed_at timestamptz not null default statement_timestamp(),
  recorded_at timestamptz,
  response_status integer check (response_status between 100 and 599),
  visible_at timestamptz,
  visibility_digest text check (visibility_digest ~ '^[0-9a-f]{64}$'),
  unique (workspace_id, installation_id, installation_generation, business_date,
    publication_digest, event_handle, logical_row_hash),
  foreign key (workspace_id, installation_id, installation_generation, source_batch_id)
    references evidence.source_batches(workspace_id, installation_id, installation_generation, id)
    on delete cascade,
  check ((state = 'dispatching') = (recorded_at is null)),
  check (recorded_at is not null or response_status is null),
  check (recorded_at >= claimed_at),
  check (state <> 'received' or response_status is not distinct from 202),
  check (state <> 'refused' or (response_status is not null and response_status in (400, 401, 403, 404, 413, 422, 429))),
  check ((visible_at is null) = (visibility_digest is null)),
  check (visible_at is null or (state = 'received' and visible_at >= recorded_at))
);

create index shopify_report_deliveries_source_idx on operations.shopify_report_deliveries
  (workspace_id, installation_id, installation_generation, source_batch_id);

alter table operations.shopify_report_deliveries enable row level security;
alter table operations.shopify_report_deliveries force row level security;
create policy shopify_report_deliveries_owner on operations.shopify_report_deliveries
  to adstable_owner using (true) with check (true);
revoke all on operations.shopify_report_deliveries
  from public, anon, authenticated, service_role, adstable_runtime, adstable_refresh_coordinator, adstable_refresh_dataset_runner;

-- Commit a new claim before external I/O. Only a new claim allows a send.
create function operations.claim_shopify_report_delivery(
  p_workspace uuid, p_installation bigint, p_generation bigint, p_shop text, p_source_batch bigint,
  p_business_date date, p_publication_digest text, p_event_handle text, p_logical_row_hash text,
  p_idempotency_key text, p_payload_hash text
) returns table (decision text, new_claim_id uuid, send_state text)
language plpgsql security invoker set search_path = '' as $fn$
declare existing operations.shopify_report_deliveries%rowtype;
begin
  perform 1 from evidence.source_batches b
    join shopify.installations i on i.id = b.installation_id and i.workspace_id = b.workspace_id
      and i.install_generation = b.installation_generation and i.shop_id = b.shop_id
    join app.workspaces w on w.id = b.workspace_id
    cross join lateral (select case b.primary_source
      when 'google_ads' then coalesce(b.manifest->'googleDailyReceipt', b.manifest->'datasetReconciliation')
      when 'klaviyo' then coalesce(b.manifest->'klaviyoDailyReceipt', b.manifest->'datasetReconciliation')
      when 'meta' then b.manifest->'datasetReconciliation'
    end as receipt) publication
    where b.workspace_id = p_workspace and b.installation_id = p_installation
      and b.installation_generation = p_generation and b.id = p_source_batch and i.shop_id = p_shop
      and i.status = 'active' and w.status = 'active'
      and b.storage_state = 'committed' and b.handoff_state = 'consumed'
      and b.handoff_receipt = p_publication_digest and b.retain_until > statement_timestamp()
      and publication.receipt->>'digest' = p_publication_digest
      and publication.receipt->>'businessDate' = to_char(p_business_date, 'YYYY-MM-DD')
      and not (b.manifest ? 'datasetSupersededBy')
      and b.manifest->'privacyRedacted' is distinct from 'true'::jsonb
    for share of b, i, w;
  if not found then return query select 'source_unavailable'::text, null::uuid, null::text; return; end if;

  insert into operations.shopify_report_deliveries as d (
    workspace_id, installation_id, installation_generation, source_batch_id, business_date,
    publication_digest, event_handle, logical_row_hash, idempotency_key, payload_hash
  ) values (
    p_workspace, p_installation, p_generation, p_source_batch, p_business_date,
    p_publication_digest, p_event_handle, p_logical_row_hash, p_idempotency_key, p_payload_hash
  ) on conflict do nothing returning d.* into existing;
  if found then return query select 'claimed'::text, existing.claim_id, existing.state; return; end if;

  select d.* into existing from operations.shopify_report_deliveries d
    where d.workspace_id = p_workspace and d.installation_id = p_installation
      and d.installation_generation = p_generation and d.business_date = p_business_date
      and d.publication_digest = p_publication_digest and d.event_handle = p_event_handle
      and d.logical_row_hash = p_logical_row_hash;
  if found and existing.idempotency_key = p_idempotency_key
      and existing.source_batch_id = p_source_batch and existing.payload_hash = p_payload_hash then
    return query select 'already_recorded'::text, null::uuid, existing.state;
  else
    return query select 'conflict'::text, null::uuid, null::text;
  end if;
end;
$fn$;

create function operations.record_shopify_report_delivery(
  p_workspace uuid, p_installation bigint, p_generation bigint, p_key text,
  p_claim uuid, p_state text, p_response_status integer
) returns boolean language plpgsql security invoker set search_path = '' as $fn$
begin
  if p_state is null or p_state not in ('received', 'refused', 'unconfirmed') then
    raise exception 'SHOPIFY_REPORT_DELIVERY_OUTCOME_INVALID';
  end if;
  update operations.shopify_report_deliveries d
    set state = p_state, response_status = p_response_status, recorded_at = statement_timestamp()
    where d.idempotency_key = p_key and d.workspace_id = p_workspace
      and d.installation_id = p_installation and d.installation_generation = p_generation
      and d.claim_id = p_claim and d.state = 'dispatching';
  return found;
end;
$fn$;

-- The producer of this digest must verify the Shopify report separately.
create function operations.record_shopify_report_visibility(
  p_workspace uuid, p_installation bigint, p_generation bigint, p_key text, p_visibility_digest text
) returns boolean language plpgsql security invoker set search_path = '' as $fn$
begin
  if p_visibility_digest is null then raise exception 'SHOPIFY_REPORT_VISIBILITY_DIGEST_REQUIRED'; end if;
  update operations.shopify_report_deliveries d
    set visible_at = statement_timestamp(), visibility_digest = p_visibility_digest
    where d.idempotency_key = p_key and d.workspace_id = p_workspace
      and d.installation_id = p_installation and d.installation_generation = p_generation
      and d.state = 'received' and d.visible_at is null;
  return found;
end;
$fn$;

revoke all on function operations.claim_shopify_report_delivery(uuid, bigint, bigint, text, bigint, date, text, text, text, text, text),
  operations.record_shopify_report_delivery(uuid, bigint, bigint, text, uuid, text, integer),
  operations.record_shopify_report_visibility(uuid, bigint, bigint, text, text)
  from public, anon, authenticated, service_role, adstable_runtime, adstable_refresh_coordinator, adstable_refresh_dataset_runner;

commit;
