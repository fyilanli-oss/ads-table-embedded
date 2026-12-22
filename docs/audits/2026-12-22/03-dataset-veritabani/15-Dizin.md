# 15 • Statik dizin

M sıra numarası sıfırdan başlar. İki noktadan sonraki değer satırdır. İmza listesi metin taramasıdır. GRANT sütunları bildirim izleridir, son etkin ACL değildir. Çizgi eşleşme bulunmadığını gösterir. Tarihsel grant, koşullu komut, başka role verilen yetki, varsayılan izin ve sonradan REVOKE ayrıca incelenmelidir. Yıldız kopyalanan fonksiyondur. tools/sql ayrı kurulumdur. Sondaki çağrı alanında aynı imza birden fazla kez geçebilir.

## Sıra

- M0 `supabase/migrations/20261006133830_eo02a_private_schema_roles.sql`
- M1 `supabase/migrations/20261006134013_eo02a_runtime_schema_usage.sql`
- M2 `supabase/migrations/20261006140517_eo02b_workspace_installation_authority.sql`
- M3 `supabase/migrations/20261006140629_eo02b_remove_redundant_indexes.sql`
- M4 `supabase/migrations/20261006140828_eo02b_acceptance_probe.sql`
- M5 `supabase/migrations/20261006142841_eo02c_shopify_app_pricing_entitlement.sql`
- M6 `supabase/migrations/20261006142953_eo02c_disambiguate_upserts.sql`
- M7 `supabase/migrations/20261006143039_eo02c_acceptance_probe.sql`
- M8 `supabase/migrations/20261008104511_eo02c_encrypted_shopify_runtime_sessions.sql`
- M9 `supabase/migrations/20261008140818_eo02d_privacy_lifecycle.sql`
- M10 `supabase/migrations/20261009070314_eo02bc_installed_shop_authority.sql`
- M11 `supabase/migrations/20261009074901_eo02d_durable_deletion_worker.sql`
- M12 `supabase/migrations/20261009075721_eo02d_worker_conditional_expression_fix.sql`
- M13 `supabase/migrations/20261009091622_eo03a_oauth_transaction_boundary.sql`
- M14 `supabase/migrations/20261009092144_eo03a_oauth_installation_fk_index.sql`
- M15 `supabase/migrations/20261009113645_eo03b_token_vault.sql`
- M16 `supabase/migrations/20261009115314_eo03b_pkce_workspace_fk_index.sql`
- M17 `supabase/migrations/20261009130713_eo03c_connection_account_authority.sql`
- M18 `supabase/migrations/20261009131339_eo03c_owner_policies_fk_indexes.sql`
- M19 `supabase/migrations/20261009141549_eo03d_provider_connection_lifecycle.sql`
- M20 `supabase/migrations/20261009145154_eo03d_qualify_lifecycle_event_columns.sql`
- M21 `supabase/migrations/20261009150114_eo03d_qualify_lifecycle_update_columns.sql`
- M22 `supabase/migrations/20261009150614_eo03d_qualify_finalize_update_columns.sql`
- M23 `supabase/migrations/20261009151123_eo03d_disambiguate_reconnect_conflict.sql`
- M24 `supabase/migrations/20261011114438_eo04c_provider_authorization_handoff.sql`
- M25 `supabase/migrations/20261011114809_eo04c_handoff_installation_fk_index.sql`
- M26 `supabase/migrations/20261011123503_eo04c_callback_return_and_handoff_cancel.sql`
- M27 `supabase/migrations/20261011163811_eo04c_durable_selection_and_reconnect.sql`
- M28 `supabase/migrations/20261011170151_eo04c_disconnect_handoff_credential_release.sql`
- M29 `supabase/migrations/20261011170441_eo04c_finalize_stranded_invalid_google_disconnects.sql`
- M30 `supabase/migrations/20261011181612_eo04c_canonical_google_account_selection.sql`
- M31 `supabase/migrations/20261011183443_eo04c_qualify_account_selection_columns.sql`
- M32 `supabase/migrations/20261011194721_eo04c_reporting_account_completion.sql`
- M33 `supabase/migrations/20261013173301_eo04d_klaviyo_spend_ledger.sql`
- M34 `supabase/migrations/20261013195248_eo04d_klaviyo_same_day_spend_updates.sql`
- M35 `supabase/migrations/20261013201049_eo04d_klaviyo_reconnect_same_day_spend.sql`
- M36 `supabase/migrations/20261013203128_eo04d_klaviyo_reconnect_timestamp_order.sql`
- M37 `supabase/migrations/20261017135321_eo04d_klaviyo_reauthorization_state.sql`
- M38 `supabase/migrations/20261018152910_a6tech01_retire_provider_authorization_handoffs.sql`
- M39 `supabase/migrations/20261018181906_a6tech01_privacy_workspace_fk_indexes.sql`
- M40 `supabase/migrations/20261020092429_eo05a_refresh_work_tracking.sql`
- M41 `supabase/migrations/20261020100851_eo05a_refresh_stop_records.sql`
- M42 `supabase/migrations/20261020111425_eo05a_refresh_chunk_progress.sql`
- M43 `supabase/migrations/20261020120802_eo05a_refresh_queue_check.sql`
- M44 `supabase/migrations/20261020122907_eo05a_refresh_entitlement_check.sql`
- M45 `supabase/migrations/20261020124834_eo05a_refresh_native_inventory.sql`
- M46 `supabase/migrations/20261020131343_eo05a_refresh_preflight_bridge.sql`
- M47 `supabase/migrations/20261020134823_eo05a_shared_api_quota.sql`
- M48 `supabase/migrations/20261020143838_eo05a_quota_work_wait.sql`
- M49 `supabase/migrations/20261020150205_eo05a_quota_stop_scope.sql`
- M50 `supabase/migrations/20261020152516_eo05a_quota_scope_resolver.sql`
- M51 `supabase/migrations/20261020161840_eo05a_quota_authority_binding.sql`
- M52 `supabase/migrations/20261020164124_eo05a_quota_response_feedback.sql`
- M53 `supabase/migrations/20261020165755_eo05a_google_quota_diagnostic.sql`
- M54 `supabase/migrations/20261020172928_eo05a_refresh_scheduled_queue_check.sql`
- M55 `supabase/migrations/20261020184556_eo05a_refresh_interrupted_work.sql`
- M56 `supabase/migrations/20261020193814_eo05a_refresh_queue_entry_role.sql`
- M57 `supabase/migrations/20261028132721_eo05a_admin_quota_context.sql`
- M58 `supabase/migrations/20261028141201_eo05a_admin_cost_budget.sql`
- M59 `supabase/migrations/20261028143322_eo05a_admin_cost_feedback.sql`
- M60 `supabase/migrations/20261028152713_eo05a_merchant_quota_context.sql`
- M61 `supabase/migrations/20261028161123_eo05a_identity_authority_snapshot.sql`
- M62 `supabase/migrations/20261028164208_eo05a_identity_oauth_atomic_stage.sql`
- M63 `supabase/migrations/20261028175738_eo05a_google_identity_renewal_receipt.sql`
- M64 `supabase/migrations/20261028185046_eo05a_shopify_installation_owner_read.sql`
- M65 `supabase/migrations/20261028201729_eo05a_shopify_order_pending_queue.sql`
- M66 `supabase/migrations/20261028204502_eo05a_shopify_order_worker_reservation.sql`
- M67 `supabase/migrations/20261028212220_eo05a_shopify_order_entitlement_intent.sql`
- M68 `supabase/migrations/20261028220207_eo05a_shopify_order_admin_read.sql`
- M69 `supabase/migrations/20261029083341_eo05a_shopify_order_fair_dispatch.sql`
- M70 `supabase/migrations/20261029091041_eo05a_shopify_order_reconciliation.sql`
- M71 `supabase/migrations/20261031181313_eo05a_identity_oauth_reconnect.sql`
- M72 `supabase/migrations/20261102083049_eo05b_source_evidence_foundation.sql`
- M73 `supabase/migrations/20261102095846_eo05b_shopify_order_source_capture.sql`
- M74 `supabase/migrations/20261102105726_eo05b_google_source_capture.sql`
- M75 `supabase/migrations/20261102124704_eo05b_meta_source_capture.sql`
- M76 `supabase/migrations/20261102134448_eo05b_klaviyo_source_capture.sql`
- M77 `supabase/migrations/20261102143502_eo05b_customer_source_privacy.sql`
- M78 `supabase/migrations/20261102155324_eo05b_source_retention.sql`
- M79 `supabase/migrations/20261102175402_eo05b_product_verification_evidence.sql`
- M80 `supabase/migrations/20261102185842_eo05b_verified_mapping_store.sql`
- M81 `supabase/migrations/20261102201443_eo05b_source_rule_review.sql`
- M82 `supabase/migrations/20261103221715_eo05_google_refresh_credential_handoff.sql`
- M83 `supabase/migrations/20261104110401_eo05_google_raw_datasets.sql`
- M84 `supabase/migrations/20261104142557_eo05_meta_raw_datasets.sql`
- M85 `supabase/migrations/20261104161732_eo05_meta_raw_first_day.sql`
- M86 `supabase/migrations/20261104181254_eo05_klaviyo_raw_datasets.sql`
- M87 `supabase/migrations/20261104213905_eo05_source_retention_policy.sql`
- M88 `supabase/migrations/20261105100338_eo05_customer_request_completion.sql`
- M89 `supabase/migrations/20261105111527_eo05_private_customer_source_worker.sql`
- M90 `supabase/migrations/20261105193000_eo05_pmax_history_lookup.sql`
- M91 `supabase/migrations/20261108085004_eo05b_dataset_storage.sql`
- M92 `supabase/migrations/20261108103823_eo05b_source_dataset_binding.sql`
- M93 `supabase/migrations/20261108133633_eo05b_synchronized_report_retention.sql`
- M94 `supabase/migrations/20261108150218_eo05b_fx_reporting_currency.sql`
- M95 `supabase/migrations/20261108170735_eo05b_dataset_server_context.sql`
- M96 `supabase/migrations/20261110175346_eo05c_maturity_finality.sql`
- M97 `supabase/migrations/20261110191004_eo05d_dataset_reconciliation.sql`
- M98 `supabase/migrations/20261110202849_eo05e_operational_observability.sql`
- M99 `supabase/migrations/20261111131821_eo05_refresh_fenced_dataset_commit.sql`
- M100 `supabase/migrations/20261117174509_eo05_klaviyo_daily_raw_packages.sql`
- M101 `supabase/migrations/20261117183725_eo05_klaviyo_report_package_staging.sql`
- M102 `supabase/migrations/20261119112554_eo05_google_daily_packages.sql`
- M103 `supabase/migrations/20261122095213_eo05_google_daily_query_plan.sql`
- M104 `supabase/migrations/20261122104235_eo05_google_daily_verified_product_links.sql`
- M105 `supabase/migrations/20261122111445_eo05_google_register_report_product_link.sql`
- M106 `supabase/migrations/20261122142447_eo05_klaviyo_daily_purchase_scope.sql`
- M107 `supabase/migrations/20261125093522_eo06b_report_sales_compare.sql`
- M108 `supabase/migrations/20261125153035_eo06d_google_daily_report_replacement.sql`
- M109 `supabase/migrations/20261125170837_eo06d_verified_reread_queue.sql`
- M110 `supabase/migrations/20261125180106_eo06d_meta_packaged_report_reconciliation.sql`
- M111 `supabase/migrations/20261125185757_eo06d_klaviyo_multipart_revision.sql`
- M112 `supabase/migrations/20261125201832_eo06d_klaviyo_verified_empty_reread.sql`
- M113 `supabase/migrations/20261130193237_eo06e_shopify_report_delivery_ledger.sql`
- M114 `supabase/migrations/20261130205325_eo06e_shopify_report_snapshot_storage.sql`
- M115 `supabase/migrations/20261130212322_eo06e_shopify_report_dataset_read.sql`
- M116 `supabase/migrations/20261206115254_eo06e_meta_report_purchase_events.sql`
- M117 `supabase/migrations/20261207170403_eo06a_google_conversions_read.sql`
- M118 `supabase/migrations/20261208172000_eo06_report_catalog_evidence.sql`
- M119 `supabase/migrations/20261208174500_eo06_dataset_catalog_provenance.sql`
- M120 `supabase/migrations/20261208180000_eo06_catalog_source_families.sql`
- M121 `supabase/migrations/20261211080319_eo07a_meta_google_channel_intent.sql`
- M122 `supabase/migrations/20261211083031_eo07a_meta_product_intent.sql`
- M123 `supabase/migrations/20261211104313_eo07a_google_product_intent.sql`
- M124 `supabase/migrations/20261211113313_eo07a_klaviyo_channel_intent.sql`
- M125 `supabase/migrations/20261213093708_eo07a_klaviyo_product_purchases.sql`
- M126 `supabase/migrations/20261214174500_eo07a_klaviyo_link_click_source.sql`
- M127 `supabase/migrations/20261214180911_eo07a_klaviyo_send_day_dataset.sql`
- M128 `supabase/migrations/20261214182832_eo07a_klaviyo_click_product_binding.sql`
- M129 `supabase/migrations/20261214183420_eo07a_klaviyo_send_day_conversions.sql`
- M130 `supabase/migrations/20261215074929_eo07a_google_search_catalog_conversions.sql`
- M131 `supabase/migrations/20261216073602_eo07a_google_pmax_spend_asset_group.sql`
- M132 `supabase/migrations/20261216090017_eo07a_google_pmax_purchase_asset_group.sql`
- M133 `supabase/migrations/20261216130800_eo07a_google_pmax_click_asset_group.sql`
- M134 `supabase/migrations/20261216142154_eo07a_google_search_sold_product_channel.sql`
- M135 `supabase/migrations/20261216173000_eo07a_google_refresh_product_links.sql`
- M136 `supabase/migrations/20261216210000_eo07a_shopify_conversions_delivery_authority.sql`
- M137 `supabase/migrations/20261216230000_eo07a_klaviyo_product_intent.sql`
- M138 `supabase/migrations/20261218100000_eo07a_klaviyo_mobile_clicks.sql`
- M139 `supabase/migrations/20261218120000_eo07a_google_search_contribution.sql`
- M140 `supabase/migrations/20261218130000_eo07a_klaviyo_sale_product_proof.sql`
- M141 `supabase/migrations/20261218150000_eo07a_klaviyo_conversion_attribution.sql`
- M142 `supabase/migrations/20261218160000_eo07a_google_conversion_parent.sql`
- M143 `supabase/migrations/20261218170000_eo07a_google_conversion_titles.sql`
- M144 `supabase/migrations/20261218180000_eo07a_klaviyo_click_titles.sql`
- M145 `supabase/migrations/20261219184500_eo07a_google_verified_daily_facts.sql`
- M146 `supabase/migrations/20261220090000_eo07a_google_search_report_scope.sql`
- M147 `supabase/migrations/20261220110000_eo07a_google_search_before_report_limit.sql`
- M148 `supabase/migrations/20261220120000_eo07a_google_bound_refresh_checks.sql`
- M149 `supabase/migrations/20261220130000_eo07a_klaviyo_bound_refresh_checks.sql`
- M150 `supabase/migrations/20261220140000_eo07a_product_funnel.sql`
- M151 `supabase/migrations/20261221140000_eo07a_google_contribution_placements.sql`
- M152 `supabase/migrations/20261221150000_eo07a_google_contribution_labels.sql`
- M153 `supabase/migrations/20261221160000_eo07a_klaviyo_contribution_send_day.sql`
- M154 `supabase/migrations/20261222180000_eo07a_klaviyo_email_click_day.sql`
- M155 `supabase/migrations/20261222200000_eo07a_google_conversion_advertised_id.sql`

