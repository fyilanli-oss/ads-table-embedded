import {
  readVerifiedShopifyAdminIdentity,
} from "./admin-identity.server.js";
import {
  bootstrapWorkspaceInstallation,
} from "./installation-authority.server.js";
import {
  createShopifyRuntimeRepositories,
} from "../database/shopify-runtime-repositories.server.js";
import {
  oauthInstallationAuthority,
} from "../oauth/oauth-transaction.server.js";

export async function resolveShopifyRouteAuthority({
  loaderContext,
  readOnlyAfterAuthentication,
  request,
  authenticateAdmin,
  database,
}) {
  if (typeof authenticateAdmin !== "function") {
    throw new TypeError("authenticateAdmin is required");
  }
  const context = await authenticateAdmin(request);
  const identity = await readVerifiedShopifyAdminIdentity({
    admin: context.admin,
    sessionToken: context.sessionToken,
    loaderContext,
  });
  // Removal must never queue behind a refresh's installation write.
  if (await readOnlyAfterAuthentication?.()) {
    return activeAuthority(context, identity, database);
  }
  const installation = await bootstrapWorkspaceInstallation({
    session: identity.session,
    shop: identity.shop,
    verifiedAt: new Date(),
    loaderContext,
    repository: createShopifyRuntimeRepositories(database).installation,
  });
  return Object.freeze({
    context,
    identity,
    installation,
    installationAuthority: oauthInstallationAuthority(installation),
  });
}

export async function resolveReadOnlyShopifyRouteAuthority({
  request,
  authenticateAdmin,
  database,
}) {
  if (typeof authenticateAdmin !== "function") {
    throw new TypeError("authenticateAdmin is required");
  }
  const context = await authenticateAdmin(request);
  const identity = await readVerifiedShopifyAdminIdentity({
    admin: context.admin,
    sessionToken: context.sessionToken,
  });
  return activeAuthority(context, identity, database);
}

async function activeAuthority(context, identity, database) {
  const installation = await createShopifyRuntimeRepositories(database).installation.resolveActive({
    shopId: identity.shop.shopId,
    shopDomain: identity.shop.myshopifyDomain,
  });
  return Object.freeze({
    context,
    identity,
    installation,
    installationAuthority: oauthInstallationAuthority(installation),
  });
}
