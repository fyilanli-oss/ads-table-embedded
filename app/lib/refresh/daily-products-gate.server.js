import {createRefreshWorkRepository} from "../database/refresh-work-repository.server.js";
import {createSharedQuotaRepository} from "../database/shared-quota-repository.server.js";

// This is the daily path only. The claim and entitlement are already current.
// Keep the original quota store and session checks alive until mapping finishes.
export async function openDailyProductsGate({
  environment, database, verified, execution, signal, now, fetchFn,
  sourceClient, poolFactory, openProducts,
}) {
  const {createShopifyAppRuntime} = await import("../shopify/shopify-app-runtime.server.js");
  await import("@shopify/shopify-api/adapters/node");
  const {initializeShopifyAdminRefreshSdk} = await import("./shopify-admin-sdk-bootstrap.server.js");
  initializeShopifyAdminRefreshSdk();
  const {shopify} = await createShopifyAppRuntime({environment, database});
  const db = sourceClient({environment, poolFactory, datasetMode:true});
  try {
    const access = await openProducts({
      verified, database, shopify, ...execution, signal, now, fetchFn,
      workStore:createRefreshWorkRepository(db), quotaStore:createSharedQuotaRepository(db),
    });
    return {
      access,
      async close() {
        try { await access.close(); }
        finally { await db.close(); }
      },
    };
  } catch (error) {
    await db.close();
    throw error;
  }
}

// A rejected or lost stop write is not evidence that the running claim stopped.
export async function stopBeforeDailyRead(work, claim) {
  try {
    const snapshot = await work.readAdmissionSnapshot();
    const result = await work.recordStop({
      job:claim, reason:"authority_required", expectedRevision:snapshot.state.revision,
    });
    return result?.recorded === true;
  } catch {
    return false;
  }
}
