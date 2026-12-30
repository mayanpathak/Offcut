// V6.11 (D-1182, D-1184, D-1188, D-1189; P581): the look job with stand-ins for
// the files, the codecs, the model and both graphics devices: which pictures are
// looked at, what is let go of and when, the times, and the stills after the
// first. The real ones are looked at in a browser, on real recordings.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { TimeMs } from "../../gen/domain";
import type { CoreApi } from "../../wasm/load-core";
import type { BakePart, CutFiles, LookAsk, Place, WallAsk } from "./bake-protocol";
import type { Standing } from "./compositor";
import { type LoadCutter, TICK_MS, TICKS_MAX } from "./cut-frames";
import { type OpenCutter, Trouble } from "./cutter";
import { type From, openLookJob } from "./look-job";
import type { PartReader, Taken } from "./read-part";
import { LOOSE } from "./repair";
import { packPlane, packPlanes } from "./runs";

const STEP = 33_333;
type Frame = { of: string; atUs: number; close: () => void; clone: () => Frame };
let alive = 0;
let log: string[] = [];
let drawn: { place: Place; picture: string; matte: string; shift?: readonly [number, number] }[] = [];
let runs: { path: string; at: number[] }[] = [];
let clock = 0;
/** The cutout of a picture at a time: a box standing in the middle, unless a test draws another. */
let boxAt: (atUs: number) => [x: number, y: number, w: number, h: number][];

const frame = (of: string, atUs: number): Frame => {
  alive += 1;
  return { of, atUs, close: () => void (alive -= 1), clone: () => frame(of, atUs) };
};
const taken = (count: number): Taken[] => Array.from({ length: count }, (_, i) => ({ atUs: i * STEP, writeUs: i * STEP, lengthUs: STEP }));
const COUNT: Record<string, number> = { a: 300, b: 90, "a.matte": 300, "b.matte": 90 };

function openPart(_: CoreApi, file: Blob, part: BakePart, pick: (table: ArrayLike<number>) => Taken[] = () => taken(0)): PartReader {
  const all = pick([]);
  const path = (file as unknown as { path: string }).path;
  expect(path).toBe(part.path);
  runs.push({ path, at: all.map(({ atUs }) => Math.round(atUs / STEP)) });
  let n = 0;
  log.push(`open ${path}`);
  return {
    total: all.length,
    next: () => {
      const one = all[n];
      n += 1;
      return Promise.resolve(one === undefined ? undefined : { ...one, n: n - 1, frame: frame(path, one.atUs) as unknown as VideoFrame });
    },
    close: () => log.push(`shut ${path}`),
    mostWaiting: () => 1,
  };
}
const from = (): From => ({
  getFile: (path) => Promise.resolve({ path, arrayBuffer: () => Promise.resolve(fixOf(path)) } as unknown as Blob),
  openPart,
  takenOf: (_, file) => taken(COUNT[(file as unknown as { path: string }).path] ?? 0),
  matteOf: (_, __, path, part) => ({ ...part, path }),
  sheet: ({ w, h }) => {
    let cutout: Frame | undefined;
    return {
      put: (place, picture) => {
        cutout = place === 1 ? (picture as unknown as Frame) : cutout;
      },
      read: () => {
        const grey = new Uint8Array(w * h * 4);
        for (const [x, y, wide, high] of boxAt(cutout?.atUs ?? 0)) {
          for (let v = y; v < Math.min(y + high, h); v += 1) {
            grey.fill(255, (v * w + x) * 4, (v * w + x + wide) * 4);
          }
        }
        return Promise.resolve([new Uint8Array(w * h * 4).fill(90), grey]);
      },
    };
  },
  VideoFrame: function (canvas: { atUs: number }, { timestamp }: { timestamp: number }) {
    expect(canvas.atUs).toBe(timestamp);
    return frame("cutout", timestamp);
  } as unknown as typeof VideoFrame,
  bitmap: (picture) => {
    log.push("wall read");
    return Promise.resolve({ of: picture, close: () => undefined } as unknown as ImageBitmap);
  },
  openCompositor: () => {
    log.push("compositor");
    let closed = false;
    return Promise.resolve({
      canvas: {} as OffscreenCanvas,
      setWall: () => void log.push("wall"),
      draw: ({ picture, matte, place, shift }: Standing) => {
        if (closed) {
          throw new Trouble("cancelled");
        }
        const p = picture as unknown as Frame;
        const m = matte as unknown as Frame;
        expect(p.atUs).toBe(m.atUs);
        drawn.push({ place, picture: `${p.of}@${String(Math.round(p.atUs / STEP))}`, matte: m.of, ...(shift === undefined ? {} : { shift }) });
        clock += 7;
      },
      settled: () => Promise.resolve(),
      close: () => {
        closed = true;
        log.push("compositor closed");
      },
    });
  },
  still: () => Promise.resolve({ n: drawn.length } as unknown as ImageBitmap),
  now: () => clock,
});
/** Each run's pictures cost 500, 200, 100 and 120 ms. */
function cutter(more: Partial<OpenCutter> = {}): () => Promise<OpenCutter> {
  let n = 0;
  const cutter: OpenCutter = {
    cut: (picture) => {
      clock += [500, 200, 100, 120][n] ?? 0;
      n += 1;
      return Promise.resolve({ atUs: (picture as unknown as Frame).atUs } as unknown as OffscreenCanvas);
    },
    settled: () => Promise.resolve(),
    reset: () => {
      n = 0;
      log.push("reset");
    },
    close: () => void log.push("model let go"),
    ...more,
  };
  return () => {
    log.push("model");
    return Promise.resolve(cutter);
  };
}
const none = (): Promise<OpenCutter> => Promise.reject(new Error("a model was asked for"));

