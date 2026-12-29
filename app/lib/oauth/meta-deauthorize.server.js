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
export async function verifyMetaSignedRequest(request, config) {
  if (request.method !== "POST" || !configured(config)) return false;
  try {
    const signed = await readSignedRequest(request);
    if (!signed) return false;
    const parts = signed.split(".");
    if (parts.length !== 2) return false;
    const [signature, encoded] = parts;
    const received = decodePart(signature);
    const expected = createHmac("sha256", config.META_APP_SECRET).update(encoded, "utf8").digest();
    if (received?.length !== expected.length || !timingSafeEqual(received, expected)) return false;
    const bytes = decodePart(encoded);
    if (!bytes) return false;
    const data = JSON.parse(new TextDecoder("utf-8", {fatal:true}).decode(bytes));
    return data?.algorithm === "HMAC-SHA256"
      && (!Object.hasOwn(data, "app_id") || data.app_id === config.META_APP_ID);
  } catch {
    return false;
  }
}

function configured(config) {
  return [config?.META_APP_ID, config?.META_APP_SECRET].every(
    value => typeof value === "string" && value.length > 0 && value.trim() === value,
  );
}

export async function handleMetaDeauthorize(request, config = process.env) {
  const headers = {"Cache-Control":"no-store"};
  if (request.method !== "POST") {
    return new Response(null, {status:405, headers:{...headers, Allow:"POST"}});
  }
  if (!configured(config)) return new Response(null, {status:503, headers});
  if (!await verifyMetaSignedRequest(request, config)) {
    return new Response(null, {status:401, headers});
  }
  // G03.6 verifies the envelope only. Do not acknowledge an unprocessed event.
  return new Response(null, {status:503, headers});
}
