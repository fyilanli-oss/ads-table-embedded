// Local report layout only. No Shopify event handles or submission path.
const product = ["product_id", "product"];
const source = ["platform", "campaign_id", "campaign", "channel_id", "channel"];
const relation = ["interactivity", "interacted_channel_id", "interacted_channel"];
const contribution = ["contribution_roles", "related_product_id", "related_product"];
const labels = {
  product_id: "Product ID", product: "Product", platform: "Platform",
  campaign_id: "Campaign ID", campaign: "Campaign", channel_id: "Channel ID", channel: "Channel",
  interactivity: "Interactivity", interacted_channel_id: "Interacted Channel ID",
  interacted_channel: "Interacted Channel", contribution_roles: "Contribution Roles",
  related_product_id: "Related Product ID", related_product: "Related Product",
  quantity_ordered_from: "Quantity Ordered (From)", quantity_ordered_to: "Quantity Ordered (To)",
};

function template(groupBy) {
  const measures = ["quantity_ordered_from", "quantity_ordered_to"];
  return Object.freeze({
    groupBy: Object.freeze(groupBy),
    measures: Object.freeze(measures),
    columns: Object.freeze([...groupBy, ...measures].map(key => labels[key])),
  });
}

export const contributionTemplates = Object.freeze({
  product: template([...product, ...source, ...contribution]),
  channel: template([...source, ...relation, ...product, ...contribution]),
});

export function contributionDraftRow(level, row, sale, interactedChannelId) {
  const {dimensions: d, metrics, ...identity} = row;
  const to = d.contribution_role === "Contribution To";
  const values = {
    product_id: to ? sale.advertisedProductId : sale.soldProductId,
    product: to ? d.advertised_product : d.sold_product,
    platform: d.platform, campaign_id: sale.campaignId, campaign: d.campaign,
    channel_id: sale.channelResolution === "verified" ? sale.channelId : null, channel: d.channel,
    interactivity: d.interactivity, interacted_channel_id: interactedChannelId,
    interacted_channel: d.interacted_channel, contribution_roles: d.contribution_role,
    related_product_id: to ? sale.soldProductId : sale.advertisedProductId,
    related_product: to ? d.sold_product : d.advertised_product,
  };
  return {
    ...identity,
    dimensions: Object.fromEntries(contributionTemplates[level].groupBy.map(key => [key, values[key]])),
    metrics: {quantity_ordered_from: metrics.ordered_quantity, quantity_ordered_to: metrics.contributed_quantity},
  };
}
