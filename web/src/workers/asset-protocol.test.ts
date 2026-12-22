// V6.8 (D-879, P396): the intake worker's one run: made, answered, ended. A
// worker that refuses, dies, hangs, or is cancelled, with a fake one.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { type AssetWorkerAnswer, type AssetWorkerRequest, CANCEL_WAIT_MS, PROVE_MS, type TakeAsk, takeAsset, type TakeResult } from "./asset-protocol";

class FakeWorker {
  onmessage: ((e: { data: AssetWorkerAnswer }) => void) | null = null;
  onerror: (() => void) | null = null;
  readonly sent: AssetWorkerRequest["type"][] = [];
  ended = 0;
  postMessage(request: AssetWorkerRequest): void {
    this.sent.push(request.type);
  }
  terminate(): void {
    this.ended += 1;
  }
  says(data: AssetWorkerAnswer): void {
    this.onmessage?.({ data });
  }
}

const ASK: TakeAsk = { id: "0123456789abcdef", file: new Blob(["x"]), picture: false };
const TAKEN = { taken: { picture: false } } as unknown as TakeResult;

function run(ask = ASK) {
  const worker = new FakeWorker();
  const stop = new AbortController();
  const result = takeAsset(ask, stop.signal, () => worker as unknown as Worker);
  return { worker, stop, result };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("takeAsset", () => {
  it("hands the file over, answers what the worker says, and ends it", async () => {
    for (const answer of [TAKEN, { refused: "hdr" } as const]) {
      const { worker, result } = run();
      expect(worker.sent).toEqual(["take"]);
      worker.says({ type: "written" });
      worker.says({ type: "done", result: answer });
      await expect(result).resolves.toBe(answer);
      expect(worker.ended).toBe(1);
      expect(vi.getTimerCount()).toBe(0);
    }
  });

  it("a worker that dies before the file is stored has failed; one that dies of the file, or never ends, cannot read it", async () => {
    const early = run();
    early.worker.onerror?.();
    await expect(early.result).resolves.toEqual({ refused: "failed" });
    const crashed = run();
    crashed.worker.says({ type: "written" });
    crashed.worker.onerror?.();
    await expect(crashed.result).resolves.toEqual({ refused: "unreadable" });
    const picture = run({ ...ASK, picture: true });
    picture.worker.says({ type: "written" });
    vi.advanceTimersByTime(PROVE_MS);
    await expect(picture.result).resolves.toEqual({ refused: "unreadable_picture" });
    expect(picture.worker.ended).toBe(1);
  });

  it("a large file may take as long as it takes to store", async () => {
    const { worker, result } = run();
    vi.advanceTimersByTime(PROVE_MS * 10);
    expect(worker.ended).toBe(0);
    worker.says({ type: "done", result: TAKEN });
    await expect(result).resolves.toBe(TAKEN);
  });

  it("cancelled: the worker is told, has its moment to let go, and whatever it says then, it is cancelled", async () => {
    const answers = run();
    answers.stop.abort();
    expect(answers.worker.sent).toEqual(["take", "cancel"]);
    answers.worker.says({ type: "written" });
    expect(answers.worker.ended).toBe(0);
    answers.worker.says({ type: "done", result: TAKEN });
    await expect(answers.result).resolves.toEqual({ cancelled: true });
    const silent = run();
    silent.worker.says({ type: "written" });
    silent.stop.abort();
    vi.advanceTimersByTime(CANCEL_WAIT_MS);
    await expect(silent.result).resolves.toEqual({ cancelled: true });
    expect(silent.worker.ended).toBe(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("cancelled before it began makes no worker", async () => {
    const make = vi.fn();
    await expect(takeAsset(ASK, AbortSignal.abort(), make)).resolves.toEqual({ cancelled: true });
    expect(make).not.toHaveBeenCalled();
  });
});
