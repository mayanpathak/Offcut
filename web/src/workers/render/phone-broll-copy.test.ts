// App (D-1251, P501b): a phone's play reads a small copy of the seconds a B-roll shows. It is written only while nothing
// plays and no call runs, its file is open no longer than that, what goes wrong leaves the clip itself, and on a computer
// there is none at all.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { AssetRef, ClipInfo, TimeMs } from "../../gen/domain";
import type { ShownBroll } from "../../wasm/load-render";
import type { VideoSource } from "./video-source";

const device = vi.hoisted(() => ({ phone: false }));
vi.mock("../../wasm/phone-engine", () => ({ onPhone: () => device.phone }));
vi.mock("../../wasm/load-render", () => ({ loadRender: () => Promise.reject(new Error("no engine here")) }));
const { BrollCopies } = await import("./phone-broll-copy");
const { AssetFeed } = await import("./asset-feed");
const { liveFrames } = await import("./video-source");

const FRAME_US = 33_333;
let openFrames = 0;
let openFiles = 0;
let opens = 0;
let encoded: number[] = [];

class Frame {
  readonly timestamp: number;
  readonly displayWidth: number;
  readonly displayHeight: number;
  readonly colorSpace = { transfer: "bt709", fullRange: false };
  readonly small: boolean;
  #closed = false;
  constructor(from: Partial<Frame>, init: { timestamp?: number; displayWidth?: number; displayHeight?: number } = {}) {
    this.timestamp = init.timestamp ?? from.timestamp ?? 0;
    this.displayWidth = init.displayWidth ?? from.displayWidth ?? 0;
    this.displayHeight = init.displayHeight ?? from.displayHeight ?? 0;
    this.small = from.small === true;
    openFrames += 1;
  }
  close(): void {
    if (!this.#closed) {
      this.#closed = true;
      openFrames -= 1;
    }
  }
}

