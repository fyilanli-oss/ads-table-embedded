import {createGoogleRawCaptureExecution} from "./google-raw-server.server.js";
import {createDailyRefreshExecution} from "./daily-refresh.server.js";

export function createGoogleDailyRefreshExecution({
  deliver, datasetPoolFactory, productIdentity, ...capture
} = {}) {
  if (typeof deliver !== "function") throw new TypeError("GOOGLE_DAILY_DELIVERY_REQUIRED");
  return createDailyRefreshExecution({
    capture: {...capture, collectCatalogUsage: true, productIdentity}, createCapture: createGoogleRawCaptureExecution,
    deliver, datasetPoolFactory,
  });
}
