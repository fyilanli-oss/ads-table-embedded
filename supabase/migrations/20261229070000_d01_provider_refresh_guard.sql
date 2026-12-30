begin;
set local role adstable_owner;

-- Keep the existing shop-wide Products guard. This second lock is scoped to
-- one provider and is released on commit, rollback or loss of the session.
create function operations.provider_work_key(w uuid, g bigint, p text)
returns bigint language sql immutable strict set search_path='' as $$
  select pg_catalog.hashtextextended('provider-work/' || w::text || '/' || p, g)
$$;

create function operations.guard_provider_work() returns trigger
language plpgsql security definer set search_path='' as $$
declare g bigint; p text;
begin
  if tg_table_name = 'refresh_runs' then
    g := new.install_generation;
    p := new.provider;
  elsif tg_table_name = 'refresh_publications' then
    g := new.generation;
    select r.provider into strict p from operations.refresh_runs r
      where r.workspace_id=new.workspace_id and r.install_generation=g and r.fence=new.fence;
  else
    g := new.installation_generation;
    select b.primary_source into strict p from evidence.source_batches b
      where b.workspace_id=new.workspace_id and b.installation_id=new.installation_id
        and b.installation_generation=g and b.id=new.source_batch_id;
  end if;
  if not pg_catalog.pg_try_advisory_xact_lock_shared(operations.provider_work_key(new.workspace_id,g,p))
  then raise exception 'PROVIDER_CHANGE_IN_PROGRESS'; end if;
  return new;
end $$;

create trigger provider_refresh_admission before insert or update of status on operations.refresh_runs
 for each row when (new.status='running') execute function operations.guard_provider_work();
create trigger provider_publication_admission before insert on operations.refresh_publications
 for each row execute function operations.guard_provider_work();
create trigger provider_delivery_admission before insert or update of state on operations.shopify_report_deliveries
 for each row when (new.state='dispatching') execute function operations.guard_provider_work();

create function integrations.try_provider_change(w uuid, g bigint, p text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if w is null or g is null or p is null or p not in ('meta','google_ads','klaviyo')
    then raise exception 'INVALID_PROVIDER_CHANGE'; end if;
  if not pg_catalog.pg_try_advisory_xact_lock(operations.provider_work_key(w,g,p))
    then return false; end if;
  return not exists(select 1 from operations.refresh_runs r where r.workspace_id=w
      and r.install_generation=g and r.provider=p and r.status='running')
    and not exists(select 1 from operations.refresh_publications x
      left join operations.refresh_runs r on r.workspace_id=x.workspace_id
        and r.install_generation=x.generation and r.fence=x.fence
      where x.workspace_id=w and x.generation=g and (r.provider=p or r.provider is null))
    and not exists(select 1 from operations.shopify_report_deliveries d
      join evidence.source_batches b on b.workspace_id=d.workspace_id
        and b.installation_id=d.installation_id and b.installation_generation=d.installation_generation
        and b.id=d.source_batch_id
      where d.workspace_id=w and d.installation_generation=g and d.state='dispatching' and b.primary_source=p);
end $$;

revoke all on function operations.provider_work_key(uuid,bigint,text), operations.guard_provider_work(),
  integrations.try_provider_change(uuid,bigint,text) from public,anon,authenticated,service_role,adstable_runtime;
grant execute on function integrations.try_provider_change(uuid,bigint,text) to adstable_runtime;
commit;
