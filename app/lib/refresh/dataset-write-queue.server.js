class DatasetWriteQueueError extends Error {
  constructor(code) {
    super(code);
    this.name = "DatasetWriteQueueError";
  }
}

export function datasetWriteQueueReason(error) {
  return error instanceof DatasetWriteQueueError ? error.message : null;
}

// Orders ready jobs handled by one refresh worker process. Existing SQL
// claim/fence and checkpoint checks remain the durable write authority.
export function createDatasetWriteQueue() {
  const waiting = new Map();
  const admitted = new Set();
  let active = false;

  function dispatch() {
    if (active || waiting.size === 0) return;
    const [key, job] = waiting.entries().next().value;
    waiting.delete(key);
    job.cleanup();
    active = true;
    Promise.resolve().then(() => {
      if (job.signal?.aborted) throw new DatasetWriteQueueError("dataset_queue_aborted");
      if (job.deadlineAt <= job.now()) throw new DatasetWriteQueueError("dataset_queue_expired");
      return job.write();
    }).then(job.resolve, job.reject).finally(() => {
      admitted.delete(key);
      active = false;
      dispatch();
    });
  }

  return function enqueue({claim, deadlineAt, now = Date.now, signal, write}) {
    if (typeof claim?.id !== "string" || !claim.id || claim.fence === undefined
      || !Number.isSafeInteger(deadlineAt) || typeof now !== "function" || typeof write !== "function") {
      throw new TypeError("DATASET_WRITE_QUEUE_INPUT_INVALID");
    }
    const key = JSON.stringify([claim.workspaceId, claim.provider, claim.accountId, claim.installGeneration, claim.id, claim.fence]);
    if (admitted.has(key)) return Promise.reject(new DatasetWriteQueueError("dataset_queue_duplicate"));
    if (signal?.aborted) return Promise.reject(new DatasetWriteQueueError("dataset_queue_aborted"));
    if (deadlineAt <= now()) return Promise.reject(new DatasetWriteQueueError("dataset_queue_expired"));

    return new Promise((resolve, reject) => {
      const cleanup = () => {
        clearTimeout(timer);
        signal?.removeEventListener("abort", onAbort);
      };
      const remove = reason => {
        if (!waiting.delete(key)) return;
        cleanup();
        admitted.delete(key);
        reject(new DatasetWriteQueueError(reason));
      };
      const onAbort = () => remove("dataset_queue_aborted");
      const timer = setTimeout(() => remove("dataset_queue_expired"), deadlineAt - now());
      signal?.addEventListener("abort", onAbort, {once: true});
      admitted.add(key);
      waiting.set(key, {deadlineAt, now, signal, write, resolve, reject, cleanup});
      dispatch();
    });
  };
}

export const enqueueDatasetWrite = createDatasetWriteQueue();
