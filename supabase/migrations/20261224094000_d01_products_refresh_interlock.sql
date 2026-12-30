begin;
set local role adstable_owner;

-- Only the short admission decisions share a lock. No transaction spans HTTP.
create table operations.product_access_blocks (
  workspace_id uuid not null references app.workspaces(id) on delete cascade,
  generation bigint not null,
  token uuid not null default pg_catalog.gen_random_uuid(),
  removing boolean not null default true,
  primary key (workspace_id, generation)
);
create table operations.refresh_publications (
  workspace_id uuid not null references app.workspaces(id) on delete cascade,
  generation bigint not null,
  fence bigint primary key,
  token uuid not null default pg_catalog.gen_random_uuid()
);
create index refresh_publications_workspace on operations.refresh_publications(workspace_id,generation);
alter table operations.product_access_blocks enable row level security;
alter table operations.product_access_blocks force row level security;
alter table operations.refresh_publications enable row level security;
alter table operations.refresh_publications force row level security;
create policy product_access_owner on operations.product_access_blocks to adstable_owner using (true) with check (true);
create policy refresh_publications_owner on operations.refresh_publications to adstable_owner using (true) with check (true);
revoke all on operations.product_access_blocks, operations.refresh_publications from public, anon, authenticated, service_role, adstable_runtime, adstable_refresh_coordinator;

create function operations.guard_product_work() returns trigger
language plpgsql security definer set search_path = '' as $$
declare g bigint;
begin
  if tg_table_name = 'refresh_runs' then
    g := new.install_generation;
  else
    g := new.installation_generation;
  end if;
  if not pg_catalog.pg_try_advisory_xact_lock_shared(pg_catalog.hashtextextended(new.workspace_id::text, g))
    or exists (select 1 from operations.product_access_blocks where workspace_id=new.workspace_id and generation=g)
  then raise exception 'PRODUCT_ACCESS_BLOCKED'; end if;
  return new;
end $$;
revoke all on function operations.guard_product_work() from public, anon, authenticated, service_role, adstable_runtime;
create trigger products_refresh_start before insert or update of status on operations.refresh_runs
 for each row when (new.status='running') execute function operations.guard_product_work();
create trigger products_delivery_start before insert or update of state on operations.shopify_report_deliveries
 for each row when (new.state='dispatching') execute function operations.guard_product_work();

-- Carry one existing job across Dataset close and the last delivery acknowledgement.
create function operations.refresh_publication(p_workspace uuid,p_generation bigint,p_fence bigint,p_token uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare result uuid;
begin
  if p_token is null then
    perform 1 from operations.refresh_runs where workspace_id=p_workspace and install_generation=p_generation
      and fence=p_fence and status='running' for update;
    if not found then raise exception 'CURRENT_REFRESH_REQUIRED'; end if;
    insert into operations.refresh_publications(workspace_id,generation,fence)
      values(p_workspace,p_generation,p_fence) returning token into result;
  else
    delete from operations.refresh_publications where workspace_id=p_workspace and generation=p_generation
      and fence=p_fence and token=p_token returning token into result;
    if not found then raise exception 'PUBLICATION_NOT_OWNED'; end if;
  end if;
  return result;
end $$;
revoke all on function operations.refresh_publication(uuid,bigint,bigint,uuid) from public,anon,authenticated,service_role;
grant execute on function operations.refresh_publication(uuid,bigint,bigint,uuid) to adstable_refresh_coordinator,adstable_runtime;

create function shopify.products_interlock(p_workspace uuid,p_generation bigint,p_shop text,p_action text,p_token uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare result uuid;
begin
  if not exists (select 1 from shopify.installations where workspace_id=p_workspace and install_generation=p_generation
    and shop_id=p_shop and status='active') then raise exception 'ACTIVE_INSTALLATION_REQUIRED'; end if;
  if p_action='begin' then
    if not pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended(p_workspace::text,p_generation))
      then return 'busy'; end if;
    begin
      perform 1 from shopify.installations where workspace_id=p_workspace and install_generation=p_generation
        and shop_id=p_shop and status='active' for share nowait;
      if not found then raise exception 'ACTIVE_INSTALLATION_REQUIRED'; end if;
    exception when lock_not_available then return 'busy'; end;
    if exists(select 1 from operations.refresh_runs where workspace_id=p_workspace and install_generation=p_generation and status='running')
      or exists(select 1 from operations.refresh_publications where workspace_id=p_workspace and generation=p_generation)
      or exists(select 1 from operations.shopify_report_deliveries where workspace_id=p_workspace and installation_generation=p_generation and state='dispatching')
      then return 'busy'; end if;
    insert into operations.product_access_blocks(workspace_id,generation) values(p_workspace,p_generation)
      on conflict (workspace_id,generation) do nothing returning token into result;
    return coalesce(result::text,'blocked');
  elsif p_action='finish' then
    update operations.product_access_blocks set removing=false
      where workspace_id=p_workspace and generation=p_generation and token=p_token and removing;
    if not found then raise exception 'REMOVAL_NOT_OWNED'; end if;
    return 'paused';
  elsif p_action='observe' then
    select token into result from operations.product_access_blocks where workspace_id=p_workspace and generation=p_generation and not removing;
    return coalesce(result::text,'none');
  elsif p_action='resume' then
    delete from operations.product_access_blocks where workspace_id=p_workspace and generation=p_generation and token=p_token and not removing;
    return 'checked';
  end if;
  raise exception 'INVALID_ACCESS_ACTION';
end $$;
revoke all on function shopify.products_interlock(uuid,bigint,text,text,uuid) from public,anon,authenticated,service_role;
grant execute on function shopify.products_interlock(uuid,bigint,text,text,uuid) to adstable_runtime;
commit;
