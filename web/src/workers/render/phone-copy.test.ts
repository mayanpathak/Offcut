// App (D-1099): the small copy a phone plays. It is written only while the worker is free, a play reads it as far as it
// goes and the clip itself after that, every frame is closed, and a clip that cannot be copied plays as it always did.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ClipInfo, TimeMs } from "../../gen/domain";
import type { SmallCopy as Copy } from "./phone-copy";
import type { DemuxerHandle, SourceMediaReader, VideoSource as Source } from "./video-source";

const device = vi.hoisted(() => ({ phone: false }));
vi.mock("../../wasm/phone-engine", () => ({ onPhone: () => device.phone }));
const { closeCopy, copySize, openCopy, playedCopy, SmallCopy, startCopy } = await import("./phone-copy");
const { liveFrames, VideoSource } = await import("./video-source");

const FRAME_US = 33_333;
const at = (n: number): TimeMs => ((n * FRAME_US) / 1000 + 1) as TimeMs;

let openFrames = 0;
const copies: Copy[] = [];
/** What the clip's frames say of their colours, and whether the copy's decoder works. */
let transfer = "bt709";
let vp8Decodes = true;
const decoders: Decoder[] = [];
const encoders: Encoder[] = [];

class Frame {
  readonly timestamp: number;
  readonly displayWidth: number;
  readonly displayHeight: number;
  readonly colorSpace: { transfer: string; fullRange: boolean };
  readonly small: boolean;
  #closed = false;
  constructor(from: Partial<Frame>, init: { timestamp?: number; displayWidth?: number; displayHeight?: number } = {}) {
    this.timestamp = init.timestamp ?? from.timestamp ?? 0;
    this.displayWidth = init.displayWidth ?? from.displayWidth ?? 0;
    this.displayHeight = init.displayHeight ?? from.displayHeight ?? 0;
    this.colorSpace = { transfer, fullRange: false };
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
  codec = "";
  readonly fed: number[] = [];
  #pending: Promise<void> = Promise.resolve();
  constructor(readonly init: { output: (frame: unknown) => void; error: (error: Error) => void }) {
    decoders.push(this);
  }
  addEventListener(): void {
    return undefined;
  }
  configure(config: VideoDecoderConfig): void {
    this.codec = config.codec;
    if (config.codec === "vp8" && !vp8Decodes) {
      throw new DOMException("no", "NotSupportedError");
    }
    this.state = "configured";
  }
  decode(chunk: { timestamp: number }): void {
    this.fed.push(chunk.timestamp);
    this.decodeQueueSize += 1;
    this.#pending = this.#pending.then(() => {
      this.decodeQueueSize -= 1;
      if (this.state === "configured") {
        const small = this.codec === "vp8";
        this.init.output(new Frame({ timestamp: chunk.timestamp, displayWidth: small ? 540 : 1080, displayHeight: small ? 960 : 1920, small }));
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
  state = "unconfigured";
  encodeQueueSize = 0;
  constructor(readonly init: { output: (chunk: unknown, meta?: unknown) => void }) {
    encoders.push(this);
  }
  configure(): void {
    this.state = "configured";
  }
  encode(frame: Frame, { keyFrame }: { keyFrame: boolean }): void {
    this.init.output(
      { timestamp: frame.timestamp, duration: null, byteLength: 1, type: keyFrame ? "key" : "delta", copyTo: () => undefined },
      { decoderConfig: { colorSpace: { matrix: "smpte170m" } } },
    );
  }
  flush(): Promise<void> {
    return Promise.resolve();
  }
  close(): void {
    this.state = "closed";
  }
}

const info = { rotation: "r0", display_width: 1080, display_height: 1920, video_codec_string: "avc1.640028" } as unknown as ClipInfo;
/** A clip of `count` frames with a keyframe every ten. */
function clipOf(count: number, stepUs = FRAME_US): { demuxer: DemuxerHandle; read: number[] } {
  const read: number[] = [];
  const demuxer: DemuxerHandle = {
    video_description: () => undefined,
    video_full_range: () => false,
    video_sample_count: () => count,
    keyframe_at_or_before: (tMs) => Math.floor(Math.min(count - 1, Math.floor((tMs * 1000) / stepUs)) / 10) * 10,
    read_video_sample: (i) => {
      read.push(i);
      return { data: new Uint8Array(1), ptsUs: i * stepUs, durationUs: stepUs, isKeyframe: i % 10 === 0 };
    },
  };
  return { demuxer, read };
}
const mediaOf = (demuxer: DemuxerHandle): SourceMediaReader => ({
  position: (t) => ({ path: "clip", at: t }),
  demuxerOf: () => demuxer,
  joins: () => [],
});
/** Asks as the preview does, until a frame comes. */
async function shown(source: Pick<Source, "frameAt"> | undefined, t: TimeMs, want: (frame: Frame) => boolean = () => true): Promise<Frame> {
  return vi.waitFor(() => {
    const frame = source?.frameAt(t) as unknown as Frame | null | undefined;
    if (frame === null || frame === undefined || !want(frame)) {
      throw new Error("not yet");
    }
    return frame;
  });
}

beforeEach(() => {
  openFrames = 0;
  transfer = "bt709";
  vp8Decodes = true;
  decoders.length = 0;
  encoders.length = 0;
  liveFrames.count = 0;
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
});
afterEach(async () => {
  for (const copy of copies.splice(0)) {
    copy.close();
  }
  await vi.waitFor(() => expect(openFrames).toBeLessThanOrEqual(0));
  vi.unstubAllGlobals();
});

/** Copies the clip until `until` holds for how many of its frames were read. */
function copied(count: number, busy: () => boolean = () => false, stepUs = FRAME_US) {
  const clip = clipOf(count, stepUs);
  const copy = new SmallCopy(info, busy);
  copies.push(copy);
  copy.start([{ path: "clip", demuxer: clip.demuxer }]);
  const own = new VideoSource(clip.demuxer, info, mediaOf(clip.demuxer));
  return { ...clip, copy, own, media: mediaOf(clip.demuxer) };
}

describe("the size of the copy", () => {
  it("is the preview's width for an upright clip, however its frames are stored, and larger for one on its side", () => {
    const upright = { display_width: 1080, display_height: 1920 } as ClipInfo;
    expect(copySize(1080, 1920, upright)).toEqual({ width: 540, height: 960 });
    expect(copySize(1920, 1080, upright)).toEqual({ width: 960, height: 540 });
    expect(copySize(1920, 1080, { display_width: 1920, display_height: 1080 } as ClipInfo)).toEqual({ width: 1280, height: 720 });
    // Never enlarged, and always even.
    expect(copySize(361, 641, upright)).toEqual({ width: 362, height: 642 });
  });
});

describe("a play on a phone", () => {
  it("reads the copy, whose frames say they are as large as the clip's own", async () => {
    const { copy, own, media } = copied(40);
    await vi.waitFor(() => expect(copy.play(own, media)).toBeDefined());
    await vi.waitFor(() => expect(openFrames).toBe(0));
    const play = copy.play(own, media);
    // Until the copy has got there, the clip's own frame: never one of a second before.
    const seen: number[] = [];
    const frame = await shown(play?.source, at(35), (f) => {
      seen.push(...(f.small ? [f.timestamp] : []));
      return f.timestamp === 35 * FRAME_US && f.small;
    });
    expect([frame.displayWidth, frame.displayHeight]).toEqual([1080, 1920]);
    expect(Math.min(...seen)).toBeGreaterThanOrEqual(33 * FRAME_US);
    // From the copy's own keyframe, one second in.
    expect(decoders.find((d) => d.codec === "vp8" && d.fed.length > 0)?.fed[0]).toBe(30 * FRAME_US);
    play?.close();
    own.close();
    expect([openFrames, liveFrames.count]).toEqual([0, 0]);
  });

  it("goes over to the clip itself where the copy ends, which is made ready before", async () => {
    let busy = false;
    const { copy, own, media, read } = copied(200, () => busy);
    await vi.waitFor(() => { expect(read.length).toBeGreaterThan(90); }, { timeout: 4_000 });
    busy = true;
    const { length } = read;
    const play = copy.play(own, media);
    await shown(play?.source, at(20), (f) => f.small);
    const ownStarts = (): Decoder[] => decoders.filter((d) => d.codec !== "vp8");
    const before = ownStarts().length;
    // Within a second of the end the clip's own decoder starts, once, however many pictures are asked for until then.
    for (let n = length - 25; n < length - 8; n += 1) {
      await shown(play?.source, at(n), (f) => f.small && f.timestamp === n * FRAME_US);
    }
    expect(ownStarts()).toHaveLength(before + 1);
    for (const n of [length, length + 1, length + 5]) {
      expect((await shown(play?.source, at(n), (f) => f.timestamp === n * FRAME_US)).small).toBe(false);
    }
    expect(ownStarts()).toHaveLength(before + 1);
    play?.close();
    own.close();
    copy.close();
    await vi.waitFor(() => expect([openFrames, liveFrames.count]).toEqual([0, 0]));
  });

  it("shows the clip itself when the copy cannot be played, and has no copy after that", async () => {
    const { copy, own, media } = copied(40);
    await vi.waitFor(() => expect(copy.play(own, media)).toBeDefined());
    vp8Decodes = false;
    const play = copy.play(own, media);
    expect((await shown(play?.source, at(3))).small).toBe(false);
    expect(copy.play(own, media)).toBeUndefined();
    play?.close();
    own.close();
  });
});

describe("the copying", () => {
  it("reads nothing while the worker is busy, gives back what it holds, and goes on where it was", async () => {
    let busy = false;
    const { copy, own, media, read } = copied(90, () => busy);
    await vi.waitFor(() => expect(read.length).toBeGreaterThan(20));
    busy = true;
    const { length } = read;
    await vi.waitFor(() => expect(decoders.every((d) => d.state !== "configured")).toBe(true));
    await vi.waitFor(() => expect(encoders.map((e) => e.state)).toEqual(["closed"]));
    expect([read.length, openFrames]).toEqual([length, 0]);
    busy = false;
    // The copy goes picture by picture and gives way between them: about a second for these.
    await vi.waitFor(() => expect(read.at(-1)).toBe(89), 5000);
    // Every picture is in it once, across the wait.
    await vi.waitFor(() => expect(openFrames).toBe(0));
    decoders.length = 0;
    const whole = copy.play(own, media);
    // Read from its first keyframe on, over the place where the worker was busy.
    for (let n = 0; n < 89; n += 1) {
      await shown(whole?.source, at(n), (f) => f.small && f.timestamp === n * FRAME_US);
    }
    const fed = (decoders[0]?.fed ?? []).map((us) => Math.round(us / FRAME_US));
    expect(fed.length).toBeGreaterThan(1);
    expect(fed).toEqual(fed.map((_, i) => (fed[0] ?? 0) + i));
    whole?.close();
    own.close();
  });

  it("leaves out what a 60-a-second clip has between the preview's pictures", async () => {
    const { copy, own, media, read } = copied(60, () => false, FRAME_US / 2);
    await vi.waitFor(() => expect(read.length).toBe(60));
    await vi.waitFor(() => expect(openFrames).toBe(0));
    const play = copy.play(own, media);
    await shown(play?.source, at(29), (f) => f.small);
    expect(decoders.find((d) => d.codec === "vp8" && d.fed.length > 0)?.fed.slice(0, 3)).toEqual([0, FRAME_US, 2 * FRAME_US]);
    play?.close();
    own.close();
  });

  it("copies no HDR clip, and stops when the clip is closed", async () => {
    transfer = "hlg";
    const hdr = copied(40);
    await vi.waitFor(() => expect(hdr.read.length).toBeGreaterThan(0));
    await vi.waitFor(() => expect(openFrames).toBe(0));
    expect(hdr.copy.play(hdr.own, hdr.media)).toBeUndefined();

    transfer = "bt709";
    const clip = copied(5_000);
    await vi.waitFor(() => expect(clip.read.length).toBeGreaterThan(20));
    clip.copy.close();
    const { length } = clip.read;
    await vi.waitFor(() => expect(openFrames).toBe(0));
    expect(clip.read.length).toBe(length);
    expect(clip.copy.play(clip.own, clip.media)).toBeUndefined();
  });
});

describe("on which device", () => {
  it("copies on a phone, once a clip and until it is closed; a computer reads and plays the clip as it always did", async () => {
    for (const phone of [false, true]) {
      device.phone = phone;
      const { demuxer, read } = clipOf(40);
      const media = mediaOf(demuxer);
      const own = new VideoSource(demuxer, info, media);
      openCopy(info, media, () => 0);
      startCopy(media, []);
      startCopy(media, []);
      if (phone) {
        await vi.waitFor(() => expect(read).toHaveLength(40));
        await vi.waitFor(() => expect(openFrames).toBe(0));
        const play = playedCopy(own, media);
        expect((await shown(play?.source, at(3), (f) => f.small)).small).toBe(true);
        play?.close();
      } else {
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect([read.length, decoders.length]).toEqual([0, 0]);
      }
      closeCopy(media);
      expect(playedCopy(own, media)).toBeUndefined();
      own.close();
    }
  });
});
