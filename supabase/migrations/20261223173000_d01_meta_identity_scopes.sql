begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
set local role adstable_owner;

-- Refuse a partial rollout: this replaces the already installed atomic writer.
do $precondition$
begin
  if to_regprocedure('integrations.commit_identity_oauth_credential(uuid,uuid,bigint,text,uuid,uuid,bigint,uuid,text[],jsonb,timestamptz,bytea,bytea,bytea,smallint,timestamptz)') is null
    or (select count(*) from pg_catalog.pg_attribute where attrelid='integrations.oauth_transactions'::regclass
      and attname in ('identity_credential_id','identity_connection_id','identity_connection_version','identity_result_status')
      and not attisdropped) <> 4 then
    raise exception 'IDENTITY_OAUTH_RECONNECT_PREREQUISITES_REQUIRED';
  end if;
end
$precondition$;

-- Explicit fresh OAuth reconnect; same signature, ownership and grants preserved.
create or replace function integrations.commit_identity_oauth_credential(
  p_transaction uuid,p_workspace uuid,p_generation bigint,p_provider text,
  p_connection uuid,p_expected_connection uuid,p_expected_version bigint,
  p_credential uuid,p_scopes text[],p_accounts jsonb,p_verified_at timestamptz,
  p_ciphertext bytea,p_nonce bytea,p_tag bytea,p_key smallint,p_expires timestamptz
) returns table(connection_id uuid,lifecycle_status text,connection_version bigint,credential_id uuid)
language plpgsql security definer set search_path = '' as $function$
declare
  i shopify.installations%rowtype;
  t integrations.oauth_transactions%rowtype;
  c integrations.provider_connections%rowtype;
  r record;