## Tablo oluşturma izleri

- app.workspaces M2:5
- shopify.installations M2:15
- shopify.installation_domain_history M2:43
- billing.workspace_subscriptions M5:5
- billing.workspace_entitlements M5:55
- billing.trial_ledger M5:75
- shopify.runtime_sessions M8:5
- privacy.webhook_claims M9:10
- privacy.deletion_runs M9:34
- privacy.deletion_manifests M9:67
- integrations.oauth_transactions M13:6
- integrations.oauth_pkce_envelopes M15:5
- integrations.provider_credential_envelopes M15:30
- integrations.provider_connections M17:7
- integrations.provider_accounts M17:37
- integrations.reporting_account_bindings M17:96
- integrations.provider_connection_lifecycle_events M19:54
- integrations.provider_authorization_handoffs M24:5
- integrations.klaviyo_email_spend_periods M33:7
- operations.refresh_control M40:20
- operations.refresh_runs M40:29
- operations.refresh_service_order M40:47
- operations.refresh_work_stops M41:7
- operations.refresh_work_progress M42:6
- operations.refresh_queue_control M43:7
- operations.refresh_queue_accounts M43:20
- operations.refresh_inventory_status M45:6
- operations.refresh_work_bindings M46:7
- operations.api_quota_policies M47:8
- operations.api_quota_operations M47:19
- operations.api_quota_bindings M47:24
- operations.api_quota_debits M47:31
- operations.refresh_quota_waits M48:7
- operations.api_quota_failure_domains M49:12
- operations.api_quota_failure_bindings M49:17
- operations.api_quota_stop_rules M49:22
- operations.api_quota_route_profiles M50:8
- operations.api_quota_routes M50:15
- operations.refresh_quota_contexts M51:7
- operations.api_quota_feedback M52:7
- operations.refresh_tick_control M54:7
- operations.shopify_order_queue_control M65:7
- operations.shopify_order_pending_ranges M65:17
- operations.shopify_order_work_reservations M66:26
- evidence.source_batches M72:10
- evidence.source_pages M72:16
- evidence.source_references M72:22
- identity.source_rule_versions M72:27
- identity.product_identity_mappings M72:33
- source.shopify_order_versions M72:41
- source.shopify_line_versions M72:47
- source.shopify_journey_versions M72:53
- source.provider_claim_versions M72:59
- evidence.source_reference_links M72:66
- privacy.source_worker_operations M89:5
- analytics.fx_rates M91:8
- analytics.pd_facts M91:32
- analytics.cpd_product_performance_facts M91:146
- analytics.cpd_product_sales_facts M91:244
- app.workspace_settings M94:8
- identity.google_report_product_links M104:8
- operations.refresh_historical_rereads M109:6
- operations.shopify_report_deliveries M113:6
- operations.shopify_report_snapshots M114:6

