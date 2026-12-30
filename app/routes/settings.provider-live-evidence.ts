// Retired EO-04 probe. Stale Settings tabs cannot initiate a provider read.
function retired() {
  return new Response(null, {status: 410, headers: {"cache-control": "no-store"}});
}

export const loader = retired;
export const action = retired;
