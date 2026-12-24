import assert from "node:assert/strict";
import test from "node:test";
import {prepareDatasetWrite} from "../app/lib/database/dataset-storage.server.js";
import {readStoredDatasetSources} from "../app/lib/database/dataset-source-reader.server.js";
import {projectStoredKlaviyoDataset} from "../app/lib/providers/stored-klaviyo-dataset.server.js";
import {summarizeConversions} from "../app/lib/reporting/conversion-metrics.server.js";
import {projectOtherConversionFacts} from "../app/lib/reporting/meta-klaviyo-conversions.server.js";
import {projectShopifyConversionsDraft} from "../app/lib/reporting/shopify-conversions-draft.server.js";
import {datasetSourceBindingFixture} from "./fixtures/dataset-source-binding-fixture.js";

import {bindKlaviyoSaleShopifyProducts} from "../app/lib/database/klaviyo-click-product-binding.server.js";

const products = new Map([["101", "silver"], ["102", "gold"]]);
const event = (id, kind, title, orderId, quantity) => ({
  id, kind, productId: [...products].find(([, name]) => title === name)[0], orderId, quantity,
});

async function draftFor(events) {
  const bundle = await readStoredDatasetSources(await datasetSourceBindingFixture("klaviyo", {klaviyoEvents: events}));
  const {rows} = projectStoredKlaviyoDataset(bundle);
  await bindKlaviyoSaleShopifyProducts(bundle, rows, {
    owner: bundle.owner, grantedScopes: ["read_products"],
    admin: {async graphql(_query, {variables}) {
      const {shopId: id, shopDomain: myshopifyDomain} = bundle.owner;
      const legacyResourceId = variables.productId.split("/").at(-1);
      assert.ok(products.has(legacyResourceId));
      return Response.json({data: {shop: {id, myshopifyDomain},
        product: {id: variables.productId, legacyResourceId, title: products.get(legacyResourceId)}}});
    }},
  }, () => {});
  const sales = rows.filter(fact => fact.table === "cpd_product_sales_facts").map(({row}) => row);
  const facts = sales.map(row => ({...row, platform: "klaviyo", table_name: "cpd_product_sales_facts",
    campaign_type: row.root_entity_type, quantity_ordered: row.sales_quantity, sales_value: row.sales_value,
    intent_counts: {purchase: row.native_sales_metrics.klaviyo_purchase_event_count}}));
  const projection = projectOtherConversionFacts("klaviyo", facts);
  const draft = projectShopifyConversionsDraft(summarizeConversions(projection.product, projection.channel));
  return {bundle, rows, sales, draft};
}

test("Klaviyo Campaign and Flow count distinct purchases separately from quantity", async () => {
  const events = [
    event("campaign-b", "campaign", "silver", "order-one", "2"),
    event("campaign-a", "campaign", "silver", "order-one", "1"),
    event("campaign-c", "campaign", "gold", "order-one", "1"),
    event("flow-a", "flow", "silver", "order-two", "3"),
    event("flow-b", "flow", "silver", "order-three", "1"),
  ];
  const {bundle, rows, sales, draft} = await draftFor(events);
  assert.deepEqual(sales.map(row => row.native_sales_metrics.klaviyo_purchase_event_count), ["0", "1", "1", "1", "1"]);
  assert.deepEqual(draft.product.map(({attributes: a}) =>
    [a.campaign, a.product, a.quantity_ordered_count, a.purchase_count, a.conversion_purchase_count]),
  [["campaign-1", "silver", 3, 1, undefined], ["campaign-1", "gold", 1, 1, undefined], ["flow-1", "silver", 4, 2, undefined]]);
  assert.ok(draft.product.every(({attributes}) => attributes.product_view_count === undefined &&
    attributes.add_to_cart_count === undefined && attributes.checkout_count === undefined));
  assert.ok(draft.channel.every(({attributes}) => attributes.intent_purchase_count === undefined &&
    !Object.hasOwn(attributes, "conversion_purchase_count")));
  for (const id of ["order-one", "order-two", "order-three"]) assert.ok(!JSON.stringify({sales, draft}).includes(id));
  assert.doesNotThrow(() => prepareDatasetWrite({owner: bundle.owner, rows,
    policy: {version: "fixture", until: "2026-12-01T00:00:00Z"}, now: "2026-11-03T00:00:00Z"}));
});

test("missing Klaviyo OrderId leaves the affected product purchase count blank without losing units", async () => {
  const {sales, draft} = await draftFor([
    event("known", "campaign", "silver", "order-one", "1"),
    event("missing", "campaign", "silver", null, "2"),
    event("flow", "flow", "silver", "order-two", "1"),
  ]);
  assert.deepEqual(sales.map(row => row.native_sales_metrics.klaviyo_purchase_event_count), [undefined, undefined, "1"]);
  assert.deepEqual(draft.product.map(({attributes: a}) =>
    [a.campaign, a.quantity_ordered_count, a.purchase_count, a.conversion_purchase_count]),
  [["campaign-1", 3, undefined, undefined], ["flow-1", 1, 1, undefined]]);
});