class Decoder {
  state = "unconfigured";
  decodeQueueSize = 0;
  #small = false;
  #pending: Promise<void> = Promise.resolve();
  constructor(readonly init: { output: (frame: unknown) => void }) {}
  addEventListener(): void {
    return undefined;
  }
  configure({ codec }: VideoDecoderConfig): void {
    this.#small = codec === "vp8";
    this.state = "configured";
  }
  decode({ timestamp }: { timestamp: number }): void {
    this.decodeQueueSize += 1;
    this.#pending = this.#pending.then(() => {
      this.decodeQueueSize -= 1;
      if (this.state === "configured") {
        this.init.output(new Frame({ timestamp, displayWidth: this.#small ? 1280 : 1920, displayHeight: this.#small ? 720 : 1080, small: this.#small }));
      }
    });
  }
  flush(): Promise<void> {
    return this.#pending;
  }
  close(): void {
    this.state = "closed";
  }
}

class Encoder {
  static readonly isConfigSupported = (config: VideoEncoderConfig) => Promise.resolve({ supported: true, config });
  state = "configured";
  encodeQueueSize = 0;
  constructor(readonly init: { output: (chunk: unknown, meta?: unknown) => void }) {}
  configure(): void {
    return undefined;
  }
  encode({ timestamp }: Frame, { keyFrame }: { keyFrame: boolean }): void {
    encoded.push(timestamp);
    this.init.output({ timestamp, duration: null, byteLength: 1, type: keyFrame ? "key" : "delta", copyTo: () => undefined }, { decoderConfig: {} });
  }
  flush(): Promise<void> {
    return Promise.resolve();
  }
  close(): void {
    this.state = "closed";
  }
}

const info = { rotation: "r0", display_width: 1920, display_height: 1080, video_codec_string: "avc1.640028" } as unknown as ClipInfo;
/** Twenty seconds, a keyframe every second. */
const demuxer = {
  video_description: () => undefined,
  video_full_range: () => false,
  video_sample_count: () => 600,
  keyframe_at_or_before: (tMs: number) => Math.floor(Math.min(599, Math.floor((tMs * 1000) / FRAME_US)) / 30) * 30,
  read_video_sample: (i: number) => ({ data: new Uint8Array(1), ptsUs: i * FRAME_US, durationUs: FRAME_US, isKeyframe: i % 30 === 0 }),
};
const files = {
  open: () => {
    opens += 1;
    openFiles += 1;
    return Promise.resolve({ demuxer, info });
  },
  close: () => {
    openFiles -= 1;
  },
};

/** A B-roll of the clip "a", from `startMs` in it, shown for `lengthMs`. */
const broll = (startMs = 5_000, lengthMs = 2_000, more: Partial<AssetRef> = {}): ShownBroll =>
  ({ id: "one", asset: { id: "a", picture: false, start: startMs, ...more }, at: startMs, span: { start: 1_000, end: 1_000 + lengthMs } }) as unknown as ShownBroll;
/** The clip itself: what it hands out is not small. */
const own = { frameAt: () => null, prefetch: () => undefined, takeJoinStalls: () => 0 } as unknown as VideoSource;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let running = 0;
let copies: InstanceType<typeof BrollCopies<{ demuxer: typeof demuxer; info: ClipInfo }>>;
const isSmall = (at: ShownBroll, ms: number): Promise<void> =>
  vi.waitFor(() => {
    expect((copies.frameAt(at, (ms + 1) as TimeMs, own) as unknown as Frame | null)?.small).toBe(true);
  }, { timeout: 5_000 });

beforeEach(() => {
  [openFrames, openFiles, opens, running, encoded, liveFrames.count, device.phone] = [0, 0, 0, 0, [], 0, false];
  vi.stubGlobal("VideoDecoder", Decoder);
  vi.stubGlobal("VideoEncoder", Encoder);
  vi.stubGlobal("VideoFrame", Frame);
  vi.stubGlobal("EncodedVideoChunk", class {
    readonly timestamp: number;
    constructor(init: { timestamp: number }) {
      this.timestamp = init.timestamp;
    }
  });
  vi.stubGlobal("OffscreenCanvas", class {
    constructor(readonly width: number, readonly height: number) {}
    getContext = () => ({ drawImage: () => undefined });
  });
  copies = new BrollCopies(() => running, files);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the copy of a B-roll", () => {
  it("holds the seconds that are shown and a little more, its file is closed again, and a play reads it", async () => {
    copies.want(broll());
    await isSmall(broll(), 5_500);
    expect([opens, openFiles]).toEqual([1, 0]);
    expect(Math.min(...encoded)).toBeGreaterThanOrEqual(4_900_000);
    expect(Math.max(...encoded)).toBeLessThanOrEqual(8_000_000);
    copies.stop();
    expect([openFrames, liveFrames.count]).toEqual([0, 0]);
  });

  it("is made once for a stretch, again for another one, and never for a picture", async () => {
    for (let i = 0; i < 5; i += 1) copies.want(broll());
    await isSmall(broll(), 5_100);
    copies.want(broll());
    copies.want(broll(5_000, 2_000, { picture: true, id: "p" }));
    await wait(30);
    expect(opens).toBe(1);
    copies.want(broll(9_000));
    await isSmall(broll(9_000), 9_100);
    expect(opens).toBe(2);
    copies.close();
    expect([openFiles, openFrames]).toEqual([0, 0]);
  });

  it("waits while a play or a call goes on; until then there is none, and the clip itself is asked", async () => {
    copies.plays(true);
    running = 1;
    copies.want(broll());
    await wait(80);
    copies.plays(false);
    await wait(80);
    expect([encoded.length, copies.frameAt(broll(), 5_100 as TimeMs, own)]).toEqual([0, null]);
    running = 0;
    await isSmall(broll(), 5_100);
    copies.close();
  });

  it("let go in the middle: the file is closed, nothing is kept, and it can be asked for again", async () => {
    running = 1;
    copies.want(broll());
    await vi.waitFor(() => { expect(openFiles).toBe(1); });
    copies.close();
    await vi.waitFor(() => { expect(openFiles).toBe(0); });
    expect([copies.frameAt(broll(), 5_100 as TimeMs, own), openFrames]).toEqual([null, 0]);
    running = 0;
    copies.want(broll());
    await isSmall(broll(), 5_100);
    copies.close();
  });

  it("a file that does not open leaves the clip itself, and the next B-roll has its copy", async () => {
    const open = vi.spyOn(files, "open").mockRejectedValueOnce(new Error("gone"));
    copies.want(broll());
    copies.want(broll(9_000));
    await isSmall(broll(9_000), 9_100);
    expect(copies.frameAt(broll(), 5_100 as TimeMs, own)).toBeNull();
    copies.close();
    open.mockRestore();
  });
});

describe("the feed", () => {
  const asked = () => {
    const spies = (["want", "frameAt", "plays"] as const).map((name) => vi.spyOn(BrollCopies.prototype, name));
    return () => spies.map((spy) => { const { length } = spy.mock.calls; spy.mockRestore(); return length > 0; });
  };
  const uses = (feed: InstanceType<typeof AssetFeed>) => {
    feed.copyFor(() => 1);
    feed.begin();
    feed.now(broll());
    feed.ask(broll(), () => undefined);
    feed.openAhead(broll(9_000));
    feed.closeFrames();
    feed.close();
  };
  it("on a computer has no copies: nothing of this file runs", () => {
    const were = asked();
    uses(new AssetFeed());
    expect(were()).toEqual([false, false, false]);
  });
  it("on a phone asks for the copy of what it shows and of what comes next", () => {
    device.phone = true;
    const were = asked();
    uses(new AssetFeed());
    // No picture is asked of a copy before the clip's own file is open.
    expect(were()).toEqual([true, false, true]);
  });
});
