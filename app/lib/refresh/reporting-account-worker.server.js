import {startProductsResumeWorker} from "./products-resume-worker.server.js";

// Private refresh host. The server supplies a dedicated coordinator session and
// its approved per-account plans. Never accept client options from Settings.
export async function startReportingAccountRefresh({client, resolveOptions, onError, onResult}) {
  const {rows} = await client.query("select current_user as worker_role");
  if (rows.length !== 1 || rows[0].worker_role !== "adstable_refresh_coordinator"
      || typeof resolveOptions !== "function") throw Error("REFRESH_COORDINATOR_REQUIRED");
  return startProductsResumeWorker({
    client, onError, onResult,
    async resolveOptions(ticket) {
      const options = await resolveOptions(ticket);
      // A raw-only plan would leave the daily job paused at Dataset handoff.
      if (ticket.stage === "source" && typeof options?.deliver !== "function") return null;
      return options;
    }
  });
}
