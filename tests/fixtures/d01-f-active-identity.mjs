// Run alongside common.mjs in the isolated D01-F harness with the current app in main.
import assert from "node:assert/strict";
import {install, disconnect, connect, test, finish, feature} from "./common.mjs";
import {createIdentityAuthorityRepository} from "./main/app/lib/database/identity-authority-repository.server.js";

let passed = false;
try {
  await test("F05.15_active", async x => {
    x.fx.K.settings.currency = "USD";
    await install(x, "MGK");
    const {workspace, generation, shop, domain} = x.base;
    const repo = createIdentityAuthorityRepository(x.h.database);
    const load = p => repo.load({workspaceId:workspace, installGeneration:generation,
      provider:feature[p], shopId:shop, shopDomain:domain});
    const before = await Promise.all(["M","G"].map(load));
    for (const a of before) {
      assert.equal(a.accounts.length, 3);
      assert(a.accounts.some(v => v.id === a.reportingAccountId));
    }
    const previous = await load("K");
    assert.deepEqual(previous.accounts.map(v => v.id), ["AbC123"]);
    await disconnect(x, "K");
    assert.equal(await load("K"), null);
    x.fx.K.settings.id = "QwF456";
    await connect(x, "K", 3, 120);
    const current = await load("K");
    assert.deepEqual(current.accounts.map(v => v.id), ["QwF456"]);
    const history = await x.h.read("select provider_account_id,active from integrations.provider_accounts where connection_id=$1 order by provider_account_id", [current.connectionId]);
    assert.deepEqual(history, [{provider_account_id:"AbC123",active:false},{provider_account_id:"QwF456",active:true}]);
    const periods = (await x.fx.K.state()).periods;
    assert(periods.some(p => p.account === "AbC123" && p.amount === 90));
    assert(periods.some(p => p.account === "QwF456" && p.amount === 120));
    await x.run("identities", () => ({history, periods}));
    let resumed;
    const query = x.h.database.query.bind(x.h.database);
    x.h.database.query = async (sql, params) => {
      const result = await query(sql, params);
      if (sql.includes("shopify.resume_products_progress")) resumed = result.rows[0].result;
      return result;
    };
    try {
      await x.run("remove", () => x.a.action({intent:"permission_revoke_products", feature:"shopify_products"}));
      assert(!x.a.grants.has("read_products"));
      await x.grant();
    } finally { x.h.database.query = query; }
    await x.run("resumeResult", () => resumed);
    assert(x.a.grants.has("read_products"));

    // All three connections were made today. Yesterday predates their eligibility.
    for (const [index,p] of ["M","G","K"].entries()) {
      const account = p === "K" ? "QwF456" : before[index].reportingAccountId;
      const [row] = await x.h.read(
        "select s->>'accountId' as account, (s->>'eligibleFromMs')::bigint > extract(epoch from (operations.products_reconnect_day(statement_timestamp(),s->>'timezone')::timestamp at time zone (s->>'timezone')))*1000 as too_early from operations.refresh_preflight_source($1,$2,$3,$4) as s",
        [workspace,generation,feature[p],account]);
      assert.equal(row.account, account);
      assert.equal(row.too_early, true);
      assert.equal(resumed[feature[p]].state, "ineligible");
      if (p === "K") continue;
      assert.deepEqual(await load(p), before[index]);
    }
    assert.deepEqual(await load("K"), current);
    passed = true;
  });
} finally { await finish(); }
assert(passed, "F05.15 active identity and Products resume incomplete");
