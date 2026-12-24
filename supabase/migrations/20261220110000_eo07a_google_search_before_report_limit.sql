-- Search stays in the source and Dataset. Both daily delivery and period reads
-- must exclude it BEFORE the existing 20,001-row overflow checks.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
set local role adstable_owner;
do $migration$
declare
  ddl text := pg_catalog.pg_get_functiondef('analytics.read_conversions_facts(uuid,bigint,bigint,date,date,text)'::regprocedure);
  relation_name text;
  original text;
begin
  foreach relation_name in array array['facts_for_report','intent_for_report'] loop
    original := 'select * from ' || relation_name || ' limit 20001';
    if array_length(string_to_array(ddl,original),1) is distinct from 2 then
      raise exception 'Unexpected Conversions reader layout: %', relation_name;
    end if;
    ddl := replace(ddl,original,'select * from ' || relation_name ||
      ' where (p_provider <> ''google_ads'' or campaign_type is distinct from ''SEARCH'') limit 20001');
  end loop;
  execute ddl;
end
$migration$;
commit;
