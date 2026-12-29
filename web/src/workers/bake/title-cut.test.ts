// V6.11 (P597; D-1197 to D-1199, D-1210, §6.3): one cutout as the title keeps it, the grid of its moments, and the own room
// through a stand-in cutter. The way from a stored cut is in `compose-short.test.ts`, on real files.

import { describe, expect, it, vi } from "vitest";

import type { CoreApi } from "../../wasm/load-core";
import type { BakePart, TitleAsk } from "./bake-protocol";
import { type OpenCutter, Trouble } from "./cutter";
import type { PartFrame, Taken } from "./read-part";
import { INSIDE, LEAVE, LOOSE } from "./repair";
import { packPlane, unpackPlane, unpackPlanes } from "./runs";
import { cellsOf, type From, gridOf, joined, MOST_BYTES, titleCut, titleSize } from "./title-cut";

describe("one cutout", () => {
  const size = { w: 80, h: 40 };
  const full = new Uint8Array(80 * 40).fill(255);
  const plane = (value: (x: number) => number) => ({ w: 40, h: 20, data: Uint8Array.from({ length: 800 }, (_, i) => value(i % 40)) });

  it("is the matte in sixteen levels: under 8 of 255 is none, over 247 is all", () => {
    const grey = Uint8Array.from([0, 8, 9, 128, 246, 247, 255, 60]);
    expect([...joined(grey, { w: 8, h: 1 }, { w: 1, h: 1, data: Uint8Array.of(LEAVE) })]).toEqual([0, 0, 1, 8, 14, 15, 15, 4]);
  });

  it("without the loose patches, and whole where the inside was found, softly between", () => {
    const loose = joined(full, size, plane((x) => (x < 20 ? LOOSE : LEAVE)));
    expect([loose[10], loose[70]]).toEqual([0, 15]);
    const inside = joined(new Uint8Array(80 * 40), size, plane((x) => (x < 20 ? INSIDE : LEAVE)));
    expect([inside[10], inside[70]]).toEqual([15, 0]);
    expect(inside[40]).toBeGreaterThan(3);
    expect(inside[40]).toBeLessThan(12);
  });

  it("through a place: nobody outside the recording, though the inside reaches its edge", () => {
    const half = { x: -0.5, y: 0, stepX: 1 / 80, stepY: 1 / 40 };
    const got = joined(new Uint8Array(80 * 40), size, plane(() => INSIDE), half);
    expect([got[39], got[40], got[79]]).toEqual([0, 15, 15]);
  });

  it("stands upright, at most 1280 long, with even sides, never larger than the recording", () => {
    expect([titleSize(1920, 1080), titleSize(1080, 1920), titleSize(1088, 1920), titleSize(640, 360)]).toEqual([{ w: 1280, h: 720 }, { w: 720, h: 1280 }, { w: 726, h: 1280 }, { w: 640, h: 360 }]);
  });
});

describe("the grid", () => {
  it("is 48 cells long in the picture's shape, each the person's share in two hex digits", () => {
    const size = { w: 720, h: 1280 };
    const levels = new Uint8Array(720 * 1280);
    levels.fill(15, 720 * 640);
    const { w, h, cells } = cellsOf(levels, size);
    expect([w, h, cells.length]).toEqual([27, 48, 27 * 48 * 2]);
    expect(cells).toBe("00".repeat(27 * 24) + "ff".repeat(27 * 24));
  });

  it("takes the picture on screen at each moment, in its own file; a moment without one is left out", () => {
    const size = { w: 48, h: 2 };
    const frame = (part: number, timeUs: number, level: number) => ({ part, timeUs, data: packPlane(new Uint8Array(96).fill(level)) });
    const frames = [frame(0, 0, 1), frame(0, 40_000, 2), frame(1, 0, 3)];
    const grid = gridOf([{ part: 0, timeUs: 30_000, atMs: 9 }, { part: 0, timeUs: 39_999, atMs: 10 }, { part: 1, timeUs: 900_000, atMs: 11 }, { part: 2, timeUs: 0, atMs: 12 }], frames, size); // prettier-ignore
    expect(grid?.at.map(({ atMs, cells }) => [atMs, cells.slice(0, 2)])).toEqual([[9, "11"], [10, "22"], [11, "33"]]);
    expect(gridOf([], frames, size)).toBeNull();
  });
});

// ── The own room ─────────────────────────────────────────────────────────────

const [W, H] = [64, 36];
const part = (n: number): BakePart => ({ path: `rec${String(n)}`, codec: "avc1.64001F", width: W, height: H, rotation: "r0" });
/** A recording of 60 pictures a second: the table that the reader gives. */
const table = Float64Array.from({ length: 300 * 3 }, (_, i) => (i % 3 === 0 ? Math.floor(i / 3) * 16_667 : i % 3 === 1 ? 16_667 : 1));
const core = { openDemuxerReader: () => ({ videoSampleTable: () => table, free: () => undefined }) } as unknown as CoreApi;

