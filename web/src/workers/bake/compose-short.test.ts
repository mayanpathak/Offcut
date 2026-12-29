// V6.11 (P576; D-1169 to D-1172, D-1209, D-1211): the finished parts of a short,
// on the real `offcut_core.wasm` and real files: what is read and what is
// written goes through the product's own reader and writer, into a disk in
// memory. Only the codecs, the model and the graphics chip are stand-ins; those
// are looked at in a browser, on real recordings.

import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { type CoreApi, loadCore } from "../../wasm/load-core";
import { fileRandomAccess } from "../media/file-random-access";
import { readTestFile } from "../worker-test-files";
import { applyJob, type From as ApplyFrom } from "./apply-job";
import type { BakeAsk, BakePart, BakeProgress } from "./bake-protocol";
import { composeShort, type From } from "./compose-short";
import type { Standing } from "./compositor";
import { cutShort, type From as CutFrom } from "./cut-short";
import { type OpenCutter, Trouble } from "./cutter";
import { everyPicture, framesTaken, openPart, type From as ReadFrom } from "./read-part";
import { unpackPlanes } from "./runs";
import { type From as TitleFrom, titleCut } from "./title-cut";

type HeldSlice = { held: Uint8Array };
type Frame = { timestamp: number; duration: number; close: () => void; colorSpace: object };

let core: CoreApi;
/** The `avcC` of a real file, which every stand-in encoder says is its own. */
let avcc: Uint8Array<ArrayBuffer>;
const sources = new Map<string, Uint8Array>();
let disk = new Map<string, Uint8Array>();
let alive = 0;
let log: string[] = [];
let drawn: (Omit<Standing, "picture" | "matte" | "plane"> & { picture: number; matte: number })[] = [];
let opened: { cutters: number; closed: number } = { cutters: 0, closed: 0 };

const blobOf = (bytes: Uint8Array): Blob =>
  ({ size: bytes.length, slice: (a: number, b: number): HeldSlice => ({ held: bytes.slice(a, b) }), arrayBuffer: () => Promise.resolve(bytes.slice().buffer) }) as unknown as Blob;
const getFile = (path: string): Promise<Blob> => {
  const bytes = disk.get(path);
  return bytes === undefined ? Promise.reject(new Error(`no ${path}`)) : Promise.resolve(blobOf(bytes));
};
const made = (timestamp: number, duration: number): Frame => {
  alive += 1;
  return { timestamp, duration, colorSpace: { fullRange: false }, close: () => void (alive -= 1) };
};

/** Gives the pictures in the order they are shown, two behind. */
class Decoder {
  state = "unconfigured";
  readonly #held: { timestamp: number; duration: number }[] = [];
  constructor(readonly init: VideoDecoderInit) {}
  configure(): void {
    this.state = "configured";
  }
  #give(leave: number): void {
    this.#held.sort((a, b) => a.timestamp - b.timestamp);
    while (this.#held.length > leave && this.state === "configured") {
      const next = this.#held.shift();
      this.init.output(made(next?.timestamp ?? 0, next?.duration ?? 0) as unknown as VideoFrame);
    }
  }
  decode(chunk: { timestamp: number; duration: number }): void {
    this.#held.push(chunk);
    queueMicrotask(() => this.#give(2));
  }
  async flush(): Promise<void> {
    await Promise.resolve();
    this.#give(0);
  }
  close(): void {
    this.state = "closed";
  }
}
class Encoder {
  state = "unconfigured";
  encodeQueueSize = 0;
  #n = 0;
  #work: Promise<void> = Promise.resolve();
  static isConfigSupported = (config: VideoEncoderConfig) => Promise.resolve({ supported: true, config });
  constructor(readonly init: VideoEncoderInit) {}
  configure(): void {
    this.state = "configured";
  }
  encode({ timestamp, duration }: Frame, { keyFrame }: { keyFrame: boolean }): void {
    const n = this.#n++;
    this.#work = this.#work.then(() => {
      const chunk = { byteLength: 8, timestamp, duration, type: keyFrame ? "key" : "delta", copyTo: (into: Uint8Array) => into.fill(n % 256) };
      this.init.output(chunk as unknown as EncodedVideoChunk, n === 0 ? { decoderConfig: { codec: "avc1.640028", description: avcc, colorSpace: { matrix: "bt709", fullRange: false } } } : undefined);
    });
  }
  flush = (): Promise<void> => this.#work;
  close(): void {
    this.state = "closed";
  }
}

