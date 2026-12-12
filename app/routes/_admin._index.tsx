import type {LoaderFunctionArgs} from "react-router";
import {useSearchParams} from "react-router";
import {AdsTableNavigation} from "../components/adstable-navigation";
import {authenticate} from "../shopify.server";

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
          <s-grid gap="base" gridTemplateColumns="@container (inline-size > 720px) minmax(0, 1fr) minmax(0, 1fr), minmax(0, 1fr)">
            {reportCards.map(({title, reports}) => (
              <s-section key={title} heading={title}>
                <s-stack direction="block" gap="base">
                  {reports.map(report => (
                    <s-stack key={report} direction="inline" alignItems="center" justifyContent="space-between">
                      <s-text>{report}</s-text>
                      <s-button icon="page-add" variant="tertiary" accessibilityLabel={`Open ${title} ${report} in Shopify Analytics`} disabled />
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
