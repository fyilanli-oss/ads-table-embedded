begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
set local role adstable_owner;

create table operations.shopify_report_snapshots (
  digest text primary key check (digest ~ '^[0-9a-f]{64}$'),
  workspace_id uuid not null,
  installation_id bigint not null,
  installation_generation bigint not null,
  source_batch_id bigint not null,
  source_ids bigint[] not null,
  publication_key text not null,
  scope_key text not null,
  event_handle text not null,
  business_date date not null,
  currency text not null,
  retain_until timestamptz not null,
  binding jsonb not null,
  row_count integer not null check (row_count >= 0),
  pages jsonb not null,
  unique (workspace_id, installation_id, installation_generation, publication_key, scope_key, event_handle, business_date, currency),
  foreign key (workspace_id, installation_id, installation_generation, source_batch_id)
    references evidence.source_batches(workspace_id, installation_id, installation_generation, id)
    on delete cascade
);
create index shopify_report_snapshots_anchor_idx on operations.shopify_report_snapshots
  (workspace_id, installation_id, installation_generation, source_batch_id);
create index shopify_report_snapshots_source_ids_idx on operations.shopify_report_snapshots using gin (source_ids);
alter table operations.shopify_report_snapshots enable row level security;
alter table operations.shopify_report_snapshots force row level security;
create policy shopify_report_snapshots_owner on operations.shopify_report_snapshots
  to adstable_owner using (true) with check (true);

create function operations.store_shopify_report_snapshot(p_snapshot jsonb) returns text
language plpgsql security invoker set search_path = '' as $fn$
declare
  b jsonb := p_snapshot->'binding';
  workspace uuid := (b->>'workspaceId')::uuid;
  installation bigint := (b->>'installationId')::bigint;
  generation bigint := (b->>'installationGeneration')::bigint;
  anchor_id bigint := (b->>'sourceBatchId')::bigint;
  day date := (b->>'businessDate')::date;
  expires timestamptz := (b->>'retainUntil')::timestamptz;
  publication text := b->>'publicationKey';
  payload_digest text := p_snapshot->>'digest';
  number_of_rows integer := (p_snapshot->>'rowCount')::integer;
  anchor evidence.source_batches%rowtype;
  source_row evidence.source_batches%rowtype;
  receipt jsonb;
  source_list bigint[];
  scanned integer := 0;
  stored operations.shopify_report_snapshots%rowtype;
