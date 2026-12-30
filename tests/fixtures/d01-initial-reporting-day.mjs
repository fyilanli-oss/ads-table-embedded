import assert from "node:assert/strict";
import {planDatasetBootstrap} from "../../app/lib/refresh/dataset-bootstrap.server.js";

// Use the isolated Settings driver's unmodified SQL observations. The OAuth
// timestamp is not the reporting boundary. Check the coordinator's actual input.
export function verifyInitialReportingDay(observation, queue, providers) {
  const sources = observation.sources.filter(row => row.src);
  assert.deepEqual(sources.map(row => row.provider).sort(), [...providers].sort());
  assert.equal(observation.cover.length, providers.length);
  assert.deepEqual(observation.resume, []);
  assert.deepEqual(observation.jobs, []);
  assert.deepEqual(observation.quota, []);
  assert.equal(queue.checked.committed, true);
  assert.equal(queue.candidates.length, providers.length);
  return sources.map(({provider, src, yesterday, connected_at: connectedAt}) => {
    const matches = queue.candidates.filter(c => c.provider === provider);
    assert.equal(matches.length, 1);
    const [candidate] = matches;
    for (const [field, value] of Object.entries(src)) assert.equal(candidate[field], value, field);
    assert.ok(observation.cover.some(c => c.account_id === src.accountId &&
      c.business_day === yesterday && c.zone_name === src.timezone));
    const {timezone: timeZone, eligibleFromMs} = candidate;
    const now = new Date(queue.checked.lastSuccessAtMs).toISOString();
    assert.ok(eligibleFromMs < Date.parse(connectedAt));
    const dateAt = ms => new Intl.DateTimeFormat("sv-SE", {timeZone}).format(ms);
    assert.equal(dateAt(eligibleFromMs), yesterday);
    assert.ok(dateAt(eligibleFromMs - 1) < yesterday);
    const plan = planDatasetBootstrap({now, timeZone, eligibleFromMs});
    assert.equal(plan.days[0].businessDate, yesterday);
    assert.equal(plan.days[0].state, "requires_current_admission");
    assert.equal(plan.authorizesDispatch, false);
    return {provider, timeZone, connectedAt, eligibleFromMs, yesterday};
  });
}
