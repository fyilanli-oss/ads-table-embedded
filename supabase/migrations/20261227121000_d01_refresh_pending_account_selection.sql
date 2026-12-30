begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
set local role adstable_owner;

-- A connection awaiting setup must not roll back inventory for ready accounts.
alter table operations.refresh_inventory_status
  drop constraint refresh_inventory_status_reason_check,
  add constraint refresh_inventory_status_reason_check check(reason in ('ready_for_entitlement_check','workspace_inactive','installation_missing','installation_inactive',
    'not_connected','pending_account_selection','reauthorization_required','disconnect_pending','disconnected','reporting_account_required','account_ambiguous',
    'account_invalid','credential_unavailable','scope_missing','metadata_missing','future_source'));

commit;
