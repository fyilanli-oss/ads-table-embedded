function requiredQuery(database) {
  if (!database || typeof database.query !== "function") {
    throw new TypeError("database.query is required");
  }
  return database.query.bind(database);
}

function exactlyOneRow(result, operation) {
  if (!result || !Array.isArray(result.rows) || result.rows.length !== 1) {
    throw new Error(operation + "_RESULT_INVALID");
  }
  return result.rows[0];
}

function optionalOneRow(result, operation) {
  if (!result || !Array.isArray(result.rows) || result.rows.length > 1) {
    throw new Error(operation + "_RESULT_INVALID");
  }
  return result.rows[0] ?? null;
}

function positiveInteger(value, operation) {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw new Error(operation + "_RESULT_INVALID");
  }
  return parsed;
}

function timestamp(value) {
  return value instanceof Date ? value.toISOString() : value;
}

function connectionAuthority(row) {
  if (!row) return null;
  const accounts = typeof row.accounts === "string"
    ? JSON.parse(row.accounts)
    : row.accounts;
  if (!Array.isArray(accounts)) {
    throw new Error("PROVIDER_ACCOUNT_AUTHORITY_RESULT_INVALID");
  }
  return Object.freeze({
    connectionId: row.connection_id,
    credentialId: row.credential_id,
    grantedScopes: Object.freeze([...(row.granted_scopes ?? [])]),
    connectedAt: timestamp(row.connected_at),
    lastVerifiedAt: timestamp(row.last_verified_at),
    accounts: Object.freeze(accounts.map((account) => Object.freeze({...account}))),
    reportingAccountId: row.reporting_account_id ?? null,
    ...(row.reporting_pause ? {reportingPause: String(row.reporting_pause)} : {}),
    ...(row.binding_id ? {googleBindingId: row.binding_id, googleAccessDenied: row.denied === true} : {}),
  });
}

export async function saveGoogleReportingAccess(database, owner, connection, denied) {
  const {rows} = await database.query(
    "select integrations.set_google_reporting_access($1,$2,$3,$4,$5,$6,$7) as saved",
    [owner.workspaceId, owner.installGeneration, connection.connectionId, connection.credentialId,
      connection.reportingAccountId, connection.googleBindingId, denied],
  );
  return rows?.length === 1 && rows[0].saved === true;
}

export function createProviderAccountAuthorityRepository(database) {
  const query = requiredQuery(database);

  return Object.freeze({
    async establish(value) {
      const row = exactlyOneRow(
        await query(
          `select * from integrations.establish_provider_account_authority(
            $1::uuid, $2::uuid, $3::bigint, $4::text, $5::uuid,
            $6::text[], $7::jsonb, $8::text, $9::timestamptz
          )`,
          [
            value.connectionId,
            value.workspaceId,
            value.installGeneration,
            value.provider,
            value.credentialId,
            value.grantedScopes,
            JSON.stringify(value.accounts),
            value.reportingAccountId,
            value.verifiedAt,
          ],
        ),
        "PROVIDER_ACCOUNT_AUTHORITY_ESTABLISH",
      );
      return Object.freeze({
        connectionId: row.connection_id,
        connectedAccountCount: positiveInteger(
          row.connected_account_count,
          "PROVIDER_ACCOUNT_AUTHORITY_ESTABLISH",
        ),
        reportingAccountId: row.reporting_account_id ?? null,
      });
    },

    async selectReportingAccount(value) {
      const row = exactlyOneRow(
        await query(
          `select * from integrations.select_reporting_account(
            $1::uuid, $2::uuid, $3::bigint, $4::text, $5::text, $6::timestamptz
          )`,
          [
            value.connectionId,
            value.workspaceId,
            value.installGeneration,
            value.provider,
            value.providerAccountId,
            value.verifiedAt,
          ],
        ),
        "REPORTING_ACCOUNT_SELECT",
      );
      return Object.freeze({
        connectionId: row.connection_id,
        reportingAccountId: row.reporting_account_id,
        changed: row.changed === true,
      });
    },

    async load({workspaceId, installGeneration, provider, googleAccess = false, reportingRecovery = false, metaRead = false}) {
      const row = optionalOneRow(
        await query(
          googleAccess && provider === "google_ads"
            ? `select a.*, s.binding_id, s.denied, integrations.reporting_pause($1,$2,$3,a.connection_id,a.credential_id,a.reporting_account_id) as reporting_pause from integrations.load_provider_account_authority(
                $1::uuid, $2::bigint, $3::text
              ) a left join lateral integrations.google_reporting_access(
                $1,$2,a.connection_id,a.credential_id,a.reporting_account_id
              ) s on true`
            : metaRead && provider === "meta"
            ? `select a.*${reportingRecovery ? ", integrations.reporting_pause($1,$2,$3,a.connection_id,a.credential_id,a.reporting_account_id) as reporting_pause" : ""}
               from integrations.load_provider_account_authority($1::uuid,$2::bigint,$3::text) a
               where integrations.meta_reporting_read_allowed($1,$2,a.connection_id,a.credential_id)`
            : reportingRecovery && provider === "meta"
            ? `select a.*, integrations.reporting_pause($1,$2,$3,a.connection_id,a.credential_id,a.reporting_account_id) as reporting_pause
               from integrations.load_provider_account_authority($1::uuid,$2::bigint,$3::text) a`
            : `select * from integrations.load_provider_account_authority(
            $1::uuid, $2::bigint, $3::text
          )`,
          [workspaceId, installGeneration, provider],
        ),
        "PROVIDER_ACCOUNT_AUTHORITY_LOAD",
      );
      return connectionAuthority(row);
    },
  });
}

export async function resumeReportingAccess(database, owner, provider, connection) {
  const {rows} = await database.query(
    "select integrations.resume_reporting_access($1,$2,$3,$4,$5,$6,$7) as resumed",
    [owner.workspaceId, owner.installGeneration, provider, connection.connectionId,
      connection.credentialId, connection.reportingAccountId, connection.reportingPause],
  );
  if (rows?.length !== 1 || rows[0].resumed !== true) throw new Error("REPORTING_RECOVERY_UNCONFIRMED");
}
