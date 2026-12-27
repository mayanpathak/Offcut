// V6.11 (D-1195; P583): the empty room from drawn pictures: a person who moves
// before a wall is gone, whoever never moves is filled softly from the sides;
// with and without a stored cut. Real rooms are looked at from the kit.

import { beforeEach, describe, expect, it } from "vitest";

import type { CoreApi } from "../../wasm/load-core";
import type { BakeAsk, BakePart, CutFiles } from "./bake-protocol";
import type { OpenCutter } from "./cutter";
import { emptyRoomJob, fillHoles, type From, middlePicture, personIn } from "./empty-room";
import { isSet } from "./repair";

const [W, H] = [192, 108];
/** The wall: a slope of grey from left to right, a stripe of red on it. */
const wallAt = (x: number, y: number): [number, number, number] => (y >= 20 && y < 30 ? [200, 40, 40] : [60 + x / 2, 60 + x / 2, 60 + x / 2]);
let alive = 0;
let log: string[] = [];
let made: Uint8ClampedArray | undefined;
/** The person's first column at a time. */
let personAt: (atUs: number) => number;

const frame = (atUs: number) => ((alive += 1), { atUs, close: () => void (alive -= 1) });
const from = (): From => ({
  getFile: (path) => Promise.resolve({ path } as unknown as Blob),
  takenOf: () => Array.from({ length: 100 }, (_, i) => ({ atUs: i, writeUs: i, lengthUs: 1 })),
  matteOf: (_, __, path, part) => ({ ...part, path }),
  openPart: (_, file, __, pick) => {
    const [only] = pick?.([]) ?? [];
    log.push(`${(file as unknown as { path: string }).path}@${String(only?.atUs)}`);
    let isGiven = false;
    return {
      total: 1,
      next: () => {
        const next = isGiven || only === undefined ? undefined : { ...only, n: 0, frame: frame(only.atUs) as unknown as VideoFrame };
        isGiven = true;
        return Promise.resolve(next);
      },
      close: () => undefined,
      mostWaiting: () => 1,
    };
  },
  sheet: ({ w, h }) => {
    let at = 0;
    return {
      put: (_, picture) => void (at = (picture as unknown as { atUs: number }).atUs),
      read: () => {
        const [rgba, grey] = [new Uint8Array(w * h * 4), new Uint8Array(w * h * 4)];
        for (let i = 0; i < w * h; i += 1) {
          const [x, y] = [i % w, Math.floor(i / w)];
          const isPerson = x >= personAt(at) && x < personAt(at) + 40 && y >= 40;
          rgba.set(isPerson ? [250, 0, 250, 255] : [...wallAt(x, y), 255], i * 4);
          grey[i * 4] = isPerson ? 255 : 0;
        }
        return Promise.resolve([rgba, grey]);
      },
    };
  },
  png: (rgba) => {
    made = rgba;
    return Promise.resolve(new Blob(["png"]));
  },
});
const part: BakePart = { path: "a", codec: "x", width: W, height: H, rotation: "r0" };
const ASK: Extract<BakeAsk, { job: "emptyRoom" }> = { job: "emptyRoom", tool: { url: "/x", bytes: 1, sha256: "0" }, parts: [part], spans: [{ part: 0, fromUs: 0, toUs: 100 }], cutter: "best" };
const CUT: CutFiles = { cutter: "best", bytes: 1, parts: [{ matte: "a.matte", fix: "a.fix", frames: 100, width: W, height: H, shift: [] }] };
const cutter = (): Promise<OpenCutter> => {
  log.push("model");
  return Promise.resolve({
    cut: (picture) => Promise.resolve(picture as unknown as OffscreenCanvas),
    settled: () => Promise.resolve(),
    reset: () => void log.push("reset"),
    close: () => void log.push("model let go"),
  });
};
const run = (ask: Partial<typeof ASK> = {}, o: Partial<Parameters<typeof emptyRoomJob>[1]> = {}) =>
  emptyRoomJob({ ...ASK, ...ask }, { signal: new AbortController().signal, core: () => Promise.resolve({} as CoreApi), cutter, onProgress: () => undefined, from: from(), ...o });
const pixel = (x: number, y: number): number[] => [...(made ?? []).slice((y * W + x) * 4, (y * W + x) * 4 + 4)];

beforeEach(() => {
  [alive, log, made] = [0, [], undefined];
  personAt = (atUs) => (atUs < 50 ? 10 : 130);
});

