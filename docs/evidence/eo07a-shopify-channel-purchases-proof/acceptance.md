# Shopify Development Channel Purchases acceptance

On 11 December 2026, the product owner read these results in Shopify Analytics for the 10 December 2026 synthetic campaign `EO-07-A Channel Purchases Proof` and its `Bracelets` Channel.

| Shopify report | Metric | Observed value |
| --- | --- | --- |
| Channel Intent | Checkout | 2 |
| Channel Intent | Purchases | 1 |
| Channel Intent | Checkout-to-Purchase Rate | 50 |
| Channel Conversions | Quantity Ordered | 3 |
| Channel Conversions | Purchase | 0 |

The ShopifyQL rate multiplies the ratio by 100. Shopify displayed 50, which represents 50%. The two events supplied Quantity Ordered counts of 2 and 1, and only one supplied the Intent purchase count. Both events omitted the Conversions `purchase_count` attribute. Shopify displayed 0 for that aggregate.

The two events each received HTTP 202. The owner reported activating `eo07a-channel-intent-purchases-draft` (Shopify version `1291167924225`) before the proof. [Version creation record](https://github.com/fyilanli-oss/ads-table-embedded/actions/runs/48752025183)

This verifies Shopify Analytics rendering for the two synthetic Channel events. Checkout was supplied by the fixture. The remaining work is to connect the Dataset's Channel Add to Cart and Checkout fields to Shopify payloads, verify Meta Product Intent on Shopify, and validate Google Product Intent on the actual Google Ads account after account verification.

[Channel Intent ShopifyQL](channel-intent-proof.shopifyql) · [Channel Conversions ShopifyQL](channel-conversions-proof.shopifyql) · [Channel Intent purchase mapping](https://github.com/fyilanli-oss/ads-table-embedded/pull/479)
