// V6.8 (P391, D-838, plan §6.4, §15.5): the feed of a B-roll's frames. After
// every ending the count of open frames is 0, and whatever goes wrong the
// feed answers `null`, the speaker, and throws nothing. The real `VideoSource`
// runs here, on a scripted decoder; the files and the render module are fakes.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { AssetRef, DurMs, OutMs, Px } from "../../gen/domain";
import { paths } from "../../persistence/opfs";
import type { ShownBroll } from "../../wasm/load-render";
import { CANCELLED } from "../rpc-worker";
import { AssetFeed, countCalls, slowFiles } from "./asset-feed";
import { liveFrames } from "./video-source";

// --- The files, the render module and the browser, as fakes --------------------------------

type FakeFile = {
  picture?: { width: number; height: number };
  /** How long its opening takes; `Infinity`: it never opens. */
  opensIn?: number;
  width?: number;
  /** The decoder reports a failure in place of this sample. */
  failsAt?: number;
  /** The decoder takes a sample and never answers. */
  hangs?: boolean;
  locked?: boolean;
  broken?: boolean;
  /** The time of its first frame, in µs. */
  firstUs?: number;
};

const files = new Map<string, FakeFile>();
/** The files' handles that are open now, and how many were opened. */
let handles = 0;
let openedFiles = 0;
let demuxers = 0;

const FRAME_US = 33_333;
const SAMPLES = 300;

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

vi.mock("../../persistence/opfs", async (original) => ({
  ...(await original<typeof import("../../persistence/opfs")>()),
  fileHandle: async (path: string) => {
    const file = files.get(path);
    if (file === undefined) {
      throw new DOMException("absent", "NotFoundError");
    }
    if (file.opensIn !== undefined) {
      await (file.opensIn === Infinity ? new Promise(() => undefined) : wait(file.opensIn));
    }
    return {
      getFile: () => Promise.resolve(file),
      createSyncAccessHandle: () => {
        if (file.locked === true) {
          return Promise.reject(new DOMException("in use", "NoModificationAllowedError"));
        }
        handles += 1;
        openedFiles += 1;
        return Promise.resolve({
          file,
          close: () => {
            handles -= 1;
          },
        });
      },
    };
  },
}));

vi.mock("../../wasm/load-render", () => ({
  loadRender: () =>
    Promise.resolve({
      describeAsset: ({ file }: { file: FakeFile }) => {
        if (file.broken === true) {
          // The render module throws the plain object (TS §15.1).
          // eslint-disable-next-line @typescript-eslint/only-throw-error
          throw { code: "E_DECODE_VIDEO", detail: "NotIsoBmff" };
        }
        return { video_codec_string: "avc1.640028", width: file.width ?? 1920, height: 1080, rotation: "r0", duration: 10_000, avg_fps: 30_000, is_hdr: false };
      },
      openPartDemuxer: ({ file }: { file: FakeFile }) => {
        demuxers += 1;
        return {
          file,
          video_description: () => undefined,
          video_sample_count: () => SAMPLES,
          read_video_sample: (index: number) => ({
            data: new Uint8Array(1),
            ptsUs: (file.firstUs ?? 0) + index * FRAME_US,
            durationUs: FRAME_US,
            isKeyframe: index % 30 === 0,
            file,
            index,
          }),
          keyframe_at_or_before: (tMs: number) => Math.min(SAMPLES - 30, Math.max(0, Math.floor((tMs * 1000 - (file.firstUs ?? 0)) / FRAME_US / 30) * 30)),
          video_full_range: () => false,
          free: () => {
            demuxers -= 1;
          },
        };
      },
    }),
}));

let framesOpen = 0;

class FakeFrame {
  readonly timestamp: number;
  readonly colorSpace = { fullRange: false };
  closed = false;

  constructor(_from: unknown, init: { timestamp: number }) {
    this.timestamp = init.timestamp;
    framesOpen += 1;
  }

  close(): void {
    if (!this.closed) {
      framesOpen -= 1;
    }
    this.closed = true;
  }
}

