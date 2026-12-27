// V6.11 (P573; D-1169, D-1170, D-1209): the whole cut with an injected encoder,
// disk and part reader: the parts in order under one count, what a cancel, a
// full disk and a broken encoder leave behind (nothing), and what a finished
// cut leaves (all of it).

import { afterEach, describe, expect, it, vi } from "vitest";

import { OpfsError } from "../../persistence/opfs";
import type { CoreApi } from "../../wasm/load-core";
import type { BakePart } from "./bake-protocol";
import { TICK_MS, TICKS_MAX } from "./cut-frames";
import { cutShort, type From, holdOriginals, matteSize, smallSize } from "./cut-short";
import { type OpenCutter, Trouble } from "./cutter";
import { INSIDE } from "./repair";
import { unpackPlane, unpackPlanes } from "./runs";

const INTO = "clips/x/room/cut-best";
const FRAME_US = 200_000;
/** Two parts, 1920 x 1080, of so many pictures. */
const PARTS = [7, 14];
const parts: BakePart[] = PARTS.map((_, n) => ({ path: `clips/x/parts/${String(n)}.mp4`, codec: "avc1.640028", width: 1920, height: 1080, rotation: "r0" }));

type Frame = { timestamp: number; duration: number; close: () => void; isCutout?: true };
type World = {
  files: Map<string, Uint8Array>;
  /** Files open for writing. */
  open: Set<string>;
  encoders: { config?: VideoEncoderConfig; keys: number[]; state: string; most: number }[];
  progress: [number, number][];
  alive: () => number;
  from: From;
};
type Options = { failWrite?: (path: string, written: number) => boolean; standAt?: number; breakAt?: number; canEncode?: boolean };

function world(o: Options = {}): World {
  const files = new Map<string, Uint8Array>();
  const open = new Set<string>();
  const encoders: World["encoders"] = [];
  let alive = 0;
  const made = (timestamp: number, duration: number): Frame => {
    alive += 1;
    return { timestamp, duration, close: () => void (alive -= 1) };
  };
  class Encoder {
    state = "unconfigured";
    encodeQueueSize = 0;
    readonly #log: World["encoders"][number] = { keys: [], state: "open", most: 0 };
    #work: Promise<void> = Promise.resolve();
    #n = 0;
    constructor(readonly init: VideoEncoderInit) {
      encoders.push(this.#log);
    }
    static isConfigSupported = (config: VideoEncoderConfig) => Promise.resolve({ supported: o.canEncode !== false, config });
    configure(config: VideoEncoderConfig): void {
      this.state = "configured";
      this.#log.config = config;
    }
    encode(frame: Frame, { keyFrame }: { keyFrame: boolean }): void {
      const { timestamp, duration } = frame;
      const n = this.#n++;
      this.encodeQueueSize += 1;
      this.#log.most = Math.max(this.#log.most, this.encodeQueueSize);
      if (keyFrame) {
        this.#log.keys.push(timestamp);
      }
      if (n >= (o.standAt ?? Infinity)) {
        this.#work = new Promise(() => undefined);
        return;
      }
      this.#work = this.#work.then(async () => {
        await Promise.resolve();
        this.encodeQueueSize -= 1;
        if (n === o.breakAt) {
          this.init.error(new DOMException("", "EncodingError"));
        } else if (this.state === "configured") {
          const chunk = { byteLength: 100, timestamp, duration, type: keyFrame ? "key" : "delta", copyTo: () => undefined };
          this.init.output(chunk as unknown as EncodedVideoChunk, n === 0 ? { decoderConfig: { codec: "avc1", description: new Uint8Array(8), colorSpace: { matrix: "bt709", fullRange: false } } } : undefined);
        }
      });
    }
    flush = (): Promise<void> => this.#work;
    close(): void {
      this.state = "closed";
      this.#log.state = "closed";
    }
  }
  const from: From = {
    VideoEncoder: Encoder as unknown as typeof VideoEncoder,
    VideoFrame: function (_: unknown, { timestamp, duration }: { timestamp: number; duration: number }) {
      return made(timestamp, duration);
    } as unknown as typeof VideoFrame,
    chooseEncoder: (width, height, framerate) => Promise.resolve({ codec: "avc1.640028", width, height, framerate, bitrate: 1, hardwareAcceleration: "prefer-hardware" }),
    getFile: (path) => Promise.resolve(new Blob([path])),
    openSink: (path) => {
      files.set(path, new Uint8Array(0));
      open.add(path);
      return Promise.resolve({
        writeAt: (at, data) => {
          const before = files.get(path) ?? new Uint8Array(0);
          if (o.failWrite?.(path, before.length) === true) {
            throw new OpfsError("quota", new Error("full"));
          }
          const after = new Uint8Array(Math.max(before.length, at + data.length));
          after.set(before);
          after.set(data, at);
          files.set(path, after);
        },
        close: () => Promise.resolve(void open.delete(path)),
        abort: () => {
          open.delete(path);
          files.delete(path);
          return Promise.resolve();
        },
      });
    },
    openPart: (_core, _file, part) => {
      const total = PARTS[parts.indexOf(part)] ?? 0;
      let n = 0;
      const next = (): ReturnType<ReturnType<From["openPart"]>["next"]> => {
        if (n === total) {
          return Promise.resolve(undefined);
        }
        const at = n * FRAME_US;
        n += 1;
        return Promise.resolve({ n: n - 1, atUs: at, writeUs: at, lengthUs: FRAME_US, frame: made(at, FRAME_US) as unknown as VideoFrame });
      };
      return { total, next, close: () => undefined, mostWaiting: () => 0 };
    },
    dropEmpty: (dir) => Promise.resolve(void ([...files.keys()].some((path) => path.startsWith(`${dir}/`)) || files.set("folder gone", new Uint8Array(0)))),
    // The person: a box in the middle of a flat wall.
    sheet: ({ w, h }) => {
      const draw = (wall: number, person: number): Uint8Array => {
        const rgba = new Uint8Array(w * h * 4).fill(wall);
        for (let y = Math.round(h * 0.3); y < h; y += 1) {
          rgba.fill(person, (y * w + Math.round(w * 0.35)) * 4, (y * w + Math.round(w * 0.65)) * 4);
        }
        return rgba;
      };
      const [recording, cutout] = [draw(90, 200), draw(0, 255)];
      const on: Uint8Array[] = [];
      return {
        put: (place, picture) => void (on[place] = "isCutout" in picture ? cutout : recording),
        read: () => Promise.resolve([on[0] ?? cutout, on[1] ?? cutout]),
      };
    },
  };
  return { files, open, encoders, progress: [], alive: () => alive, from };
}

