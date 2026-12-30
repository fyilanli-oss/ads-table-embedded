begin;
set local role adstable_owner;
set local lock_timeout='5s';

-- The stop version is unique within refresh_control. Preserve the job and fence
-- as well so a subsequent Ads denial can never match an old Merchant warning.
alter table integrations.google_merchant_bindings
 add column product_stop_job text,
 add column product_stop_fence bigint,
 add column product_stop_version bigint,
 add column product_stop_operation text,
 add column product_stop_at timestamptz;

create function operations.pause_google_merchant_products(
 w uuid,g bigint,c uuid,v bigint,a text,m bigint,j text,f bigint,r bigint,op text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare receipt jsonb; stopped_time timestamptz;
begin
 perform 1 from operations.refresh_control where singleton for update;
 if f is null or not exists(
   select 1 from operations.refresh_work_bindings b
   where b.workspace_id=w and b.install_generation=g and b.provider='google_ads'
     and b.account_id=a and b.job_id=j and b.fence=f and b.source->>'connectionId'=c::text
 ) then raise exception 'MERCHANT_JOB_CHANGED'; end if;
 select o.stopped_at into strict stopped_time
 from operations.api_quota_operations o
 join operations.api_quota_failure_bindings fb on fb.operation_key=o.operation_key
 join operations.api_quota_failure_domains d on d.id=fb.domain_id
 join operations.refresh_quota_contexts ctx on ctx.connection_scope_key=d.id
 join integrations.current_google_merchant(w,g,c,v,a) x on x.selection_id=m::text
 where o.operation_key=op and o.provider='google_ads' and o.stopped and o.stop_kind='connection'
   and o.stopped_at is not null and d.stopped and d.provider='google_ads'
   and ctx.workspace_id=w and ctx.install_generation=g and ctx.provider='google_ads'
   and ctx.connection_id=c and ctx.account_id=a and ctx.merchant_target_account_id=x.merchant_id
 for update of o,d;
 receipt:=operations.record_refresh_work_stop(w,g,'google_ads',a,j,f,'provider_permission_denied',r);
 if receipt->>'state'='paused' and receipt->>'recorded'='true' then
   update integrations.google_merchant_bindings mb
      set refresh_warning='merchant_products_access_denied',product_stop_job=j,product_stop_operation=op,product_stop_at=stopped_time,
          product_stop_fence=f,product_stop_version=(receipt->>'version')::bigint
    where mb.selection_id=m and mb.effective_to is null and exists(
     select 1 from integrations.current_google_merchant(w,g,c,v,a) x where x.selection_id=m::text);
   if not found then raise exception 'MERCHANT_SELECTION_CHANGED'; end if;
 end if;
 return receipt;
end $$;

-- Snapshot the exact pause before the API request. No lock spans a network call.
create function integrations.google_product_pause(w uuid,g bigint,c uuid,v bigint,a text,m bigint)
returns bigint language sql stable security definer set search_path='' as $$
 select s.version from integrations.current_google_merchant(w,g,c,v,a) x
 join integrations.google_merchant_bindings mb on mb.selection_id=m and x.selection_id=m::text
 join integrations.reporting_account_bindings rb on rb.id=mb.reporting_binding_id
 join operations.refresh_work_stops s on s.workspace_id=w and s.install_generation=g
  and s.provider='google_ads' and s.account_id=a and s.job_id=mb.product_stop_job
  and s.fence=mb.product_stop_fence and s.version=mb.product_stop_version
 where mb.refresh_warning='merchant_products_access_denied' and not rb.google_access_denied
   and s.state='paused' and s.reason='provider_permission_denied' and s.call_state='settled'
   and s.resolved_at is null
$$;

create function integrations.resume_google_merchant_products(
 w uuid,g bigint,c uuid,v bigint,a text,m bigint,expected bigint)
returns boolean language plpgsql security definer set search_path='' as $$
declare j text; op text; stopped_time timestamptz; domain_key text;
begin
 perform 1 from operations.refresh_control where singleton for update;
 perform 1 from integrations.provider_connections where id=c and workspace_id=w
  and install_generation=g and connection_version=v for update;
 if not found or expected is null then return false; end if;
 select mb.product_stop_job,mb.product_stop_operation,mb.product_stop_at into j,op,stopped_time from integrations.google_merchant_bindings mb
 join integrations.reporting_account_bindings rb on rb.id=mb.reporting_binding_id
 where mb.selection_id=m and rb.connection_id=c and mb.effective_to is null and rb.effective_to is null
 for update of mb,rb;
 if j is null or integrations.google_product_pause(w,g,c,v,a,m) is distinct from expected then return false; end if;
 -- Never release an Ads denial, another operation, a later stop or a changed route.
 select d.id into domain_key from operations.api_quota_operations o
 join operations.api_quota_failure_bindings fb on fb.operation_key=o.operation_key
 join operations.api_quota_failure_domains d on d.id=fb.domain_id
 join operations.refresh_quota_contexts ctx on ctx.connection_scope_key=d.id
 join integrations.current_google_merchant(w,g,c,v,a) x on x.selection_id=m::text
 where o.operation_key=op and o.stopped and o.provider='google_ads'
   and o.stop_kind='connection' and o.stopped_at=stopped_time and d.stopped and d.provider='google_ads'
   and ctx.workspace_id=w and ctx.install_generation=g and ctx.provider='google_ads'
   and ctx.connection_id=c and ctx.account_id=a and ctx.merchant_target_account_id=x.merchant_id
 for update of o,d,ctx;
 if domain_key is null or exists(
   select 1 from operations.api_quota_operations other_op
   join operations.api_quota_failure_bindings other_b using(operation_key)
   where other_b.domain_id=domain_key and other_op.operation_key<>op and other_op.stopped
     and other_op.stop_kind='connection'
 ) then return false; end if;
 if not operations.resolve_refresh_work_stop(w,g,'google_ads',a,j,expected) then return false; end if;
 -- Keep every debit, policy, budget and unrelated failure intact.
 update operations.api_quota_operations set stopped=false,stop_kind=null,stopped_at=null where operation_key=op;
 update operations.api_quota_failure_domains set stopped=false where id=domain_key;
 update integrations.google_merchant_bindings set product_stop_operation=null,product_stop_at=null,refresh_warning=null,product_stop_job=null,
   product_stop_fence=null,product_stop_version=null where selection_id=m;
 return true;
end $$;

revoke all on function operations.pause_google_merchant_products(uuid,bigint,uuid,bigint,text,bigint,text,bigint,bigint,text),
 integrations.google_product_pause(uuid,bigint,uuid,bigint,text,bigint),
 integrations.resume_google_merchant_products(uuid,bigint,uuid,bigint,text,bigint,bigint)
 from public,anon,authenticated,service_role,adstable_runtime,adstable_refresh_coordinator;
grant execute on function operations.pause_google_merchant_products(uuid,bigint,uuid,bigint,text,bigint,text,bigint,bigint,text)
 to adstable_refresh_coordinator;
grant execute on function integrations.google_product_pause(uuid,bigint,uuid,bigint,text,bigint),
 integrations.resume_google_merchant_products(uuid,bigint,uuid,bigint,text,bigint,bigint) to adstable_runtime;
commit;
