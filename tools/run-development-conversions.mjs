import {runDevelopmentConversions} from "../app/lib/refresh/development-conversions-start.server.js";

const args = process.argv.slice(2);
const controller = new AbortController();
const abort = () => controller.abort();
process.once("SIGTERM", abort);
process.once("SIGINT", abort);
let result;
try {
  if (args.length !== 4 || args[0] !== "--provider" || args[2] !== "--operation-id") {
    result = {status: "stopped", reason: "development_start_arguments_invalid"};
  } else {
    result = await runDevelopmentConversions({
      environment: process.env, provider: args[1], operationId: args[3], signal: controller.signal,
    });
  }
} catch {
  result = {status: "unconfirmed", reason: "development_execution_unconfirmed"};
} finally {
  process.removeListener("SIGTERM", abort);
  process.removeListener("SIGINT", abort);
}
process.stdout.write(JSON.stringify(result) + "\n");
process.exitCode = result.status === "completed" && result.delivery === "delivered" ? 0 : 1;
