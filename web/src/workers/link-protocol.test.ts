import { afterEach, describe, expect, it, vi } from "vitest";

import { CANCEL_WAIT_MS, type LinkWorkerAnswer, type LinkWorkerRequest, storeLinkFile, type StoreResult } from "./link-protocol";

vi.mock("./link.worker.ts?worker&url", () => ({ default: "link.worker.js" }));

class FakeWorker {
  onmessage: ((event: MessageEvent<LinkWorkerAnswer>) => void) | null = null;
  onerror: (() => void) | null = null;
  sent: LinkWorkerRequest[] = [];
  terminate = vi.fn();
  postMessage(request: LinkWorkerRequest): void {
    this.sent.push(request);
  }
  say(data: LinkWorkerAnswer): void {
    this.onmessage?.({ data } as MessageEvent<LinkWorkerAnswer>);
  }
}

const ASK = { url: "http://helper/file", bytes: 10 };

function start(): { worker: FakeWorker; told: number[]; stop: AbortController; result: Promise<StoreResult> } {
  const worker = new FakeWorker();
  const told: number[] = [];
  const stop = new AbortController();
  return { worker, told, stop, result: storeLinkFile(ASK, (bytes) => told.push(bytes), stop.signal, () => worker as unknown as Worker) };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("running the download worker", () => {
  it("asks once, passes the progress on and ends the worker with its answer", async () => {
    const { worker, told, result } = start();
    worker.say({ type: "progress", bytes: 4 });
    worker.say({ type: "done", result: { ok: { bytes: 10 } } });
    expect(await result).toEqual({ ok: { bytes: 10 } });
    expect(worker.sent).toEqual([{ type: "store", ask: ASK }]);
    expect(told).toEqual([4]);
    expect(worker.terminate).toHaveBeenCalledOnce();
  });

  it("a cancel waits for the worker to remove its file, 5 s at most", async () => {
    vi.useFakeTimers();
    const quick = start();
    quick.stop.abort();
    expect(quick.worker.sent.at(-1)).toEqual({ type: "cancel" });
    quick.worker.say({ type: "progress", bytes: 9 });
    expect(quick.worker.terminate).not.toHaveBeenCalled();
    quick.worker.say({ type: "done", result: { ok: { bytes: 10 } } });
    expect(await quick.result).toEqual({ cancelled: true });
    expect(quick.told).toEqual([]);
    const stuck = start();
    stuck.stop.abort();
    await vi.advanceTimersByTimeAsync(CANCEL_WAIT_MS);
    expect(await stuck.result).toEqual({ cancelled: true });
    expect(stuck.worker.terminate).toHaveBeenCalledOnce();
  });

  it("a worker that dies is the storage's failure; a cancel before the start makes none", async () => {
    const { worker, result } = start();
    worker.onerror?.();
    expect(await result).toEqual({ failed: "storage" });
    const stop = new AbortController();
    stop.abort();
    const make = vi.fn<() => Worker>();
    expect(await storeLinkFile(ASK, () => undefined, stop.signal, make)).toEqual({ cancelled: true });
    expect(make).not.toHaveBeenCalled();
  });
});
