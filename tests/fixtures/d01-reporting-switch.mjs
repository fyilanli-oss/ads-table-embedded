import assert from "node:assert/strict";
import {startReportingAccountRefresh} from "../../app/lib/refresh/reporting-account-worker.server.js";

// Caller owns a disposable PostgreSQL cluster, one prepared A/B pair, the
// Settings driver and provider HTTP fixtures. No DB URL or external fetch here.
export async function verifyReportingSwitch({client, read, owner, select, target, options, day}) {
  const {workspaceId, generation, provider, accountId} = owner;
  const keys = [workspaceId, generation, provider];
  const ticket = async id => {
    const rows = await read(`select account_id,business_day::text as day,state,outcome
      from operations.products_resume_work where workspace_id=$1 and generation=$2 and provider=$3`, keys);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].account_id, id);
    assert.equal(rows[0].day, day);
    return rows[0];
  };
  const jobs = () => read(`select account_id,from_date::text as start,to_date::text as end_day,status
    from operations.refresh_work_bindings join operations.refresh_runs
    using(workspace_id,install_generation,provider,account_id,job_id,fence)
    where workspace_id=$1 and install_generation=$2 and provider=$3 and account_id=$4`, [...keys,target]);
  assert.deepEqual(await jobs(), []);
  let finish;
  const drained = new Promise(resolve => {finish=resolve;});
  let calls=0;
  const worker = await startReportingAccountRefresh({
    client, onResult:finish, onError:finish,
    resolveOptions: async request => {
      calls++;
      assert.equal(request.owner.accountId, target);
      assert.equal(request.stage, "source");
      assert.equal(request.day, day);
      return options(request);
    }
  });
  try {
    await select(target);
    assert.deepEqual(await drained, {provider,day,stage:"source",outcome:"delivered"});
  } finally { await worker.stop(); }
  assert.equal(calls, 1);
  assert.equal((await ticket(target)).state, "finished");
  const expected = [{account_id:target,start:day,end_day:day,status:"completed"}];
  assert.deepEqual(await jobs(),expected);
  // A has no read yesterday. Switch away before it starts, then return to B.
  await select(accountId);
  assert.equal((await ticket(accountId)).state, "pending");
  await select(target);
  const existing = await ticket(target);
  assert.equal(existing.state, "finished");
  assert.equal(existing.outcome, "previously_stored");
  assert.deepEqual(await jobs(),expected);
  const {rows} = await client.query("select operations.claim_products_resume() as job");
  assert.equal(rows[0].job,null);
}
