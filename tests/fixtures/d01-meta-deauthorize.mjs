import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {handleMetaDeauthorize, resolveMetaDeauthorization} from "../../app/lib/oauth/meta-deauthorize.server.js";

// Synthetic local Settings driver. The observer counts candidates independently of the runtime role.
export async function checkMetaDeauthorization({database, read, config, userId, expected, snapshot}) {
  const [scope] = await read("select current_database() as db,host(inet_server_addr()) as host");
  assert.match(scope.db, /^f_[0-9a-f]{12}$/);
  assert.equal(scope.host,"127.0.0.1");
  const digest = createHmac("sha256",config.META_APP_SECRET)
    .update(JSON.stringify(["adstable/meta/oauth-subject/v1",config.META_APP_ID,userId])).digest();
  const [info] = await read(`select count(*)::int as matches,
    has_table_privilege('adstable_runtime','integrations.current_meta_oauth_subjects','SELECT') as direct,
    has_function_privilege('adstable_runtime','integrations.resolve_meta_deauthorization(bytea)','EXECUTE') as allowed,
    has_function_privilege('anon','integrations.resolve_meta_deauthorization(bytea)','EXECUTE') as anonymous
    from integrations.current_meta_oauth_subjects where meta_subject_digest=$1`,[digest]);
  assert.deepEqual(info,{matches:expected,direct:false,allowed:true,anonymous:false});
  const request = () => {
    const encoded = Buffer.from(JSON.stringify({algorithm:"HMAC-SHA256",user_id:userId})).toString("base64url");
    const signature = createHmac("sha256",config.META_APP_SECRET).update(encoded).digest("base64url");
    return new Request("https://embedded.adstable.app/webhooks/meta/deauthorize",{
      method:"POST",body:new URLSearchParams({signed_request:signature+"."+encoded}),
    });
  };
  const before = await snapshot();
  const result = await resolveMetaDeauthorization(request(),config,database);
  if (expected === 1) {
    const [current] = await read(`select workspace_id, installation_id, install_generation,
      connection_id, connection_version, credential_id from integrations.current_meta_oauth_subjects
      where meta_subject_digest=$1`,[digest]);
    assert.deepEqual(result,{status:"matched",connection:current});
  } else {
    assert.deepEqual(result,{status:"unresolved"});
  }
  const response = await handleMetaDeauthorize(request(),config,database);
  assert.equal(response.status,503);
  assert.equal(await response.text(),"");
  assert.deepEqual(await snapshot(),before);
  return result.status;
}
