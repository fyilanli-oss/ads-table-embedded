import {createKlaviyoRawCaptureExecution} from "./klaviyo-raw-server.server.js";
import {createDailyRefreshExecution} from "./daily-refresh.server.js";

export function createKlaviyoDailyRefreshExecution({
  deliver, datasetPoolFactory, loadClickIdentity, ...capture
} = {}) {
  if (typeof loadClickIdentity !== "function") throw new TypeError("KLAVIYO_CLICK_IDENTITY_REQUIRED");
  return createDailyRefreshExecution({
    capture, createCapture: createKlaviyoRawCaptureExecution, deliver, datasetPoolFactory,
    async prepareDataset({owner, signal, limits}) {
      const identity = await loadClickIdentity({owner, signal, deadlineAt: limits.deadlineAt});
      if (!identity) return {held: "klaviyo_click_identity_unavailable"};
      // The Dataset binder checks the same-shop Admin response and read_products.
      return {klaviyoClickIdentity: identity};
    },
  });
}
