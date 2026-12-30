import pg from "pg";
import {SUPABASE_ROOT_CA_2021} from "./supabase-root-ca-2021.server.js";

const role = "adstable_shopify_conversions_runner";
const functions = [
  "analytics.read_closed_shopify_conversions(uuid,bigint,bigint,text,uuid,text,date,text,uuid,text,jsonb,text)",
  "operations.store_shopify_report_snapshot_for_conversions(jsonb)",
  "operations.read_shopify_report_snapshot_for_conversions(jsonb,text)",
  "operations.claim_shopify_report_delivery_for_conversions(uuid,bigint,bigint,text,bigint,date,text,text,text,text,text)",
  "operations.record_shopify_report_delivery_for_conversions(uuid,bigint,bigint,text,uuid,text,integer)",
];

export async function openDevelopmentConversionsDatabase({
  environment, poolFactory = config => new pg.Pool(config),
}) {
  const url = new URL(environment.ADSTABLE_DEVELOPMENT_CONVERSIONS_DATABASE_URL);
  if (!["postgresql:", "postgres:"].includes(url.protocol)
    || decodeURIComponent(url.username) !== role + ".podpwkrpmjiksskxhwsu"
    || decodeURIComponent(url.password).length < 24
    || !/^aws-[0-9]+-eu-central-1\.pooler\.supabase\.com$/.test(url.hostname)
    || url.port !== "6543" || url.pathname !== "/postgres" || url.hash
    || url.searchParams.size !== 1 || url.searchParams.get("sslmode") !== "require") {
    throw Error("DEVELOPMENT_CONVERSIONS_DATABASE_REQUIRED");
  }
  url.search = "";
  const pool = poolFactory({
    connectionString: url.toString(), ssl: {ca: SUPABASE_ROOT_CA_2021, rejectUnauthorized: true},
    max: 1, connectionTimeoutMillis: 5_000, query_timeout: 5_000, allowExitOnIdle: true,
    application_name: "adstable-development-conversions",
  });
  try {
    const {rows} = await pool.query(`select current_user as role, (
      session_user=current_user and exists (select 1 from pg_roles r where r.rolname=current_user
        and not (r.rolsuper or r.rolinherit or r.rolcreatedb or r.rolcreaterole or r.rolreplication or r.rolbypassrls)
        and not exists (select 1 from pg_auth_members m where m.member=r.oid))
      and not exists (select 1 from unnest($1::text[]) f(name)
        where not coalesce(has_function_privilege(current_user,to_regprocedure(f.name)::oid,'EXECUTE'),false))
      and not exists (select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
        where n.nspname in ('app','analytics','operations','evidence','integrations','shopify','privacy','billing','identity')
        and c.relkind in ('r','p','v','m','f')
        and (has_table_privilege(current_user,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
          or has_any_column_privilege(current_user,c.oid,'SELECT,INSERT,UPDATE,REFERENCES')))
      ) as allowed`, [functions]);
    if (rows?.[0]?.role !== role || rows[0].allowed !== true) throw Error("DEVELOPMENT_CONVERSIONS_ROLE_REQUIRED");
  } catch (error) {
    await pool.end();
    throw error;
  }
  // The delivery adapter requires autocommit. The claim is committed before the HTTP send.
  return Object.freeze({query: (sql, params) => pool.query(sql, params), close: () => pool.end()});
}
