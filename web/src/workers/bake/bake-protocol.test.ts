// V6.11 (P569; §6.1): one job in a worker made for it, ended after it, that rejects never; and the look that stays
// open. The worker is a fake one: it answers, refuses, dies, hangs, or is stopped.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { type BakeAnswer, type BakeAsk, type BakeResult, type BakeSay, CANCEL_WAIT_MS, type CutFiles, type Look, type LookAsk, openLook, runBake, type WallAsk } from "./bake-protocol";

class FakeWorker {
  onmessage: ((e: { data: BakeAnswer }) => void) | null = null;
  onerror: (() => void) | null = null;
  readonly sent: BakeSay[] = [];
  ended = 0;
  postMessage(say: BakeSay): void {
    this.sent.push(say);
  }
  terminate(): void {
    this.ended += 1;
  }
  says(data: BakeAnswer): void {
    this.onmessage?.({ data });
  }
  get kinds(): string[] {
    return this.sent.map((say) => say.type);
  }
}

const TOOL = { url: "/x", bytes: 1, sha256: "0" };
const ASK: Exclude<BakeAsk, { job: "look" }> = { job: "cut", tool: TOOL, parts: [], cuts: [], cutter: "best", intoCut: "a" };
const CUT: CutFiles = { cutter: "best", parts: [], bytes: 0 };
const RESULT: BakeResult = { job: "cut", cut: CUT };
const WALL = { area: [] } as unknown as WallAsk;
const PLACE = { s: 1, cx: 1, foot: 1 };
const LOOK = { frames: 3 } as unknown as Look;
const STILL = {} as unknown as ImageBitmap;

function run(more: Partial<Parameters<typeof runBake>[1]> = {}) {
  const worker = new FakeWorker();
  const stop = new AbortController();
  const result = runBake(ASK, { signal: stop.signal, make: () => worker as unknown as Worker, ...more });
  return { worker, stop, result };
}
function look() {
  const worker = new FakeWorker();
  const stop = new AbortController();
  const steps: unknown[] = [];
  const open = openLook({ tool: TOOL } as unknown as LookAsk, { signal: stop.signal, make: () => worker as unknown as Worker, onProgress: (step) => steps.push(step) });
  return { worker, stop, open, steps };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  expect(vi.getTimerCount()).toBe(0);
  vi.useRealTimers();
});

describe("runBake", () => {
  it("asks, hands on what is done so far, answers with the result, and ends the worker", async () => {
    const steps: unknown[] = [];
    const { worker, result } = run({ onProgress: (p) => steps.push(p) });
    expect(worker.sent).toEqual([{ type: "ask", ask: ASK }]);
    worker.says({ type: "progress", stage: "download", done: 3, total: 9 });
    worker.says({ type: "done", result: RESULT });
    await expect(result).resolves.toBe(RESULT);
    expect(steps).toEqual([{ stage: "download", done: 3, total: 9 }]);
    expect(worker.ended).toBe(1);
  });

  it("a reason, or a worker that dies, is a value", async () => {
    const refused = run();
    refused.worker.says({ type: "failed", why: "no_gpu" });
    await expect(refused.result).resolves.toEqual({ failed: "no_gpu" });
    const dead = run();
    dead.worker.onerror?.();
    await expect(dead.result).resolves.toEqual({ failed: "failed" });
    expect([refused.worker.ended, dead.worker.ended]).toEqual([1, 1]);
  });

  it.each<[string, (() => Promise<boolean>) | undefined, boolean]>([
    ["written down", () => Promise.resolve(true), true],
    ["not written down", () => Promise.resolve(false), false],
    ["the page's own fault", () => Promise.reject(new Error("x")), false],
    ["nobody asked for it", undefined, false],
  ])("a whole cut is told to the page, and the drawing waits for the answer: %s", async (_, onCut, kept) => {
    const { worker, result } = run(onCut === undefined ? {} : { onCut });
    worker.says({ type: "cut", cut: CUT });
    expect(worker.kinds).toEqual(["ask"]);
    await vi.advanceTimersByTimeAsync(0);
    expect(worker.sent.at(-1)).toEqual({ type: "cutKept", kept });
    worker.says({ type: "done", result: RESULT });
    await result;
  });

  it("stopped: the worker lets go first and is then ended; one that does not is ended after five seconds", async () => {
    const steps: unknown[] = [];
    const tidy = run({ onProgress: (p) => steps.push(p) });
    tidy.stop.abort();
    expect(tidy.worker.kinds).toEqual(["ask", "cancel"]);
    expect(tidy.worker.ended).toBe(0);
    tidy.worker.says({ type: "progress", stage: "cut", done: 1, total: 2 });
    // The job was done in the same moment: it still counts as stopped.
    tidy.worker.says({ type: "done", result: RESULT });
    await expect(tidy.result).resolves.toEqual({ failed: "cancelled" });
    expect(steps).toEqual([]);
    const hung = run();
    hung.stop.abort();
    await vi.advanceTimersByTimeAsync(CANCEL_WAIT_MS - 1);
    expect(hung.worker.ended).toBe(0);
    await vi.advanceTimersByTimeAsync(1);
    await expect(hung.result).resolves.toEqual({ failed: "cancelled" });
    expect(hung.worker.ended).toBe(1);
  });

  it("stopped before it began: no worker is made", async () => {
    const make = vi.fn<() => Worker>();
    await expect(runBake(ASK, { signal: AbortSignal.abort(), make })).resolves.toEqual({ failed: "cancelled" });
    expect(make).not.toHaveBeenCalled();
  });
});