## Çağrı ve imza karşılaştırması

İmza | Son açık tanım M | Migration GRANT M | tools/sql GRANT | Uygulama konumu
---|---|---|---|---
analytics.cleanup_dataset_retention(uuid,bigint,bigint,uuid,text,bigint,integer,timestamptz,jsonb) | 93:278 | — | — | app/lib/database/dataset-retention.server.js:28
analytics.commit_dataset_empty_retention(jsonb,jsonb) | 93:127 | — | eo05b-dataset-role-extension.sql:7 adstable_google_source_runner + eo05b-dataset-role-extension.sql:20 adstable_meta_source_runner + eo05b-dataset-role-extension.sql:33 adstable_klaviyo_source_runner | app/lib/database/dataset-rpc.server.js:12 + app/lib/database/dataset-source-binding.server.js:53
analytics.commit_dataset_reconciliation(jsonb,jsonb,jsonb,timestamptz) | 97:258 | — | eo05d-reconciliation-role-extension.sql:7 adstable_google_source_runner,adstable_meta_source_runner,adstable_klaviyo_source_runner | app/lib/database/dataset-reconciliation.server.js:23 + app/lib/database/dataset-rpc.server.js:20
analytics.commit_dataset_storage(jsonb,jsonb) | 101:693 | — | eo05b-dataset-role-extension.sql:7 adstable_google_source_runner + eo05b-dataset-role-extension.sql:20 adstable_meta_source_runner + eo05b-dataset-role-extension.sql:33 adstable_klaviyo_source_runner | app/lib/database/dataset-rpc.server.js:10 + app/lib/database/dataset-storage.server.js:319
analytics.commit_scheduled_dataset_reconciliation(jsonb,jsonb,jsonb,timestamptz) | 99:8 | 99:91 adstable_refresh_dataset_runner | — | app/lib/database/dataset-rpc.server.js:23
analytics.commit_scheduled_meta_packaged_report(jsonb,jsonb,jsonb,timestamptz,jsonb) | 110:418 | 110:473 adstable_refresh_dataset_runner | — | app/lib/database/dataset-rpc.server.js:24
analytics.correct_google_staged_report_day(jsonb,jsonb,timestamptz,uuid,jsonb,jsonb) | 108:346 | 108:427 adstable_refresh_dataset_runner | — | app/lib/database/dataset-rpc.server.js:47
analytics.finish_google_daily_report_job(jsonb,text,bigint,uuid,text) | 109:164 | 102:741 adstable_refresh_dataset_runner | — | app/lib/database/dataset-rpc.server.js:52
analytics.finish_klaviyo_daily_report_job(jsonb,text,bigint,uuid,text) | 109:190 | 101:807 adstable_refresh_dataset_runner | — | app/lib/database/dataset-rpc.server.js:32
analytics.finish_scheduled_dataset_reconciliation(jsonb,text,bigint,uuid,text) | 109:135 | 99:91 adstable_refresh_dataset_runner | — | app/lib/database/dataset-rpc.server.js:28
analytics.inspect_dataset_empty_retention(jsonb,bigint,uuid) | 97:301 | — | eo05b-dataset-role-extension.sql:7 adstable_google_source_runner + eo05b-dataset-role-extension.sql:20 adstable_meta_source_runner + eo05b-dataset-role-extension.sql:33 adstable_klaviyo_source_runner | app/lib/database/dataset-rpc.server.js:13 + app/lib/database/dataset-source-binding.server.js:58
analytics.inspect_dataset_reconciliation(jsonb,uuid) | 110:144 | 99:91 adstable_refresh_dataset_runner | eo05d-reconciliation-role-extension.sql:7 adstable_google_source_runner,adstable_meta_source_runner,adstable_klaviyo_source_runner | app/lib/database/dataset-reconciliation.server.js:24 + app/lib/database/dataset-rpc.server.js:21
analytics.inspect_dataset_storage(jsonb,bigint,uuid) | 97:278 | — | eo05b-dataset-role-extension.sql:7 adstable_google_source_runner + eo05b-dataset-role-extension.sql:20 adstable_meta_source_runner + eo05b-dataset-role-extension.sql:33 adstable_klaviyo_source_runner | app/lib/database/dataset-rpc.server.js:11 + app/lib/database/dataset-storage.server.js:331
analytics.inspect_google_daily_report(jsonb,uuid) | 102:439 | 102:741 adstable_refresh_dataset_runner | — | app/lib/database/dataset-rpc.server.js:51
analytics.inspect_klaviyo_daily_report(jsonb,uuid) | 101:507 | 101:807 adstable_refresh_dataset_runner | — | app/lib/database/dataset-rpc.server.js:31
analytics.lookup_dataset_fx(text,text,date) | 94:103 | — | eo05b-dataset-role-extension.sql:7 adstable_google_source_runner + eo05b-dataset-role-extension.sql:20 adstable_meta_source_runner + eo05b-dataset-role-extension.sql:33 adstable_klaviyo_source_runner | app/lib/database/dataset-fx-resolver.server.js:38 + app/lib/database/dataset-rpc.server.js:15
analytics.publish_google_staged_report_day(jsonb,jsonb,timestamptz,uuid,jsonb,jsonb) | 102:669 | 102:741 adstable_refresh_dataset_runner | — | app/lib/database/dataset-rpc.server.js:46
analytics.publish_klaviyo_staged_report_day(jsonb,jsonb,timestamptz,uuid,jsonb,jsonb) | 101:542 | 101:807 adstable_refresh_dataset_runner | — | app/lib/database/dataset-rpc.server.js:30
analytics.read_closed_shopify_conversions(uuid,bigint,bigint,text,uuid,text,date,text,uuid,text,jsonb,text) | 136:28 | 136:113 adstable_shopify_conversions_runner | — | app/lib/reporting/shopify-conversions-delivery.server.js:15
analytics.read_conversions_facts(uuid,bigint,bigint,date,date,text) | 141:16 | 117:129 adstable_runtime + 118:314 adstable_runtime | — | app/lib/reporting/google-conversions-request.server.js:13
analytics.read_google_daily_product_links(jsonb,jsonb,timestamptz,jsonb) | 105:105 | 104:83 adstable_refresh_dataset_runner | — | app/lib/database/dataset-rpc.server.js:53
analytics.read_google_daily_product_mapping(jsonb,jsonb,timestamptz,bigint) | 105:137 | 104:83 adstable_refresh_dataset_runner | — | app/lib/database/dataset-rpc.server.js:54
analytics.read_meta_product_intent_facts(uuid,bigint,bigint,date,date) | 122:182 | 122:253 adstable_runtime | — | app/lib/reporting/meta-product-intent.server.js:6
analytics.read_product_funnel_facts(uuid,bigint,bigint,date,date,text) | 150:15* | 150:55 adstable_runtime | — | app/lib/reporting/product-funnel.server.js:244
analytics.read_report_sales_compare(uuid,bigint,bigint,text,date,date,date,date,text,text,text,text,text) | 107:8 | 107:112 adstable_runtime | — | app/lib/reporting/compare-request.server.js:10
analytics.read_shopify_report_dataset(uuid,bigint,bigint,text,text,uuid,text,date,text,uuid,text,jsonb,integer) | 146:7 | — | — | app/lib/reporting/shopify-product-funnel-delivery.server.js:13 + app/lib/reporting/shopify-report-dataset-loader.server.js:3
analytics.record_dataset_fx(jsonb) | 94:138 | — | eo05b-dataset-role-extension.sql:7 adstable_google_source_runner + eo05b-dataset-role-extension.sql:20 adstable_meta_source_runner + eo05b-dataset-role-extension.sql:33 adstable_klaviyo_source_runner | app/lib/database/dataset-rpc.server.js:16 + app/lib/database/dataset-storage.server.js:307
analytics.stage_google_daily_report_package(jsonb,jsonb,jsonb,timestamptz,integer,integer) | 102:154 | 102:741 adstable_refresh_dataset_runner | — | app/lib/database/dataset-rpc.server.js:45
analytics.stage_klaviyo_daily_report_package(jsonb,jsonb,jsonb,timestamptz,integer,integer) | 112:6 | 101:807 adstable_refresh_dataset_runner | — | app/lib/database/dataset-rpc.server.js:29
app.read_reporting_currency(jsonb) | 94:49 | — | eo05b-dataset-role-extension.sql:7 adstable_google_source_runner + eo05b-dataset-role-extension.sql:20 adstable_meta_source_runner + eo05b-dataset-role-extension.sql:33 adstable_klaviyo_source_runner | app/lib/database/dataset-rpc.server.js:14 + app/lib/database/reporting-currency.server.js:32
app.select_reporting_currency(jsonb,text,uuid) | 94:60 | — | — | app/lib/database/reporting-currency.server.js:43
billing.apply_shopify_app_pricing_snapshot(text,text,bigint,boolean,text,text,boolean,timestamptz,timestamptz,timestamptz,text[],text[],timestamptz,text) | 10:27 | 5:402 adstable_runtime + 10:294 adstable_runtime | — | app/lib/database/shopify-runtime-repositories.server.js:74
evidence.assert_source_owner(jsonb) | 72:126 | 99:91 adstable_refresh_dataset_runner + 135:39 adstable_google_report_link_runner | eo05b-dataset-role-extension.sql:7 adstable_google_source_runner + eo05b-dataset-role-extension.sql:20 adstable_meta_source_runner + eo05b-dataset-role-extension.sql:33 adstable_klaviyo_source_runner | app/lib/database/dataset-rpc.server.js:6 + app/lib/database/dataset-source-reader.server.js:31 + app/lib/database/maturity-store.server.js:55 + app/lib/database/maturity-store.server.js:85
evidence.begin_dataset_storage_operation(jsonb,uuid,uuid,text,timestamptz) | 95:27 | — | eo05b-dataset-role-extension.sql:7 adstable_google_source_runner + eo05b-dataset-role-extension.sql:20 adstable_meta_source_runner + eo05b-dataset-role-extension.sql:33 adstable_klaviyo_source_runner | app/lib/database/dataset-rpc.server.js:5 + app/lib/refresh/dataset-server.server.js:52
evidence.cleanup_source_retention(uuid,bigint,bigint,uuid,text,bigint,integer,timestamptz,jsonb) | 78:94 | — | — | app/lib/database/source-retention.server.js:30
evidence.commit_google_dataset_source(jsonb,uuid,integer,jsonb,jsonb) | 132:7 | — | eo05-google-dataset-source-role-extension.sql:18 adstable_google_source_runner | app/lib/database/google-source-postgres.server.js:28 + app/lib/database/source-evidence-store.server.js:295
evidence.commit_google_identity_source(jsonb,uuid,integer,jsonb,jsonb) | 74:7 | — | eo05-google-source-role-install.sql:63 adstable_google_source_runner | app/lib/database/google-source-postgres.server.js:18 + app/lib/database/source-evidence-store.server.js:296
evidence.commit_klaviyo_dataset_source(jsonb,uuid,integer,jsonb,jsonb) | 138:7 | — | eo05-klaviyo-source-role-install.sql:19 adstable_klaviyo_source_runner | app/lib/database/klaviyo-source-postgres.server.js:51 + app/lib/database/source-evidence-store.server.js:293
evidence.commit_klaviyo_identity_source(jsonb,uuid,integer,jsonb,jsonb) | 79:7 | — | — | app/lib/database/source-evidence-store.server.js:298
evidence.commit_maturity_decision(jsonb,jsonb,timestamptz) | 97:439 | — | — | app/lib/database/maturity-store.server.js:144
evidence.commit_meta_dataset_source(jsonb,uuid,integer,jsonb,jsonb) | 120:7 | — | eo05-meta-source-role-install.sql:19 adstable_meta_source_runner | app/lib/database/meta-source-postgres.server.js:51 + app/lib/database/source-evidence-store.server.js:294
evidence.commit_meta_identity_source(jsonb,uuid,integer,jsonb,jsonb) | 75:7 | — | — | app/lib/database/source-evidence-store.server.js:297
evidence.commit_shopify_order_source(jsonb,uuid,integer,jsonb,jsonb) | 73:8 | — | — | app/lib/database/source-evidence-store.server.js:299
evidence.commit_source_batch(jsonb,uuid,integer,jsonb) | 72:155 | — | — | app/lib/database/source-evidence-store.server.js:292
evidence.find_google_pmax_source_batches(jsonb,date,integer) | 90:13 | — | — | app/lib/database/google-pmax-history.server.js:7
evidence.inspect_source_retention(uuid,bigint,bigint,uuid) | 78:161 | — | — | app/lib/database/source-retention.server.js:45
evidence.read_dataset_source_context(jsonb,text,bigint,date,date) | 95:8 | 99:91 adstable_refresh_dataset_runner + 135:39 adstable_google_report_link_runner | eo05b-dataset-role-extension.sql:7 adstable_google_source_runner + eo05b-dataset-role-extension.sql:20 adstable_meta_source_runner + eo05b-dataset-role-extension.sql:33 adstable_klaviyo_source_runner | app/lib/database/dataset-rpc.server.js:3
evidence.read_klaviyo_click_history(jsonb,date,text,bigint) | 137:139 | 137:167 adstable_klaviyo_source_runner | — | app/lib/database/klaviyo-source-postgres.server.js:56
evidence.read_maturity_decision(jsonb,uuid) | 97:558 | — | — | app/lib/database/maturity-store.server.js:156
evidence.read_source_pages(jsonb,uuid,integer,bigint,integer) | 78:175 | 99:91 adstable_refresh_dataset_runner + 135:39 adstable_google_report_link_runner | eo05-google-dataset-source-role-extension.sql:18 adstable_google_source_runner + eo05-klaviyo-source-role-install.sql:18 adstable_klaviyo_source_runner + eo05-meta-source-role-install.sql:18 adstable_meta_source_runner + eo05b-dataset-role-extension.sql:7 adstable_google_source_runner + eo05b-dataset-role-extension.sql:20 adstable_meta_source_runner + eo05b-dataset-role-extension.sql:33 adstable_klaviyo_source_runner | app/lib/database/dataset-rpc.server.js:8 + app/lib/database/google-source-postgres.server.js:29 + app/lib/database/klaviyo-source-postgres.server.js:47 + app/lib/database/meta-source-postgres.server.js:47 + app/lib/database/source-evidence-store.server.js:327
evidence.read_source_receipt(jsonb,uuid,integer) | 72:145 | 99:91 adstable_refresh_dataset_runner + 135:39 adstable_google_report_link_runner | eo05-google-source-role-install.sql:64 adstable_google_source_runner + eo05-klaviyo-source-role-install.sql:17 adstable_klaviyo_source_runner + eo05-meta-source-role-install.sql:17 adstable_meta_source_runner + eo05b-dataset-role-extension.sql:7 adstable_google_source_runner + eo05b-dataset-role-extension.sql:20 adstable_meta_source_runner + eo05b-dataset-role-extension.sql:33 adstable_klaviyo_source_runner | app/lib/database/dataset-rpc.server.js:7 + app/lib/database/google-source-postgres.server.js:19 + app/lib/database/klaviyo-source-postgres.server.js:39 + app/lib/database/meta-source-postgres.server.js:39 + app/lib/database/source-evidence-store.server.js:319 + app/lib/database/google-source-postgres.server.js:20 + app/lib/database/klaviyo-source-postgres.server.js:43 + app/lib/database/meta-source-postgres.server.js:43 + app/lib/database/source-rule-store.server.js:85 + app/lib/database/verified-mapping-store.server.js:144
evidence.register_maturity_configuration(jsonb,uuid,jsonb,timestamptz) | 96:48 | — | — | app/lib/database/maturity-store.server.js:69
identity.commit_reviewed_source_rule(jsonb,uuid,jsonb) | 81:95 | — | eo05-google-source-role-install.sql:66 adstable_google_source_runner | app/lib/database/google-source-postgres.server.js:22 + app/lib/database/source-rule-store.server.js:75
identity.commit_verified_mapping(jsonb,uuid,jsonb) | 80:100 | — | eo05-google-source-role-install.sql:68 adstable_google_source_runner | app/lib/database/google-source-postgres.server.js:24 + app/lib/database/verified-mapping-store.server.js:137
identity.lookup_google_refresh_product_mapping(jsonb,jsonb) | 135:10 | 135:39 adstable_google_report_link_runner | — | app/lib/database/google-report-product-registration.server.js:7
identity.lookup_verified_mapping(jsonb,jsonb) | 80:152 | — | eo05-google-source-role-install.sql:69 adstable_google_source_runner | app/lib/database/google-source-postgres.server.js:25 + app/lib/database/verified-mapping-store.server.js:121
identity.mapping_review_state(jsonb,bigint,bigint,boolean) | 80:8 | — | eo05-google-source-role-install.sql:67 adstable_google_source_runner | app/lib/database/google-source-postgres.server.js:23 + app/lib/database/verified-mapping-store.server.js:121
identity.register_google_refresh_product_link(jsonb,jsonb,jsonb) | 135:22 | 135:39 adstable_google_report_link_runner | — | app/lib/database/google-report-product-registration.server.js:8
identity.register_google_report_product_link(jsonb,jsonb) | 105:22 | — | — | app/lib/database/google-report-product-registration.server.js:6
identity.source_rule_review_state(jsonb,bigint,jsonb) | 81:6 | — | eo05-google-source-role-install.sql:65 adstable_google_source_runner | app/lib/database/google-source-postgres.server.js:21 + app/lib/database/source-rule-store.server.js:41
integrations.append_klaviyo_spend_period(uuid,uuid,bigint,bigint,jsonb,numeric,timestamptz) | 34:16 | 33:496 adstable_runtime | — | app/lib/database/klaviyo-spend-repository.server.js:99
integrations.cancel_pending_provider_account_selection(uuid,uuid,bigint,text,bigint,timestamptz) | 31:291 | 30:468 adstable_runtime + 31:382 adstable_runtime | — | app/lib/database/google-account-selection-repository.server.js:123
integrations.claim_oauth_transaction(text,bytea,timestamptz) | 13:190 | 13:361 adstable_runtime | — | app/lib/database/oauth-transaction-repository.server.js:75
integrations.commit_google_identity_renewal(uuid,uuid,bigint,uuid,bigint,uuid,uuid,text[],timestamptz,bytea,bytea,bytea,smallint,timestamptz) | 63:17 | 63:98 adstable_runtime | — | app/lib/database/token-vault-repository.server.js:124
integrations.commit_google_refresh_renewal(uuid,uuid,bigint,uuid,bigint,uuid,uuid,text[],timestamptz,bytea,bytea,bytea,smallint,timestamptz,text,text,bigint,date,date,timestamptz) | 82:59 | 82:134 adstable_runtime | — | app/lib/database/token-vault-repository.server.js:136
integrations.commit_identity_oauth_credential(uuid,uuid,bigint,text,uuid,uuid,bigint,uuid,text[],jsonb,timestamptz,bytea,bytea,bytea,smallint,timestamptz) | 71:19 | 62:131 adstable_runtime | — | app/lib/database/token-vault-repository.server.js:155
integrations.complete_klaviyo_setup_with_spend(uuid,uuid,bigint,bigint,jsonb,numeric,timestamptz) | 36:7 | 33:493 adstable_runtime + 35:170 adstable_runtime + 36:169 adstable_runtime | — | app/lib/database/klaviyo-spend-repository.server.js:79
integrations.complete_oauth_transaction(uuid,text,text,timestamptz) | 13:270 | 13:363 adstable_runtime | — | app/lib/database/oauth-transaction-repository.server.js:97
integrations.complete_pending_provider_account_selection(uuid,uuid,bigint,text,bigint,jsonb,timestamptz) | 32:53 | 30:465 adstable_runtime + 31:379 adstable_runtime | — | app/lib/database/google-account-selection-repository.server.js:96 + app/lib/database/meta-account-selection-repository.server.js:93
integrations.complete_pending_reporting_account_selection(uuid,uuid,bigint,text,bigint,text,timestamptz) | 32:300 | 32:438 adstable_runtime | — | app/lib/database/google-account-selection-repository.server.js:110 + app/lib/database/meta-account-selection-repository.server.js:106
integrations.correct_klaviyo_spend_period(uuid,uuid,bigint,uuid,bigint,numeric) | 34:133 | 34:310 adstable_runtime | — | app/lib/database/klaviyo-spend-repository.server.js:114
integrations.create_oauth_transaction(uuid,bigint,text,bytea,bytea,text,timestamptz) | 13:79 | 13:356 adstable_runtime | — | app/lib/database/oauth-transaction-repository.server.js:30
integrations.delete_oauth_pkce_envelope(uuid,uuid,bigint,text) | 15:243 | 15:426 adstable_runtime | — | app/lib/database/token-vault-repository.server.js:112
integrations.delete_provider_credential_envelope(uuid,uuid,bigint,text) | 15:365 | 15:435 adstable_runtime | — | app/lib/database/token-vault-repository.server.js:212
integrations.establish_provider_account_authority(uuid,uuid,bigint,text,uuid,text[],jsonb,text,timestamptz) | 17:148 | 17:580 adstable_runtime | — | app/lib/database/provider-account-authority-repository.server.js:60
integrations.finalize_provider_disconnect(uuid,uuid,uuid,bigint,text,bigint,text,text,timestamptz) | 38:32 | 19:774 adstable_runtime | — | app/lib/database/provider-connection-lifecycle-repository.server.js:94
integrations.invalidate_oauth_transaction(uuid,text,timestamptz) | 13:310 | 13:365 adstable_runtime | — | app/lib/database/oauth-transaction-repository.server.js:111
integrations.load_klaviyo_spend_configuration(uuid,bigint) | 34:246 | 33:502 adstable_runtime | — | app/lib/database/klaviyo-spend-repository.server.js:126
integrations.load_pending_klaviyo_account_selection(uuid,bigint) | 37:45 | 37:91 adstable_runtime | — | app/lib/database/klaviyo-setup-repository.server.js:57
integrations.load_pending_provider_account_selection(uuid,bigint,text) | 32:17 | 30:462 adstable_runtime | — | app/lib/database/google-account-selection-repository.server.js:78 + app/lib/database/meta-account-selection-repository.server.js:75
integrations.load_pending_reporting_account_selection(uuid,bigint,text) | 32:240 | 32:435 adstable_runtime | — | app/lib/database/google-account-selection-repository.server.js:87 + app/lib/database/meta-account-selection-repository.server.js:84
integrations.load_provider_account_authority(uuid,bigint,text) | 19:100 | 17:586 adstable_runtime | — | app/lib/database/provider-account-authority-repository.server.js:115
integrations.load_provider_connection_lifecycle(uuid,uuid,bigint,text) | 19:168 | 19:765 adstable_runtime | — | app/lib/database/provider-connection-lifecycle-repository.server.js:49
integrations.load_provider_connection_lifecycle_by_owner(uuid,bigint,text) | 37:7 | 37:87 adstable_runtime | — | app/lib/database/provider-connection-lifecycle-repository.server.js:36
integrations.load_provider_credential_envelope(uuid,uuid,bigint,text) | 15:321 | 15:432 adstable_runtime | — | app/lib/database/token-vault-repository.server.js:199
integrations.load_provider_identity_authority(uuid,bigint,text,text,text) | 61:7 | 61:31 adstable_runtime,adstable_refresh_coordinator | eo05-google-source-role-install.sql:54 adstable_google_source_runner + eo05-klaviyo-source-role-install.sql:9 adstable_klaviyo_source_runner + eo05-meta-source-role-install.sql:9 adstable_meta_source_runner | app/lib/database/google-source-postgres.server.js:9 + app/lib/database/identity-authority-repository.server.js:6 + app/lib/database/klaviyo-source-postgres.server.js:7 + app/lib/database/meta-source-postgres.server.js:7
integrations.mark_oauth_transaction_redirected(uuid,timestamptz) | 13:159 | 13:359 adstable_runtime | — | app/lib/database/oauth-transaction-repository.server.js:61
integrations.read_google_identity_renewal(uuid,uuid,bigint) | 63:69 | 63:98 adstable_runtime | — | app/lib/database/token-vault-repository.server.js:149
integrations.read_identity_oauth_commit(uuid,uuid,bigint,text) | 62:105 | 62:131 adstable_runtime | — | app/lib/database/token-vault-repository.server.js:167
integrations.reconnect_provider_connection(uuid,uuid,uuid,bigint,text,bigint,uuid,text[],jsonb,text,timestamptz) | 23:353 | 19:777 adstable_runtime | — | app/lib/database/provider-connection-lifecycle-repository.server.js:108
integrations.renew_provider_connection_credential(uuid,uuid,uuid,bigint,text,bigint,uuid,uuid,text[],timestamptz) | 23:123 | 19:771 adstable_runtime | — | app/lib/database/provider-connection-lifecycle-repository.server.js:79
integrations.select_reporting_account(uuid,uuid,bigint,text,text,timestamptz) | 17:391 | 17:583 adstable_runtime | — | app/lib/database/provider-account-authority-repository.server.js:91
integrations.stage_provider_account_selection(uuid,uuid,bigint,text,uuid,text[],timestamptz) | 31:7 | 30:459 adstable_runtime + 31:376 adstable_runtime | — | app/lib/database/google-account-selection-repository.server.js:65 + app/lib/database/klaviyo-setup-repository.server.js:44 + app/lib/database/meta-account-selection-repository.server.js:62
integrations.store_oauth_pkce_envelope(uuid,uuid,bigint,text,bytea,bytea,bytea,smallint,timestamptz) | 15:110 | 15:420 adstable_runtime | — | app/lib/database/token-vault-repository.server.js:75
integrations.store_provider_credential_envelope(uuid,uuid,bigint,text,text,bytea,bytea,bytea,smallint,timestamptz) | 15:265 | 15:429 adstable_runtime | — | app/lib/database/token-vault-repository.server.js:174
integrations.take_oauth_pkce_envelope(uuid,uuid,bigint,text,timestamptz) | 15:170 | 15:423 adstable_runtime | — | app/lib/database/token-vault-repository.server.js:99
integrations.token_vault_runtime_guard(smallint) | 15:74 | 15:418 adstable_runtime | — | app/lib/database/token-vault-repository.server.js:54
integrations.transition_provider_connection_lifecycle(uuid,uuid,uuid,bigint,text,bigint,text,text,text,timestamptz) | 23:4 | 19:768 adstable_runtime | — | app/lib/database/provider-connection-lifecycle-repository.server.js:65
operations.advance_refresh_work_stage(uuid,bigint,text,text,text,bigint,text,text,bigint,bigint,date,date) | 46:146 | 42:83 adstable_refresh_coordinator + 46:166 adstable_refresh_coordinator | — | app/lib/database/google-acceptance-coordinator-postgres.server.js:20 + app/lib/database/klaviyo-raw-coordinator-postgres.server.js:20 + app/lib/database/meta-raw-coordinator-postgres.server.js:20 + app/lib/database/refresh-work-repository.server.js:103
operations.apply_refresh_entitlement_snapshot(uuid,bigint,text,text,text,bigint,jsonb) | 44:36 | 44:79 adstable_refresh_coordinator | — | app/lib/database/google-acceptance-coordinator-postgres.server.js:32 + app/lib/database/klaviyo-raw-coordinator-postgres.server.js:32 + app/lib/database/meta-raw-coordinator-postgres.server.js:32 + app/lib/database/refresh-work-repository.server.js:83
operations.check_refresh_queue_from_authority(bigint) | 45:96 | 45:131 adstable_refresh_coordinator | — | app/lib/database/refresh-work-repository.server.js:74
operations.check_refresh_queue_on_tick(uuid) | 54:25 | 54:57 adstable_refresh_coordinator + 56:10 adstable_refresh_queue_runner | — | app/lib/database/refresh-queue-postgres.server.js:5 + app/lib/database/refresh-work-repository.server.js:27
operations.cleanup_shared_api_quota(integer) | 47:135 | 47:149 adstable_refresh_coordinator | — | app/lib/database/shared-quota-repository.server.js:66
operations.commit_klaviyo_raw_preflight_with_deadline(bigint,bigint,jsonb,jsonb,jsonb,uuid,bigint) | 86:8 | 86:57 adstable_refresh_coordinator | — | app/lib/database/klaviyo-raw-coordinator-postgres.server.js:12 + app/lib/database/refresh-work-repository.server.js:64
operations.commit_meta_raw_preflight_with_deadline(bigint,bigint,jsonb,jsonb,jsonb,uuid,bigint) | 85:8 | 85:57 adstable_refresh_coordinator | — | app/lib/database/meta-raw-coordinator-postgres.server.js:12 + app/lib/database/refresh-work-repository.server.js:57
operations.commit_refresh_admissions(bigint,jsonb) | 66:98 | 40:200 adstable_refresh_coordinator + 41:207 adstable_refresh_coordinator | — | app/lib/database/refresh-work-repository.server.js:129
operations.commit_refresh_preflight_with_deadline(bigint,bigint,jsonb,jsonb,jsonb,text,bigint) | 55:10 | 55:97 adstable_refresh_coordinator | — | app/lib/database/google-acceptance-coordinator-postgres.server.js:12 + app/lib/database/refresh-work-repository.server.js:50
operations.commit_refresh_queue_check(bigint,jsonb) | 43:63 | 43:163 adstable_refresh_coordinator | — | app/lib/database/refresh-work-repository.server.js:96
operations.defer_refresh_quota_wait(uuid,bigint,text,text,text,bigint,date,date,text) | 48:24 | 48:95 adstable_refresh_coordinator | — | app/lib/database/refresh-work-repository.server.js:39
operations.enqueue_shopify_order_range(bigint,uuid,bigint,text,text,text,timestamptz,timestamptz,boolean,integer,bigint,bigint,jsonb,jsonb) | 65:87 | 65:165 adstable_refresh_coordinator | — | app/lib/database/shopify-order-queue-repository.server.js:11
operations.finish_refresh_work(uuid,bigint,text,text,text,bigint,text) | 42:68 | 40:200 adstable_refresh_coordinator + 41:207 adstable_refresh_coordinator | — | app/lib/database/google-acceptance-coordinator-postgres.server.js:52 + app/lib/database/klaviyo-raw-coordinator-postgres.server.js:52 + app/lib/database/meta-raw-coordinator-postgres.server.js:52 + app/lib/database/refresh-work-repository.server.js:133
operations.load_refresh_bound_authority(uuid,bigint,text,text,text,bigint,date,date) | 46:133 | 46:166 adstable_refresh_coordinator | — | app/lib/database/google-acceptance-coordinator-postgres.server.js:16 + app/lib/database/klaviyo-raw-coordinator-postgres.server.js:16 + app/lib/database/meta-raw-coordinator-postgres.server.js:16 + app/lib/database/refresh-work-repository.server.js:69
operations.load_refresh_entitlement_installation(uuid,bigint,text,text,text,bigint) | 44:6 | 44:79 adstable_refresh_coordinator | — | app/lib/database/google-acceptance-coordinator-postgres.server.js:28 + app/lib/database/klaviyo-raw-coordinator-postgres.server.js:28 + app/lib/database/meta-raw-coordinator-postgres.server.js:28 + app/lib/database/refresh-work-repository.server.js:80
operations.load_refresh_quota_context(uuid,bigint,text,text,text,bigint,date,date,text,timestamptz) | 60:49 | 51:61 adstable_refresh_coordinator + 57:57 adstable_refresh_coordinator + 60:73 adstable_refresh_coordinator | eo05-google-source-role-install.sql:55 adstable_google_source_runner + eo05-klaviyo-source-role-install.sql:10 adstable_klaviyo_source_runner + eo05-meta-source-role-install.sql:10 adstable_meta_source_runner | app/lib/database/google-acceptance-coordinator-postgres.server.js:40 + app/lib/database/google-source-postgres.server.js:10 + app/lib/database/klaviyo-raw-coordinator-postgres.server.js:40 + app/lib/database/klaviyo-source-postgres.server.js:11 + app/lib/database/meta-raw-coordinator-postgres.server.js:40 + app/lib/database/meta-source-postgres.server.js:11 + app/lib/database/refresh-work-repository.server.js:33
operations.read_refresh_observation(jsonb,date,text) | 98:17 | — | — | app/lib/refresh/observability.server.js:12
operations.read_refresh_work_stage(uuid,bigint,text,text,text,bigint) | 42:51 | 42:83 adstable_refresh_coordinator | — | app/lib/database/refresh-work-repository.server.js:107
operations.read_refresh_work_stop(uuid,bigint,text,text,text) | 41:120 | 41:207 adstable_refresh_coordinator | — | app/lib/database/refresh-work-repository.server.js:114
operations.read_shopify_order_pending_range(bigint,uuid,bigint,text,text,text) | 65:150 | 65:165 adstable_refresh_coordinator | — | app/lib/database/shopify-order-queue-repository.server.js:16
operations.read_shopify_order_queue_admission(bigint,uuid,bigint,text,text) | 65:72 | 65:165 adstable_refresh_coordinator | — | app/lib/database/shopify-order-queue-repository.server.js:10
operations.read_shopify_order_reconciliation(uuid) | 70:91 | 70:139 adstable_refresh_coordinator | — | app/lib/refresh/shopify-order-reconciliation.server.js:43
operations.read_shopify_order_work_reservation(bigint,uuid,bigint,text,text,text,uuid) | 66:148 | 66:176 adstable_refresh_coordinator | — | app/lib/refresh/shopify-order-work-reservation.server.js:61
operations.reconcile_shopify_order_work(uuid,bigint,text,uuid) | 70:99 | 70:139 adstable_refresh_coordinator | — | app/lib/refresh/shopify-order-reconciliation.server.js:53
operations.record_refresh_work_stop(uuid,bigint,text,text,text,bigint,text,bigint) | 41:66 | 41:207 adstable_refresh_coordinator | — | app/lib/database/google-acceptance-coordinator-postgres.server.js:48 + app/lib/database/klaviyo-raw-coordinator-postgres.server.js:48 + app/lib/database/meta-raw-coordinator-postgres.server.js:48 + app/lib/database/refresh-work-repository.server.js:111
operations.record_shared_api_quota_feedback(text,uuid,jsonb) | 52:20 | 52:100 adstable_refresh_coordinator | eo05-google-source-role-install.sql:61 adstable_google_source_runner + eo05-klaviyo-source-role-install.sql:15 adstable_klaviyo_source_runner + eo05-meta-source-role-install.sql:15 adstable_meta_source_runner | app/lib/database/google-acceptance-coordinator-postgres.server.js:72 + app/lib/database/google-source-postgres.server.js:16 + app/lib/database/klaviyo-raw-coordinator-postgres.server.js:72 + app/lib/database/klaviyo-source-postgres.server.js:31 + app/lib/database/meta-raw-coordinator-postgres.server.js:72 + app/lib/database/meta-source-postgres.server.js:31 + app/lib/database/shared-quota-repository.server.js:33
operations.record_shopify_admin_quota_feedback(text,uuid,jsonb) | 59:7 | 59:83 adstable_refresh_coordinator | eo05-google-source-role-install.sql:62 adstable_google_source_runner + eo05-klaviyo-source-role-install.sql:16 adstable_klaviyo_source_runner + eo05-meta-source-role-install.sql:16 adstable_meta_source_runner | app/lib/database/google-source-postgres.server.js:17 + app/lib/database/klaviyo-source-postgres.server.js:35 + app/lib/database/meta-source-postgres.server.js:35 + app/lib/database/shared-quota-repository.server.js:26
operations.refresh_claim_is_current(uuid,bigint,text,text,text,bigint) | 55:36 | 41:207 adstable_refresh_coordinator + 46:166 adstable_refresh_coordinator + 55:97 adstable_refresh_coordinator | — | app/lib/database/google-acceptance-coordinator-postgres.server.js:24 + app/lib/database/klaviyo-raw-coordinator-postgres.server.js:24 + app/lib/database/meta-raw-coordinator-postgres.server.js:24 + app/lib/database/refresh-work-repository.server.js:118
operations.refresh_entitlement_is_current(uuid,bigint,text,text,text,bigint,timestamptz) | 44:17 | 44:79 adstable_refresh_coordinator | — | app/lib/database/google-acceptance-coordinator-postgres.server.js:36 + app/lib/database/klaviyo-raw-coordinator-postgres.server.js:36 + app/lib/database/meta-raw-coordinator-postgres.server.js:36 + app/lib/database/refresh-work-repository.server.js:88
operations.release_shopify_order_work(bigint,uuid,bigint,text,text,text,uuid,bigint) | 67:32 | 66:176 adstable_refresh_coordinator + 67:153 adstable_refresh_coordinator | — | app/lib/refresh/shopify-order-work-reservation.server.js:71
operations.reserve_next_shopify_order_work(uuid,integer,uuid[]) | 69:15 | 69:73 adstable_refresh_coordinator | — | app/lib/refresh/shopify-order-work-reservation.server.js:35
operations.reserve_shared_api_quota(text,uuid,text) | 58:37 | 47:149 adstable_refresh_coordinator + 49:107 adstable_refresh_coordinator + 50:93 adstable_refresh_coordinator + 52:100 adstable_refresh_coordinator + 58:70 adstable_refresh_coordinator | eo05-google-source-role-install.sql:57 adstable_google_source_runner + eo05-klaviyo-source-role-install.sql:12 adstable_klaviyo_source_runner + eo05-meta-source-role-install.sql:12 adstable_meta_source_runner | app/lib/database/google-acceptance-coordinator-postgres.server.js:60 + app/lib/database/google-source-postgres.server.js:12 + app/lib/database/klaviyo-raw-coordinator-postgres.server.js:60 + app/lib/database/klaviyo-source-postgres.server.js:19 + app/lib/database/meta-raw-coordinator-postgres.server.js:60 + app/lib/database/meta-source-postgres.server.js:19 + app/lib/database/shared-quota-repository.server.js:44
operations.reserve_shopify_order_work(bigint,uuid,bigint,text,text,text,uuid) | 66:110 | 66:176 adstable_refresh_coordinator | — | app/lib/refresh/shopify-order-work-reservation.server.js:53
operations.resolve_refresh_work_stop(uuid,bigint,text,text,text,bigint) | 41:128 | 41:207 adstable_refresh_coordinator | — | app/lib/database/refresh-work-repository.server.js:123
operations.resolve_shared_api_quota_route(text,text,text) | 50:54 | 50:93 adstable_refresh_coordinator | eo05-google-source-role-install.sql:56 adstable_google_source_runner + eo05-klaviyo-source-role-install.sql:11 adstable_klaviyo_source_runner + eo05-meta-source-role-install.sql:11 adstable_meta_source_runner | app/lib/database/google-acceptance-coordinator-postgres.server.js:56 + app/lib/database/google-source-postgres.server.js:11 + app/lib/database/klaviyo-raw-coordinator-postgres.server.js:56 + app/lib/database/klaviyo-source-postgres.server.js:15 + app/lib/database/meta-raw-coordinator-postgres.server.js:56 + app/lib/database/meta-source-postgres.server.js:15 + app/lib/database/shared-quota-repository.server.js:38
operations.settle_shared_api_quota(text,uuid) | 47:109 | 47:149 adstable_refresh_coordinator | eo05-google-source-role-install.sql:60 adstable_google_source_runner + eo05-klaviyo-source-role-install.sql:14 adstable_klaviyo_source_runner + eo05-meta-source-role-install.sql:14 adstable_meta_source_runner | app/lib/database/google-acceptance-coordinator-postgres.server.js:68 + app/lib/database/google-source-postgres.server.js:15 + app/lib/database/klaviyo-raw-coordinator-postgres.server.js:68 + app/lib/database/klaviyo-source-postgres.server.js:27 + app/lib/database/meta-raw-coordinator-postgres.server.js:68 + app/lib/database/meta-source-postgres.server.js:27 + app/lib/database/shared-quota-repository.server.js:62
operations.stop_shared_api_quota_google_observed(text,uuid,text,text) | 53:13 | 53:33 adstable_refresh_coordinator | eo05-google-source-role-install.sql:59 adstable_google_source_runner | app/lib/database/google-source-postgres.server.js:14 + app/lib/database/shared-quota-repository.server.js:55
operations.stop_shared_api_quota_scoped(text,uuid,boolean,boolean,text) | 59:59 | 49:107 adstable_refresh_coordinator + 59:83 adstable_refresh_coordinator | eo05-google-source-role-install.sql:58 adstable_google_source_runner + eo05-klaviyo-source-role-install.sql:13 adstable_klaviyo_source_runner + eo05-meta-source-role-install.sql:13 adstable_meta_source_runner | app/lib/database/google-acceptance-coordinator-postgres.server.js:64 + app/lib/database/google-source-postgres.server.js:13 + app/lib/database/klaviyo-raw-coordinator-postgres.server.js:64 + app/lib/database/klaviyo-source-postgres.server.js:23 + app/lib/database/meta-raw-coordinator-postgres.server.js:64 + app/lib/database/meta-source-postgres.server.js:23 + app/lib/database/shared-quota-repository.server.js:57
privacy.complete_customer_source_run(uuid,text,jsonb,text) | 91:636 | — | — | app/lib/database/customer-source-privacy.server.js:128 + app/lib/privacy/customer-source-worker.server.js:39
privacy.complete_customer_source_work(uuid,text,jsonb) | 89:91 | — | eo05-privacy-source-role-install.sql:8 adstable_privacy_source_runner | app/lib/database/privacy-source-postgres.server.js:14
privacy.customer_source_run_kind(uuid) | 88:71 | — | — | app/lib/privacy/customer-source-worker.server.js:37 + app/lib/shopify/privacy-lifecycle.server.js:68
privacy.customer_source_snapshot(uuid) | 77:33 | — | — | app/lib/database/customer-source-privacy.server.js:19 + app/lib/privacy/customer-source-worker.server.js:38
privacy.execute_deletion_run(uuid) | 72:329 | 9:615 adstable_runtime | — | app/lib/database/privacy-lifecycle-repository.server.js:78
privacy.hold_customer_source_work(uuid,text) | 89:105 | — | eo05-privacy-source-role-install.sql:8 adstable_privacy_source_runner | app/lib/database/privacy-source-postgres.server.js:18
privacy.inspect_customer_source_work(uuid) | 89:24 | — | eo05-privacy-source-role-install.sql:8 adstable_privacy_source_runner | app/lib/database/privacy-source-postgres.server.js:22
privacy.request_workspace_deletion(text,text,text,bigint,bytea,timestamptz) | 9:370 | 9:612 adstable_runtime | — | app/lib/database/privacy-lifecycle-repository.server.js:58
privacy.reserve_customer_source_work(uuid,timestamptz) | 89:32 | — | eo05-privacy-source-role-install.sql:8 adstable_privacy_source_runner | app/lib/database/privacy-source-postgres.server.js:6
privacy.worker_customer_source_snapshot(uuid) | 89:81 | — | eo05-privacy-source-role-install.sql:8 adstable_privacy_source_runner | app/lib/database/privacy-source-postgres.server.js:10
shopify.bootstrap_installation(text,text,bytea,timestamptz) | 9:110 | 9:607 adstable_runtime | — | app/lib/database/shopify-runtime-repositories.server.js:52
shopify.delete_runtime_session(text) | 8:126 | 8:200 adstable_runtime | — | app/lib/database/shopify-session-repository.server.js:70
shopify.delete_runtime_sessions(text[]) | 8:139 | 8:202 adstable_runtime | — | app/lib/database/shopify-session-repository.server.js:81
shopify.find_runtime_sessions_by_shop(text) | 8:156 | 8:204 adstable_runtime | — | app/lib/database/shopify-session-repository.server.js:91
shopify.load_active_installation_owner(uuid,bigint,text,text) | 64:5 | 64:14 adstable_runtime | — | app/lib/database/shopify-installation-owner-repository.server.js:8
shopify.load_runtime_session(text) | 8:100 | 8:198 adstable_runtime | — | app/lib/database/shopify-session-repository.server.js:58
shopify.resolve_active_installation(text,text) | 2:212 | 2:242 adstable_runtime | — | app/lib/database/shopify-runtime-repositories.server.js:31
shopify.resolve_active_installation_callback_return(uuid,bigint) | 30:427 | 26:131 adstable_runtime + 30:471 adstable_runtime | — | app/lib/database/google-account-selection-repository.server.js:136 + app/lib/database/klaviyo-setup-repository.server.js:66 + app/lib/database/meta-account-selection-repository.server.js:119
shopify.store_runtime_session(text,text,bytea,bytea,bytea,smallint,timestamptz) | 8:40 | 8:196 adstable_runtime | — | app/lib/database/shopify-session-repository.server.js:37