const readFrom = {
  VideoDecoder: Decoder,
  EncodedVideoChunk: function (init: EncodedVideoChunkInit) {
    return init;
  },
  standUp: (frame: VideoFrame) => frame,
} as unknown as ReadFrom;
const shared: Pick<CutFrom, "VideoEncoder" | "VideoFrame" | "chooseEncoder" | "getFile" | "openSink" | "dropEmpty" | "sheet"> = {
  VideoEncoder: Encoder as unknown as typeof VideoEncoder,
  VideoFrame: function (_: unknown, { timestamp, duration }: { timestamp: number; duration: number }) {
    return made(timestamp, duration);
  } as unknown as typeof VideoFrame,
  chooseEncoder: (width, height, framerate) => Promise.resolve({ codec: "avc1.640028", width, height, framerate, bitrate: 1 }),
  getFile,
  openSink: (path) => {
    disk.set(path, new Uint8Array(0));
    return Promise.resolve({
      writeAt: (at, data) => {
        const before = disk.get(path) ?? new Uint8Array(0);
        const after = new Uint8Array(Math.max(before.length, at + data.length));
        after.set(before);
        after.set(data, at);
        disk.set(path, after);
      },
      close: () => Promise.resolve(),
      abort: () => Promise.resolve(void disk.delete(path)),
    });
  },
  dropEmpty: () => Promise.resolve(),
  // The recording: a grey room of 90; the person: a box in the middle, 200.
  sheet: ({ w, h }) => {
    const draw = (wall: number, person: number): Uint8Array => {
      const rgba = new Uint8Array(w * h * 4).fill(wall);
      for (let y = Math.round(h * 0.3); y < h; y += 1) {
        rgba.fill(person, (y * w + Math.round(w * 0.4)) * 4, (y * w + Math.round(w * 0.6)) * 4);
      }
      return rgba;
    };
    const [recording, cutout] = [draw(90, 200), draw(0, 255)];
    return { put: () => undefined, read: () => Promise.resolve([recording, cutout]) };
  },
};
const cutFrom: CutFrom = {
  ...shared,
  sheet: (size) => {
    const both = shared.sheet(size);
    const on: Uint8Array[] = [];
    let pictures: [Uint8Array, Uint8Array] | undefined;
    return {
      put: (place, picture) => void (on[place] = new Uint8Array("isCutout" in picture ? [1] : [0])),
      read: async () => {
        pictures ??= await both.read();
        return [pictures[on[0]?.[0] === 1 ? 1 : 0], pictures[on[1]?.[0] === 1 ? 1 : 0]];
      },
    };
  },
  openPart: (c, file, part) => openPart(c, file, part, readFrom, 2),
};
let failDrawAt = Infinity;
const composeFrom: From = {
  ...shared,
  openPart: (c, file, part, pick) => openPart(c, file, part, readFrom, undefined, pick),
  openCompositor: () => {
    log.push("drawing opened");
    return Promise.resolve({
      canvas: {} as OffscreenCanvas,
      setWall: (_, area, old) => void log.push(`wall ${String(area.length)} ${old.map((v) => v.toFixed(2)).join(" ")}`),
      draw: ({ picture, matte, place, shift, n }) => {
        if (drawn.length === failDrawAt) {
          throw new Trouble("gpu_lost");
        }
        drawn.push({ place, n, ...(shift === undefined ? {} : { shift }), picture: picture.timestamp, matte: matte.timestamp });
      },
      settled: () => Promise.resolve(),
      close: () => void log.push("drawing closed"),
    });
  },
  bitmap: () => Promise.resolve({ close: () => undefined } as ImageBitmap),
};
let failTitle = false;
/** The kept cutouts of the title: grey 255 wherever the box says that the recording is. */
const titleFrom: TitleFrom = {
  ...shared,
  openPart: (c, file, part, waiting, pick) => openPart(c, file, part, readFrom, waiting, pick),
  greyIn: ({ w, h }) => () => (failTitle ? Promise.reject(new Error("no picture")) : Promise.resolve(new Uint8Array(w * h).fill(255))),
};
const model = (): Promise<OpenCutter> => {
  opened.cutters += 1;
  return Promise.resolve({
    cut: () => Promise.resolve({ isCutout: true } as unknown as OffscreenCanvas),
    settled: () => Promise.resolve(),
    reset: () => undefined,
    close: () => void (opened.closed += 1),
  });
};

