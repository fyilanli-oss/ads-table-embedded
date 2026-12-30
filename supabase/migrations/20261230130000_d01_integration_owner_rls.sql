begin;
set local role adstable_owner;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

-- Preserve the existing owner path for integration routines under forced RLS.
create policy google_merchant_setup_owner on integrations.google_merchant_setup
  for all to adstable_owner using (true) with check (true);
alter table integrations.google_merchant_setup force row level security;

create policy google_merchant_bindings_owner on integrations.google_merchant_bindings
  for all to adstable_owner using (true) with check (true);
alter table integrations.google_merchant_bindings force row level security;

create policy klaviyo_email_spend_history_owner on integrations.klaviyo_email_spend_history
  for all to adstable_owner using (true) with check (true);
alter table integrations.klaviyo_email_spend_history force row level security;
commit;
