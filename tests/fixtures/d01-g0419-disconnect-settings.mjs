import assert from "node:assert/strict";

// D01 disposable PostgreSQL harness. Observe both gaps between real commits.
// Only the provider response and the failure to write verification are simulated.
export async function verifyDisconnectSettings({fresh, setup, feature, install, disconnect}, p, interrupt) {
  const h = await fresh();
  const provider = feature[p], name = p === "G" ? "google" : provider;
  const steps = [];
  let calls = 0, afterCommit;
  const tx = h.database.withTransaction;
  try {
    const [scope] = await h.read("select current_database() as db, host(inet_server_addr()) as host");
    assert.match(scope.db, /^f_[0-9a-f]{12}$/);
    assert.equal(scope.host, "127.0.0.1");
    h.database.withTransaction = async work => {
      const result = await tx(work);
      if (afterCommit && ["disconnect_pending", "recorded"].includes(result?.status))
        await afterCommit(result.status === "disconnect_pending" && steps.some(s => s.label === "recorded")
          ? "verificationInterrupted" : result.status);
      return result;
    };
    const x = await setup(h, "main");
    await install(x, "MGK");
    const id = (await x.fx[p].state()).id;
    const observe = async label => {
      const [row] = await h.read(`select c.lifecycle_status as db, c.disconnect_outcome as receipt,
        c.disconnect_attempt is not null as active,
        exists(select from integrations.provider_connection_lifecycle_events e
          where e.connection_id=c.id and e.erasure_verified_at is not null) as verified,
        exists(select from integrations.provider_connection_lifecycle_events e
          where e.connection_id=c.id and e.event_type='disconnect_finalized') as finalized
        from integrations.provider_connections c where id=$1`, [id]);
      const screen = await x.a.open();
      const others = ["meta","google","klaviyo"].filter(k => k !== name);
      assert.ok(others.every(k => screen[k].view === "connected"));
      const working = ["disconnect_pending","recorded","revoking","verificationInterrupted"].includes(label);
      const done = ["finished","reopened"].includes(label);
      const pending = working || label === "unverified";
      assert.equal(row.db, pending ? "disconnect_pending" : done ? "disconnected" : "connected");
      assert.equal(row.active, working);
      assert.equal(row.receipt, ["recorded","verificationInterrupted","unverified"].includes(label) ? "revoked" : null);
      assert.equal(row.verified, done);
      assert.equal(row.finalized, done);
      assert.equal(screen[name].view, row.db);
      const retry = /\bRetry\b/.test(screen.text);
      const checkStatus = screen.text.includes("Check the status again shortly") && screen.text.includes("Check status");
      assert.equal(screen.text.includes("Data collection has been paused"), pending);
      assert.equal(checkStatus, working);
      assert.equal(retry, label === "unverified");
      if (!done) assert.doesNotMatch(screen.text, /was disconnected|couldn't complete/);
      steps.push({label, ...row, view:screen[name].view, retry, checkStatus});
      return p === "G" ? x.a.loaded() : x.a.loaded()[provider];
    };
    await observe("before");
    if (interrupt) await h.read(`create function integrations.test_block_erasure_verification()
      returns trigger language plpgsql as 'begin return null; end;';
      create trigger test_block_erasure_verification before update of erasure_verified_at
      on integrations.provider_connection_lifecycle_events for each row
      execute function integrations.test_block_erasure_verification()`);
    const entered = Promise.withResolvers(), resume = Promise.withResolvers();
    x.fx[p].settings.during = async () => {
      calls++;
      entered.resolve();
      await resume.promise;
    };
    afterCommit = observe;
    const operation = disconnect(x, p);
    try {
      await Promise.race([entered.promise, operation.then(() => assert.fail("Missing revocation"))]);
      await observe("revoking");
    } finally {
      resume.resolve();
      await operation;
      afterCommit = null;
    }
    assert.deepEqual(steps.map(s => s.label), ["before","disconnect_pending","revoking","recorded",
      ...(interrupt ? ["verificationInterrupted"] : [])]);
    if (interrupt) {
      const card = await observe("unverified");
      await h.read(`drop trigger test_block_erasure_verification on integrations.provider_connection_lifecycle_events;
        drop function integrations.test_block_erasure_verification()`);
      await x.a.action({provider, intent:"retry_disconnect", connectionId:card.connectionId, version:String(card.version)});
    }
    await observe("finished");
    await observe("reopened");
    assert.equal(calls, 1);
    return {provider, interrupt, steps, calls};
  } finally {
    h.database.withTransaction = tx;
    await h.close();
  }
}