/** A file of `times`, each picture until the next one, written by the product's own writer. */
function written(times: readonly number[], end: number): Uint8Array {
  let bytes = new Uint8Array(0);
  const sink = {
    writeAt: (at: number, data: Uint8Array) => {
      const after = new Uint8Array(Math.max(bytes.length, at + data.length));
      after.set(bytes);
      after.set(data, at);
      bytes = after;
    },
  };
  const writer = core.newPictureWriter(sink, { width: 1280, height: 720, avcc: avcc.slice(), matrix: "bt709", fullRange: false });
  times.forEach((at, i) => writer.add(Uint8Array.of(0, 0, 0, 1, 9), at, at, (times[i + 1] ?? end) - at, i % 50 === 0));
  writer.finish();
  return bytes;
}
function tableOf(bytes: Uint8Array): Float64Array {
  const demuxer = core.openDemuxerReader(fileRandomAccess(blobOf(bytes)));
  if ("rejected" in demuxer) {
    throw new Error(demuxer.rejected);
  }
  const table = demuxer.videoSampleTable();
  demuxer.free();
  return table;
}
const every = (count: number, us: number): number[] => Array.from({ length: count }, (_, i) => i * us);

beforeAll(async () => {
  const wasm = await readTestFile(new URL("../../wasm/pkg/core/offcut_core_bg.wasm", import.meta.url));
  vi.stubGlobal("fetch", () => Promise.resolve(new Response(wasm, { headers: { "Content-Type": "application/wasm" } })));
  vi.stubGlobal("FileReaderSync", class {
    readAsArrayBuffer = (slice: HeldSlice): ArrayBuffer => slice.held.slice().buffer;
  });
  core = await loadCore();
  const vfr = await readTestFile(new URL("../../../../fixtures/.gen/ok_vfr.mp4", import.meta.url));
  const demuxer = core.openDemuxerReader(fileRandomAccess(blobOf(vfr)));
  if ("rejected" in demuxer) {
    throw new Error(demuxer.rejected);
  }
  avcc = new Uint8Array(demuxer.videoDescription() ?? []);
  demuxer.free();
  sources.set("ok_vfr.mp4", vfr);
  sources.set("60", written(every(150, 16_667), 2_500_050));
  sources.set("50", written(every(120, 20_000), 2_400_000));
  sources.set("25", written(every(40, 40_000), 1_600_000));
});

const paths = (n: number): string => `clips/x/parts/${String(n)}.mp4`;
const AREA = [{ x: 0, y: 0.5, w: 0.2, h: 0.3 }];
let ask: Extract<BakeAsk, { job: "apply" }>;
/** A short of these files. Its pictures are said to be a strip, so that our own work on each of them is quick. */
function short(...names: string[]): void {
  disk = new Map(names.map((name, n) => [paths(n), sources.get(name) ?? new Uint8Array(0)]));
  const parts = names.map((_, n): BakePart => ({ path: paths(n), codec: "avc1.64001F", width: 1280, height: 72, rotation: "r0" }));
  ask = { job: "apply", tool: { url: "", bytes: 1, sha256: "" }, parts, cuts: parts.map(() => []), cutter: "best", wall: { picture: new Blob(), area: AREA }, place: { s: 1.5, cx: 640, foot: 72 }, intoCut: "clips/x/room/cut-best", into: "clips/x/room/b1" };
}
beforeEach(() => {
  alive = 0;
  log = [];
  drawn = [];
  opened = { cutters: 0, closed: 0 };
  failDrawAt = Infinity;
  failTitle = false;
});

