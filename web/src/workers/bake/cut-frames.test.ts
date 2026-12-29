// V6.11 (P571; D-1184, D-1213): a part's pictures through a cutter that is not
// the model: each once and in order, the flicker control set back where the
// camera cuts, a cancel, a lost chip and work that stands still.

import { afterEach, describe, expect, it, vi } from "vitest";

import { type CutFrame, cutFrames, TICK_MS, TICKS_MAX } from "./cut-frames";
import { type OpenCutter, Trouble } from "./cutter";
import type { PartReader } from "./read-part";

type Log = string[];
function cutterOf(log: Log, o: { loseAt?: number; standAt?: number } = {}): OpenCutter {
  let n = 0;
  return {
    cut: () => {
      n += 1;
      log.push("cut");
      if (n === o.loseAt) {
        return Promise.reject(new Trouble("gpu_lost"));
      }
      return n === o.standAt ? new Promise(() => undefined) : Promise.resolve({ n } as unknown as OffscreenCanvas);
    },
    settled: () => {
      log.push("settled");
      return Promise.resolve();
    },
    reset: () => log.push("reset"),
    close: () => undefined,
  };
}
/** Pictures at `times`, as `openPart` gives them. `silentFrom`: it never answers from there on; `failAt`: it cannot decode that one. */
type PartOptions = { silentFrom?: number; failAt?: number };
function partOf(times: readonly number[], o: PartOptions = {}): { part: PartReader; frames: { closed: number }[] } {
  const frames: { closed: number }[] = [];
  let n = 0;
  const next: PartReader["next"] = async () => {
    await new Promise((r) => setTimeout(r, 0));
    const atUs = times[n];
    if (n === o.failAt) {
      throw new Trouble("decode");
    }
    if (n === o.silentFrom) {
      return new Promise(() => undefined);
    }
    if (atUs === undefined) {
      return undefined;
    }
    const frame = { closed: 0, close: () => void (frame.closed += 1) };
    frames.push(frame);
    n += 1;
    return { n: n - 1, atUs, writeUs: atUs, lengthUs: 40_000, frame: frame as unknown as VideoFrame };
  };
  return { part: { total: times.length, next, close: () => undefined, mostWaiting: () => 0 }, frames };
}
/** `count` pictures at `rate` a second. */
const evenTimes = (rate: number, count: number): number[] => Array.from({ length: count }, (_, i) => Math.round((i * 1_000_000) / rate));
const SIZE = { w: 1920, h: 1080 };
function run(times: readonly number[], o: { cuts?: number[]; cutter?: Parameters<typeof cutterOf>[1]; reads?: PartOptions; signal?: AbortSignal; onCut?: (cut: CutFrame) => void | Promise<void>; hasJumped?: (n: number) => boolean } = {}) {
  const log: Log = [];
  const { part, frames } = partOf(times, o.reads);
  const seen: { n: number; at: number; cutout: number; isNewScene: boolean }[] = [];
  const done = cutFrames(part, cutterOf(log, o.cutter), {
    size: SIZE,
    cuts: o.cuts ?? [],
    signal: o.signal ?? new AbortController().signal,
    ...(o.hasJumped === undefined ? {} : { hasJumped: (p) => o.hasJumped?.(p.n) === true }),
    onCut: async (cut) => {
      seen.push({ n: cut.n, at: cut.atUs, cutout: (cut.cutout as unknown as { n: number }).n, isNewScene: cut.isNewScene });
      await o.onCut?.(cut);
    },
  }).catch((thrown: unknown) => (thrown instanceof Trouble ? thrown.why : String(thrown)));
  return { done, seen, log, frames };
}
afterEach(() => {
  vi.useRealTimers();
});

describe("a part through the cutter", () => {
  it("every picture once, with its own cutout, in order; the chip is waited for after every second", async () => {
    const times = evenTimes(25, 41);
    const { done, seen, log, frames } = run(times);
    expect(await done).toBe(41);
    expect(seen).toEqual(times.map((at, n) => ({ n, at, cutout: n + 1, isNewScene: n === 0 })));
    expect(frames.every((f) => f.closed === 1)).toBe(true);
    const work = log.slice(1);
    expect(log[0]).toBe("reset");
    expect(work.filter((l) => l === "settled")).toHaveLength(20);
    expect(work.join(" ")).not.toContain("cut cut cut");
  });

  it("set back at a part's start, at each of the camera's cuts and at a jump nobody told of, before that picture is cut", async () => {
    const times = evenTimes(25, 60);
    // One a millisecond late by its rounding, one between two pictures, two in one place.
    const { done, seen, log } = run(times, { cuts: [1_210_000, 401_000, 1_205_000], hasJumped: (n) => n === 50 });
    await done;
    expect(seen.filter((s) => s.isNewScene).map((s) => s.n)).toEqual([0, 10, 31, 50]);
    expect(log.filter((l) => l === "reset")).toHaveLength(4);
    const cutsBefore = log.flatMap((l, i) => (l === "reset" ? [log.slice(0, i).filter((x) => x === "cut").length] : []));
    expect(cutsBefore).toEqual([0, 10, 31, 50]);
  });

  it("a cancel ends it within one picture, and every picture is closed", async () => {
    const stop = new AbortController();
    const { done, seen, frames } = run(evenTimes(30, 300), {
      signal: stop.signal,
      onCut: (cut) => {
        if (cut.n === 12) {
          stop.abort();
        }
      },
    });
    expect(await done).toBe("cancelled");
    expect(seen).toHaveLength(13);
    expect(frames.every((f) => f.closed === 1)).toBe(true);
  });

  it("cancelled before it began: nothing is cut", async () => {
    const { done, seen } = run(evenTimes(30, 30), { signal: AbortSignal.abort() });
    expect(await done).toBe("cancelled");
    expect(seen).toEqual([]);
  });

  it("a lost chip and a broken file say so", async () => {
    expect(await run(evenTimes(30, 30), { cutter: { loseAt: 5 } }).done).toBe("gpu_lost");
    expect(await run(evenTimes(30, 30), { reads: { failAt: 5 } }).done).toBe("decode");
  });

  it.each<[string, Parameters<typeof run>[1]]>([
    ["a file that never answers", { reads: { silentFrom: 4 } }],
    ["a model that never answers", { cutter: { standAt: 4 } }],
    ["a taker that never answers", { onCut: (cut) => (cut.n === 4 ? new Promise(() => undefined) : undefined) }],
  ])("%s ends it after 30 seconds without a picture (D-1213)", async (_, o) => {
    vi.useFakeTimers();
    let ended: unknown;
    const { done, seen } = run(evenTimes(30, 60), o);
    void done.then((why) => (ended = why));
    await vi.advanceTimersByTimeAsync(1_000);
    const before = seen.length;
    expect(before).toBeGreaterThan(2);
    await vi.advanceTimersByTimeAsync(TICK_MS * (TICKS_MAX - 1));
    expect(ended).toBeUndefined();
    await vi.advanceTimersByTimeAsync(TICK_MS);
    expect(ended).toBe("failed");
  });

  it("slow is not standing still: a picture every 20 seconds goes on", async () => {
    vi.useFakeTimers();
    const { done } = run(evenTimes(30, 8), { onCut: () => new Promise((r) => setTimeout(r, 20_000)) });
    await vi.advanceTimersByTimeAsync(8 * 20_000 + 1_000);
    expect(await done).toBe(8);
  });
});
