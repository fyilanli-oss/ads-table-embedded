import assert from "node:assert/strict";

// Isolated PostgreSQL, actual daily refresh and Settings, synthetic provider HTTP.
// Start with a completed refresh for p, then connect the two remaining providers.
export async function verifyErasure(x, h, p) {
  const {read} = x.h;
  const [scope] = await read("select current_database() as db, host(inet_server_addr()) as host");
  assert.match(scope.db, /^f_[0-9a-f]{12}$/);
  assert.equal(scope.host,"127.0.0.1");
  for (const key of "MGK") if (key !== p) await h.connect(x, key);
  // Seed an existing corrected period via the real history trigger in the disposable DB.
  const klaviyo = await x.fx.K.state();
  await read(`update integrations.klaviyo_email_spend_periods
    set estimated_30_day_email_spend=estimated_30_day_email_spend+30,
        correction_version=correction_version+1 where connection_id=$1`,[klaviyo.id]);
  const tables = [
    "evidence.source_batches", "evidence.source_pages", "evidence.source_references",
    "evidence.source_reference_links", "source.provider_claim_versions",
    "analytics.pd_facts", "analytics.cpd_product_sales_facts", "analytics.cpd_product_performance_facts",
    "identity.product_identity_mappings", "identity.source_rule_versions", "identity.google_report_product_links",
    "integrations.klaviyo_email_spend_periods", "integrations.klaviyo_email_spend_history"
  ];
  const snapshot = async list => Object.fromEntries(await Promise.all(list.map(async table => [
    table.split(".")[1], (await read(`select count(*)::int n,
      md5(string_agg(to_jsonb(t)::text,'|' order by to_jsonb(t)::text)) digest from ${table} t`))[0]
  ])));
  const shared = ["app.workspace_settings","analytics.fx_rates","source.shopify_order_versions",
    "source.shopify_line_versions","source.shopify_journey_versions"];
  const before = await snapshot(tables);
  const common = await snapshot(shared);
  // Settings verifies the installation on every action. Only its clocks may advance.
  const installation = async () => {
    const rows = await read(`select md5((to_jsonb(i)-'last_verified_at'-'updated_at')::text) as content,
      last_verified_at, updated_at from shopify.installations i`);
    assert.equal(rows.length,1);
    return rows[0];
  };
  let shop = await installation();
  const counts = Object.fromEntries(Object.entries(before).map(([key,row]) => [key,row.n]));
  console.log(p,counts);
  assert.ok(counts.source_batches && counts.source_pages && counts.pd_facts);
  assert.ok(counts.klaviyo_email_spend_periods && counts.klaviyo_email_spend_history);
  const other = p === "M" ? "G" : "M";
  for (const key of [other,p]) {
    const id = (await x.fx[key].state()).id;
    await h.disconnect(x,key);
    assert.equal((await x.fx[key].state()).status,"disconnected");
    const verified = await read(`select erasure_verified_at >= erasure_requested_at as done
      from integrations.provider_connection_lifecycle_events
      where connection_id=$1 and event_type='disconnect_requested'`,[id]);
    assert.deepEqual(verified,[{done:true}]);
    assert.deepEqual(await snapshot(shared),common);
    const current = await installation();
    assert.equal(current.content,shop.content);
    assert.ok(current.last_verified_at >= shop.last_verified_at && current.updated_at >= shop.updated_at);
    shop = current;
    assert.ok(x.a.grants.has("read_products"));
    if (key === other) assert.deepEqual(await snapshot(tables),before);
  }
  for (const [name,row] of Object.entries(await snapshot(tables))) {
    if (name.startsWith("klaviyo_") && p !== "K") assert.deepEqual(row,before[name]);
    else assert.equal(row.n,0,name);
  }
  for (const key of "MGK") if (key !== p && key !== other)
    assert.equal((await x.fx[key].state()).status,"connected");
}
