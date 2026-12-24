import assert from "node:assert/strict";

// Independent of the projector and its template. These tuples describe the
// approved report, not provider payloads. From and To never share a sum.
const product = ["product_id", "product"];
const source = ["platform", "campaign_id", "campaign", "channel_id", "channel"];
const interaction = ["interactivity", "interacted_channel_id", "interacted_channel"];
const tail = ["contribution_roles", "related_product_id", "related_product"];
const measures = ["quantity_ordered_from", "quantity_ordered_to"];
const order = {
  product: [...product, ...source, ...tail],
  channel: [...source, ...interaction, ...product, ...tail],
};

function checkLevel(level, rows, expected) {
  const keys = order[level];
  const cells = rows.map(({dimensions, metrics}) => {
    assert.deepEqual(Object.keys(dimensions), keys);
    assert.deepEqual(Object.keys(metrics), measures);
    return [...Object.values(dimensions), ...Object.values(metrics)];
  });
  const wanted = expected.map(({item, origin, target, detail}) =>
    level === "product" ? [...item, ...origin, ...detail] : [...origin, ...target, ...item, ...detail]);
  const sorted = list => list.map(row => JSON.stringify(row)).sort();
  assert.deepEqual(sorted(cells), sorted(wanted), level + " detail cells");

  // For each expected group independently select the actual rows, including
  // the grand total at depth zero. Retain null IDs and the entire parent path.
  for (let depth = 0; depth < keys.length; depth++) {
    const groups = new Map();
    for (const row of wanted) {
      const prefix = row.slice(0, depth);
      const key = JSON.stringify(prefix);
      const group = groups.get(key) ?? {prefix, count: 0, from: 0, to: 0};
      group.count++;
      group.from += row.at(-2);
      group.to += row.at(-1);
      groups.set(key, group);
    }
    for (const [key, {prefix, count, from, to}] of groups) {
      const matches = rows.filter(r => prefix.every((value, i) => r.dimensions[keys[i]] === value));
      assert.deepEqual([matches.length,
        matches.reduce((n, r) => n + r.metrics.quantity_ordered_from, 0),
        matches.reduce((n, r) => n + r.metrics.quantity_ordered_to, 0)],
      [count, from, to], level + " subtotal " + key);
    }
  }
}

const gid = id => id === null ? null : "gid://shopify/Product/" + id;
const titles = {1001:"Silver Earring", 1002:"Gold Earring", 1003:"Silver Bracelet",
  1004:"Gold Bracelet", 1005:"Silver Earring", 1006:"Lotus Bracelet"};
const from = "Contribution From", to = "Contribution To", unknown = "Unknown";

export function checkGoogleSubtotals(views, {shoppingMatrix, missingGold, missingShopping, shopifyAbsent}) {
  const noGold = missingGold || shopifyAbsent;
  const noBracelet = missingShopping || shopifyAbsent;
  // Source Channel, Product, role, Related Product, target Channel, From, To.
  const matrix = shoppingMatrix ? [
    [40,1006,from,1006,40,1,0], [40,1001,from,1001,40,1,0],
    [21,1005,from,1005,21,1,0],
    ...(shopifyAbsent ? [
      [20,null,unknown,null,null,2,0], [20,1003,unknown,null,null,1,0],
      [20,1005,unknown,null,null,1,0], [20,1002,unknown,null,null,1,0],
    ] : [
      [20,1004,from,1004,20,2,0],
      [20,1003,from,1004,20,1,0], [20,1004,to,1003,20,0,1],
      [20,1005,from,1004,21,1,0], [20,1004,to,1005,21,0,1],
      [20,1002,from,1004,null,1,0], [20,1004,to,1002,null,0,1],
    ]),
  ] : [
    [40,1006,from,1006,40,2,0],
    [40,1003,from,1006,40,1,0], [40,1006,to,1003,40,0,1],
    [40,1001,from,1006,41,1,0], [40,1006,to,1001,41,0,1],
    ...(noGold ? [[40,null,unknown,1006,null,1,0]] : [
      [40,1002,from,1006,null,1,0], [40,1006,to,1002,null,0,1],
    ]),
    [41,1001,from,1001,41,2,0],
    [41,1006,from,1001,40,1,0], [41,1001,to,1006,40,0,1],
    noBracelet ? [20,null,unknown,null,null,2,0] : [20,1004,from,1004,20,2,0],
  ];
  const channels = {20:"Shopping Group", 21:"Shopping Earrings",
    40:shoppingMatrix ? "PMax Group" : "Bracelets", 41:"Earrings"};
  const expected = matrix.map(([channel, id, role, related, target, a, b]) => ({
    item: [gid(id), id === null ? "Unknown Product" : titles[id]],
    origin: ["Google", ...([20,21].includes(channel) ? ["10","Shopping"] : ["11","PMax"]),
      String(channel), channels[channel]],
    target: target === null ? [unknown,null,unknown] : target === channel
      ? ["Same Channel",String(target),"This Channel"]
      : ["Other Channels in Campaign",String(target),channels[target]],
    detail: [role,gid(related),related === null ? unknown : titles[related],a,b],
  }));
  for (const {level, rows} of views) checkLevel(level, rows, expected);
}

export function checkKlaviyoSubtotals(views, format, missingKind, hasSales, basket) {
  const expected = hasSales ? ["campaign","flow"].map(kind => ({
    item: kind === missingKind ? [null,"Unknown Product"] : [gid(101),"Silver Earring"],
    origin: ["Klaviyo",kind+"-1","Jewelry "+kind,kind+"-message-1","Earrings "+format+" "+kind],
    target: [unknown,null,unknown],
    detail: [kind === missingKind ? unknown : from,null,unknown,1,0],
  })) : [];
  if (basket && hasSales) {
    for (const kind of ["campaign","flow"]) expected.push({
      item: [gid(103),"Lotus Bracelet"],
      origin: ["Klaviyo",kind+"-1","Jewelry "+kind,kind+"-message-1","Earrings "+format+" "+kind],
      target: [unknown,null,unknown], detail: [from,null,unknown,2,0],
    });
  }
  for (const {level, rows} of views) checkLevel(level, rows, expected);
}