const from: ApplyFrom = {
  hold: (parts) => {
    log.push(`held ${String(parts.length)}`);
    return Promise.resolve(() => void log.push("let go"));
  },
  cutShort: (c, cutter, a, o) => cutShort(c, cutter, a, { ...o, from: cutFrom }),
  composeShort: (c, a, o) => composeShort(c, a, { ...o, from: composeFrom }),
  titleCut: (a, o) => titleCut(a, { ...o, from: titleFrom }),
  getFile,
  remove: (path) => Promise.resolve([...disk.keys()].filter((name) => name.startsWith(path)).forEach((name) => disk.delete(name))),
};
type Run = { kept?: boolean; onProgress?: (progress: BakeProgress) => void; signal?: AbortSignal };
const apply = (o: Run = {}) =>
  applyJob(ask, {
    signal: o.signal ?? new AbortController().signal,
    core: () => Promise.resolve(core),
    cutter: model,
    onProgress: (progress) => o.onProgress?.(progress),
    onCut: () => {
      log.push("cut told");
      return Promise.resolve(o.kept ?? true).then((kept) => {
        log.push("cut answered");
        return kept;
      });
    },
    from,
  }).then(
    (result) => {
      if (result.job !== "apply") {
        throw new Error(result.job);
      }
      return result;
    },
    (thrown: unknown) => (thrown instanceof Trouble ? thrown.why : Promise.reject(thrown as Error)),
  );
async function whole(o: Run = {}) {
  const result = await apply(o);
  if (typeof result === "string") {
    throw new Error(result);
  }
  return result;
}
const files = (folder: string): string[] => [...disk.keys()].filter((path) => path.startsWith(`clips/x/room/${folder}`)).sort();
const endOf = (table: Float64Array): number => Math.max(...Array.from({ length: table.length / 3 }, (_, i) => (table[i * 3] ?? 0) + (table[i * 3 + 1] ?? 0)));

describe("the times of the finished parts", () => {
  it.each([
    ["60", 75],
    ["50", 72],
    ["25", 40],
    ["ok_vfr.mp4", 225],
  ])("%s: each picture is drawn with its own cutout and written at its own time", async (name, count) => {
    short(name);
    const result = await whole();
    const taken = framesTaken(tableOf(disk.get(paths(0)) ?? new Uint8Array(0)));
    expect(taken).toHaveLength(count);
    expect(drawn.map(({ picture }) => picture)).toEqual(taken.map(({ atUs }) => atUs));
    expect(drawn.map(({ matte }) => matte)).toEqual(taken.map(({ atUs }) => atUs));
    // The cutouts keep the recording's times, the finished part has the steps'.
    const matte = everyPicture(tableOf(disk.get(result.cut.parts[0]?.matte ?? "") ?? new Uint8Array(0)));
    expect(matte.map(({ atUs }) => atUs)).toEqual(taken.map(({ atUs }) => atUs));
    const baked = tableOf(disk.get(result.paths[0] ?? "") ?? new Uint8Array(0));
    expect(everyPicture(baked).map(({ atUs, lengthUs }) => [atUs, lengthUs])).toEqual(taken.map(({ writeUs, lengthUs }) => [writeUs, lengthUs]));
    expect(endOf(baked)).toBe(endOf(tableOf(disk.get(paths(0)) ?? new Uint8Array(0))));
    expect(alive).toBe(0);
  });

  it("the parts of a short: as many, each as long as its recording; the grain goes on, the camera's shift is the part's", async () => {
    short("25", "50", "60");
    const progress: BakeProgress[] = [];
    const result = await whole({ onProgress: (p) => progress.push(p) });
    expect(result.paths).toEqual([0, 1, 2].map((n) => `clips/x/room/b1/${String(n)}.mp4`));
    result.paths.forEach((path, n) => expect(endOf(tableOf(disk.get(path) ?? new Uint8Array(0)))).toBe(endOf(tableOf(disk.get(paths(n)) ?? new Uint8Array(0)))));
    expect(result.sizes).toEqual(result.paths.map((path) => disk.get(path)?.length));
    expect(result.bytes).toBe(result.sizes.reduce((a, b) => a + b));
    expect(drawn.map(({ n }) => n)).toEqual(every(40 + 72 + 75, 1));
    expect(progress.filter(({ stage }) => stage === "compose")).toEqual(every(188, 1).map((done) => ({ stage: "compose", done, total: 187 })));
  });

  it("the shift that is drawn is the one of the picture's own cutout", async () => {
    short("50");
    const { cut } = await whole();
    drawn = [];
    ask = { ...ask, into: "clips/x/room/b2", cut: { ...cut, parts: cut.parts.map((part) => ({ ...part, shift: part.shift.map((_, i): [number, number] => [i, -i]) })) } };
    await whole();
    expect(drawn.map(({ shift }) => shift)).toEqual(drawn.map((_, i) => [i, -i]));
  });
});

