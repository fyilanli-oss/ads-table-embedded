import {datasetConsumptionMatches} from "../database/dataset-reconciliation.server.js";

// A delivery failure must never turn a closed provider job back into a refresh.
export async function deliverClosedDataset({owner, receipt, businessDate, deliver}) {
  if (!receipt?.jobCompleted || !datasetConsumptionMatches(receipt, owner, businessDate, receipt.timeZone)) {
    return "waiting_for_dataset";
  }
  try {
    return await deliver({owner, receipt}) === true ? "delivered" : "unconfirmed";
  } catch {
    return "unconfirmed";
  }
}
