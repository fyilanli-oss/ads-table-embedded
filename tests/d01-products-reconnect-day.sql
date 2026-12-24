-- A09.28 V1. Only the time of reconnection matters, even after a ten-day gap.
do $$
begin
  if operations.products_reconnect_day('2026-12-11 19:00+03','Europe/Istanbul') is distinct from date '2026-12-10'
    or operations.products_reconnect_day('2026-12-10 22:00+00','Europe/Istanbul') is distinct from date '2026-12-10'
    or operations.products_reconnect_day('2026-12-10 22:00+00','America/New_York') is distinct from date '2026-12-09'
    or operations.products_reconnect_day('2026-03-09 00:30-04','America/New_York') is distinct from date '2026-03-08'
  then raise exception 'RECONNECT_CALENDAR_DAY_INVALID'; end if;
end $$;