describe("a second wall", () => {
  it("runs no model, and leaves the cut and the first one as they are", async () => {
    short("25", "60");
    const first = await whole();
    expect(opened).toEqual({ cutters: 1, closed: 1 });
    const before = new Map(disk);
    ask = { ...ask, cut: first.cut, light: first.light, into: "clips/x/room/b2" };
    const second = await whole();
    expect(opened.cutters).toBe(1);
    expect(second.cut).toBe(first.cut);
    expect(second.paths).toEqual(["clips/x/room/b2/0.mp4", "clips/x/room/b2/1.mp4"]);
    before.forEach((bytes, path) => expect(disk.get(path)).toBe(bytes));
  });

  it("the old wall's light: measured on the room, not on the person, or as it was handed in", async () => {
    short("25");
    const { light, cut } = await whole();
    expect(light.map((v) => Math.round(255 * v ** (1 / 2.2)))).toEqual([90, 90, 90]);
    ask = { ...ask, cut, light: [0.1, 0.2, 0.3] };
    expect((await whole()).light).toEqual([0.1, 0.2, 0.3]);
    expect(log.at(-3)).toBe("wall 1 0.10 0.20 0.30");
  });
});

describe("the answer and the order", () => {
  it("the codec's text is the one in the file, not the one that was asked for", async () => {
    short("25");
    const { codec, paths: made } = await whole();
    const demuxer = core.openDemuxerReader(fileRandomAccess(blobOf(disk.get(made[0] ?? "") ?? new Uint8Array(0))));
    const own = "rejected" in demuxer ? undefined : demuxer.videoDescription();
    expect(codec).toBe(`avc1.${[...(own ?? []).slice(1, 4)].map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase()}`);
    expect(codec).not.toBe("avc1.640028");
  });

  it("the cut is told, and answered, before the drawing starts; the recordings are held over both", async () => {
    short("25");
    await whole();
    expect(log.map((line) => line.replace(/ [\d. ]+$/, ""))).toEqual(["held", "cut told", "cut answered", "drawing opened", "wall", "drawing closed", "let go"]);
  });
});