describe("openLook", () => {
  it("the first look, then one still for each wall or place, in order; closed: the worker lets go, then ends", async () => {
    const { worker, open, steps } = look();
    worker.says({ type: "progress", stage: "download", done: 3, total: 9 });
    expect(steps).toEqual([{ stage: "download", done: 3, total: 9 }]);
    worker.says({ type: "look", look: LOOK });
    await expect(open.first).resolves.toBe(LOOK);
    const [a, b] = [open.again(WALL, PLACE), open.again(WALL, PLACE)];
    const other = {} as unknown as ImageBitmap;
    worker.says({ type: "still", still: STILL });
    worker.says({ type: "still", still: other });
    await expect(a).resolves.toBe(STILL);
    await expect(b).resolves.toBe(other);
    expect(worker.kinds).toEqual(["ask", "again", "again"]);
    open.close();
    open.close();
    expect(worker.kinds.slice(3)).toEqual(["cancel"]);
    expect(worker.ended).toBe(0);
    worker.says({ type: "failed", why: "cancelled" });
    expect(worker.ended).toBe(1);
    await expect(open.again(WALL, PLACE)).rejects.toThrow("cancelled");
  });

  it("a failure answers the first look and every still that waits", async () => {
    const early = look();
    early.worker.says({ type: "failed", why: "too_slow" });
    await expect(early.open.first).resolves.toEqual({ failed: "too_slow" });
    const late = look();
    late.worker.says({ type: "look", look: LOOK });
    const still = late.open.again(WALL, PLACE);
    late.worker.onerror?.();
    await expect(still).rejects.toThrow("failed");
    await expect(late.open.first).resolves.toBe(LOOK);
    expect([early.worker.ended, late.worker.ended]).toEqual([1, 1]);
  });

  it("stopped by the signal, before and while it runs; one that hangs is ended after five seconds", async () => {
    const { worker, stop, open } = look();
    stop.abort();
    expect(worker.kinds).toEqual(["ask", "cancel"]);
    await vi.advanceTimersByTimeAsync(CANCEL_WAIT_MS);
    await expect(open.first).resolves.toEqual({ failed: "cancelled" });
    expect(worker.ended).toBe(1);
    const never = new FakeWorker();
    const none = openLook({ tool: TOOL } as unknown as LookAsk, { signal: AbortSignal.abort(), make: () => never as unknown as Worker });
    await expect(none.first).resolves.toEqual({ failed: "cancelled" });
    expect(never.sent).toEqual([]);
  });
});
