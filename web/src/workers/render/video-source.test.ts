// The session may not be read while a call holds it (V5 changelog, known issue
// 7): `attach_canvas` holds it across an await, and the decoder runs by itself
// meanwhile. The session here throws as wasm-bindgen does, and the decoder is
// scripted, so that a dequeue or an output comes exactly while it is held.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ClipInfo, TimeMs } from "../../gen/domain";
import { WorkerFailure } from "../rpc-worker";
import { liveFrames, VideoSource } from "./video-source";
// V6.3 (P230, D-514): the joins.
import type { FilePosition, Join } from "./source-position";
import { JOIN_LEAD_MS, type SourceMediaReader } from "./video-source";

const RECURSIVE_USE = "recursive use of an object detected which would lead to unsafe aliasing in rust";
const FRAME_US = 33_333;
const SAMPLES = 40;

type Colours = { fullRange: boolean | null; matrix: string | null; primaries: string | null; transfer: string | null };

/** A frame as the decoder gives it out. */
class FakeFrame {
  readonly timestamp: number;
  readonly colorSpace: Colours;
  closed = false;

  constructor(timestamp: number, fullRange: boolean | null = null) {
    this.timestamp = timestamp;
    this.colorSpace = { fullRange, matrix: "bt709", primaries: "bt709", transfer: "bt709" };
  }

  close(): void {
    this.closed = true;
  }
}

/** A `VideoDecoder` that does nothing by itself: the test says when a sample leaves its queue and a frame comes out. */
class FakeDecoder {
  static made: FakeDecoder[] = [];

  state = "unconfigured";
  decodeQueueSize = 0;
  config: { colorSpace?: unknown } | undefined;
  readonly #output: (frame: FakeFrame) => void;
  #dequeued: (() => void) | undefined;

  constructor(init: { output: (frame: FakeFrame) => void; error: (error: Error) => void }) {
    this.#output = init.output;
    FakeDecoder.made.push(this);
  }

  addEventListener(_name: string, listener: () => void): void {
    this.#dequeued = listener;
  }

  configure(config: { colorSpace?: unknown }): void {
    this.config = config;
    this.state = "configured";
  }

  decode(): void {
    this.decodeQueueSize += 1;
  }

  flush(): Promise<void> {
    return Promise.resolve();
  }

  close(): void {
    this.state = "closed";
  }

  /** A sample left the queue: the browser's `dequeue` event. */
  dequeue(): void {
    this.decodeQueueSize = Math.max(0, this.decodeQueueSize - 1);
    this.#dequeued?.();
  }

  emit(frame: FakeFrame): void {
    this.#output(frame);
  }
}

/** The render session as the decoder reads it. While `held`, every call throws as wasm-bindgen does. */
function fakeSession(o: { fullRange?: boolean } = {}) {
  const session = {
    held: false,
    reads: 0,
    keyframeAsks: 0,
    video_description: () => undefined,
    video_sample_count: () => SAMPLES,
    read_video_sample(index: number) {
      if (session.held) {
        throw new Error(RECURSIVE_USE);
      }
      session.reads += 1;
      return { data: new Uint8Array(1), ptsUs: index * FRAME_US, durationUs: FRAME_US, isKeyframe: index % 30 === 0 };
    },
    keyframe_at_or_before() {
      if (session.held) {
        throw new Error(RECURSIVE_USE);
      }
      session.keyframeAsks += 1;
      return 0;
    },
    video_full_range: () => o.fullRange === true,
  };
  return session;
}

const INFO = { rotation: "r0", display_width: 1280, display_height: 720, video_codec_string: "avc1.640028" } as unknown as ClipInfo;
const at = (ms: number) => ms as TimeMs;

function source(session: ReturnType<typeof fakeSession>): VideoSource {
  return new VideoSource(session, INFO);
}

function decoder(index = -1): FakeDecoder {
  const found = FakeDecoder.made.at(index);
  if (found === undefined) {
    throw new Error("no decoder was made");
  }
  return found;
}

