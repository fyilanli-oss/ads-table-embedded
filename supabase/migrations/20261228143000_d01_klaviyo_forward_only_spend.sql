begin;
set local role adstable_owner;

-- Retain all historical spend periods and revisions. Close both legacy entry points.
revoke execute on function integrations.correct_klaviyo_spend_period(
  uuid, uuid, bigint, date, bigint, numeric
) from adstable_runtime;
revoke execute on function integrations.correct_klaviyo_spend_period(
  uuid, uuid, bigint, uuid, bigint, numeric
) from adstable_runtime;

commit;