begin
  if p_provider is null or p_provider not in ('meta','google_ads')
    or p_transaction is null or p_workspace is null or p_generation is null or p_generation < 1
    or p_connection is null or p_credential is null
    or ((p_expected_connection is null) <> (p_expected_version is null))
    or p_expected_version < 1 or p_expected_version >= 9007199254740991
    or p_verified_at is null or p_verified_at < statement_timestamp()-interval '10 minutes'
    or p_verified_at > statement_timestamp()+interval '1 minute'
    or p_expires is null or p_expires <= statement_timestamp()
    or p_scopes is null or cardinality(p_scopes) not between 1 and 100
    or exists(select 1 from unnest(p_scopes) s(v) where v is null or v<>btrim(v) or length(v) not between 1 and 200)
    or cardinality(p_scopes)<>(select count(distinct v) from unnest(p_scopes) s(v))
    or p_accounts is null or jsonb_typeof(p_accounts)<>'array'
    then raise exception 'IDENTITY_OAUTH_COMMIT_INPUT_INVALID'; end if;
  if (p_provider='google_ads' and not array['https://www.googleapis.com/auth/adwords','https://www.googleapis.com/auth/content']::text[] <@ p_scopes)
    or (p_provider='meta' and not array['ads_read','catalog_management','business_management']::text[] <@ p_scopes)
    then raise exception 'OAUTH_IDENTITY_SCOPE_NOT_GRANTED'; end if;
  if jsonb_array_length(p_accounts) not between 1 and 1000
    or exists(select 1 from jsonb_array_elements(p_accounts) a where jsonb_typeof(a)<>'object'
      or coalesce(a->>'id','')='' or a->>'kind' is distinct from 'advertiser'
      or a->'reportingEligible' is distinct from 'true'::jsonb)
    or jsonb_array_length(p_accounts)<>(select count(distinct a->>'id') from jsonb_array_elements(p_accounts) a)
    then raise exception 'IDENTITY_OAUTH_ACCOUNTS_INVALID'; end if;

  -- All writers for this path serialize on the actual installation before CAS.
  select x.* into i from shopify.installations x
    where x.workspace_id=p_workspace and x.install_generation=p_generation and x.status='active' for update;
  if not found then raise exception 'ACTIVE_INSTALLATION_REQUIRED'; end if;
  select x.* into t from integrations.oauth_transactions x where x.id=p_transaction
    and x.installation_id=i.id and x.workspace_id=p_workspace and x.install_generation=p_generation
    and x.provider=p_provider for update;
  if not found or t.status<>'claimed' or t.expires_at<=statement_timestamp()
    then raise exception 'IDENTITY_OAUTH_CLAIM_REQUIRED'; end if;
  select x.* into c from integrations.provider_connections x where x.installation_id=i.id
    and x.workspace_id=p_workspace and x.install_generation=p_generation and x.provider=p_provider for update;
  if (p_expected_connection is null and c.id is not null)
    or (p_expected_connection is not null and (c.id is null or c.id<>p_expected_connection
      or c.connection_version<>p_expected_version))
    then raise exception 'IDENTITY_OAUTH_CONNECTION_CHANGED'; end if;
  if c.id is not null and c.lifecycle_status not in ('connected','pending_account_selection','reauthorization_required','disconnected')
    then raise exception 'IDENTITY_OAUTH_CONNECTION_STATE_NOT_ELIGIBLE'; end if;
  -- Reconnect needs fresh consent, not permission from an abandoned credential.
  -- The exact connection/version CAS above still prevents a later disconnect revival.
  if c.lifecycle_status='disconnected' and (c.credential_id is not null or c.disconnected_at is null
    or exists(select 1 from integrations.reporting_account_bindings b where b.connection_id=c.id and b.effective_to is null))
    then raise exception 'IDENTITY_OAUTH_DISCONNECT_INCOMPLETE'; end if;
  if c.id is not null and c.lifecycle_status<>'disconnected' and not (
    -- On Meta renewal only the two retired Page permissions may disappear.
    c.granted_scopes <@ (case when p_provider='meta'
      then p_scopes || array['pages_read_engagement','pages_show_list']::text[]
      else p_scopes end))
    then raise exception 'IDENTITY_OAUTH_SCOPE_DOWNGRADE'; end if;
  if c.lifecycle_status='connected' then
    if c.credential_id is null or not exists(select 1 from integrations.provider_accounts a where a.connection_id=c.id and a.account_kind='advertiser' and a.reporting_eligible)
      or exists(select 1 from integrations.provider_accounts a where a.connection_id=c.id and a.account_kind='advertiser' and a.reporting_eligible
        and not exists(select 1 from jsonb_array_elements(p_accounts) e where e->>'id'=a.provider_account_id))
      or not exists(select 1 from integrations.reporting_account_bindings b where b.connection_id=c.id and b.effective_to is null)
      then raise exception 'IDENTITY_OAUTH_SELECTED_ASSET_NOT_VERIFIED'; end if;
  end if;

  -- Envelope, connection CAS, receipt and OAuth completion share one transaction.
  perform integrations.store_provider_credential_envelope(p_credential,p_workspace,p_generation,p_provider,
    'provider_token_set',p_ciphertext,p_nonce,p_tag,p_key,p_expires);
  if c.lifecycle_status='connected' then
    select * into r from integrations.renew_provider_connection_credential(p_transaction,c.id,p_workspace,
      p_generation,p_provider,p_expected_version,c.credential_id,p_credential,p_scopes,p_verified_at);
  else
    select * into r from integrations.stage_provider_account_selection(coalesce(c.id,p_connection),p_workspace,
      p_generation,p_provider,p_credential,p_scopes,p_verified_at);
  end if;
  update integrations.oauth_transactions x set status='exchanged',completed_at=p_verified_at,updated_at=p_verified_at,
    identity_credential_id=p_credential,identity_connection_id=r.connection_id,
    identity_connection_version=r.connection_version,identity_result_status=r.lifecycle_status
    where x.id=p_transaction;
  return query select r.connection_id,r.lifecycle_status,r.connection_version,r.credential_id;
end
$function$;

create or replace function identity.mapping_review_state(o jsonb,p_mapping bigint,p_rule bigint,p_write boolean) returns jsonb
language plpgsql security definer set search_path='' as $fn$
declare m identity.product_identity_mappings%rowtype; r identity.source_rule_versions%rowtype;
 b evidence.source_batches%rowtype; rb evidence.source_batches%rowtype; origin evidence.source_batches%rowtype;
 refs jsonb; pages jsonb:='[]'; page record; result jsonb; ctx jsonb; rd jsonb; total_bytes bigint:=0; oldest timestamptz;
 w uuid:=(o->>'workspaceId')::uuid; iid bigint:=(o->>'installationId')::bigint; g bigint:=(o->>'generation')::bigint;
