// V6.9 (docs/v6.9/v6.9implementation.md D-908, §9; P421): the part of a
// millisecond a frame asks with, and what the real source shows with it.
// `video-source.test.ts` is frozen, so the source's new second argument is
// proven here, over a made-up 30 fps file.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ClipInfo, OutMs, TimeMs } from "../../gen/domain";
import { HELD_LATE_US, lateOf } from "./late-us";
import { liveFrames, type SourceMediaReader, VideoSource } from "./video-source";

const FPS = 30;
const ms = (t: number) => t as OutMs;
/** A time on the recording. */
const rec = (t: number) => t as TimeMs;
/** Output frame `n`'s time as the loops round it: whole milliseconds. */
const roundedMs = (n: number) => Math.floor((n * 1000) / FPS);

describe("lateOf (V6.9, D-908)", () => {
  it("a moving position: what the rounding took, 0, 333 or 666 µs, so the two add up to the frame's exact time", () => {
    for (let n = 0; n < 900; n += 1) {
      const t = roundedMs(n);
      const late = lateOf({ at: rec(5_000 + t) }, ms(t));
      expect(late).toBe([0, 333, 666][n % 3]);
      expect(t * 1000 + late).toBe(Math.floor((n * 1_000_000) / FPS));
    }
  });

  it("a held position: the one constant, on every frame of the hold", () => {
    expect(HELD_LATE_US).toBe(666);
    for (let n = 0; n < 90; n += 1) {
      expect(lateOf({ held: rec(8_999) }, ms(roundedMs(n)))).toBe(666);
    }
  });

  it("a time that is no output frame's has lost nothing", () => {
    for (const t of [34, 50, 67, 99, 101, 1_001]) {
      expect(lateOf({ at: rec(t) }, ms(t))).toBe(0);
    }
  });
});

/** A decoded frame: its sample's time. */
class FileFrame {
  readonly timestamp: number;
  readonly colorSpace = { fullRange: false, matrix: "bt709", primaries: "bt709", transfer: "bt709" };

  constructor(timestamp: number) {
    this.timestamp = timestamp;
  }

  close(): void {
    // A fake frame holds nothing.
  }
}

/** A `VideoDecoder` that gives out each sample's frame on its own, a moment after it is given. */
class RunningDecoder {
  state = "unconfigured";
  decodeQueueSize = 0;
  readonly #output: (frame: FileFrame) => void;
  #dequeued: (() => void) | undefined;

  constructor(init: { output: (frame: FileFrame) => void }) {
    this.#output = init.output;
  }

  addEventListener(_name: string, listener: () => void): void {
    this.#dequeued = listener;
  }

  configure(): void {
    this.state = "configured";
  }

  decode(chunk: { timestamp: number }): void {
    this.decodeQueueSize += 1;
    queueMicrotask(() => {
      if (this.state === "closed") {
        return;
      }
      this.decodeQueueSize -= 1;
      this.#output(new FileFrame(chunk.timestamp));
      this.#dequeued?.();
    });
  }

  flush(): Promise<void> {
    return new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
  }

  reset(): void {
    this.decodeQueueSize = 0;
  }

  close(): void {
    this.state = "closed";
  }
}

class Chunk {
  readonly timestamp: number;

  constructor(init: { timestamp: number }) {
    this.timestamp = init.timestamp;
  }
}

/** How a file writes frame `k`'s time in µs: a third of a µs is rounded down by one muxer and up by another. */
type Rounding = (k: number) => number;
const DOWN: Rounding = (k) => Math.floor((k * 1_000_000) / FPS);
const UP: Rounding = (k) => Math.ceil((k * 1_000_000) / FPS);

const CLIP_INFO = { rotation: "r0", display_width: 1280, display_height: 720, video_codec_string: "avc1.640028" } as unknown as ClipInfo;

/** A real source over one 30 fps file of 30 s, a keyframe every second; program time `t` is read at `t + offset` ms. */
function sourceAt(offset: number, ptsOf: Rounding): VideoSource {
  const file = {
    video_description: () => undefined,
    video_sample_count: () => 900,
    read_video_sample: (index: number) => ({ data: Uint8Array.of(0), ptsUs: ptsOf(index), durationUs: 33_333, isKeyframe: index % FPS === 0 }),
    keyframe_at_or_before: (tMs: number) => Math.floor(tMs / 1000) * FPS,
    video_full_range: () => false,
  };
  const media: SourceMediaReader = {
    position: (t) => ({ path: "0", at: (t + offset) as TimeMs }),
    demuxerOf: () => file,
    joins: () => [],
  };
  return new VideoSource(file, CLIP_INFO, media);
}

/** The sample numbers the source shows for output frames 0 to `frames - 1`, asked with or without `lateOf`. */
async function shown(offset: number, ptsOf: Rounding, frames: number, withLate: boolean): Promise<number[]> {
  const source = sourceAt(offset, ptsOf);
  const samples: number[] = [];
  for (let n = 0; n < frames; n += 1) {
    const t = roundedMs(n) as TimeMs;
    const frame = withLate ? await source.frameAtBlocking(t, lateOf({ at: rec(t + offset) }, ms(t))) : await source.frameAtBlocking(t);
    samples.push(Math.round((frame.timestamp * FPS) / 1_000_000));
  }
  source.close();
  return samples;
}

describe("a 30 fps file through the source (V6.9, D-908)", () => {
  beforeEach(() => {
    liveFrames.count = 0;
    vi.stubGlobal("VideoDecoder", RunningDecoder);
    vi.stubGlobal("EncodedVideoChunk", Chunk);
  });

  afterEach(() => {
    expect(liveFrames.count).toBe(0);
    vi.unstubAllGlobals();
  });

  it("a call that passes nothing gets today's value: every third frame twice, the next one never", async () => {
    expect(await shown(0, DOWN, 7, false)).toEqual([0, 0, 1, 3, 3, 4, 6]);
  });

  it("with lateOf, the first frames are the file's first, each once", async () => {
    expect(await shown(0, DOWN, 7, true)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(await shown(0, UP, 7, true)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it("with lateOf, over the offsets 0 to 99 ms, every frame is shown once, however the file rounds its times", async () => {
    for (const ptsOf of [DOWN, UP]) {
      for (let offset = 0; offset < 100; offset += 1) {
        // A cut or a join puts the program a whole number of milliseconds from the file's time.
        const samples = await shown(2_000 + offset, ptsOf, 45, true);
        const steps = samples.slice(1).map((sample, i) => sample - (samples[i] ?? Number.NaN));
        expect(steps, `offset ${String(offset)} ms`).toEqual(Array.from({ length: 44 }, () => 1));
        // The first frame is the frame of that place: the one on show at the offset, or the one that starts
        // within the 500 µs of slack after it.
        const first = Math.floor(((2_000 + offset) * FPS) / 1000);
        expect([first, first + 1], `offset ${String(offset)} ms`).toContain(samples[0]);
      }
    }
  });

  it("today, without lateOf, the offsets 0 and 67 ms stutter and 33 ms does not (the fault being fixed)", async () => {
    const repeats = async (offset: number) => {
      const samples = await shown(2_000 + offset, DOWN, 45, false);
      return samples.filter((sample, i) => i > 0 && sample === samples[i - 1]).length;
    };
    expect(await repeats(0)).toBe(15);
    expect(await repeats(67)).toBe(15);
    expect(await repeats(33)).toBe(0);
  });
});