begin
  if jsonb_typeof(p_snapshot) is distinct from 'object' or p_snapshot - array['binding','digest','rowCount','pages'] <> '{}'::jsonb
    or jsonb_typeof(b) is distinct from 'object' or (select count(*) from jsonb_object_keys(b)) <> 11
    or not (b ?& array['workspaceId','installationId','installationGeneration','sourceBatchId','businessDate',
      'retainUntil','publicationKey','shopId','reportScopeKey','eventHandle','currency'])
    or b->>'shopId' is null or b->>'shopId' !~ '^gid://shopify/Shop/[1-9][0-9]{0,19}$'
    or b->>'reportScopeKey' is null or b->>'reportScopeKey' !~ '^[0-9a-f]{64}$'
    or b->>'eventHandle' is null or b->>'eventHandle' !~ '^[A-Za-z0-9_./-]{1,128}$' or b->>'eventHandle' like 'shopify.%'
    or b->>'currency' is null or b->>'currency' !~ '^[A-Z]{3}$'
    or day is null or not isfinite(day) or to_char(day, 'YYYY-MM-DD') <> b->>'businessDate'
    or expires is null or not isfinite(expires) or expires <= statement_timestamp()
    or publication is null or publication !~ '^[0-9a-f]{64}$' or payload_digest is null or payload_digest !~ '^[0-9a-f]{64}$'
    or jsonb_typeof(p_snapshot->'rowCount') is distinct from 'number' or number_of_rows < 0
    or jsonb_typeof(p_snapshot->'pages') is distinct from 'array' then
    raise exception 'SHOPIFY_REPORT_SNAPSHOT_INVALID';
  end if;
  if jsonb_array_length(p_snapshot->'pages') <> greatest(1, (number_of_rows::bigint + 999) / 1000)
    or exists (
      select 1 from jsonb_array_elements(p_snapshot->'pages') p(page)
      where jsonb_typeof(page) is distinct from 'object'
        or page - array['keyVersion','plainBytes','payloadHash','ciphertext','nonce','authTag'] <> '{}'::jsonb
        or coalesce(page->>'payloadHash','') !~ '^[0-9a-f]{64}$'
        or coalesce(page->>'nonce','') !~ '^[0-9a-f]{24}$'
        or coalesce(page->>'authTag','') !~ '^[0-9a-f]{32}$'
        or jsonb_typeof(page->'keyVersion') is distinct from 'number'
        or coalesce(page->>'keyVersion','') !~ '^[1-9][0-9]{0,4}$'
        or (page->>'keyVersion')::integer > 32767
        or jsonb_typeof(page->'plainBytes') is distinct from 'number'
        or coalesce(page->>'plainBytes','') !~ '^[1-9][0-9]{0,6}$'
        or (page->>'plainBytes')::integer > 8388608
        or coalesce(page->>'ciphertext','') !~ '^[0-9a-f]+$'
        or length(page->>'ciphertext') <> 2 * (page->>'plainBytes')::integer
    ) then raise exception 'SHOPIFY_REPORT_SNAPSHOT_PAGES_INVALID'; end if;

  select * into anchor from evidence.source_batches
  where workspace_id = workspace and installation_id = installation and installation_generation = generation and id = anchor_id;
  if not found or anchor.shop_id is distinct from b->>'shopId' then return 'source_unavailable'; end if;
  receipt := case anchor.primary_source when 'google_ads' then coalesce(anchor.manifest->'googleDailyReceipt',anchor.manifest->'datasetReconciliation')
    when 'klaviyo' then coalesce(anchor.manifest->'klaviyoDailyReceipt',anchor.manifest->'datasetReconciliation')
    when 'meta' then anchor.manifest->'datasetReconciliation' end;
  if receipt->>'digest' is distinct from publication or receipt->>'businessDate' is distinct from b->>'businessDate'
    or receipt->>'status' is distinct from 'consumed' or receipt->'consumerReceipt' is distinct from 'true'::jsonb
    or receipt->'checkpointAdvanced' is distinct from 'true'::jsonb or receipt->>'comparison' is distinct from 'matched'
    or jsonb_typeof(receipt->'batchIds') is distinct from 'array' then return 'source_unavailable'; end if;
  select array_agg(value::bigint order by value::bigint) into source_list from jsonb_array_elements_text(receipt->'batchIds');
  if not coalesce(anchor_id = any(source_list), false) then return 'source_unavailable'; end if;

  perform 1 from shopify.installations i join app.workspaces w on w.id = i.workspace_id
  where i.id = installation and i.workspace_id = workspace and i.install_generation = generation
    and i.shop_id = b->>'shopId' and i.status = 'active' and w.status = 'active' for share of i, w;
  if not found then return 'source_unavailable'; end if;

  -- Keep source deletion and privacy redaction serialized with a new snapshot.
  for source_row in select s.* from evidence.source_batches s
    where s.workspace_id = workspace and s.installation_id = installation and s.installation_generation = generation
      and s.id = any(source_list) order by s.id for share
  loop
    if source_row.authority is distinct from anchor.authority or source_row.shop_id is distinct from anchor.shop_id
      or source_row.primary_source is distinct from anchor.primary_source
      or source_row.storage_state is distinct from 'committed' or source_row.handoff_state is distinct from 'consumed'
      or source_row.handoff_receipt is distinct from publication or source_row.retain_until < expires
      or source_row.manifest->'privacyRedacted' = 'true'::jsonb then return 'source_unavailable'; end if;
    if source_row.id = anchor_id and (source_row.manifest ? 'datasetSupersededBy' or
      (case source_row.primary_source when 'google_ads' then coalesce(source_row.manifest->'googleDailyReceipt',source_row.manifest->'datasetReconciliation')
        when 'klaviyo' then coalesce(source_row.manifest->'klaviyoDailyReceipt',source_row.manifest->'datasetReconciliation')
        when 'meta' then source_row.manifest->'datasetReconciliation' end)
        is distinct from receipt) then return 'source_unavailable'; end if;
    scanned := scanned + 1;
  end loop;
  if scanned <> cardinality(source_list) then return 'source_unavailable'; end if;

  insert into operations.shopify_report_snapshots
    (digest, workspace_id, installation_id, installation_generation, source_batch_id, source_ids,
     publication_key, scope_key, event_handle, business_date, currency, retain_until, binding, row_count, pages)
  values (payload_digest, workspace, installation, generation, anchor_id, source_list, publication,
    b->>'reportScopeKey', b->>'eventHandle', day, b->>'currency', expires, b, number_of_rows, p_snapshot->'pages')
  on conflict do nothing;
  if found then return 'stored'; end if;
  select * into stored from operations.shopify_report_snapshots where digest = payload_digest;
  if found and stored.binding = b and stored.row_count = number_of_rows then return 'already_stored'; end if;
  return 'conflict';
