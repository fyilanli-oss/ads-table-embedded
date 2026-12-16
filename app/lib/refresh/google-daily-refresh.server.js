import {createGoogleRawCaptureExecution} from "./google-raw-server.server.js";
import {prepareGoogleDailyProductIdentity} from "./google-daily-product-identity.server.js";
import {createDailyRefreshExecution} from "./daily-refresh.server.js";

export function createGoogleDailyRefreshExecution({
  deliver, datasetPoolFactory, productIdentity, ...capture
} = {}) {
  if (typeof deliver !== "function") throw new TypeError("GOOGLE_DAILY_DELIVERY_REQUIRED");
  return createDailyRefreshExecution({
    capture: {...capture, collectCatalogUsage: true}, createCapture: createGoogleRawCaptureExecution,
    deliver, datasetPoolFactory,
    async prepareDataset(input) {
      if (!productIdentity) return;
      try {await prepareGoogleDailyProductIdentity({...input, options: productIdentity});}
      catch {return {held: "google_product_identity_unconfirmed"};}
    },
  });
}