begin
 if coalesce(o->>'provider','') not in ('google_ads','meta','klaviyo') or p_mapping is null or p_rule is null or p_write is null
 then raise exception 'MAPPING_INPUT_INVALID';end if;
 perform 1 from operations.refresh_control where singleton for update;
 perform evidence.assert_source_owner(o);
 if not exists(select 1 from integrations.provider_connections c where c.id=(o->>'connectionId')::uuid and c.granted_scopes @>
  case o->>'provider' when 'google_ads' then array['https://www.googleapis.com/auth/adwords','https://www.googleapis.com/auth/content']
  when 'meta' then array['ads_read','catalog_management','business_management']
  else array['accounts:read','campaigns:read','flows:read','events:read','metrics:read'] end)
 then raise exception 'MAPPING_SCOPES_NOT_CURRENT';end if;
 select * into m from identity.product_identity_mappings where workspace_id=w and installation_id=iid and installation_generation=g and id=p_mapping for share;
 if not found or m.mapping_state not in ('unresolved','verified') or m.retain_until<=clock_timestamp()
 or exists(select 1 from identity.product_identity_mappings n where n.workspace_id=w and n.installation_id=iid and n.installation_generation=g and n.identity_hash=m.identity_hash and n.revision>m.revision)
 then raise exception 'MAPPING_NOT_CURRENT';end if;
 select * into r from identity.source_rule_versions where workspace_id=w and installation_id=iid and installation_generation=g and id=p_rule for share;
 if not found or r.review_status<>'reviewed' or r.retain_until<=clock_timestamp() or r.native_context is distinct from m.native_context
 or r.parser_version<>'product-mapping-v1' or r.rule_kind<>'product_identity'
 or exists(select 1 from identity.source_rule_versions n where n.workspace_id=w and n.installation_id=iid and n.installation_generation=g and n.rule_key=r.rule_key and n.version>r.version)
 or r.applicability->'owner' is distinct from o
 or not coalesce(isfinite((r.applicability->>'from')::timestamptz) and isfinite((r.applicability->>'until')::timestamptz)
 and (r.applicability->>'from')::timestamptz<=clock_timestamp() and (r.applicability->>'until')::timestamptz>clock_timestamp()
 and (r.applicability->>'maxObservationAgeMs')::bigint between 1 and 86400000,false)
 then raise exception 'MAPPING_RULE_NOT_CURRENT';end if;
 select * into b from evidence.source_batches where workspace_id=w and installation_id=iid and installation_generation=g and id=m.accepted_batch_id for share;
 select * into rb from evidence.source_batches where workspace_id=w and installation_id=iid and installation_generation=g and id=r.accepted_batch_id for share;
 if b.authority is distinct from o or rb.authority is distinct from o or b.storage_state<>'committed' or rb.storage_state<>'committed'
 or b.source_state<>'complete' or rb.source_state<>'complete' or least(b.retain_until,rb.retain_until)<=clock_timestamp()
 then raise exception 'MAPPING_BATCH_NOT_CURRENT';end if;
 if m.mapping_state='verified' then
  if m.source_rule_version_id is distinct from r.id or b.manifest->>'kind' is distinct from 'mapping_verification_v1'
  then raise exception 'MAPPING_RECEIPT_REQUIRED';end if;
  select * into origin from evidence.source_batches where workspace_id=w and installation_id=iid and installation_generation=g and id=(b.manifest->>'sourceBatchId')::bigint for share;
 else origin:=b;end if;
 if origin.authority is distinct from o or origin.storage_state<>'committed' or origin.source_state<>'complete' or origin.retain_until<=clock_timestamp()
 then raise exception 'MAPPING_ORIGIN_NOT_CURRENT';end if;
 rd:=origin.manifest->case o->>'provider' when 'google_ads' then 'googleRead' when 'meta' then 'metaRead' else 'klaviyoRead' end;
 if rd is null or not coalesce(isfinite((rd->>'completedAt')::timestamptz) and (rd->>'completedAt')::timestamptz<=clock_timestamp()
 and (rd->>'completedAt')::timestamptz>clock_timestamp()-((r.applicability->>'maxObservationAgeMs')::bigint*interval '1 millisecond')
 and (rd->>'completedAt')::timestamptz>=(r.applicability->>'from')::timestamptz,false)
 then raise exception 'MAPPING_OBSERVATION_STALE';end if;
 if (o->>'provider'='google_ads' and rd->>'merchantId' is distinct from m.native_context->>'merchant_id')
 or (o->>'provider'='meta' and rd->'target'->>'catalogId' is distinct from m.native_context->>'catalog_id')
 or (o->>'provider'='klaviyo' and rd->'sourceContext'->>'metricId' is distinct from m.native_context->>'metric_id')
 then raise exception 'MAPPING_NATIVE_CONTEXT_INVALID';end if;
 if p_write then
  ctx:=operations.load_refresh_quota_context(w,g,o->>'provider',o->>'accountId',rd->>'jobId',(rd->>'fence')::bigint,
   (rd->'window'->>'from')::date,(rd->'window'->>'to')::date,o->>'provider',(rd->>'observedAt')::timestamptz);
  if ctx is null or ctx is distinct from rd->'quotaContext' or coalesce((rd->>'deadlineAt')::timestamptz,'-infinity')<=clock_timestamp()
  or (o->>'provider'='google_ads' and ctx->'merchant'->>'targetAccountId' is distinct from rd->>'merchantId')
  or (o->>'provider'<>'google_ads' and coalesce((rd->>'permissionExpiresAt')::timestamptz,'-infinity')<=clock_timestamp())
  then raise exception 'MAPPING_JOB_NOT_CURRENT';end if;
 end if;
 select coalesce(jsonb_agg(x order by x->>'id',x->>'target',x->>'role'),'[]') into refs from (
  select jsonb_build_object('id',q.id::text,'pageId',q.page_id::text,'locator',q.record_locator,'nativeType',q.native_record_type,'nativeId',q.native_record_id,
   'recordHash',q.record_hash,'role',l.role,'target',case when l.mapping_id=m.id then 'mapping' else 'rule' end,'retainUntil',least(q.retain_until,l.retain_until)) x
  from evidence.source_reference_links l join evidence.source_references q on q.workspace_id=l.workspace_id and q.installation_id=l.installation_id and q.installation_generation=l.installation_generation and q.id=l.source_reference_id
  where l.workspace_id=w and l.installation_id=iid and l.installation_generation=g and (l.mapping_id=m.id or l.source_rule_version_id=r.id)
  and q.observation_state='present' order by l.id limit 101) bounded;
 if exists(select 1 from evidence.source_reference_links l join evidence.source_references q on q.id=l.source_reference_id
  where l.workspace_id=w and l.installation_id=iid and l.installation_generation=g and (l.mapping_id=m.id or l.source_rule_version_id=r.id) and q.observation_state<>'present')
 or jsonb_array_length(refs) not between 2 and 100 or not exists(select 1 from jsonb_array_elements(refs) x where x->>'target'='rule')
 or not exists(select 1 from jsonb_array_elements(refs) x where x->>'target'='mapping' and x->>'role'='candidate_check')
 or exists(select 1 from jsonb_array_elements(refs) x where (x->>'retainUntil')::timestamptz<=clock_timestamp())
 then raise exception 'MAPPING_EVIDENCE_REQUIRED';end if;
 for page in select distinct p.id,p.batch_id,p.plain_byte_count,p.retain_until from evidence.source_pages p
 where p.workspace_id=w and p.installation_id=iid and p.installation_generation=g and p.id in(select (x->>'pageId')::bigint from jsonb_array_elements(refs) x) order by p.id loop
  total_bytes:=total_bytes+page.plain_byte_count;
  if total_bytes>16777216 or page.retain_until<=clock_timestamp() then raise exception 'MAPPING_EVIDENCE_BOUNDS';end if;
  select * into b from evidence.source_batches where workspace_id=w and installation_id=iid and installation_generation=g and id=page.batch_id for share;
  if b.authority is distinct from o or b.storage_state<>'committed' or b.source_state<>'complete' or b.retain_until<=clock_timestamp()
  then raise exception 'MAPPING_EVIDENCE_BATCH_INVALID';end if;
  pages:=pages||(select jsonb_build_array(jsonb_build_object('id',p.id::text,'batchId',b.id::text,'attemptId',b.attempt_id,'batchOrdinal',b.batch_ordinal,
    'family',p.family,'ordinal',p.page_ordinal,'origin',p.origin,'payloadHash',p.payload_hash,'captureLayer',p.capture_layer,'numericFidelity',p.numeric_fidelity,
    'fieldCoverage',p.field_coverage,'schemaVersion',p.payload_schema_version,'sanitizerVersion',p.sanitizer_version,'keyVersion',p.key_version,'plainBytes',p.plain_byte_count,
    'ciphertext',encode(p.ciphertext,'hex'),'nonce',encode(p.nonce,'hex'),'authTag',encode(p.auth_tag,'hex'),'retainUntil',p.retain_until))
   from evidence.source_pages p where p.workspace_id=w and p.installation_id=iid and p.installation_generation=g and p.id=page.id and p.purged_at is null);
  if pages is null then raise exception 'MAPPING_EVIDENCE_PURGED';end if;
 end loop;
 result:=jsonb_build_object('owner',o,'mapping',jsonb_build_object('id',m.id::text,'revision',m.revision::text,'identityKey',m.identity_key_canonical,'identityVersion',m.identity_key_version,
  'nativeId',m.native_product_id,'context',m.native_context,'state',m.mapping_state,'productId',m.shopify_product_id,'variantId',m.shopify_variant_id,'retainUntil',m.retain_until),
  'rule',jsonb_build_object('id',r.id::text,'ruleKey',r.rule_key,'version',r.version::text,'kind',r.rule_kind,'context',r.native_context,'parserVersion',r.parser_version,
   'basis',r.documented_basis,'applicability',r.applicability,'retainUntil',r.retain_until),
  'sourceBatchId',origin.id::text,'sourceCommitId',origin.commit_id,'sourceDigest',origin.request_digest,'completedAt',rd->>'completedAt',
  'references',refs,'pages',pages);
 return result||jsonb_build_object('snapshotHash',evidence.source_hash(result));