const fixOf = (path: string): ArrayBuffer => {
  const plane = packPlane(new Uint8Array(480 * 270).fill(0, 0, 200).fill(LOOSE, 200));
  return packPlanes({ width: 480, height: 270, files: [], frames: taken(path.startsWith("a") ? 300 : 90).map(({ atUs }) => ({ part: 0, timeUs: atUs, data: plane })) }).slice().buffer;
};
const part = (path: string): BakePart => ({ path, codec: "avc1.640028", width: 1920, height: 1080, rotation: "r0" });
const CUT: CutFiles = {
  cutter: "best",
  bytes: 1,
  parts: ["a", "b"].map((name) => ({ matte: `${name}.matte`, fix: `${name}.fix`, frames: COUNT[name] ?? 0, width: 1920, height: 1080, shift: taken(COUNT[name] ?? 0).map((_, i): [number, number] => [i, 0]) })),
};
const key = (part: number, frameNo: number, eyes = 0.3, more: object = {}): LookAsk["keys"][number] => ({
  part,
  atUs: frameNo * STEP,
  key: { at: 0 as TimeMs, cx: 0.5, cut: false, layout: { kind: "single" }, zone: { eyes_y: eyes, mouth_y: eyes + 0.06, height: 0.4 }, ...more },
});
const WALL = { picture: {} as Blob, area: [] } as WallAsk;
/** Part "a" from its second 2 to 6, part "b" whole: 120 and 90 pictures of the short's own seconds. */
const ASK: LookAsk = {
  tool: { url: "/x", bytes: 1, sha256: "0" },
  parts: [part("a"), part("b")],
  spans: [
    { part: 0, fromUs: 60 * STEP, toUs: 180 * STEP },
    { part: 1, fromUs: 0, toUs: 90 * STEP },
  ],
  keys: [key(0, 0)],
  cutter: "best",
  wall: WALL,
};
const PERSON: [number, number, number, number] = [180, 60, 120, 210];
const open = (ask: Partial<LookAsk> = {}, o: { cutter?: LoadCutter; signal?: AbortSignal; from?: From } = {}) =>
  openLookJob({ ...ASK, ...ask }, { signal: new AbortController().signal, core: () => Promise.resolve({} as CoreApi), cutter: cutter(), from: from(), ...o });

beforeEach(() => {
  [alive, log, drawn, runs, clock] = [0, [], [], [], 0];
  boxAt = () => [PERSON];
});

