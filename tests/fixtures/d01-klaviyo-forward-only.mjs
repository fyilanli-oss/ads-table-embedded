import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {createKlaviyoSpendRepository} from "../../app/lib/database/klaviyo-spend-repository.server.js";

// D01 isolated PostgreSQL fixture. The caller supplies the existing connected account
// and runs the migration between observations. Never receives an external connection URL.
export async function verifyForwardOnlySpend({database, workspaceId, generation, applyMigration}) {
  const repository = createKlaviyoSpendRepository(database);
  const load = () => repository.load({workspaceId, installGeneration: generation});
  const before = await load();
  const original = before.current;
  const privileges = async () => (await database.query(
    "select current_user as role, pg_catalog.has_function_privilege(current_user,p.oid,'EXECUTE') as allowed " +
    "from pg_proc p where p.pronamespace='integrations'::regnamespace and p.proname='correct_klaviyo_spend_period'"
  )).rows;
  assert.deepEqual(await privileges(), Array(2).fill({role:"adstable_runtime", allowed:true}));
  await applyMigration();
  assert.deepEqual(await privileges(), Array(2).fill({role:"adstable_runtime", allowed:false}));
  for (const [type, selector] of [["date", original.effectiveFrom], ["uuid", original.id]]) {
    await assert.rejects(database.query(
      "select * from integrations.correct_klaviyo_spend_period($1::uuid,$2::uuid,$3::bigint,$4::" +
        type + ",$5::bigint,$6::numeric)",
      [before.connectionId, workspaceId, generation, selector, original.correctionVersion, "120"]
    ), {code:"42501"});
  }
  assert.deepEqual(await load(), before);
  for (const amount of ["120", "150"]) {
    const current = await load();
    await repository.append({
      connectionId: current.connectionId, workspaceId, installGeneration: generation,
      expectedVersion: current.connectionVersion, requestId: randomUUID(),
      account: {...current.account, status:"active"}, amount,
      billingCurrency: original.currency, verifiedAt: new Date().toISOString(),
    });
    assert.equal(Number((await load()).current.amount), Number(amount));
  }
  const after = await load();
  assert.deepEqual(after.periods.slice(2), before.periods);
  assert.deepEqual(after.periods.slice(0,2).map(p=>Number(p.amount)), [150,120]);
  assert.equal(after.periods[0].effectiveFrom, after.periods[1].effectiveFrom);
  assert.ok(after.current.effectiveFrom > original.effectiveFrom);
  return after.periods.map(p=>[p.effectiveFrom,p.amount,p.currency]);
}