end;
$fn$;

-- A superseded Dataset can still be the basis of a Shopify correction.
-- This returns retained ciphertext and does not attest Shopify visibility.
create function operations.read_shopify_report_snapshot(p_binding jsonb, p_digest text) returns jsonb
language sql stable security invoker set search_path = '' as $fn$
  select jsonb_build_object('binding', p.binding, 'digest', p.digest, 'rowCount', p.row_count, 'pages', p.pages)
  from operations.shopify_report_snapshots p
  join shopify.installations i on i.id = p.installation_id and i.workspace_id = p.workspace_id
    and i.install_generation = p.installation_generation and i.shop_id = p.binding->>'shopId'
  join app.workspaces w on w.id = p.workspace_id
  where p.digest = p_digest and p.binding = p_binding and p.retain_until > statement_timestamp()
    and i.status = 'active' and w.status = 'active'
    and cardinality(p.source_ids) = (
      select count(*) from evidence.source_batches s
      where s.workspace_id = p.workspace_id and s.installation_id = p.installation_id
        and s.installation_generation = p.installation_generation and s.id = any(p.source_ids)
        and s.shop_id = i.shop_id and s.retain_until >= p.retain_until
        and s.storage_state = 'committed' and s.handoff_state = 'consumed' and s.handoff_receipt = p.publication_key
        and s.manifest->'privacyRedacted' is distinct from 'true'::jsonb
    );
$fn$;

create function operations.erase_shopify_report_source_snapshots() returns trigger
language plpgsql security invoker set search_path = '' as $fn$
begin
  delete from operations.shopify_report_snapshots p where p.workspace_id = old.workspace_id
    and p.installation_id = old.installation_id and p.installation_generation = old.installation_generation
    and p.source_ids @> array[old.id];
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$fn$;

create trigger shopify_report_snapshots_source_deleted before delete on evidence.source_batches
  for each row execute function operations.erase_shopify_report_source_snapshots();
create trigger shopify_report_snapshots_source_redacted before update of manifest on evidence.source_batches
  for each row when (old.manifest->'privacyRedacted' is distinct from 'true'::jsonb and new.manifest->'privacyRedacted' = 'true'::jsonb)
  execute function operations.erase_shopify_report_source_snapshots();

revoke all on table operations.shopify_report_snapshots
  from public, anon, authenticated, service_role, adstable_runtime, adstable_refresh_coordinator, adstable_refresh_dataset_runner;
revoke all on function operations.store_shopify_report_snapshot(jsonb),
  operations.read_shopify_report_snapshot(jsonb, text), operations.erase_shopify_report_source_snapshots()
  from public, anon, authenticated, service_role, adstable_runtime, adstable_refresh_coordinator, adstable_refresh_dataset_runner;

commit;
