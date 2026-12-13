import type {LoaderFunctionArgs} from "react-router";
import {useSearchParams} from "react-router";
import {AdsTableNavigation} from "../components/adstable-navigation";
import {authenticate} from "../shopify.server";

const productIntentTitle = "Product level intent";
const productIntentQuery = `FROM app_events
SHOW event."adstable-1".product_conversions_usd.product,
  event."adstable-1".product_conversions_usd.platform,
  event."adstable-1".product_conversions_usd.campaign,
  event."adstable-1".product_conversions_usd.channel,
  event."adstable-1".product_conversions_usd.product_views AS product_views,
  event."adstable-1".product_conversions_usd.add_to_cart AS add_to_cart,
  add_to_cart / product_views * 100 AS "View-to-Cart Rate",
  event."adstable-1".product_conversions_usd.checkout AS checkout,
  checkout / add_to_cart * 100 AS "Cart-to-Checkout Rate",
  event."adstable-1".product_conversions_usd.purchase AS purchases,
  purchases / checkout * 100 AS "Checkout-to-Purchase Rate",
  purchases / product_views * 100 AS "View-to-Purchase Rate"
GROUP BY event."adstable-1".product_conversions_usd.product, event."adstable-1".product_conversions_usd.platform, event."adstable-1".product_conversions_usd.campaign, event."adstable-1".product_conversions_usd.channel
  WITH GROUP_TOTALS, TOTALS
HAVING event."adstable-1".product_conversions_usd.product != 'Unknown'
  AND (product_views IS NOT NULL
    OR add_to_cart IS NOT NULL
    OR checkout IS NOT NULL
    OR purchases IS NOT NULL)
SINCE -7d
UNTIL yesterday
ORDER BY event."adstable-1".product_conversions_usd.product ASC, event."adstable-1".product_conversions_usd.platform ASC, event."adstable-1".product_conversions_usd.campaign ASC, event."adstable-1".product_conversions_usd.channel ASC
VISUALIZE "View-to-Purchase Rate" TYPE table`;
const productIntentHref = "shopify://admin/analytics/reports/explore?" +
  new URLSearchParams({ql: productIntentQuery}).toString();

const reportCards = [
  {title: "Product", reports: ["Intent", "Conversions", "Contributions", "Comparison"]},
  {title: "Channel", reports: ["Intent", "Conversions", "Contributions"]},
] as const;

export async function loader({request}: LoaderFunctionArgs) {
  await authenticate.admin(request);
  return null;
}

export default function AdsTableHome() {
  const [params] = useSearchParams();
  const view = params.get("view");
  const section = view === "reports" ? "Reports" : view === "help" ? "Help" : "Home";

  return (
    <s-page heading={section} inlineSize="large">
      <AdsTableNavigation active={section} />
      {section === "Reports" && (
        <s-query-container>
          <s-grid gap="base" gridTemplateColumns="@container (inline-size > 720px) 1fr 1fr, 1fr">
            {reportCards.map(({title, reports}) => (
              <s-section key={title} heading={title}>
                <s-stack direction="block" gap="base">
                  {reports.map(report => (
                    <s-stack key={report} direction="inline" alignItems="center" justifyContent="space-between">
                      <s-text>{report}</s-text>
                      {title === "Product" && report === "Intent" ? (
                        <s-button
                          icon="page-add"
                          variant="tertiary"
                          accessibilityLabel={`Open ${productIntentTitle} in Shopify Analytics`}
                          href={productIntentHref}
                          target="_top"
                        />
                      ) : (
                        <s-button icon="page-add" variant="tertiary" accessibilityLabel={`Open ${title} ${report} in Shopify Analytics`} disabled />
                      )}
                    </s-stack>
                  ))}
                </s-stack>
              </s-section>
            ))}
          </s-grid>
        </s-query-container>
      )}
    </s-page>
  );
}
