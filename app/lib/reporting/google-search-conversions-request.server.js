import {createShopifyInstallationOwnerRepository} from "../database/shopify-installation-owner-repository.server.js";
import {resolveReadOnlyShopifyRouteAuthority} from "../shopify/shopify-route-authority.server.js";
import {resolveComparisonCalendar} from "./compare-calendar.server.js";

// Resolve the selected account and read its report within the same SQL statement.
// Only report columns leave the database; credential and account metadata stay inside it.
const READ_SQL = `
  with binding as materialized (
    select a.connection_id, a.reporting_account_id
    from integrations.load_provider_account_authority($1::uuid, $3::bigint, 'google_ads') a
    where a.reporting_account_id ~ '^[1-9][0-9]{0,29}$' and exists (
      select 1 from jsonb_array_elements(a.accounts) selected
      where selected->>'id' = a.reporting_account_id and selected->>'kind' = 'advertiser'
        and selected->'reporting_eligible' = 'true'::jsonb
    )
  )
  select coalesce((
    select jsonb_agg(to_jsonb(report) order by report."campaignId", report."adGroupId",
      report.currency, report."sourceTimezone", report."countsTowardTotal" desc)
    from (
      select campaign_id as "campaignId", campaign_name as "campaignName",
        ad_group_id as "adGroupId", ad_group_name as "adGroupName", currency,
        source_timezone as "sourceTimezone", coverage, row_level as level, product,
        counts_toward_total as "countsTowardTotal", spend, purchase, sales, roas
      from analytics.read_google_search_conversions($1::uuid, $2::bigint, $3::bigint,
        binding.connection_id, binding.reporting_account_id, $4::date, $5::date)
    ) report
  ), '[]'::jsonb) as rows
  from binding`;

function json(body, status = 200, headers = {}) {
  return Response.json(body, {status, headers: {...headers, "cache-control": "no-store"}});
}

export async function handleGoogleSearchConversionsRequest(request, {authenticateAdmin, database}) {
  if (request.method !== "GET") return json({code: "CONVERSIONS_METHOD_NOT_ALLOWED"}, 405, {allow: "GET"});
  const url = new URL(request.url);
  const origin = request.headers.get("origin");
  if (origin !== null && origin !== url.origin) return json({code: "CONVERSIONS_ORIGIN_INVALID"}, 403);
  if (!/^Bearer \S+$/i.test(request.headers.get("authorization") ?? "")) {
    return json({code: "CONVERSIONS_SESSION_REQUIRED"}, 401);
  }

  const params = url.searchParams;
  if ([...params.keys()].some(key => key !== "startDate" && key !== "endDate")
      || params.getAll("startDate").length !== 1 || params.getAll("endDate").length !== 1) {
    return json({code: "CONVERSIONS_REQUEST_INVALID"}, 400);
  }
  let range;
  try {
    range = resolveComparisonCalendar({
      view: "table", startDate: params.get("startDate"), endDate: params.get("endDate"),
    }).primary;
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return json({code: "CONVERSIONS_RANGE_INVALID"}, 400);
  }

  try {
    const {identity, installationAuthority} = await resolveReadOnlyShopifyRouteAuthority({
      request, authenticateAdmin, database,
    });
    const owner = await createShopifyInstallationOwnerRepository(database).load({
      workspaceId: installationAuthority.workspaceId, installGeneration: installationAuthority.installGeneration,
      shopId: identity.shop.shopId, shopDomain: identity.shop.myshopifyDomain,
    });
    if (!owner) return json({code: "CONVERSIONS_SCOPE_UNAVAILABLE"}, 403);

    const result = await database.query(READ_SQL, [
      owner.workspaceId, owner.installationId, owner.installGeneration, range.startDate, range.endDate,
    ]);
    if (result?.rows?.length === 0) return json({code: "CONVERSIONS_GOOGLE_ACCOUNT_UNAVAILABLE"}, 409);
    if (result?.rows?.length !== 1 || !Array.isArray(result.rows[0].rows)) {
      throw new Error("CONVERSIONS_RESULT_INVALID");
    }
    return json({version: "google-search-conversions-v1", ...range, rows: result.rows[0].rows});
  } catch (error) {
    if (error instanceof Response) {
      const headers = new Headers(error.headers);
      headers.set("cache-control", "no-store");
      return new Response(error.body, {status: error.status, statusText: error.statusText, headers});
    }
    if (["INSTALLATION_RESOLVE_ACTIVE_RESULT_INVALID", "ACTIVE_INSTALLATION_REQUIRED", "SHOP_ID_TOKEN_ADMIN_IDENTITY_MISMATCH"].includes(error?.message)
        || (error?.code === "42501" && error.message === "SEARCH_CONVERSIONS_SCOPE_UNAVAILABLE")) {
      return json({code: "CONVERSIONS_SCOPE_UNAVAILABLE"}, 403);
    }
    return json({code: "CONVERSIONS_UNAVAILABLE"}, 503);
  }
}