describe("what is left behind", () => {
  it("the drawing fails: the finished cut stays, nothing else", async () => {
    short("25", "60");
    failDrawAt = 55;
    expect(await apply()).toBe("gpu_lost");
    expect([files("b1"), files("cut-best")]).toEqual([[], ["0.fix", "0.mp4", "1.fix", "1.mp4"].map((name) => `clips/x/room/cut-best/${name}`)]);
    expect([alive, log.at(-1)]).toEqual([0, "let go"]);
  });

  it.each([1, 39, 60])("a cancel after picture %i of the drawing leaves the cut and nothing else", async (after) => {
    short("25", "60");
    const stop = new AbortController();
    expect(await apply({ signal: stop.signal, onProgress: ({ stage, done }) => void (stage === "compose" && done === after && stop.abort()) })).toBe("cancelled");
    expect([files("b1"), files("cut-best").length, alive]).toEqual([[], 4, 0]);
  });

  it("a cut that the page could not write down goes at the end, the finished parts stay", async () => {
    short("25");
    const result = await whole({ kept: false });
    expect([files("cut-best"), files("b1")]).toEqual([[], result.paths]);
  });

  it("a cancel while the page writes the cut down: it is kept, and nothing is drawn", async () => {
    short("25");
    const stop = new AbortController();
    const running = apply({ signal: stop.signal, onProgress: ({ stage, done, total }) => void (stage === "cut" && done === total && queueMicrotask(() => stop.abort())) });
    expect(await running).toBe("cancelled");
    expect(log).not.toContain("drawing opened");
  });

  it("a cutout that is missing ends it: no picture is drawn with another one's", async () => {
    short("25");
    const { cut } = await whole();
    const matte = cut.parts[0]?.matte ?? "";
    disk.set(matte, written(every(40, 40_000).filter((at) => at !== 400_000), 1_600_000));
    drawn = [];
    ask = { ...ask, cut, light: [0.3, 0.3, 0.3], into: "clips/x/room/b2" };
    expect(await apply()).toBe("failed");
    expect(drawn.every(({ picture, matte: with_ }) => picture === with_)).toBe(true);
    expect([drawn.length, files("b2")]).toEqual([10, []]);
  });
});

describe("the title's cutouts, the last step (P597)", () => {
  /** The first second of the first part and half of one of the second, one moment in each. */
  const withTitle = (): void => {
    ask = {
      ...ask,
      title: {
        spans: [
          { part: 0, fromUs: 0, toUs: 1_000_000 },
          { part: 1, fromUs: 0, toUs: 500_000 },
        ],
        moments: [
          { part: 0, timeUs: 500_000, atMs: 77_500 },
          { part: 1, timeUs: 250_000, atMs: 78_250 },
        ],
      },
    };
  };
  const inFile = (bytes: Uint8Array | undefined) => unpackPlanes(bytes ?? new Uint8Array(0));

  it("no model runs for them; each has the finished file's own time, and its moments are handed on as they came", async () => {
    short("50", "25");
    withTitle();
    const progress: BakeProgress[] = [];
    const { title, paths: made } = await whole({ onProgress: (p) => progress.push(p) });
    expect(opened).toEqual({ cutters: 1, closed: 1 });
    if (title === undefined || "none" in title) {
      throw new Error("no title");
    }
    expect(title.path).toMatch(/^clips\/x\/room\/b1\/title-[0-9a-f]{8}\.bin$/);
    expect(title.spans).toBe(ask.title?.spans);
    expect(title.grid.at.map(({ atMs }) => atMs)).toEqual([77_500, 78_250]);
    const file = inFile(disk.get(title.path));
    expect(file?.files).toEqual(made);
    // Not the recording's 20 ms steps: what `frameAt` gives of the finished file (D-1211).
    [1_000_000, 500_000].forEach((until, part) => {
      const inBaked = everyPicture(tableOf(disk.get(made[part] ?? "") ?? new Uint8Array(0))).filter(({ atUs }) => atUs < until);
      expect(file?.frames.filter((frame) => frame.part === part).map(({ timeUs }) => timeUs)).toEqual(inBaked.map(({ atUs }) => atUs));
    });
    expect(progress.at(-1)).toEqual({ stage: "title", done: 43, total: 43 });
    expect(alive).toBe(0);
  });

  it("that cannot be made leave the background whole and the title in front", async () => {
    short("50", "25");
    withTitle();
    failTitle = true;
    const result = await whole();
    expect(result.title).toEqual({ none: "failed" });
    expect(files("b1")).toEqual(result.paths);
  });

  it("a cancel in them leaves the room it had", async () => {
    short("50", "25");
    withTitle();
    const stop = new AbortController();
    expect(await apply({ signal: stop.signal, onProgress: ({ stage, done }) => void (stage === "title" && done === 5 && stop.abort()) })).toBe("cancelled");
    expect([files("b1"), files("cut-best").length, alive]).toEqual([[], 4, 0]);
  });
});
