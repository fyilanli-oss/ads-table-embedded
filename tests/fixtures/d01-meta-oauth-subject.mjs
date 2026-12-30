import assert from "node:assert/strict";
import {createHmac} from "node:crypto";

// Local synthetic Settings driver. The observer never returns a secret or digest.
export async function checkMetaSubject({read, config, userId, state, pending = false}) {
  const [scope] = await read("select current_database() as db,host(inet_server_addr()) as host");
  assert.match(scope.db, /^f_[0-9a-f]{12}$/);
  assert.equal(scope.host, "127.0.0.1");
  const expected = createHmac("sha256",config.META_APP_SECRET)
    .update(JSON.stringify(["adstable/meta/oauth-subject/v1",config.META_APP_ID,userId]))
    .digest();
  const [result] = await read(`
    select
      (select count(*)::int from integrations.current_meta_oauth_subjects) as active,
      (select count(*)::int from integrations.provider_credential_envelopes
        where meta_subject_digest is not null) as retained,
      exists(select from integrations.provider_credential_envelopes e
        join integrations.provider_connections c on c.credential_id=e.id
        where e.meta_subject_digest=$1 and c.id=$2 and c.provider='meta'
          and c.workspace_id=e.workspace_id and c.install_generation=e.install_generation
          and c.connection_version=$3 and c.installation_id=e.installation_id) as bound,
      exists(select from integrations.current_meta_oauth_subjects
        where meta_subject_digest=$1 and connection_id=$2 and connection_version=$3) as matched,
      has_table_privilege('adstable_runtime','integrations.current_meta_oauth_subjects','SELECT') as direct_read`,
    [expected,state.id,state.version]);
  const connected = state.status === "connected";
  assert.equal(state.status, pending ? "pending_account_selection" : connected ? "connected" : "disconnected");
  assert.deepEqual(result, {active: Number(connected), retained: Number(connected || pending),
    bound: connected || pending, matched: connected, direct_read: false});
  return result;
}