## DROP ve RENAME kaynakları

- billing.apply_shopify_app_pricing_snapshot(text,text,bigint,boolean,text,text,boolean,timestamptz,timestamptz,timestamptz,text[],text[],timestamptz,text) M10:16
- billing.resolve_workspace_entitlement(text,text,bigint,timestamptz) M10:20
- integrations.cancel_provider_authorization_handoff(uuid,uuid,bigint,text,timestamptz) M38:144
- integrations.consume_provider_authorization_handoff(uuid,uuid,uuid,bigint,text,text[],jsonb,text,timestamptz,timestamptz) M38:145
- integrations.create_provider_authorization_handoff(uuid,uuid,bigint,text,uuid,timestamptz) M38:146
- integrations.expire_provider_authorization_handoffs(timestamptz,integer) M38:147
- integrations.load_current_provider_authorization_handoff(uuid,bigint,text,timestamptz) M38:148
- integrations.load_provider_authorization_handoff(uuid,uuid,bigint,text,timestamptz) M38:149
- operations.read_refresh_admission_snapshot() M41:153
- operations.commit_refresh_admissions(bigint,jsonb) M41:166
- operations.finish_refresh_work(uuid,bigint,text,text,text,bigint,text) M41:191
- operations.refresh_stop_classification(text) M42:58
- operations.refresh_claim_is_current(uuid,bigint,text,text,text,bigint) M46:120
- operations.advance_refresh_work_stage(uuid,bigint,text,text,text,bigint,text,text,bigint,bigint,date,date) M46:142
- operations.reserve_shared_api_quota(text,uuid,text) M49:41
- operations.reserve_shared_api_quota(text,uuid,text) M50:62
- operations.reserve_shared_api_quota(text,uuid,text) M52:68
- operations.refresh_claim_is_current(uuid,bigint,text,text,text,bigint) M55:33
- operations.refresh_stop_classification(text) M55:48
- operations.reserve_shared_api_quota(text,uuid,text) M58:34
- operations.stop_shared_api_quota_scoped(text,uuid,boolean,boolean,text) M59:56
- operations.load_refresh_quota_context(uuid,bigint,text,text,text,bigint,date,date,text,timestamptz) M60:45
- operations.read_refresh_admission_snapshot() M66:85
- operations.commit_refresh_admissions(bigint,jsonb) M66:96
- operations.release_shopify_order_work(bigint,uuid,bigint,text,text,text,uuid,bigint) M67:29

## Doğrudan pg_get_functiondef sabit hedefleri

- analytics.read_conversions_facts M142:9, M143:35, M144:39, M147:9, M150:10, M154:8, M155:10
- analytics.validate_dataset_fact M143:8, M144:8, M145:9, M151:8
- operations.load_refresh_quota_context_before_merchant M148:122
- operations.refresh_preflight_source M149:10
- operations.refresh_claim_is_current_before_deadline M149:11
- analytics.assert_report_source_context M149:38
- analytics._commit_dataset_reconciliation M149:39
- analytics.read_shopify_report_dataset M151:29, M152:9, M153:8