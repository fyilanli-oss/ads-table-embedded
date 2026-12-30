begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
set local role adstable_owner;

-- Reuse the verified Admin installation context. OAuth is request-based, never GraphQL points.
-- No enabled route, numerical policy, grant or credential is created here.
alter table operations.api_quota_operations
  drop constraint api_quota_operations_provider_check,
  add constraint api_quota_operations_provider_check
    check(provider in ('shopify_partner','shopify_admin','shopify_oauth','meta','google_ads','klaviyo'));
alter table operations.api_quota_policies
  drop constraint api_quota_policies_provider_check,
  add constraint api_quota_policies_provider_check
    check(provider in ('shopify_partner','shopify_admin','shopify_oauth','meta','google_ads','klaviyo'));
alter table operations.api_quota_failure_domains
  drop constraint api_quota_failure_domains_provider_check,
  add constraint api_quota_failure_domains_provider_check
    check(provider in ('shopify_partner','shopify_admin','shopify_oauth','meta','google_ads','klaviyo'));
alter table operations.api_quota_operations add constraint api_quota_oauth_route_required
  check(provider <> 'shopify_oauth' or route_required);
commit;
