import {createProviderConnectionLifecycle} from "./provider-connection-lifecycle.server.js";
import {metaOAuthSubject} from "../providers/meta-graph.server.js";
import {createHmac, timingSafeEqual} from "node:crypto";

// Local memory bound for an unauthenticated form, not a provider quota.
const MAX_FORM_BYTES = 64 * 1024;

async function readSignedRequest(request) {
  const type = request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
  if (type !== "application/x-www-form-urlencoded" || !request.body) return null;
  if (new URL(request.url).searchParams.has("signed_request")) return null;
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_FORM_BYTES) {
        void reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const form = new URLSearchParams(new TextDecoder("utf-8", {fatal:true}).decode(Buffer.concat(chunks)));
  const values = form.getAll("signed_request");
  return values.length === 1 ? values[0] : null;
}

function decodePart(part) {
  if (!/^[A-Za-z0-9_-]+={0,2}$/.test(part)) return null;
  const bytes = Buffer.from(part, "base64url");
  const canonical = bytes.toString("base64url");
  const padded = canonical.padEnd(Math.ceil(canonical.length / 4) * 4, "=");
  return part === canonical || part === padded ? bytes : null;
}

// Authenticate the original encoded payload before interpreting its contents.
// A valid signature alone does not establish a current connection or authorize erasure.
async function authenticatedPayload(request, config) {
  if (request.method !== "POST" || !configured(config)) return null;
  try {
    const signed = await readSignedRequest(request);
    if (!signed) return null;
    const parts = signed.split(".");
    if (parts.length !== 2) return null;
    const [signature, encoded] = parts;
    const received = decodePart(signature);
    const expected = createHmac("sha256", config.META_APP_SECRET).update(encoded, "utf8").digest();
    if (received?.length !== expected.length || !timingSafeEqual(received, expected)) return null;
    const bytes = decodePart(encoded);
    if (!bytes) return null;
    const data = JSON.parse(new TextDecoder("utf-8", {fatal:true}).decode(bytes));
    return data?.algorithm === "HMAC-SHA256"
      && (!Object.hasOwn(data, "app_id") || data.app_id === config.META_APP_ID) ? data : null;
  } catch {
    return null;
  }
}

export async function verifyMetaSignedRequest(request, config) {
  return (await authenticatedPayload(request, config)) !== null;
}

export async function resolveMetaDeauthorization(request, config, database) {
  const payload = await authenticatedPayload(request, config);
  if (!payload) return {status:"invalid"};
  return lookupSubject(payload, config, database);
}

async function lookupSubject(payload, config, database) {
  const digest = metaOAuthSubject({
    appId:config.META_APP_ID, appSecret:config.META_APP_SECRET,
  }, payload.user_id);
  if (!digest) return {status:"unresolved"};
  const {rows} = await database.query(
    "select * from integrations.resolve_meta_deauthorization($1::bytea)",
    [Buffer.from(digest, "hex")],
  );
  if (rows.length !== 1) return {status:"unresolved"};
  return {status:"matched", connection:rows[0]};
}

function configured(config) {
  return [config?.META_APP_ID, config?.META_APP_SECRET].every(
    value => typeof value === "string" && value.length > 0 && value.trim() === value,
  );
}

export async function handleMetaDeauthorize(request, config = process.env, database) {
  const headers = {"Cache-Control":"no-store"};
  if (request.method !== "POST") {
    return new Response(null, {status:405, headers:{...headers, Allow:"POST"}});
  }
  if (!configured(config)) return new Response(null, {status:503, headers});
  try {
    const payload = await authenticatedPayload(request, config);
    if (!payload) return new Response(null, {status:401, headers});
    // Do not interpret login credentials or an undated envelope as removal.
    if (!Number.isSafeInteger(payload.issued_at) || payload.issued_at <= 0 ||
        payload.issued_at > Math.floor(Date.now() / 1000) ||
        Object.keys(payload).some(key => !["algorithm","app_id","issued_at","user_id"].includes(key))) {
      return new Response(null, {status:503, headers});
    }
    const match = await lookupSubject(payload, config, database);
    if (match.status !== "matched") return new Response(null, {status:503, headers});
    const target = match.connection;
    const lifecycle = createProviderConnectionLifecycle({database});
    const result = await lifecycle.disconnectSafely({
      // The resolver joins the active Shopify installation, never a request-supplied store.
      installationAuthority: {
        authority:"shopify_installation_verified", status:"active",
        workspaceId:target.workspace_id, installGeneration:Number(target.install_generation),
      },
      provider:"meta", reason:"meta_deauthorize_callback",
      expected:{connectionId:target.connection_id,version:Number(target.connection_version)},
      async verifyBeforeDisconnect(current) {
        const changed = Date.parse(current.lifecycleChangedAt);
        if (!Number.isFinite(changed) || payload.issued_at * 1000 <= changed ||
            current.credentialId !== target.credential_id) return false;
        const locked = await lookupSubject(payload, config, database);
        return locked.status === "matched" && [
          "workspace_id","installation_id","install_generation","connection_id","connection_version","credential_id",
        ].every(key => locked.connection[key] === target[key]);
      },
      // A verified callback must never fall back to a second provider call.
      revoke: async () => { throw new Error("DISCONNECT_RECEIPT_REQUIRED"); },
    });
    if (result.status === "refresh_in_progress") {
      // The guard returned before G04 started. Revalidate under the row lock
      // and handle a refresh that ended between the two transactions.
      const digest = metaOAuthSubject({
        appId:config.META_APP_ID, appSecret:config.META_APP_SECRET,
      }, payload.user_id);
      const args = [Buffer.from(digest, "hex"), target.connection_id, target.connection_version,
        target.credential_id, payload.issued_at];
      let {rows} = await database.query(
        "select integrations.defer_meta_removal($1::bytea,$2::uuid,$3::bigint,$4::uuid,$5::bigint) as outcome", args,
      );
      // The marker is committed. A transient lock has no refresh-close event.
      if (rows.length === 1 && rows[0].outcome === "contended") {
        ({rows} = await database.query(
          "select integrations.resume_meta_removal($1::bytea,$2::uuid,$3::bigint,$4::uuid,$5::bigint) as outcome", args,
        ));
      }
      if (rows.length === 1 && rows[0].outcome === "disconnected") return new Response(null, {status:200, headers});
      if (rows.length === 1 && rows[0].outcome === "pending") return new Response(null, {status:202, headers});
    }
    if (result.status === "disconnected") return new Response(null, {status:200, headers});
  } catch {
    // Never expose a database error or acknowledge a failed lookup.
    return new Response(null, {status:503, headers});
  }
  return new Response(null, {status:503, headers});
}