describe("the empty room", () => {
  it("a person who sits here, then there: the wall is whole, to the pixel", async () => {
    const steps: number[] = [];
    const { job, png } = await run({}, { onProgress: (done) => steps.push(done) });
    expect([job, png.size, steps.length, steps.at(-1)]).toEqual(["emptyRoom", 3, 24, 24]);
    for (const [x, y] of [[20, 80], [150, 80], [90, 25], [0, 107]] as const) {
      expect(pixel(x, y)).toEqual([...wallAt(x, y).map(Math.floor), 255]);
    }
    // Each picture is cut out alone; the model goes at the end.
    expect(log.filter((one) => one === "reset")).toHaveLength(24);
    expect([log.at(-1), alive]).toEqual(["model let go", 0]);
  });

  it("a person who never moves: filled from around them, with nothing of them in it", async () => {
    personAt = () => 80;
    await run();
    const [r = 0, g = 0, b = 0, a] = pixel(100, 90);
    // Between the wall's greys left and right of them, 88 and 132, and a grey.
    expect([r > 88, r < 132, Math.abs(r - g) < 25, Math.abs(g - b) < 2, a]).toEqual([true, true, true, true, 255]);
    expect(pixel(10, 90)).toEqual([65, 65, 65, 255]);
  });

  it("with a stored cut no model is asked for; picture and cutout are of the same moment", async () => {
    await run({ cut: CUT }, { cutter: () => Promise.reject(new Error("a model was asked for")) });
    expect(log.slice(0, 4)).toEqual(["a@2", "a.matte@2", "a@6", "a.matte@6"]);
    expect([log.length, alive, pixel(20, 80)]).toEqual([48, 0, [70, 70, 70, 255]]);
  });

  it("stopped, or no room to be seen: nothing is held", async () => {
    const stop = new AbortController();
    await expect(run({}, { signal: stop.signal, onProgress: (done) => done === 5 && stop.abort() })).rejects.toMatchObject({ why: "cancelled" });
    expect([alive, log.at(-1), made]).toEqual([0, "model let go", undefined]);
    const full = { ...from(), sheet: ({ w, h }: { w: number; h: number }) => ({ put: () => undefined, read: () => Promise.resolve([new Uint8Array(w * h * 4), new Uint8Array(w * h * 4).fill(255)] as [Uint8Array, Uint8Array]) }) };
    await expect(run({}, { from: full })).rejects.toMatchObject({ why: "failed" });
    await expect(run({ spans: [] })).rejects.toMatchObject({ why: "decode" });
  });
});

describe("its steps", () => {
  it("what may be the person is wider than they are, and a faint trace counts", () => {
    const grey = new Uint8Array(W * H * 4);
    grey[(50 * W + 100) * 4] = 14;
    const bits = personIn(grey, W, H, 1);
    expect([isSet(bits, 100, 50), isSet(bits, 112, 50), isSet(bits, 113, 50), isSet(bits, 100, 38)]).toEqual([true, true, false, true]);
    grey[(50 * W + 100) * 4] = 13;
    expect(isSet(personIn(grey, W, H, 1), 100, 50)).toBe(false);
  });

  it("the middle one is a whole pixel of one picture; of two the darker", () => {
    const one = (r: number, g: number, known = 255): Uint8Array => Uint8Array.from([r, g, 0, known]);
    expect([...middlePicture([one(1, 30), one(2, 10), one(3, 20)], 1)]).toEqual([3, 20, 0, 255]);
    expect([...middlePicture([one(1, 30), one(2, 10, 0), one(3, 20)], 1)]).toEqual([3, 20, 0, 255]);
    expect([...middlePicture([one(1, 30, 0)], 1)]).toEqual([0, 0, 0, 0]);
  });

  it("holes are filled without a step at their edge; nothing known: said", () => {
    const rgba = new Uint8ClampedArray(64 * 4 * 4);
    for (let i = 0; i < 64 * 4; i += 1) {
      const x = i % 64;
      rgba.set(x < 20 || x >= 44 ? [x * 4, x * 4, x * 4, 255] : [0, 0, 0, 0], i * 4);
    }
    expect(fillHoles(rgba, 64, 4)).toBe(true);
    const row = Array.from({ length: 64 }, (_, x) => rgba[(64 + x) * 4] ?? 0);
    expect(Math.max(...row.slice(1).map((value, x) => Math.abs(value - (row[x] ?? 0))))).toBeLessThan(16);
    expect(fillHoles(new Uint8ClampedArray(16), 2, 2)).toBe(false);
  });
});
