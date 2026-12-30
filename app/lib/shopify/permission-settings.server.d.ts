import type {PermissionFeature} from "../ui/permission-explanation-flow.js";
export const PERMISSION_SETTINGS_AVAILABILITY: Readonly<Record<PermissionFeature, boolean>>;
export function inspectDisconnect(database: unknown, installationAuthority: unknown,
  provider: "meta" | "google_ads" | "klaviyo", pending: {connectionId: string; version: number}): Promise<boolean>;
export function checkDisconnectRefresh(database: unknown, installationAuthority: unknown, feature: "meta" | "google_ads" | "klaviyo"): Promise<PermissionSettingsResult>;
export type PermissionSelection = Readonly<{
  connectionId: string; version: number; reportingAccountId: string | null;
  merchant?: {id:string; name:string | null; selectionId:string; warning?:"merchant_target_not_linked"|"merchant_quota_missing"|"merchant_products_access_denied"};
  accounts: readonly Readonly<{id: string; name: string; accessLost?: true}>[];
}>;
export type PermissionSettingsResult = Readonly<
  {kind: "unavailable" | "unknown"; feature: PermissionFeature}
  | {kind: "authorization"; feature: PermissionFeature; authorizationUrl: string}
  | {kind: "scope_request"; feature: "shopify_products" | "shopify_orders"; scope: "read_products" | "read_orders"; binding: import("./progressive-permissions.server.js").ShopifyScopeBinding}
  | {kind: "status"; feature: PermissionFeature; stage: string; reauthorizationRequired?: true; merchantError?: string; disconnectBusy?: true; reportingBusy?: true; metaAccessError?: "lost" | "unavailable"; selection?: PermissionSelection; connection?: PermissionSelection}
>;
export function createPermissionSettings(args: {
  shopify: import("./progressive-permissions.server.js").ShopifyPermissionSetup;
  providerRuntime: (provider: "google_ads" | "meta" | "klaviyo") => any;
  availability?: Readonly<Record<PermissionFeature, boolean>>;
}): Readonly<{
  revokeProducts(args: {feature: "shopify_products"; verified: any; action: "revoke"}): Promise<PermissionSettingsResult>;
  revokeOrders(args: {feature: "shopify_orders"; verified: any; action: "revoke"}): Promise<PermissionSettingsResult>;
  connect(args: {feature: PermissionFeature; verified: any; action: "connect"; rerequest?: boolean}): Promise<PermissionSettingsResult>;
  merchant(args: {checkProducts?:boolean; feature:PermissionFeature; verified:any; merchantId?:string; selectionId?:string;
    expected?: {connectionId:string; version:number}}): Promise<PermissionSettingsResult>;
  manage(args: {feature: PermissionFeature; verified: any; expected: {connectionId: string; version: number}; operation: "reporting" | "disconnect"; reportingAccountId?: string; merchantId?: string; selectionId?: string}): Promise<PermissionSettingsResult>;
  reconcile(args: {feature: PermissionFeature; verified: any; reportingAccess?: boolean}): Promise<PermissionSettingsResult>;
  status(args: {feature: PermissionFeature; verified: any; expectedScopeBinding?: import("./progressive-permissions.server.js").ShopifyScopeBinding}): Promise<PermissionSettingsResult>;
  select(args: {feature: PermissionFeature; verified: any; expected: {connectionId: string; version: number};
    operation: "accounts" | "reporting" | "merchant"; merchantId?: string; selectedAccountIds?: string[]; reportingAccountId?: string}): Promise<PermissionSettingsResult>;
}>;

export function providerStatus(feature: PermissionFeature, result: any): PermissionSettingsResult;
