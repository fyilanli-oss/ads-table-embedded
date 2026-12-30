begin;
set local role adstable_owner;

-- Durable wakeups only. No raw payload, grant, token, or provider plan is stored.
create table operations.products_resume_work (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references app.workspaces(id) on delete cascade,
  generation bigint not null,
  provider text not null check(provider in ('meta','google_ads','klaviyo')),
  connection_id uuid not null references integrations.provider_connections(id) on delete cascade,
  connection_version bigint not null,
  account_id text not null,
  selection_id text,
  business_day date not null,
  state text not null default 'pending' check(state in ('pending','claimed','review','finished','superseded')),
  created_at timestamptz not null default statement_timestamp(),
  claimed_at timestamptz,
  outcome text,
  unique(workspace_id,generation,provider)
);
alter table operations.products_resume_work enable row level security;
alter table operations.products_resume_work force row level security;
create policy products_resume_owner on operations.products_resume_work to adstable_owner using(true) with check(true);
revoke all on operations.products_resume_work from public,anon,authenticated,service_role,adstable_runtime,adstable_refresh_coordinator;
create index products_resume_pending on operations.products_resume_work(created_at,id) where state='pending';

-- Keep the existing scope verification and release the pause in the same transaction
-- as the durable wakeup. SQL notification carries no tenant data.
alter function shopify.resume_products_progress(uuid,bigint,text,uuid) rename to inspect_products_regrant;
revoke all on function shopify.inspect_products_regrant(uuid,bigint,text,uuid) from adstable_runtime;
create function shopify.resume_products_progress(w uuid,g bigint,shop text,removal uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  result jsonb;
  p text;
  obs jsonb;
  src jsonb;
  wake boolean := false;
begin
  result:=shopify.inspect_products_regrant(w,g,shop,removal);
  if result is null then return null; end if;
  foreach p in array array['meta','google_ads','klaviyo'] loop
    obs:=result->p;
    if obs->>'state' is null or obs->>'state' not in ('not_started','paused','completed') then continue; end if;
    src:=operations.refresh_preflight_source(w,g,p,obs->>'accountId');
    if src is null then raise exception 'RECONNECT_AUTHORITY_CHANGED'; end if;
    insert into operations.products_resume_work as old(workspace_id,generation,provider,connection_id,
      connection_version,account_id,selection_id,business_day)
    values(w,g,p,(src->>'connectionId')::uuid,(src->>'connectionVersion')::bigint,
      obs->>'accountId',src->>'selectionId',(obs->>'businessDate')::date)
    on conflict(workspace_id,generation,provider) do update set
      id=excluded.id,connection_id=excluded.connection_id,connection_version=excluded.connection_version,
      account_id=excluded.account_id,selection_id=excluded.selection_id,business_day=excluded.business_day,
      state='pending',claimed_at=null,created_at=excluded.created_at,outcome=null
    where old.state<>'claimed' and (old.state<>'review' or old.outcome='not_configured'
      or old.connection_version<>excluded.connection_version or old.selection_id is distinct from excluded.selection_id
      or old.business_day<>excluded.business_day
      or old.connection_id<>excluded.connection_id or old.account_id<>excluded.account_id);
    wake:=wake or found;
  end loop;
  if wake then perform pg_catalog.pg_notify('adstable_products_resume',''); end if;
  return result;
end $$;

-- One short claim. Never hold a transaction open over provider HTTP.
create function operations.claim_products_resume()
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  j operations.products_resume_work%rowtype;
  i shopify.installations%rowtype;
  a record;
  src jsonb;
  o jsonb;
  progress jsonb;
  scope_hash text;
  receipt jsonb;
begin
  select * into j from operations.products_resume_work where state='pending'
    order by created_at,id limit 1;
  if not found then return null; end if;
  perform pg_catalog.pg_advisory_xact_lock_shared(pg_catalog.hashtextextended(j.workspace_id::text,j.generation));
  -- Match the regrant lock order: workspace first, ticket second.
  perform 1 from operations.products_resume_work where id=j.id and state='pending' for update skip locked;
  if not found then return jsonb_build_object('superseded',true); end if;
  select * into i from shopify.installations where workspace_id=j.workspace_id
    and install_generation=j.generation and status='active';
  src:=operations.refresh_preflight_source(j.workspace_id,j.generation,j.provider,j.account_id);
  select * into a from integrations.load_provider_identity_authority(j.workspace_id,j.generation,j.provider,i.shop_id,i.shop_domain);
  if not found or i.id is null
    or src is null or a.connection_id is distinct from j.connection_id
    or a.connection_version is distinct from j.connection_version
    or a.reporting_selection_epoch is distinct from j.selection_id
    or (j.provider='klaviyo' and (jsonb_array_length(a.accounts)<>1 or a.accounts->0->>'id' is distinct from j.account_id
      or a.accounts->0->>'reporting_eligible' is distinct from 'true'))
    or (j.provider<>'klaviyo' and a.reporting_account_id is distinct from j.account_id)
    or operations.products_reconnect_day(statement_timestamp(),src->>'timezone') is distinct from j.business_day
    or operations.refresh_account_is_held(j.workspace_id,j.generation,j.provider,j.account_id)
    or exists(select from operations.product_access_blocks where workspace_id=j.workspace_id and generation=j.generation)
  then
    update operations.products_resume_work set state='superseded' where id=j.id;
    return jsonb_build_object('superseded',true);
  end if;
  o:=jsonb_build_object('workspaceId',j.workspace_id,'installationId',i.id::text,'generation',j.generation::text,
    'shopId',i.shop_id,'shopDomain',i.shop_domain,'provider',j.provider,'connectionId',j.connection_id,
    'connectionVersion',j.connection_version::text,'credentialId',a.credential_id,'accountId',j.account_id,'selectionEpoch',j.selection_id);
  scope_hash:=encode(sha256(convert_to('['||to_json(j.provider)::text||','||to_json(j.connection_id::text)::text||
    ','||to_json(j.account_id)::text||']','UTF8')),'hex');
  progress:=operations.inspect_daily_progress(o,j.business_day,scope_hash);
  if progress->>'digest' is not null then
    select jsonb_build_object('operationId',r->>'operationId','timeZone',r->>'timeZone',
      'status',r->>'status','comparison',r->>'comparison','consumerReceipt',r->'consumerReceipt',
      'checkpointAdvanced',r->'checkpointAdvanced','version',r->>'version','batchIds',r->'batchIds','digest',r->>'digest','businessDate',r->>'businessDate',
      'jobCompleted',progress->>'state'='completed','revision',r->'revision') into receipt
    from evidence.source_batches s cross join lateral (select coalesce(s.manifest->'googleDailyReceipt',
      s.manifest->'klaviyoDailyReceipt',s.manifest->'datasetReconciliation') as r) packet
    where s.workspace_id=j.workspace_id and s.authority=o and r->>'digest'=progress->>'digest'
      and r->>'businessDate'=j.business_day::text;
  end if;
  -- Protect the gap before resuming a previously closed capture or its delivery.
  if progress->>'state' in ('paused','completed') then
    insert into operations.refresh_publications(workspace_id,generation,fence,token)
      values(j.workspace_id,j.generation,(progress->>'fence')::bigint,j.id);
  end if;
  update operations.products_resume_work set state='claimed',claimed_at=statement_timestamp() where id=j.id;
  return jsonb_build_object('id',j.id,'owner',o,'day',j.business_day,'progress',progress,'receipt',receipt);
end $$;

create function operations.finish_products_resume(ticket uuid, outcome_code text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if outcome_code is null or outcome_code not in ('complete','active','blocked','review','delivery_unavailable',
    'authority_changed','source_stored','dataset_stored','delivered','unconfirmed','not_configured','closure_pending')
  then raise exception 'RECONNECT_OUTCOME_INVALID'; end if;
  update operations.products_resume_work set outcome=outcome_code,
    state=case when outcome_code in ('complete','active','delivered','source_stored','dataset_stored') then 'finished'
      when outcome_code in ('authority_changed','blocked') then 'superseded' else 'review' end
  where id=ticket and state='claimed';
  if not found then return false; end if;
  delete from operations.refresh_publications x using operations.products_resume_work j
    where j.id=ticket and x.workspace_id=j.workspace_id and x.generation=j.generation and x.token=ticket;
  return true;
end $$;
revoke all on function shopify.resume_products_progress(uuid,bigint,text,uuid),
  operations.claim_products_resume(),operations.finish_products_resume(uuid,text)
  from public,anon,authenticated,service_role,adstable_runtime,adstable_refresh_coordinator;
grant execute on function shopify.resume_products_progress(uuid,bigint,text,uuid) to adstable_runtime;
grant execute on function operations.claim_products_resume(),operations.finish_products_resume(uuid,text) to adstable_refresh_coordinator;
commit;