/** The frames of a file as `picture_part.rs` would write them: a hundred bytes each, no more. */
const core = {
  openDemuxerReader: () => {
    const total = PARTS[asked++ % PARTS.length] ?? 0;
    return { videoSampleTable: () => Float64Array.from({ length: total * 3 }, (_, i) => [Math.floor(i / 3) * FRAME_US, FRAME_US, i < 3 ? 1 : 0][i % 3] ?? 0), free: () => undefined };
  },
  newPictureWriter: (sink: { writeAt: (at: number, data: Uint8Array) => void }) => {
    let frames = 0;
    return {
      add: (data: Uint8Array) => {
        try {
          sink.writeAt(frames * 100, data);
        } catch {
          throw new Error("E_MUX");
        }
        frames += 1;
      },
      finish: () => ({ frames, duration_us: frames * FRAME_US, bytes: frames * 100 }),
      free: () => undefined,
    };
  },
} as unknown as CoreApi;
let asked = 0;
const cutter: OpenCutter = {
  cut: () => Promise.resolve({ isCutout: true } as unknown as OffscreenCanvas),
  settled: () => Promise.resolve(),
  reset: () => undefined,
  close: () => undefined,
};
function run(w: World, signal = new AbortController().signal, onProgress?: (done: number) => void) {
  asked = 0;
  return cutShort(core, cutter, { parts, cuts: [[], [800_000]], cutter: "best", into: INTO }, {
    signal,
    from: w.from,
    onProgress: (done, total) => {
      w.progress.push([done, total]);
      onProgress?.(done);
    },
  }).catch((thrown: unknown) => (thrown instanceof Trouble ? thrown.why : thrown instanceof OpfsError ? thrown.kind : Promise.reject(thrown as Error)));
}
/** Nothing is left: no file, no open one, no picture, no encoder, and the folder is gone. */
function expectNothingLeft(w: World): void {
  expect([...w.files.keys()]).toEqual(["folder gone"]);
  expect(w.open.size).toBe(0);
  expect(w.alive()).toBe(0);
  expect(w.encoders.every(({ state }) => state === "closed")).toBe(true);
}
afterEach(() => {
  vi.useRealTimers();
});