describe("the first look", () => {
  it("six samples of four pictures, spread over the short's own seconds and never outside them, each a new start", async () => {
    const { look, close } = await open();
    // 210 pictures: the middle of each sixth. The fifth and sixth lie in part "b".
    expect(runs).toEqual([
      { path: "a", at: [74, 75, 76, 77] },
      { path: "a", at: [109, 110, 111, 112] },
      { path: "a", at: [144, 145, 146, 147] },
      { path: "b", at: [0, 1, 2] },
      { path: "b", at: [34, 35, 36, 37] },
      { path: "b", at: [69, 70, 71, 72] },
    ]);
    expect(log.filter((one) => one === "reset")).toHaveLength(6);
    expect(look.facts).toEqual([]);
    close();
  });

  it("the model is let go before the drawing opens; what a frame costs is the middle one's, the slow first two left out", async () => {
    const { look, close } = await open();
    expect(log.indexOf("model let go")).toBeGreaterThan(log.lastIndexOf("shut b"));
    expect(log.indexOf("compositor")).toBeGreaterThan(log.indexOf("model let go"));
    // Eleven times: 100 six times, 120 five times (part "b" had only three pictures before its first sample's end).
    expect([look.cutMs, look.composeMs, look.frames]).toEqual([100, 7, 390]);
    expect(alive).toBe(2);
    close();
    expect([alive, log.at(-1)]).toEqual([0, "compositor closed"]);
  });

  it("the camera cuts inside a sample: the flicker control starts again there", async () => {
    await open({ keys: [key(0, 0), key(0, 76, 0.3, { cut: true })] });
    expect(log.filter((one) => one === "reset")).toHaveLength(7);
  });

  it("the still is the sample whose face is nearest to the middle ones, never one that would be refused", async () => {
    const nods = [key(0, 0, 0.36), key(0, 100, 0.33), key(0, 140, 0.31), key(1, 0, 0.29), key(1, 30, 0.2), key(1, 60, 0.31)];
    await open({ keys: nods });
    expect(drawn[0]?.picture).toBe("a@147");
    drawn = [];
    // There the head leaves the picture: the next best.
    boxAt = (atUs) => [atUs === 147 * STEP ? [180, 0, 120, 270] : PERSON];
    await open({ keys: nods });
    expect(drawn[0]?.picture).toBe("b@72");
  });

  it("without a face: the sample whose person is as large as most", async () => {
    boxAt = (atUs) => [atUs === 112 * STEP ? PERSON : [180, 60, 120 + Math.round(atUs / STEP), 210]];
    const { look } = await open({ keys: [] });
    expect(look.place.s).toBe(1.78);
    expect(["b@37", "b@72"]).toContain(drawn[0]?.picture);
  });

  it("place, facts and the recording's own captions; a place that was given is drawn, and the facts stay", async () => {
    boxAt = () => [PERSON, [20, 100, 90, 170]];
    const found = await open({ textTop: 0.9 });
    expect(found.look.facts).toEqual(["two_people"]);
    expect(found.look.place.foot).toBe(972);
    const place = { s: 1.5, cx: 900, foot: 1000 };
    const { look } = await open({ place });
    expect([look.place, look.facts, drawn.at(-1)?.place]).toEqual([place, ["two_people"], place]);
  });

  it("a short of a few pictures has six samples all the same", async () => {
    await open({ spans: [{ part: 1, fromUs: 0, toUs: 2 * STEP }] });
    expect(runs.map(({ at }) => at)).toEqual([[0], [0], [0], [0, 1], [0, 1], [0, 1]]);
  });

  it("nothing of the short is in the files: said, and nothing is held", async () => {
    await expect(open({ spans: [] })).rejects.toMatchObject({ why: "decode" });
    expect([alive, log]).toEqual([0, []]);
  });
});

