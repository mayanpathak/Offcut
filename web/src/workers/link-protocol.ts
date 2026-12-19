// The download worker's two messages and its answers, and the one function that runs it (docs/link D-797). Its own
// small protocol, not `rpc-worker.ts`': there a cancel is a flag that a job reads between two steps, and here it
// must end a `fetch` that is waiting.

import linkWorkerUrl from "./link.worker.ts?worker&url";

/** `bytes`: the count the helper gave for the file, which the stored one must have. */
export type StoreAsk = { url: string; bytes: number };

export type StoreResult =
  | { ok: { bytes: number } }
  /** `storage`: the browser could not keep it. `network`: the helper's answer broke off too often. `short`: not the count. */
  | { failed: "storage" | "network" | "short" }
  | { cancelled: true };

export type LinkWorkerRequest = { type: "store"; ask: StoreAsk } | { type: "cancel" };
export type LinkWorkerAnswer = { type: "progress"; bytes: number } | { type: "done"; result: StoreResult };

/** After a cancel the worker removes the file it wrote; it is ended anyway when that takes longer. */
export const CANCEL_WAIT_MS = 5_000;

/** Writes the helper's file into the private storage, in a worker made for it and ended after it. */
export function storeLinkFile(
  ask: StoreAsk,
  onProgress: (bytes: number) => void,
  signal: AbortSignal,
  make: () => Worker = () => new Worker(linkWorkerUrl, { type: "module" }),
): Promise<StoreResult> {
  if (signal.aborted) {
    return Promise.resolve({ cancelled: true });
  }
  return new Promise((resolve) => {
    const worker = make();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const end = (result: StoreResult): void => {
      clearTimeout(timer);
      signal.removeEventListener("abort", cancel);
      worker.terminate();
      resolve(result);
    };
    const send = (request: LinkWorkerRequest): void => worker.postMessage(request);
    const cancel = (): void => {
      send({ type: "cancel" });
      timer = setTimeout(() => end({ cancelled: true }), CANCEL_WAIT_MS);
    };
    worker.onmessage = ({ data }: MessageEvent<LinkWorkerAnswer>) => {
      if (data.type === "done") {
        end(signal.aborted ? { cancelled: true } : data.result);
      } else if (!signal.aborted) {
        onProgress(data.bytes);
      }
    };
    // A worker that could not start or that died: the file is not there.
    worker.onerror = () => end(signal.aborted ? { cancelled: true } : { failed: "storage" });
    signal.addEventListener("abort", cancel, { once: true });
    send({ type: "store", ask });
  });
}
