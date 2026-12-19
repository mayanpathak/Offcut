import { describe, expect, it } from "vitest";

import { type LoopDeps, PIECE_BYTES, RESUMES, storeLoop } from "./link-store-loop";

/** The file's byte `i`: a pattern no shift keeps. */
const byteAt = (i: number): number => (i * 31 + (i >> 8)) & 255;
const part = (from: number, length: number): Uint8Array => Uint8Array.from({ length }, (_, i) => byteAt(from + i));

type Step = number | "break" | "cancel";

/** Runs the loop on a file of `total` bytes whose bodies arrive as `bodies` says: chunk sizes, a break, or a cancel. */
async function run(total: number, bodies: Step[][], o: { refuseAt?: number; tickMs?: number } = {}) {
  const stored = new Uint8Array(total + PIECE_BYTES);
  const writes: [number, number][] = [];
  const opened: number[] = [];
  const told: number[] = [];
  const stop = new AbortController();
  let clock = 0;
  const deps: LoopDeps = {
    open: (from) => {
      opened.push(from);
      const steps = [...(bodies.shift() ?? ["break" as const])];
      let at = from;
      return Promise.resolve({
        read: () => {
          const step = steps.shift();
          if (step === "break") {
            return Promise.reject(new TypeError("network error"));
          }
          if (step === "cancel") {
            stop.abort();
            return Promise.reject(new DOMException("aborted", "AbortError"));
          }
          if (step === undefined) {
            return Promise.resolve({ done: true });
          }
          at += step;
          return Promise.resolve({ done: false, value: part(at - step, step) });
        },
      });
    },
    write: (piece, at) => {
      if (o.refuseAt !== undefined && at >= o.refuseAt) {
        throw new DOMException("full", "QuotaExceededError");
      }
      stored.set(piece, at);
      writes.push([at, piece.length]);
    },
    progress: (bytes) => told.push(bytes),
    now: () => (clock += o.tickMs ?? 1_000),
    pause: () => Promise.resolve(),
    signal: stop.signal,
  };
  const result = await storeLoop(total, deps);
  const right = (): boolean => stored.subarray(0, total).every((value, i) => value === byteAt(i));
  return { result, writes, opened, told, right };
}

const MIB = 1024 * 1024;

describe("the download worker's loop (D-797)", () => {
  it("writes the exact file in pieces of 4 MiB, whatever the chunks are", async () => {
    const total = 9 * MIB + 5;
    const { result, writes, opened, told, right } = await run(total, [[3 * MIB, 5 * MIB, 1, MIB + 4]]);
    expect(result).toEqual({ ok: { bytes: total } });
    expect(writes).toEqual([[0, PIECE_BYTES], [PIECE_BYTES, PIECE_BYTES], [2 * PIECE_BYTES, MIB + 5]]);
    expect(opened).toEqual([0]);
    expect(told.at(-1)).toBe(total);
    expect(right()).toBe(true);
  });

  it("goes on from the byte a body broke at", async () => {
    const total = 6 * MIB;
    const { result, opened, right } = await run(total, [[5 * MIB, "break"], ["break"], [MIB]]);
    expect(result).toEqual({ ok: { bytes: total } });
    expect(opened).toEqual([0, 5 * MIB, 5 * MIB]);
    expect(right()).toBe(true);
  });

  it("gives up after three openings more", async () => {
    const { result, opened } = await run(100, [[10, "break"], [10, "break"], [10, "break"], [10, "break"], [60]]);
    expect(result).toEqual({ failed: "network" });
    expect(opened).toEqual([0, 10, 20, 30]);
    expect(opened).toHaveLength(1 + RESUMES);
  });

  it("a file shorter or longer than the helper said is `short`", async () => {
    expect((await run(100, [[60, 39]])).result).toEqual({ failed: "short" });
    const long = await run(100, [[60, 41]]);
    expect(long.result).toEqual({ failed: "short" });
    expect(long.writes).toEqual([]);
  });

  it("a cancel between two pieces ends it, and nothing is asked for again", async () => {
    const { result, opened, writes } = await run(9 * MIB, [[5 * MIB, "cancel"]]);
    expect(result).toEqual({ cancelled: true });
    expect(opened).toEqual([0]);
    expect(writes).toEqual([[0, PIECE_BYTES]]);
  });

  it("a storage that refuses is `storage`: at a whole piece, at the end and after a break", async () => {
    expect((await run(9 * MIB, [[9 * MIB]], { refuseAt: PIECE_BYTES })).result).toEqual({ failed: "storage" });
    expect((await run(10, [[10]], { refuseAt: 0 })).result).toEqual({ failed: "storage" });
    expect((await run(10, [[5, "break"], [5]], { refuseAt: 0 })).result).toEqual({ failed: "storage" });
  });

  it("tells its progress at most five times a second, and the end always", async () => {
    const { told } = await run(40 * MIB, [Array<number>(10).fill(4 * MIB)], { tickMs: 50 });
    expect(told).toEqual([4 * MIB, 20 * MIB, 36 * MIB, 40 * MIB]);
  });
});
