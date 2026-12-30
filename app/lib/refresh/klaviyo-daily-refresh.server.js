import {prepareKlaviyoDailyWrite} from "../database/dataset-reconciliation.server.js";
import {createKlaviyoRawCaptureExecution} from "./klaviyo-raw-server.server.js";
import {createDailyRefreshExecution} from "./daily-refresh.server.js";

export function createKlaviyoDailyRefreshExecution({
  deliver, datasetPoolFactory, loadClickIdentity, ...capture
} = {}) {
  if (loadClickIdentity !== undefined && typeof loadClickIdentity !== "function") throw new TypeError("KLAVIYO_CLICK_IDENTITY_REQUIRED");
  return createDailyRefreshExecution({
    capture, createCapture: createKlaviyoRawCaptureExecution, deliver, datasetPoolFactory,
    async prepareDataset(input, withProducts) {
      const {owner, signal, limits} = input;
      const bind = klaviyoClickIdentity => prepareKlaviyoDailyWrite({...input, klaviyoClickIdentity});
      if (loadClickIdentity) {
        const identity = await loadClickIdentity({owner, signal, deadlineAt: limits.deadlineAt});
        if (!identity) return {status:"unconfirmed", holds:[{reason:"klaviyo_click_identity_unavailable"}]};
        return bind(identity);
      }
      return withProducts(access => bind({owner, grantedScopes:["read_products"], maxPages:20, admin:access.admin}));
    },
  });
}