/** The files the decoders read, by the sample each chunk was made of. */
class FakeChunk {
  readonly timestamp: number;
  constructor(init: { timestamp: number }) {
    this.timestamp = init.timestamp;
  }
}

let decoding: FakeFile | undefined;

/** A decoder that gives each sample out a moment later, until its file says otherwise. */
class FakeDecoder {
  state = "unconfigured";
  decodeQueueSize = 0;
  readonly #init: { output: (frame: FakeFrame) => void; error: (error: Error) => void };
  #dequeued: (() => void) | undefined;
  #pending = 0;
  #idle: (() => void)[] = [];
  readonly #file = decoding;

  constructor(init: { output: (frame: FakeFrame) => void; error: (error: Error) => void }) {
    this.#init = init;
  }
  addEventListener(_name: string, listener: () => void): void {
    this.#dequeued = listener;
  }
  configure(): void {
    this.state = "configured";
  }
  decode(chunk: FakeChunk): void {
    this.decodeQueueSize += 1;
    this.#pending += 1;
    if (this.#file?.hangs === true) {
      return;
    }
    setTimeout(() => {
      this.decodeQueueSize -= 1;
      this.#pending -= 1;
      if (this.state === "closed") {
        return;
      }
      const index = Math.round((chunk.timestamp - (this.#file?.firstUs ?? 0)) / FRAME_US);
      if (this.#file?.failsAt === index) {
        this.state = "closed";
        this.#init.error(new DOMException("bad data", "EncodingError"));
        return;
      }
      this.#init.output(new FakeFrame(undefined, { timestamp: chunk.timestamp }));
      this.#dequeued?.();
      if (this.#pending === 0) {
        for (const done of this.#idle.splice(0)) {
          done();
        }
      }
    }, 0);
  }
  flush(): Promise<void> {
    return this.#pending === 0 ? Promise.resolve() : new Promise((resolve) => this.#idle.push(resolve));
  }
  close(): void {
    this.state = "closed";
  }
}

// --- The B-rolls ---------------------------------------------------------------------------

const ID = { a: "aaaaaaaaaaaaaaaa", b: "bbbbbbbbbbbbbbbb", p: "cccccccccccccccc" } as const;

function broll(id: string, asset: string, o: { at?: number; picture?: boolean; start?: number } = {}): ShownBroll {
  const ref: AssetRef = {
    id: asset,
    picture: o.picture === true,
    width: 1920 as Px,
    height: 1080 as Px,
    rotation: "r0",
    duration: 10_000 as DurMs,
    start: 0 as DurMs,
  };
  const start = o.start ?? 1_000;
  return { id, asset: ref, at: (o.at ?? 0) as DurMs, span: { start: start as OutMs, end: (start + 2_500) as OutMs } };
}

/** The same B-roll `ms` later in its file. */
const later = (b: ShownBroll, ms: number): ShownBroll => ({ ...b, at: (b.at + ms) as DurMs });

function put(asset: string, file: FakeFile = {}): void {
  files.set(paths.assetSource(asset), file);
  decoding = file;
}

/** The preview's question, asked again until a frame is there. */
async function shown(feed: AssetFeed, b: ShownBroll): Promise<VideoFrame> {
  return vi.waitFor(() => {
    const frame = feed.now(b);
    if (frame === null) {
      throw new Error("no frame yet");
    }
    return frame;
  });
}

/** Everything the feed held is given back. */
function nothingOpen(): void {
  expect(liveFrames.count).toBe(0);
  expect(framesOpen).toBe(0);
  expect(handles).toBe(0);
  expect(demuxers).toBe(0);
}

let feed: AssetFeed;

beforeEach(() => {
  vi.stubGlobal("VideoDecoder", FakeDecoder);
  vi.stubGlobal("VideoFrame", FakeFrame);
  vi.stubGlobal("EncodedVideoChunk", FakeChunk);
  vi.stubGlobal("createImageBitmap", (file: FakeFile) =>
    file.picture === undefined
      ? Promise.reject(new DOMException("no picture", "InvalidStateError"))
      : Promise.resolve({ ...file.picture, close: () => undefined }),
  );
  files.clear();
  decoding = undefined;
  handles = 0;
  openedFiles = 0;
  demuxers = 0;
  framesOpen = 0;
  liveFrames.count = 0;
  feed = new AssetFeed();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the count of open frames is 0 after every ending", () => {
  it("opened and closed", async () => {
    put(ID.a);
    expect((await feed.wait(broll("1", ID.a)))?.timestamp).toBe(0);
    expect(liveFrames.count).toBeGreaterThan(0);
    feed.close();
    nothingOpen();
  });

  it("opened, and cancelled before the file was open", async () => {
    for (const ending of ["close", "closeFrames"] as const) {
      put(ID.a, { opensIn: 5 });
      put(ID.p, { opensIn: 5, picture: { width: 100, height: 100 } });
      for (const b of [broll("1", ID.a), broll("2", ID.p, { picture: true })]) {
        expect(feed.now(b)).toBeNull();
        feed[ending]();
        expect(liveFrames.count).toBe(0);
        await wait(30);
        nothingOpen();
      }
    }
  });

  it("a frame held while paused, and the session closed", async () => {
    put(ID.a);
    const frame = await shown(feed, broll("1", ID.a, { at: 500 }));
    expect((frame as unknown as FakeFrame).closed).toBe(false);
    feed.close();
    expect((frame as unknown as FakeFrame).closed).toBe(true);
    nothingOpen();
    await wait(10);
    nothingOpen();
  });

  it("a picture, drawn again and again from one frame", async () => {
    put(ID.p, { picture: { width: 3_840, height: 100 } });
    const b = broll("1", ID.p, { picture: true });
    const frame = await feed.wait(b);
    expect(frame).not.toBeNull();
    expect(await feed.wait(later(b, 1_000))).toBe(frame);
    expect(feed.now(b)).toBe(frame);
    expect(liveFrames.count).toBe(1);
    feed.closeFrames();
    nothingOpen();
  });

  it("two B-rolls of one file, the second from before where the first stopped", async () => {
    put(ID.a);
    for (const at of [0, 33, 66, 100]) {
      await feed.wait(broll("1", ID.a, { at: 2_000 + at }));
    }
    // 33 ms back is the clock's step back to `VideoSource`; to another B-roll it is a place of its own.
    const second = await feed.wait(broll("2", ID.a, { at: 2_066 }));
    expect(second?.timestamp).toBe(62 * FRAME_US);
    expect(openedFiles).toBe(1);
    feed.close();
    nothingOpen();
  });

  it("rewound, and read from the first frame again", async () => {
    put(ID.a);
    const b = broll("1", ID.a);
    await feed.wait(b);
    await feed.wait(later(b, 66));
    feed.rewind();
    expect((await feed.wait(b))?.timestamp).toBe(0);
    expect(openedFiles).toBe(1);
    feed.close();
    nothingOpen();
  });

  it("another B-roll's file closes the one before: one at a time", async () => {
    put(ID.a);
    await feed.wait(broll("1", ID.a));
    put(ID.b);
    await feed.wait(broll("2", ID.b));
    expect(handles).toBe(1);
    expect(demuxers).toBe(1);
    feed.close();
    nothingOpen();
  });

  it("the frames are closed and the file is kept, so it is open at once after a play", async () => {
    put(ID.a);
    await feed.wait(broll("1", ID.a));
    feed.closeFrames();
    expect(liveFrames.count).toBe(0);
    expect(framesOpen).toBe(0);
    expect(await feed.wait(broll("1", ID.a))).not.toBeNull();
    expect(openedFiles).toBe(1);
    feed.close();
    nothingOpen();
  });
});

describe("what goes wrong is the speaker, and never a throw", () => {
  it.each([
    ["missing", undefined, false],
    ["broken", { broken: true }, false],
    ["locked", { locked: true }, false],
    ["too large a video", { width: 3_841 }, false],
    ["no picture after all", {}, true],
    ["too large a picture", { picture: { width: 12_000, height: 9_000 } }, true],
  ] as const)("%s", async (_name, file, picture) => {
    if (file !== undefined) {
      put(ID.a, file);
    }
    const b = broll("1", ID.a, { picture });
    expect(await feed.wait(b)).toBeNull();
    nothingOpen();
    // For good, as long as this play or export lasts.
    put(ID.a, { picture: { width: 10, height: 10 } });
    expect(await feed.wait(b)).toBeNull();
    expect(feed.now(b)).toBeNull();
    expect(feed.hasFailed(b.id)).toBe(true);
    nothingOpen();
    // The next one tries again.
    feed.closeFrames();
    expect(feed.hasFailed(b.id)).toBe(false);
    expect(await feed.wait(b)).not.toBeNull();
    feed.close();
    nothingOpen();
  });

  it("the preview meets the same, without waiting", async () => {
    const b = broll("1", ID.a);
    expect(feed.now(b)).toBeNull();
    await vi.waitFor(() => {
      expect(feed.hasFailed(b.id)).toBe(true);
    });
    expect(feed.now(b)).toBeNull();
    nothingOpen();
  });

  it("a decoder that fails in the middle: the frames before it, then none", async () => {
    put(ID.a, { failsAt: 20 });
    const b = broll("1", ID.a);
    const got: (number | undefined)[] = [];
    for (let n = 0; n < 30; n += 1) {
      got.push((await feed.wait(later(b, Math.floor((n * 1000) / 30))))?.timestamp);
    }
    expect(got[0]).toBe(0);
    const first = got.indexOf(undefined);
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThanOrEqual(20);
    expect(got.slice(first).every((t) => t === undefined)).toBe(true);
    nothingOpen();
  });

  it("the export waits 5 s once for a file that never answers", async () => {
    vi.useFakeTimers();
    for (const file of [{ opensIn: Infinity }, { hangs: true }] satisfies FakeFile[]) {
      feed = new AssetFeed();
      put(ID.a, file);
      const b = broll("1", ID.a);
      let answer: VideoFrame | null | undefined;
      void feed.wait(b).then((frame) => {
        answer = frame;
      });
      await vi.advanceTimersByTimeAsync(4_900);
      expect(answer).toBeUndefined();
      await vi.advanceTimersByTimeAsync(200);
      expect(answer).toBeNull();
      await expect(feed.wait(b)).resolves.toBeNull();
      expect(liveFrames.count).toBe(0);
      feed.close();
    }
  });

  it("a B-roll that could not be drawn is out, and the next of the same file is not", async () => {
    put(ID.a);
    const b = broll("1", ID.a);
    await feed.wait(b);
    feed.fail(b, { code: "E_GPU_LOST", detail: "Draw" });
    expect(await feed.wait(b)).toBeNull();
    expect(await feed.wait(broll("2", ID.a))).not.toBeNull();
    feed.close();
    nothingOpen();
  });

  // P415 (the audit's M1): a failure while paused is not carried into the next export.
  it("failed while paused, then an export: that B-roll is read again", async () => {
    put(ID.a);
    const b = broll("1", ID.a);
    expect(feed.now(b)).toBeNull();
    feed.fail(b, { code: "E_GPU_LOST", detail: "Draw" });
    expect(feed.hasFailed("1")).toBe(true);
    feed.begin();
    expect(feed.hasFailed("1")).toBe(false);
    expect((await feed.wait(b))?.timestamp).toBe(0);
    feed.close();
    nothingOpen();
  });

  // Plan §15.5 (P414): the encoder starts the export again.
  it("rewound by the export: what had failed stays failed, the rest is read from its first frame", async () => {
    put(ID.a);
    const [b, c] = [broll("1", ID.a), broll("2", ID.a)];
    await feed.wait(b);
    feed.fail(b, { code: "E_GPU_LOST", detail: "Draw" });
    feed.rewind();
    expect(await feed.wait(b)).toBeNull();
    expect((await feed.wait(c))?.timestamp).toBe(0);
    feed.close();
    nothingOpen();
  });
});

describe("which frame", () => {
  it("asks 1 ms late, so that 30 frames a second come out one by one", async () => {
    put(ID.a);
    const b = broll("1", ID.a);
    const got: number[] = [];
    for (let n = 0; n < 8; n += 1) {
      const frame = await feed.wait(later(b, Math.floor((n * 1000) / 30)));
      got.push(Math.round((frame?.timestamp ?? -1) / FRAME_US));
    }
    expect(got).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    feed.close();
  });

  it("a file whose first frame comes late starts with it, in the preview too", async () => {
    put(ID.a, { firstUs: 80_000 });
    expect((await shown(feed, broll("1", ID.a))).timestamp).toBe(80_000);
    feed.close();
    nothingOpen();
  });

  it("past the file's end, the last frame", async () => {
    put(ID.a);
    expect((await feed.wait(broll("1", ID.a, { at: 60_000 })))?.timestamp).toBe((SAMPLES - 1) * FRAME_US);
    feed.close();
    nothingOpen();
  });

  it("the preview shows the frame before again while the next is late, for half a second", async () => {
    put(ID.a);
    const b = broll("1", ID.a, { at: 1_000 });
    const frame = await shown(feed, b);
    // The clock stepped back by one frame: no flash of the speaker.
    expect(feed.now(later(b, -33))).toBe(frame);
    // Nothing is decoded between two questions of one step: 400 ms on it is late, 2 s on it is not to be seen.
    expect(feed.now(later(b, 400))).not.toBeNull();
    expect(feed.now(later(b, 2_000))).toBeNull();
    feed.close();
    nothingOpen();
  });
});

describe("a paused picture", () => {
  it("has no frame at first, then the very one, and keeps it while nothing moves", async () => {
    put(ID.a);
    const b = broll("1", ID.a, { at: 500 });
    expect(feed.still(b)).toEqual({ frame: null, exact: false });
    const ready = vi.fn();
    feed.ask(b, ready);
    expect(ready).not.toHaveBeenCalled();
    await vi.waitFor(() => {
      expect(ready).toHaveBeenCalledTimes(1);
    });
    expect(feed.still(b)).toMatchObject({ frame: { timestamp: 15 * FRAME_US }, exact: true });
    feed.close();
    nothingOpen();
  });

  it("moved inside its B-roll, shows the frame near it until the very one is read; one frame back too", async () => {
    put(ID.a);
    const b = broll("1", ID.a, { at: 1_000 });
    const read = (at: ShownBroll) =>
      new Promise<void>((resolve) => {
        feed.ask(at, resolve);
      });
    await read(b);
    for (const [ms, frame] of [[2_000, 60], [1_966, 59], [1_900, 57], [5_000, 150]] as const) {
      const moved = broll("1", ID.a, { at: ms });
      expect(feed.still(moved)).toMatchObject({ exact: false });
      expect(feed.still(moved).frame).not.toBeNull();
      await read(moved);
      expect(feed.still(moved)).toMatchObject({ frame: { timestamp: frame * FRAME_US }, exact: true });
    }
    feed.close();
    nothingOpen();
  });

  it("moved quickly while the file is still opening: the last place is the one that is read", async () => {
    put(ID.a, { opensIn: 10 });
    const done: number[] = [];
    for (const ms of [100, 3_000, 700, 2_000]) {
      feed.ask(broll("1", ID.a, { at: ms }), () => done.push(ms));
    }
    await vi.waitFor(() => {
      expect(done).toContain(2_000);
    });
    expect(done).toEqual([100, 2_000]);
    expect(openedFiles).toBe(1);
    expect(feed.still(broll("1", ID.a, { at: 2_000 })).exact).toBe(true);
    feed.close();
    nothingOpen();
  });

  it("moved to another B-roll's file, or to none, while one is read: neither has failed", async () => {
    put(ID.a, { opensIn: 5 });
    const first = broll("1", ID.a);
    const ready = vi.fn();
    feed.ask(first, ready);
    await wait(1);
    put(ID.b);
    feed.openAhead(broll("2", ID.b));
    await wait(40);
    expect(ready).not.toHaveBeenCalled();
    expect(feed.hasFailed("1")).toBe(false);
    expect(feed.hasFailed("2")).toBe(false);
    expect(handles).toBe(1);
    feed.close();
    nothingOpen();
  });

  it("a play or an export that starts while one is read: the read is dropped, and nothing has failed", async () => {
    put(ID.a);
    const b = broll("1", ID.a, { at: 500 });
    const ready = vi.fn();
    feed.ask(b, ready);
    await wait(0);
    feed.begin();
    expect(await feed.wait(broll("1", ID.a))).toMatchObject({ timestamp: 0 });
    expect(ready).not.toHaveBeenCalled();
    expect(feed.hasFailed("1")).toBe(false);
    // And the next paused picture is read as the first was.
    feed.ask(b, ready);
    await vi.waitFor(() => {
      expect(ready).toHaveBeenCalledTimes(1);
    });
    feed.closeFrames();
    expect(liveFrames.count).toBe(0);
    feed.close();
    nothingOpen();
  });

  it("on a slow disk has no frame until the file is open, and a wait for it waits", async () => {
    put(ID.a);
    await slowFiles({ ms: 30 });
    const b = broll("1", ID.a);
    expect(feed.now(b)).toBeNull();
    await wait(10);
    expect(feed.now(b)).toBeNull();
    expect(await feed.wait(b)).toMatchObject({ timestamp: 0 });
    await slowFiles({ ms: 0 });
    feed.close();
    nothingOpen();
  });

  it("the session closed while one is read, and one that fails: the counter is 0 and nothing is drawn", async () => {
    put(ID.a, { opensIn: 5 });
    const ready = vi.fn();
    feed.ask(broll("1", ID.a), ready);
    await wait(1);
    feed.close();
    await wait(20);
    nothingOpen();
    put(ID.b, { broken: true });
    const b = broll("2", ID.b);
    feed.ask(b, ready);
    await vi.waitFor(() => {
      expect(feed.still(b)).toEqual({ frame: null, exact: true });
    });
    expect(ready).not.toHaveBeenCalled();
    nothingOpen();
  });
});

describe("opening ahead", () => {
  it("a file opened ahead has its first frame when it is asked for", async () => {
    put(ID.a);
    const next = broll("1", ID.a, { at: 4_000 });
    feed.openAhead(null);
    feed.openAhead(next);
    feed.openAhead(next);
    await wait(60);
    expect(openedFiles).toBe(1);
    expect(feed.now(next)?.timestamp).toBe(120 * FRAME_US);
    feed.close();
    nothingOpen();
  });

  it("a file that is open already is fetched ahead too", async () => {
    put(ID.a);
    await shown(feed, broll("1", ID.a, { at: 6_000 }));
    const next = broll("2", ID.a, { at: 1_000 });
    feed.openAhead(next);
    await wait(60);
    expect(feed.now(next)?.timestamp).toBe(30 * FRAME_US);
    expect(openedFiles).toBe(1);
    feed.close();
    nothingOpen();
  });
});

describe("the calls that run", () => {
  it("adds one, and takes it off after an answer, a failure and a cancel", async () => {
    let end: ((how: unknown) => void) | undefined;
    const idle = vi.fn();
    const calls = countCalls(
      {
        answers: () => new Promise((resolve) => (end = resolve)),
        fails: () => Promise.reject(new Error("no")),
        throws: () => {
          throw new Error("at once");
        },
        cancels: () => Promise.resolve(CANCELLED),
        previewClock: () => undefined,
        hitTest: () => new Promise<void>(() => undefined),
      },
      ["previewClock", "hitTest"],
      idle,
    );
    expect(calls.running()).toBe(0);
    const answered = calls.table.answers();
    expect(calls.running()).toBe(1);
    await expect(calls.table.fails()).rejects.toThrow("no");
    await expect(calls.table.throws()).rejects.toThrow("at once");
    await expect(calls.table.cancels()).resolves.toBe(CANCELLED);
    expect(calls.running()).toBe(1);
    void calls.table.previewClock();
    void calls.table.hitTest();
    expect(calls.running()).toBe(1);
    expect(idle).not.toHaveBeenCalled();
    end?.("done");
    await expect(answered).resolves.toBe("done");
    expect(calls.running()).toBe(0);
    expect(idle).toHaveBeenCalledTimes(1);
  });
});