describe("the cut of a whole short", () => {
  it("every part in order, one count for all of them, and the files whole", async () => {
    const w = world();
    const cut = await run(w);
    expect(cut).toMatchObject({
      cutter: "best",
      parts: PARTS.map((frames, n) => ({ matte: `${INTO}/${String(n)}.mp4`, fix: `${INTO}/${String(n)}.fix`, frames, width: 1920, height: 1080 })),
      bytes: [...w.files.values()].reduce((sum, { length }) => sum + length, 0),
    });
    expect(typeof cut === "object" && cut.parts.map(({ shift }) => shift.length)).toEqual(PARTS);
    expect([...w.files.keys()]).toEqual(["0.mp4", "0.fix", "1.mp4", "1.fix"].map((name) => `${INTO}/${name}`));
    expect(w.open.size).toBe(0);
    expect(w.alive()).toBe(0);
    expect(w.progress).toEqual(Array.from({ length: 22 }, (_, i) => [i, 21]));
  });

  it("the repair planes: one for each picture with its own time, solid in the person's middle", async () => {
    const w = world();
    await run(w);
    PARTS.forEach((count, n) => {
      const fix = unpackPlanes(w.files.get(`${INTO}/${String(n)}.fix`) ?? new Uint8Array(0));
      expect([fix?.width, fix?.height, fix?.files]).toEqual([480, 270, []]);
      expect(fix?.frames.map(({ part, timeUs }) => [part, timeUs])).toEqual(Array.from({ length: count }, (_, i) => [n, i * FRAME_US]));
      const plane = new Uint8Array(480 * 270);
      expect(unpackPlane(fix?.frames.at(-1)?.data ?? new Uint8Array(0), plane)).toBe(true);
      expect(plane[200 * 480 + 240]).toBe(INSIDE);
      expect(plane[10 * 480 + 10]).not.toBe(INSIDE);
    });
  });

  it("the matte's encoder: our own rate by the area, a key every 2 seconds, few pictures inside", async () => {
    const w = world();
    await run(w);
    expect(w.encoders.map(({ config }) => [config?.width, config?.height, config?.bitrate, config?.framerate])).toEqual(PARTS.map(() => [1920, 1080, 2_000_000, 5]));
    expect(w.encoders.map(({ keys }) => keys)).toEqual([[0], [0, 2_000_000]]);
    expect(Math.max(...w.encoders.map(({ most }) => most))).toBeLessThanOrEqual(9);
  });

  it.each([1, 7, 8, 20])("a cancel after picture %i leaves no file", async (after) => {
    const w = world();
    const stop = new AbortController();
    expect(await run(w, stop.signal, (done) => void (done === after && stop.abort()))).toBe("cancelled");
    expectNothingLeft(w);
  });

  it("a cancel once the cut is whole leaves the whole cut", async () => {
    const w = world();
    const stop = new AbortController();
    const cut = await run(w, stop.signal);
    stop.abort();
    expect(cut).toMatchObject({ cutter: "best" });
    expect(w.files.size).toBe(4);
  });

  it.each([
    ["in the first part's video", "0.mp4"],
    ["in the second part's video", "1.mp4"],
    ["in the last planes", "1.fix"],
  ])("a disk that is full %s says so and leaves nothing", async (_, name) => {
    const w = world({ failWrite: (path, written) => path.endsWith(name) && (name.endsWith("fix") || written >= 300) });
    expect(await run(w)).toBe("quota");
    expectNothingLeft(w);
  });

  it("an encoder that breaks, or that there is none: `encode`, and nothing is left", async () => {
    const broken = world({ breakAt: 4 });
    expect(await run(broken)).toBe("encode");
    expectNothingLeft(broken);
    const none = world({ canEncode: false });
    expect(await run(none)).toBe("encode");
    expectNothingLeft(none);
  });

  it("an encoder that stands still ends the job after 30 seconds", async () => {
    vi.useFakeTimers();
    const w = world({ standAt: 3 });
    const done = run(w);
    await vi.advanceTimersByTimeAsync(TICK_MS * (TICKS_MAX + 1));
    expect(await done).toBe("failed");
    expectNothingLeft(w);
  });
});

describe("the originals", () => {
  it("each is held once until all are let go; when one is held elsewhere none stays held", async () => {
    const held = new Set<string>();
    const open = (path: string): Promise<FileSystemSyncAccessHandle> => {
      if (path.endsWith("9.mp4")) {
        return Promise.reject(new Error("held elsewhere"));
      }
      expect(held.has(path)).toBe(false);
      held.add(path);
      return Promise.resolve({ close: () => held.delete(path) } as unknown as FileSystemSyncAccessHandle);
    };
    const letGo = await holdOriginals([...parts, ...parts], open);
    expect(held.size).toBe(2);
    letGo();
    expect(held.size).toBe(0);
    const other = { ...parts[0], path: "clips/x/parts/9.mp4" } as BakePart;
    await expect(holdOriginals([...parts, other], open)).rejects.toThrow("held elsewhere");
    expect(held.size).toBe(0);
  });
});

describe("sizes", () => {
  it.each([
    [1920, 1080, 1920, 1080, 480, 270],
    [1080, 1920, 1080, 1920, 270, 480],
    [3840, 2160, 1920, 1080, 480, 270],
    [1440, 1920, 1440, 1920, 360, 480],
    [1279, 719, 1280, 720, 480, 270],
    [640, 360, 640, 360, 480, 270],
  ])("%i x %i: a matte of %i x %i, planes of %i x %i", (w, h, mw, mh, sw, sh) => {
    expect(matteSize(w, h)).toEqual({ w: mw, h: mh });
    expect(smallSize(w, h)).toEqual({ w: sw, h: sh });
  });
});
