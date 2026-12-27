begin;
set local role adstable_owner;
set local lock_timeout='5s';

alter table integrations.google_merchant_bindings
 drop constraint google_merchant_bindings_refresh_warning_check,
 add constraint google_merchant_bindings_refresh_warning_check
 check (refresh_warning in ('merchant_target_not_linked','merchant_quota_missing','merchant_products_access_denied'));

commit;
