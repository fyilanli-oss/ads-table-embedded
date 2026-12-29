begin;
set local role adstable_owner;
set local lock_timeout='5s';

-- Called only inside the finalizer, after it locks the exact pending version.
-- Do not run installation-wide cleanup, reset shop settings or touch shared FX.
create function integrations.erase_disconnected_provider_data(c integrations.provider_connections)
returns void language plpgsql set search_path='' as $fn$
declare
  batches bigint[];
  refs bigint[];
  request_id uuid;
begin
  if c.provider not in ('meta','google_ads','klaviyo')
     or c.disconnect_outcome is null or c.disconnect_outcome not in ('revoked','already_invalid')
     or c.lifecycle_status <> 'disconnect_pending' then
    raise exception 'DISCONNECT_RECEIPT_REQUIRED';
  end if;
  select e.event_id into request_id
    from integrations.provider_connection_lifecycle_events e
   where e.connection_id=c.id and e.workspace_id=c.workspace_id
     and e.install_generation=c.install_generation and e.provider=c.provider
     and e.version_after=c.connection_version and e.event_type='disconnect_requested'
     and e.erasure_requested_at is not null and e.erasure_verified_at is null
   for update;
  if not found then return; end if;

  select array(select b.id from evidence.source_batches b
    where b.workspace_id=c.workspace_id and b.installation_id=c.installation_id
      and b.installation_generation=c.install_generation and b.primary_source=c.provider
      and b.authority->>'connectionId'=c.id::text
    order by b.id for update) into batches;

  -- Never delete a different platform's facts through a provenance match.
  -- Existing evidence pins and FKs reject any unresolved shared dependency.
  delete from analytics.pd_facts
    where workspace_id=c.workspace_id and installation_id=c.installation_id
      and installation_generation=c.install_generation and platform=c.provider and provider_connection_id=c.id;
  delete from analytics.cpd_product_performance_facts
    where workspace_id=c.workspace_id and installation_id=c.installation_id
      and installation_generation=c.install_generation and platform=c.provider and provider_connection_id=c.id;
  delete from analytics.cpd_product_sales_facts
    where workspace_id=c.workspace_id and installation_id=c.installation_id
      and installation_generation=c.install_generation and platform=c.provider and provider_connection_id=c.id;

  select array(select r.id from evidence.source_references r
    join evidence.source_pages p on p.id=r.page_id where p.batch_id=any(batches)) into refs;
  delete from evidence.source_reference_links where source_reference_id=any(refs)
    and order_version_id is null and line_version_id is null and journey_version_id is null;
  delete from source.provider_claim_versions where source_reference_id=any(refs) and provider=c.provider;
  delete from identity.product_identity_mappings where accepted_batch_id=any(batches);
  delete from identity.source_rule_versions where accepted_batch_id=any(batches);
  delete from evidence.source_references where id=any(refs);
  delete from evidence.source_pages where batch_id=any(batches);
  delete from evidence.source_batches where id=any(batches);

  if c.provider='klaviyo' then
    -- History is owned by its period and cascades with it.
    delete from integrations.klaviyo_email_spend_periods
      where connection_id=c.id and workspace_id=c.workspace_id
        and install_generation=c.install_generation and provider=c.provider;
    if exists(select from integrations.klaviyo_email_spend_periods where connection_id=c.id) then
      raise exception 'DISCONNECT_COST_ERASURE_INCOMPLETE' using errcode='PE047';
    end if;
  end if;

  if exists(select from evidence.source_batches b where b.workspace_id=c.workspace_id
       and b.installation_id=c.installation_id and b.installation_generation=c.install_generation
       and b.primary_source=c.provider and b.authority->>'connectionId'=c.id::text)
     or exists(select from analytics.pd_facts where provider_connection_id=c.id)
     or exists(select from analytics.cpd_product_performance_facts where provider_connection_id=c.id)
     or exists(select from analytics.cpd_product_sales_facts where provider_connection_id=c.id) then
    raise exception 'DISCONNECT_ERASURE_INCOMPLETE' using errcode='PE047';
  end if;
  update integrations.provider_connection_lifecycle_events
     set erasure_verified_at=greatest(clock_timestamp(),erasure_requested_at)
   where event_id=request_id and erasure_verified_at is null;
  if not found then raise exception 'DISCONNECT_ERASURE_INCOMPLETE' using errcode='PE047'; end if;
exception
  -- Roll back all deletes before the existing pending response is returned.
  when sqlstate 'PE047' then return;
end $fn$;
revoke all on function integrations.erase_disconnected_provider_data(integrations.provider_connections)
  from public,anon,authenticated,service_role,adstable_runtime;

do $migration$
declare
  ddl text := pg_get_functiondef('integrations.finalize_provider_disconnect(uuid,uuid,uuid,bigint,text,bigint,text,text,timestamptz)'::regprocedure);
  marker text := '  if current_connection.disconnect_outcome is null';
begin
  if cardinality(string_to_array(ddl,marker)) <> 2 then
    raise exception 'DISCONNECT_FINALIZER_LAYOUT_CHANGED';
  end if;
  execute replace(ddl,marker,$call$
  if current_connection.disconnect_outcome = p_outcome then
    perform integrations.erase_disconnected_provider_data(current_connection);
  end if;
$call$ || marker);
end
$migration$;
reset role;
commit;