describe("with a stored cut", () => {
  it("no model is asked for; picture, cutout, plane and the camera's shift are the same moment's", async () => {
    const { look, close } = await open({ cut: CUT }, { cutter: none });
    expect([look.cutMs, look.composeMs, look.frames]).toEqual([0, 7, 390]);
    expect(runs.slice(0, 2)).toEqual([
      { path: "a", at: [77] },
      { path: "a.matte", at: [77] },
    ]);
    const n = Number(drawn[0]?.picture.split("@")[1]);
    expect(drawn[0]).toMatchObject({ matte: expect.stringMatching(/matte$/u) as string, shift: [n, 0] });
    close();
    expect(alive).toBe(0);
  });

  it("cutouts that cannot be read are a failure, and nothing is held", async () => {
    const broken = { ...from(), getFile: (path: string) => Promise.resolve({ path, arrayBuffer: () => Promise.resolve(new ArrayBuffer(9)) } as unknown as Blob) };
    await expect(open({ cut: CUT }, { cutter: none, from: broken })).rejects.toMatchObject({ why: "failed" });
    expect(alive).toBe(0);
  });
});

describe("another wall or place", () => {
  const at = (s: number): Place => ({ s, cx: 960, foot: 1080 });

  it("is one more drawing of the same picture: no model, no file, and the wall is read only when it is another one", async () => {
    const { again } = await open();
    [log, runs, drawn] = [[], [], []];
    await again({ place: at(1.3) });
    expect([log, runs, drawn.map(({ place }) => place.s)]).toEqual([[], [], [1.3]]);
    await again({ place: at(1.3), wall: WALL });
    expect(log).toEqual(["wall read", "wall"]);
  });

  it("while one is drawn only the newest waits, and every asker gets a picture; a wall asked for on the way is not lost", async () => {
    const { again } = await open();
    [log, drawn] = [[], []];
    const answers = await Promise.all([again({ place: at(1) }), again({ place: at(2), wall: WALL }), again({ place: at(3) }), again({ place: at(4) })]);
    expect(drawn.map(({ place }) => place.s)).toEqual([1, 4]);
    expect(log).toEqual(["wall read", "wall"]);
    expect(answers.map((still) => (still as unknown as { n: number }).n)).toEqual([1, 2, 2, 2]);
  });

  it("closed: the next one is refused", async () => {
    const { again, close } = await open();
    close();
    await expect(again({ place: at(1) })).rejects.toMatchObject({ why: "cancelled" });
  });
});

describe("stopped", () => {
  it("while the model works: everything is let go of", async () => {
    const stop = new AbortController();
    let n = 0;
    const cut = (picture: unknown): Promise<OffscreenCanvas> => {
      n += 1;
      if (n === 10) {
        stop.abort();
      }
      return Promise.resolve(picture as OffscreenCanvas);
    };
    await expect(open({}, { signal: stop.signal, cutter: cutter({ cut }) })).rejects.toMatchObject({ why: "cancelled" });
    expect([alive, log.at(-1), log.includes("compositor")]).toEqual([0, "model let go", false]);
  });

  it("a slow line is waited for while it brings anything, and one that stands still is said as the connection (P608)", async () => {
    vi.useFakeTimers();
    try {
      const { signal } = new AbortController();
      let bytes: () => void = () => undefined;
      let here: () => void = () => undefined;
      const slow: LoadCutter = async (onBytes) => {
        bytes = onBytes;
        await new Promise<void>((resolve) => (here = resolve));
        return cutter()();
      };
      const opened = open({}, { signal, cutter: slow });
      for (let i = 0; i < 4; i += 1) {
        await vi.advanceTimersByTimeAsync(TICK_MS * (TICKS_MAX - 1));
        bytes();
      }
      here();
      (await opened).close();

      const still = open({}, { signal, cutter: () => new Promise(() => undefined) });
      const said = expect(still).rejects.toMatchObject({ why: "weights" });
      await vi.advanceTimersByTimeAsync(TICK_MS * TICKS_MAX);
      await said;
    } finally {
      vi.useRealTimers();
    }
  });

  it("a lost device is said as what it is", async () => {
    const lost = cutter({ cut: () => Promise.reject(new Trouble("gpu_lost")) });
    await expect(open({}, { cutter: lost })).rejects.toMatchObject({ why: "gpu_lost" });
    expect([alive, log.at(-1)]).toEqual([0, "model let go"]);
  });
});