/** What `frameAt` throws, or `undefined`. */
function failureOf(video: VideoSource): WorkerFailure | undefined {
  try {
    video.frameAt(at(0));
    return undefined;
  } catch (thrown) {
    return thrown as WorkerFailure;
  }
}

describe("a source while the session is held", () => {
  beforeEach(() => {
    FakeDecoder.made = [];
    liveFrames.count = 0;
    vi.stubGlobal("VideoDecoder", FakeDecoder);
    vi.stubGlobal("EncodedVideoChunk", class {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("the bug: a dequeue while the session is held, with nothing to hold it off, ends the preview as a decode failure", () => {
    const session = fakeSession();
    const video = source(session);
    video.prefetch(at(0));

    session.held = true;
    decoder().dequeue();
    session.held = false;

    const failure = failureOf(video);
    expect(failure?.code).toBe("E_DECODE_VIDEO");
    expect(failure?.message).toBeDefined();
  });

  it("a dequeue during `whileSessionHeld` reads nothing, and feeding goes on after it", async () => {
    const session = fakeSession();
    const video = source(session);
    video.prefetch(at(0));
    const before = session.reads;
    expect(before).toBeGreaterThan(0);

    await video.whileSessionHeld(async () => {
      session.held = true;
      decoder().dequeue();
      decoder().dequeue();
      await Promise.resolve();
      expect(session.reads).toBe(before);
      session.held = false;
    });

    expect(session.reads).toBeGreaterThan(before);
    expect(failureOf(video)).toBeUndefined();
    decoder().emit(new FakeFrame(0));
    expect(video.frameAt(at(0))).not.toBeNull();
    video.close();
    expect(liveFrames.count).toBe(0);
  });

  it("gives `step`'s answer", async () => {
    await expect(source(fakeSession()).whileSessionHeld(() => Promise.resolve(7))).resolves.toBe(7);
  });

  it("a full-range clip asking to start again during it waits, and starts again after it", async () => {
    const session = fakeSession({ fullRange: true });
    const video = source(session);
    video.prefetch(at(0));
    const first = decoder();
    expect(FakeDecoder.made).toHaveLength(1);
    const frame = new FakeFrame(0, false);

    await video.whileSessionHeld(async () => {
      session.held = true;
      first.emit(frame);
      // A second frame of the old decoder, in the old colours, before the restart can happen.
      first.emit(new FakeFrame(FRAME_US, false));
      await Promise.resolve();
      expect(FakeDecoder.made).toHaveLength(1);
      session.held = false;
    });

    expect(frame.closed).toBe(true);
    expect(failureOf(video)).toBeUndefined();
    expect(FakeDecoder.made).toHaveLength(2);
    expect(first.state).toBe("closed");
    expect(decoder().config?.colorSpace).toMatchObject({ fullRange: true });
    expect(video.frameAt(at(0))).toBeNull();
    video.close();
    expect(liveFrames.count).toBe(0);
  });

  it("a `step` that fails is that call's failure, and the source goes on", async () => {
    const session = fakeSession();
    const video = source(session);
    video.prefetch(at(0));
    const before = session.reads;

    await expect(
      video.whileSessionHeld(() => {
        decoder().dequeue();
        return Promise.reject(new Error("no adapter"));
      }),
    ).rejects.toThrow("no adapter");

    expect(session.reads).toBeGreaterThan(before);
    expect(failureOf(video)).toBeUndefined();
    video.close();
  });

  it("a source closed during it feeds nothing after it", async () => {
    const session = fakeSession({ fullRange: true });
    const video = source(session);
    video.prefetch(at(0));
    const before = session.reads;

    await video.whileSessionHeld(() => {
      decoder().emit(new FakeFrame(0, false));
      video.close();
      return Promise.resolve();
    });

    expect(session.reads).toBe(before);
    expect(FakeDecoder.made).toHaveLength(1);
    expect(liveFrames.count).toBe(0);
  });

  it("`rewind` starts at the first frame, though the time last shown is under 100 ms back", async () => {
    const video = source(fakeSession());
    const first = video.frameAtBlocking(at(66));
    decoder().emit(new FakeFrame(0));
    decoder().emit(new FakeFrame(FRAME_US));
    decoder().emit(new FakeFrame(2 * FRAME_US));
    decoder().emit(new FakeFrame(3 * FRAME_US));
    await first;

    video.rewind();
    expect(FakeDecoder.made).toHaveLength(2);
    const again = video.frameAtBlocking(at(0));
    const frame = new FakeFrame(0);
    decoder().emit(frame);
    decoder().emit(new FakeFrame(FRAME_US));
    expect(await again).toBe(frame);
    video.close();
    expect(liveFrames.count).toBe(0);
  });

  it("a read that really fails after it is kept for the next ask", async () => {
    const session = fakeSession();
    const video = source(session);
    video.prefetch(at(0));

    await video.whileSessionHeld(() => {
      decoder().dequeue();
      // Still held as far as the session goes: what the resume reads now throws.
      session.held = true;
      return Promise.resolve();
    });

    session.held = false;
    expect(failureOf(video)?.code).toBe("E_DECODE_VIDEO");
    video.close();
  });
});

// --- V6.3 (P230, D-514, D-515): a second run at every join -----------------------------

/** A file of 900 samples (30 s), a keyframe every 30 (1 s); its reads, in order. */
function fakeFile() {
  const file = {
    reads: [] as number[],
    video_description: () => undefined,
    video_sample_count: () => 900,
    read_video_sample(index: number) {
      file.reads.push(index);
      return { data: new Uint8Array(1), ptsUs: index * FRAME_US, durationUs: FRAME_US, isKeyframe: index % 30 === 0 };
    },
    keyframe_at_or_before: (tMs: number) => Math.floor(Math.floor((tMs * 1000) / FRAME_US) / 30) * 30,
    video_full_range: () => false,
  };
  return file;
}

/** A source whose times are read where `position` says, with `joins`. */
function joined(files: Record<string, ReturnType<typeof fakeFile>>, position: (t: number) => FilePosition, joins: Join[]) {
  const media: SourceMediaReader = {
    position: (t) => position(t),
    demuxerOf: (path) => {
      const file = files[path];
      if (file === undefined) {
        throw new Error(`no file ${path}`);
      }
      return file;
    },
    joins: () => joins,
  };
  const first = Object.values(files)[0] ?? fakeFile();
  return new VideoSource(first, INFO, media);
}

const live = () => FakeDecoder.made.filter((d) => d.state !== "closed").length;
const us = (ms: number) => Math.round(ms * 1000);
const join = (atMs: number, nextMs: number): Join => ({ at: at(atMs), next: at(nextMs) });

/** Lets decoder `index` take `n` more samples, as a decoder that works through its queue does. */
function feedOn(index: number, n: number): void {
  for (let i = 0; i < n; i++) {
    decoder(index).dequeue();
  }
}

describe("a source across joins (D-514)", () => {
  beforeEach(() => {
    FakeDecoder.made = [];
    liveFrames.count = 0;
    vi.stubGlobal("VideoDecoder", FakeDecoder);
    vi.stubGlobal("EncodedVideoChunk", class {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("a cut join: the next run starts JOIN_LEAD_MS early at the keyframe after the join, and the frame after it is there at once", () => {
    // One file; the cut removes 3 to 8 s of the recording.
    const clip = fakeFile();
    const video = joined({ clip }, (t) => ({ path: "clip", at: at(t) }), [join(3_000, 8_000)]);
    video.frameAt(at(500));
    feedOn(0, 60);
    expect(FakeDecoder.made).toHaveLength(1);
    // Not yet at 0.5 s: more than JOIN_LEAD_MS before the join. At 1.5 s, yes.
    expect(3_000 - 500).toBeGreaterThan(JOIN_LEAD_MS);
    video.frameAt(at(1_500));
    expect(FakeDecoder.made).toHaveLength(2);
    // The next run reads from the keyframe at or before 8 s: sample 240.
    expect(clip.reads).toContain(240);
    feedOn(0, 30);
    decoder(1).emit(new FakeFrame(us(8_000)));
    decoder(0).emit(new FakeFrame(us(2_966)));
    expect(video.frameAt(at(2_966))?.timestamp).toBe(us(2_966));
    // The join: the first frame after it is decoded already, no restart.
    expect(video.frameAt(at(8_000))?.timestamp).toBe(us(8_000));
    expect(FakeDecoder.made).toHaveLength(2);
    expect(decoder(0).state).toBe("closed");
    expect(video.takeJoinStalls()).toBe(0);
    video.close();
    expect(liveFrames.count).toBe(0);
  });

  it("a stitch join: the next run reads the next part's file, forward, and the frame after the join is there at once", () => {
    // Parts: 4-6.5 s of file p1, then from 1 s of file p0.
    const p1 = fakeFile();
    const p0 = fakeFile();
    const position = (t: number): FilePosition =>
      t < 2_500 ? { path: "p1", at: at(t + 4_000) } : { path: "p0", at: at(t - 2_500 + 1_000) };
    const video = joined({ p1, p0 }, position, [join(2_500, 2_500)]);
    video.frameAt(at(0));
    decoder(0).emit(new FakeFrame(us(4_000)));
    expect(video.frameAt(at(0))?.timestamp).toBe(us(4_000));
    expect(FakeDecoder.made).toHaveLength(1);
    // Within JOIN_LEAD_MS of the join: a second decoder on p0, from its keyframe at 1 s.
    video.frameAt(at(600));
    expect(FakeDecoder.made).toHaveLength(2);
    expect(p0.reads[0]).toBe(30);
    decoder(1).emit(new FakeFrame(us(1_000)));
    expect(video.frameAt(at(2_500))?.timestamp).toBe(us(1_000));
    expect(video.takeJoinStalls()).toBe(0);
    // Forward reads within each run.
    for (const file of [p0, p1]) {
      expect([...file.reads].sort((a, b) => a - b)).toEqual(file.reads);
    }
    video.close();
    expect(liveFrames.count).toBe(0);
  });

  it("two joins 1.5 s apart: the second run starts at the first swap, and never more than two decoders live", () => {
    const clip = fakeFile();
    // Kept: 0-3 s, 8-9.5 s, 12 s on.
    const video = joined({ clip }, (t) => ({ path: "clip", at: at(t) }), [join(3_000, 8_000), join(9_500, 12_000)]);
    const most: number[] = [];
    video.frameAt(at(0));
    feedOn(0, 90);
    for (const t of [1_500, 2_966]) {
      video.frameAt(at(t));
      most.push(live());
    }
    decoder(1).emit(new FakeFrame(us(8_000)));
    expect(video.frameAt(at(8_000))?.timestamp).toBe(us(8_000));
    most.push(live());
    // The run after the second join started at the swap: 8 s is within JOIN_LEAD_MS of 9.5 s.
    expect(FakeDecoder.made).toHaveLength(3);
    expect(clip.reads).toContain(360);
    feedOn(1, 45);
    decoder(2).emit(new FakeFrame(us(12_000)));
    video.frameAt(at(9_466));
    most.push(live());
    expect(video.frameAt(at(12_000))?.timestamp).toBe(us(12_000));
    most.push(live());
    expect(FakeDecoder.made).toHaveLength(3);
    expect(Math.max(...most)).toBeLessThanOrEqual(2);
    expect(video.takeJoinStalls()).toBe(0);
    video.close();
    expect(liveFrames.count).toBe(0);
  });

  it("a join whose next frame is not decoded yet is a stall, counted until a frame of the new run shows", () => {
    const clip = fakeFile();
    const video = joined({ clip }, (t) => ({ path: "clip", at: at(t) }), [join(3_000, 8_000)]);
    video.frameAt(at(0));
    feedOn(0, 60);
    video.frameAt(at(1_500));
    expect(video.frameAt(at(8_000))).toBeNull();
    expect(video.frameAt(at(8_033))).toBeNull();
    decoder(1).emit(new FakeFrame(us(8_033)));
    expect(video.frameAt(at(8_066))?.timestamp).toBe(us(8_033));
    expect(video.frameAt(at(8_100))).not.toBeNull();
    expect(video.takeJoinStalls()).toBe(2);
    expect(video.takeJoinStalls()).toBe(0);
    video.close();
    expect(liveFrames.count).toBe(0);
  });

  it("a seek away from a join closes the run started for it", () => {
    const clip = fakeFile();
    const video = joined({ clip }, (t) => ({ path: "clip", at: at(t) }), [join(3_000, 8_000)]);
    video.frameAt(at(0));
    feedOn(0, 60);
    video.frameAt(at(1_500));
    expect(live()).toBe(2);
    video.frameAt(at(20_000));
    expect(decoder(1).state).toBe("closed");
    expect(live()).toBe(1);
    video.close();
  });

  it("the export starts no run ahead of a join: one decoder", async () => {
    const clip = fakeFile();
    const video = joined({ clip }, (t) => ({ path: "clip", at: at(t) }), [join(3_000, 8_000)]);
    const first = video.frameAtBlocking(at(1_500));
    decoder(0).emit(new FakeFrame(us(1_500)));
    decoder(0).emit(new FakeFrame(us(1_533)));
    await expect(first).resolves.toMatchObject({ timestamp: us(1_500) });
    expect(live()).toBe(1);
    video.close();
  });
});

// --- V6.3 (P233a, founder's CP 2a answer): an HEVC short ------------------------------

describe("an HEVC short's decoders (P233a)", () => {
  beforeEach(() => {
    FakeDecoder.made = [];
    liveFrames.count = 0;
    vi.stubGlobal("VideoDecoder", FakeDecoder);
    vi.stubGlobal("EncodedVideoChunk", class {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("each run's decoder is configured with the hvcC of the part file it reads, under the source's codec string", () => {
    // Parts: 4-6.5 s of file p1, then from 1 s of file p0, as the stitch join above.
    const hvcc1 = new Uint8Array([1, 1, 96, 0, 0, 0, 0xb0]);
    const hvcc0 = new Uint8Array([1, 1, 96, 0, 0, 0, 0x90]);
    const p1 = Object.assign(fakeFile(), { video_description: () => hvcc1 });
    const p0 = Object.assign(fakeFile(), { video_description: () => hvcc0 });
    const files: Record<string, typeof p1> = { p1, p0 };
    const media: SourceMediaReader = {
      position: (t) => (t < 2_500 ? { path: "p1", at: at(t + 4_000) } : { path: "p0", at: at(t - 2_500 + 1_000) }),
      demuxerOf: (path) => {
        const file = files[path];
        if (file === undefined) {
          throw new Error(`no file ${path}`);
        }
        return file;
      },
      joins: () => [join(2_500, 2_500)],
    };
    const hevc: ClipInfo = { ...INFO, video_codec_string: "hvc1.1.6.L93.90" };
    const video = new VideoSource(p1, hevc, media);
    video.frameAt(at(0));
    video.frameAt(at(600));
    expect(FakeDecoder.made).toHaveLength(2);
    const configs = FakeDecoder.made.map((d) => d.config as { codec?: string; description?: Uint8Array });
    expect(configs.map((c) => c.codec)).toEqual(["hvc1.1.6.L93.90", "hvc1.1.6.L93.90"]);
    expect(configs[0]?.description).toBe(hvcc1);
    expect(configs[1]?.description).toBe(hvcc0);
    video.close();
  });
});
