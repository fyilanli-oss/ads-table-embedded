// The injected database connection must be authorized for the private snapshot
// functions. A storage receipt is independent of Shopify Analytics visibility.
export function createShopifyReportSnapshotRepository(database, {conversions = false} = {}) {
  const scope = conversions ? "_for_conversions" : "";
  if (typeof database?.query !== "function") throw new TypeError("SHOPIFY_REPORT_SNAPSHOT_DATABASE_REQUIRED");

  async function single(sql, params) {
    const result = await database.query(sql, params);
    if (result?.rows?.length !== 1 || !Object.hasOwn(result.rows[0], "result")) {
      throw new Error("SHOPIFY_REPORT_SNAPSHOT_DATABASE_RESULT_INVALID");
    }
    return result.rows[0].result;
  }

  return {
    async store(snapshot) {
      const state = await single(`select operations.store_shopify_report_snapshot${scope}($1::jsonb) as result`,
        [JSON.stringify(snapshot)]);
      if (!["stored", "already_stored", "conflict", "source_unavailable"].includes(state)) {
        throw new Error("SHOPIFY_REPORT_SNAPSHOT_DATABASE_RESULT_INVALID");
      }
      return state;
    },
    async load(binding, digest) {
      const snapshot = await single(`select operations.read_shopify_report_snapshot${scope}($1::jsonb,$2::text) as result`,
        [JSON.stringify(binding), digest]);
      if (snapshot !== null && (typeof snapshot !== "object" || snapshot.digest !== digest)) {
        throw new Error("SHOPIFY_REPORT_SNAPSHOT_DATABASE_RESULT_INVALID");
      }
      return snapshot;
    },
  };
}