function stage(o: { failAt?: number } = {}) {
  const disk = new Map<string, Uint8Array>();
  const seen = { alive: 0, reset: 0, closed: 0, cut: [] as number[] };
  const frameOf = (at: Taken, n: number): PartFrame => {
    seen.alive += 1;
    // As the reader has it: the first picture is said to stand at 0.
    return { ...at, ...(n === 0 ? { atUs: 0, writeUs: 0 } : {}), n, frame: { timestamp: at.atUs, close: () => void (seen.alive -= 1) } as unknown as VideoFrame };
  };
  const from: From = {
    getFile: () => Promise.resolve({ size: 0 } as Blob),
    openSink: (path) =>
      Promise.resolve({ writeAt: (_, data) => void disk.set(path, data), close: () => Promise.resolve(), abort: () => Promise.resolve(void disk.delete(path)) }),
    dropEmpty: () => Promise.resolve(),
    greyIn: () => () => Promise.reject(new Error("not on the own room")),
    // The person: the right half.
    sheet: ({ w, h }) => {
      const half = Uint8Array.from({ length: w * h * 4 }, (_, i) => (Math.floor(i / 4) % w >= w / 2 ? 255 : 0));
      return { put: () => undefined, read: () => Promise.resolve([half, half]) };
    },
    openPart: (_, __, ___, waiting, pick) => {
      expect(waiting).toBe(2);
      const all = pick(table);
      let n = 0;
      return { total: all.length, close: () => undefined, mostWaiting: () => 0, next: () => Promise.resolve(all[n] === undefined ? undefined : frameOf(all[n] as Taken, n++)) };
    },
  };
  const cutter: OpenCutter = {
    cut: (frame) => {
      seen.cut.push((frame as VideoFrame).timestamp);
      return seen.cut.length === o.failAt ? Promise.reject(new Trouble("gpu_lost")) : Promise.resolve({} as OffscreenCanvas);
    },
    settled: () => Promise.resolve(),
    reset: () => void (seen.reset += 1),
    close: () => void (seen.closed += 1),
  };
  const run = (ask: TitleAsk, signal = new AbortController().signal, onProgress = vi.fn(), most?: number) =>
    titleCut({ from: { room: "own", parts: [part(0), part(1)], cuts: [[100_000, 1_400_000], []], cutter: "best" }, ask, into: "title-x" }, { signal, core: () => Promise.resolve(core), cutter: () => Promise.resolve(cutter), onProgress, from, ...(most === undefined ? {} : { most }) });
  return { disk, seen, run };
}
const ASK: TitleAsk = {
  spans: [
    { part: 0, fromUs: 1_000_000, toUs: 1_600_000 },
    { part: 1, fromUs: 0, toUs: 200_000 },
  ],
  moments: [
    { part: 0, timeUs: 1_200_000, atMs: 200 },
    { part: 1, timeUs: 100_000, atMs: 1_100 },
  ],
};

describe("the own room", () => {
  it("cuts every picture of the spans, 60 a second too, each kept with its own time in its own file", async () => {
    const { disk, seen, run } = stage();
    const made = await run(ASK);
    if ("none" in made) {
      throw new Error(made.none);
    }
    const file = unpackPlanes(disk.get(made.path) ?? new Uint8Array(0));
    // The one that is on screen when the span begins is there too.
    const want = [59, 95].map((n) => n * 16_667);
    const first = file?.frames.filter(({ part: n }) => n === 0).map(({ timeUs }) => timeUs) ?? [];
    expect([first[0], first.at(-1), first.length]).toEqual([...want, 37]);
    expect(file?.frames.filter(({ part: n }) => n === 1)).toHaveLength(12);
    expect([file?.files, file?.width, file?.height]).toEqual([["rec0", "rec1"], W, H]);
    // Never the name of cutouts that are there already: those stay whole until the record names the new ones.
    expect(made.path).toMatch(/^title-x\/title-[0-9a-f]{8}\.bin$/);
    expect([made.spans, made.grid.at.map(({ atMs }) => atMs)]).toEqual([ASK.spans, [200, 1_100]]);
    // Two stretches, and the camera's one cut inside the first; the cut before it is not one.
    expect(seen).toMatchObject({ alive: 0, reset: 3, closed: 1 });
    const levels = new Uint8Array(W * H);
    expect(unpackPlane(file?.frames[5]?.data ?? new Uint8Array(0), levels)).toBe(true);
    expect([levels[5], levels[W - 5]]).toEqual([0, 15]);
  });

  it("a fault leaves no file, no picture and no cutter behind", async () => {
    const { disk, seen, run } = stage({ failAt: 20 });
    await expect(run(ASK)).rejects.toMatchObject({ why: "gpu_lost" });
    expect([disk.size, seen.alive <= 1, seen.closed]).toEqual([0, true, 1]);
  });

  it("a cancel ends it", async () => {
    const { disk, run, seen } = stage();
    const stop = new AbortController();
    await expect(run(ASK, stop.signal, vi.fn((done: number) => void (done > 9 && stop.abort())))).rejects.toMatchObject({ why: "cancelled" });
    expect([disk.size, seen.closed]).toEqual([0, 1]);
  });

  it("no picture in the spans: it says so", async () => {
    await expect(stage().run({ ...ASK, spans: [{ part: 0, fromUs: 9_000_000, toUs: 9_500_000 }] })).rejects.toMatchObject({ why: "decode" });
  });
});

it("over 24 MB there is no file, and the title stays in front", async () => {
  expect(MOST_BYTES).toBe(24_000_000);
  const { disk, run, seen } = stage();
  expect([await run(ASK, undefined, undefined, 5_000), disk.size, seen.closed]).toEqual([{ none: "too_big" }, 0, 1]);
});
