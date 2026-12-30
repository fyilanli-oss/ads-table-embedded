import {AsyncLocalStorage} from "node:async_hooks";
import pg from "pg";
import {SUPABASE_ROOT_CA_2021} from "./supabase-root-ca-2021.server.js";

const {Pool} = pg;

const PROJECT_REF = "podpwkrpmjiksskxhwsu";
const REGION = "eu-central-1";
const RUNTIME_ROLE = "adstable_runtime";
const POOLER_HOST_PATTERN = new RegExp(
  `^aws-[0-9]+-${REGION.replaceAll("-", "\\-")}\\.pooler\\.supabase\\.com$`,
);

export const ADSTABLE_RUNTIME_DATABASE_ENV = "ADSTABLE_RUNTIME_DATABASE_URL";

function invalidConfiguration() {
  return new Error("ADSTABLE_RUNTIME_DATABASE_URL_INVALID");
}

export function readRuntimeDatabaseConfig(environment = process.env) {
  const raw = environment?.[ADSTABLE_RUNTIME_DATABASE_ENV];
  if (typeof raw !== "string" || raw.length === 0) throw invalidConfiguration();

  let url;
  try {
    url = new URL(raw);
  } catch {
    throw invalidConfiguration();
  }

  let username;
  let password;
  try {
    username = decodeURIComponent(url.username);
    password = decodeURIComponent(url.password);
  } catch {
    throw invalidConfiguration();
  }
  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    username !== `${RUNTIME_ROLE}.${PROJECT_REF}` ||
    password.length < 24 ||
    !POOLER_HOST_PATTERN.test(url.hostname) ||
    url.port !== "6543" ||
    url.pathname !== "/postgres" ||
    url.searchParams.get("sslmode") !== "require" ||
    [...url.searchParams.keys()].some((key) => key !== "sslmode") ||
    url.hash !== ""
  ) {
    throw invalidConfiguration();
  }

  const poolUrl = new URL(url);
  poolUrl.search = "";

  return Object.freeze({
    connectionString: poolUrl.toString(),
    ssl: Object.freeze({
      ca: SUPABASE_ROOT_CA_2021,
      rejectUnauthorized: true,
    }),
    projectRef: PROJECT_REF,
    role: RUNTIME_ROLE,
    connectionMode: "transaction_pooler",
  });
}

export function createRuntimePostgresClient({
  environment = process.env,
  poolFactory = (config) => new Pool(config),
} = {}) {
  const config = readRuntimeDatabaseConfig(environment);
  const pool = poolFactory({
    connectionString: config.connectionString,
    ssl: config.ssl,
    max: 1,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5_000,
    allowExitOnIdle: true,
    application_name: "adstable-runtime",
  });

  if (!pool || typeof pool.query !== "function") {
    throw new TypeError("Postgres pool must provide query");
  }

  // Repositories bind query at startup. Pin only this async callback to one client.
  const transactions = new AsyncLocalStorage();
  return Object.freeze({
    async withTransaction(work) {
      if (transactions.getStore()) throw new Error("NESTED_RUNTIME_TRANSACTION");
      const client = await pool.connect();
      const scope = {client};
      let discard = false;
      try {
        await client.query("BEGIN");
        const result = await transactions.run(scope, work);
        scope.client = null;
        const committed = await client.query("COMMIT");
        if (committed.command !== "COMMIT") throw new Error("RUNTIME_COMMIT_FAILED");
        return result;
      } catch (error) {
        scope.client = null;
        try {
          await client.query("ROLLBACK");
        } catch {
          discard = true;
        }
        throw error;
      } finally {
        client.release(discard);
      }
    },
    query(text, values) {
      const scope = transactions.getStore();
      if (scope && !scope.client) throw new Error("RUNTIME_TRANSACTION_CLOSED");
      return (scope ? scope.client : pool).query({text, values});
    },
    close: typeof pool.end === "function" ? () => pool.end() : async () => {},
  });
}