end $fn$;

create or replace function identity.source_rule_review_state(o jsonb,p_mapping bigint,p_proposal jsonb) returns jsonb
language plpgsql security definer set search_path='' as $fn$
declare m identity.product_identity_mappings%rowtype; r identity.source_rule_versions%rowtype;
 b evidence.source_batches%rowtype; origin evidence.source_batches%rowtype;
 refs jsonb; pages jsonb:='[]'; page record; result jsonb; ctx jsonb; rd jsonb; total_bytes bigint:=0;
 w uuid:=(o->>'workspaceId')::uuid; iid bigint:=(o->>'installationId')::bigint; g bigint:=(o->>'generation')::bigint;
begin
 if coalesce(o->>'provider','') not in ('google_ads','meta','klaviyo') or p_mapping is null
 then raise exception 'MAPPING_INPUT_INVALID';end if;
 if jsonb_typeof(p_proposal) is distinct from 'object' or octet_length(p_proposal::text)>8192
 or (select count(*) from jsonb_object_keys(p_proposal))<>6 or not p_proposal ?& array['ruleKey','previousRuleId','basis','from','until','maxObservationAgeMs']
 or coalesce(p_proposal->>'ruleKey','') !~ '^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$'
 or not coalesce(isfinite((p_proposal->>'from')::timestamptz) and isfinite((p_proposal->>'until')::timestamptz)
 and (p_proposal->>'from')::timestamptz<=clock_timestamp() and (p_proposal->>'until')::timestamptz>clock_timestamp()
 and (p_proposal->>'maxObservationAgeMs')::bigint between 1 and 86400000,false)
 or p_proposal->'basis'->>'version' is distinct from 'product-source-rule-v1' or p_proposal->'basis'->>'provider' is distinct from o->>'provider'
 then raise exception 'SOURCE_RULE_PROPOSAL_INVALID';end if;
 perform 1 from operations.refresh_control where singleton for update;
 perform evidence.assert_source_owner(o);
 if not exists(select 1 from integrations.provider_connections c where c.id=(o->>'connectionId')::uuid and c.granted_scopes @>
  case o->>'provider' when 'google_ads' then array['https://www.googleapis.com/auth/adwords','https://www.googleapis.com/auth/content']
  when 'meta' then array['ads_read','catalog_management','business_management']
  else array['accounts:read','campaigns:read','flows:read','events:read','metrics:read'] end)
 then raise exception 'MAPPING_SCOPES_NOT_CURRENT';end if;
 select * into m from identity.product_identity_mappings where workspace_id=w and installation_id=iid and installation_generation=g and id=p_mapping for share;
 if not found or m.mapping_state<>'unresolved' or m.retain_until<=clock_timestamp()
 or exists(select 1 from identity.product_identity_mappings n where n.workspace_id=w and n.installation_id=iid and n.installation_generation=g and n.identity_hash=m.identity_hash and n.revision>m.revision)
 then raise exception 'MAPPING_NOT_CURRENT';end if;
 select * into r from identity.source_rule_versions where workspace_id=w and installation_id=iid and installation_generation=g
 and rule_key=p_proposal->>'ruleKey' order by version desc limit 1 for share;
 if r.id::text is distinct from p_proposal->>'previousRuleId'
 or (r.id is not null and (r.native_context is distinct from m.native_context or r.applicability->'owner' is distinct from o
 or r.applicability->'identity' is distinct from m.identity_key_canonical::jsonb))
 then raise exception 'SOURCE_RULE_PREDECESSOR_CHANGED';end if;
 select * into b from evidence.source_batches where workspace_id=w and installation_id=iid and installation_generation=g and id=m.accepted_batch_id for share;
 origin:=b;
 if origin.authority is distinct from o or origin.storage_state<>'committed' or origin.source_state<>'complete' or origin.retain_until<=clock_timestamp()
 then raise exception 'MAPPING_ORIGIN_NOT_CURRENT';end if;
 rd:=origin.manifest->case o->>'provider' when 'google_ads' then 'googleRead' when 'meta' then 'metaRead' else 'klaviyoRead' end;
 if rd is null or not coalesce(isfinite((rd->>'completedAt')::timestamptz) and (rd->>'completedAt')::timestamptz<=clock_timestamp()
 and (rd->>'completedAt')::timestamptz>clock_timestamp()-((p_proposal->>'maxObservationAgeMs')::bigint*interval '1 millisecond')
 and (rd->>'completedAt')::timestamptz>=(p_proposal->>'from')::timestamptz,false)
 then raise exception 'MAPPING_OBSERVATION_STALE';end if;
 if (o->>'provider'='google_ads' and rd->>'merchantId' is distinct from m.native_context->>'merchant_id')
 or (o->>'provider'='meta' and rd->'target'->>'catalogId' is distinct from m.native_context->>'catalog_id')
 or (o->>'provider'='klaviyo' and rd->'sourceContext'->>'metricId' is distinct from m.native_context->>'metric_id')
 then raise exception 'MAPPING_NATIVE_CONTEXT_INVALID';end if;
  ctx:=operations.load_refresh_quota_context(w,g,o->>'provider',o->>'accountId',rd->>'jobId',(rd->>'fence')::bigint,
   (rd->'window'->>'from')::date,(rd->'window'->>'to')::date,o->>'provider',(rd->>'observedAt')::timestamptz);
  if ctx is null or ctx is distinct from rd->'quotaContext' or coalesce((rd->>'deadlineAt')::timestamptz,'-infinity')<=clock_timestamp()
  or (o->>'provider'='google_ads' and ctx->'merchant'->>'targetAccountId' is distinct from rd->>'merchantId')
  or (o->>'provider'<>'google_ads' and coalesce((rd->>'permissionExpiresAt')::timestamptz,'-infinity')<=clock_timestamp())
  then raise exception 'MAPPING_JOB_NOT_CURRENT';end if;
 select coalesce(jsonb_agg(x order by x->>'id',x->>'target',x->>'role'),'[]') into refs from (
  select jsonb_build_object('id',q.id::text,'pageId',q.page_id::text,'locator',q.record_locator,'nativeType',q.native_record_type,'nativeId',q.native_record_id,
   'recordHash',q.record_hash,'role',l.role,'target','mapping','retainUntil',least(q.retain_until,l.retain_until)) x
  from evidence.source_reference_links l join evidence.source_references q on q.workspace_id=l.workspace_id and q.installation_id=l.installation_id and q.installation_generation=l.installation_generation and q.id=l.source_reference_id
  where l.workspace_id=w and l.installation_id=iid and l.installation_generation=g and l.mapping_id=m.id
  and q.observation_state='present' order by l.id limit 101) bounded;
 if exists(select 1 from evidence.source_reference_links l join evidence.source_references q on q.id=l.source_reference_id
  where l.workspace_id=w and l.installation_id=iid and l.installation_generation=g and l.mapping_id=m.id and q.observation_state<>'present')
 or jsonb_array_length(refs) not between 2 and 32
 or not exists(select 1 from jsonb_array_elements(refs) x where x->>'target'='mapping' and x->>'role'='candidate_check')
 or exists(select 1 from jsonb_array_elements(refs) x where (x->>'retainUntil')::timestamptz<=clock_timestamp())
 then raise exception 'MAPPING_EVIDENCE_REQUIRED';end if;
 for page in select distinct p.id,p.batch_id,p.plain_byte_count,p.retain_until from evidence.source_pages p
 where p.workspace_id=w and p.installation_id=iid and p.installation_generation=g and p.id in(select (x->>'pageId')::bigint from jsonb_array_elements(refs) x) order by p.id loop
  total_bytes:=total_bytes+page.plain_byte_count;
  if total_bytes>16711680 or page.retain_until<=clock_timestamp() then raise exception 'MAPPING_EVIDENCE_BOUNDS';end if;
  select * into b from evidence.source_batches where workspace_id=w and installation_id=iid and installation_generation=g and id=page.batch_id for share;
  if b.authority is distinct from o or b.storage_state<>'committed' or b.source_state<>'complete' or b.retain_until<=clock_timestamp()
  then raise exception 'MAPPING_EVIDENCE_BATCH_INVALID';end if;
  pages:=pages||(select jsonb_build_array(jsonb_build_object('id',p.id::text,'batchId',b.id::text,'attemptId',b.attempt_id,'batchOrdinal',b.batch_ordinal,
    'family',p.family,'ordinal',p.page_ordinal,'origin',p.origin,'payloadHash',p.payload_hash,'captureLayer',p.capture_layer,'numericFidelity',p.numeric_fidelity,
    'fieldCoverage',p.field_coverage,'schemaVersion',p.payload_schema_version,'sanitizerVersion',p.sanitizer_version,'keyVersion',p.key_version,'plainBytes',p.plain_byte_count,
    'ciphertext',encode(p.ciphertext,'hex'),'nonce',encode(p.nonce,'hex'),'authTag',encode(p.auth_tag,'hex'),'retainUntil',p.retain_until))
   from evidence.source_pages p where p.workspace_id=w and p.installation_id=iid and p.installation_generation=g and p.id=page.id and p.purged_at is null);
  if pages is null then raise exception 'MAPPING_EVIDENCE_PURGED';end if;
 end loop;
 result:=jsonb_build_object('owner',o,'mapping',jsonb_build_object('id',m.id::text,'revision',m.revision::text,'identityKey',m.identity_key_canonical,'identityVersion',m.identity_key_version,
  'nativeId',m.native_product_id,'context',m.native_context,'state',m.mapping_state,'productId',m.shopify_product_id,'variantId',m.shopify_variant_id,'retainUntil',m.retain_until),
  'proposal',p_proposal,'proposalHash',evidence.source_hash(p_proposal),'previousRuleId',r.id::text,
  'rule',jsonb_build_object('id','1','ruleKey',p_proposal->>'ruleKey','version',(coalesce(r.version,0)+1)::text,'kind','product_identity','context',m.native_context,'parserVersion','product-mapping-v1',
   'basis',p_proposal->'basis','applicability',jsonb_build_object('owner',o,'identity',m.identity_key_canonical::jsonb,'from',p_proposal->>'from','until',p_proposal->>'until','maxObservationAgeMs',(p_proposal->>'maxObservationAgeMs')::bigint),
   'retainUntil',least(m.retain_until,origin.retain_until,(p_proposal->>'until')::timestamptz)),
  'sourceBatchId',origin.id::text,'sourceCommitId',origin.commit_id,'sourceDigest',origin.request_digest,'completedAt',rd->>'completedAt',
  'references',refs,'pages',pages);
 return result||jsonb_build_object('snapshotHash',evidence.source_hash(result));
end $fn$;

commit;
