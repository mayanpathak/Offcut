// V6.9 (docs/v6.9/v6.9implementation.md D-908, §9; P421): what the export
// loop hands the source as its second argument. `export-loop.test.ts` is
// frozen, so this file drives the loop with its own small fakes: a source that
// records both arguments of every ask.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ExportProfile } from "../../gen/domain";
import type { RenderSession } from "../../wasm/load-render";
import { runExport } from "./export-loop";
import type { OpfsSink } from "./opfs-sink";
import type { VideoSource } from "./video-source";

vi.mock("../../wasm/load-render", () => ({
  loadRender: () =>
    Promise.resolve({
      newMuxer: () => ({
        add_video_sample() {
          // Nothing is kept.
        },
        add_audio_sample() {
          // Nothing is kept.
        },
        finalize: () => 1234,
        free() {
          // Nothing is held.
        },
      }),
    }),
}));

const FPS = 30;
const SAMPLES_PER_FRAME = 1_600;

type EncoderInit = { output: (chunk: unknown, metadata?: unknown) => void; error: (e: Error) => void };

/** An encoder of either kind that gives every frame back as one chunk, a moment later. */
class FakeEncoder {
  static isConfigSupported(): Promise<{ supported: boolean }> {
    return Promise.resolve({ supported: true });
  }

  state = "unconfigured";
  encodeQueueSize = 0;
  readonly #init: EncoderInit;
  #dequeued: (() => void) | undefined;

  constructor(init: EncoderInit) {
    this.#init = init;
  }

  addEventListener(_name: string, listener: () => void): void {
    this.#dequeued = listener;
  }

  configure(): void {
    this.state = "configured";
  }

  encode(frame: { timestamp: number }): void {
    this.encodeQueueSize += 1;
    queueMicrotask(() => {
      if (this.state === "closed") {
        return;
      }
      this.encodeQueueSize -= 1;
      const chunk = {
        timestamp: frame.timestamp,
        duration: 21_333,
        byteLength: 1,
        type: "key",
        copyTo(target: Uint8Array) {
          target.fill(1);
        },
      };
      this.#init.output(chunk, { decoderConfig: { description: new Uint8Array([1]) } });
      this.#dequeued?.();
    });
  }

  async flush(): Promise<void> {
    while (this.encodeQueueSize > 0 && this.state !== "closed") {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  close(): void {
    this.state = "closed";
  }
}

/** A frame or a block of sound the loop makes: only its time is kept. */
class FakeMedia {
  readonly timestamp: number;

  constructor(first: unknown, second?: { timestamp: number }) {
    this.timestamp = second?.timestamp ?? (first as { timestamp: number }).timestamp;
  }

  close(): void {
    // Nothing is held.
  }
}

type Pos = { at: number } | { held: number };

/** Exports `frames` frames of a scene that answers `sourceAt`; every ask of the source, both arguments. */
async function asksOf(frames: number, sourceAt: (t: number) => Pos): Promise<[number, number | undefined][]> {
  const asks: [number, number | undefined][] = [];
  const session = {
    frame_count: () => frames,
    source_at: (t: number) => sourceAt(t),
    render_frame() {
      // Nothing is drawn.
    },
  };
  const source = {
    rewind() {
      // Nothing to rewind.
    },
    frameAtBlocking(t: number, lateUs?: number) {
      asks.push([t, lateUs]);
      return Promise.resolve({ recording: t });
    },
  };
  const sink = {
    writeAt() {
      // Nothing is written.
    },
    reset() {
      // Nothing to empty.
    },
  };
  const result = await runExport({
    session: session as unknown as RenderSession,
    source: source as unknown as VideoSource,
    profile: { kind: "creator", width: 1080, height: 1920, watermark: false, video_bitrate: 8_000_000, audio_bitrate: 160_000 } as unknown as ExportProfile,
    prog48: new Float32Array(frames * SAMPLES_PER_FRAME),
    sink: sink as unknown as OpfsSink,
    canvas: {} as OffscreenCanvas,
    onProgress: () => undefined,
    onEncoded: () => undefined,
    isCancelled: () => false,
  });
  expect(result).toEqual({ bytes: 1234 });
  return asks;
}

describe("the export loop's second argument to the source (V6.9, D-908)", () => {
  beforeEach(() => {
    vi.stubGlobal("VideoEncoder", FakeEncoder);
    vi.stubGlobal("AudioEncoder", FakeEncoder);
    vi.stubGlobal("VideoFrame", FakeMedia);
    vi.stubGlobal("AudioData", FakeMedia);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("a moving frame asks with its own part of a millisecond: 0, 333, 666, in turn", async () => {
    const asks = await asksOf(30, (t) => ({ at: t + 4_000 }));
    expect(asks).toEqual(Array.from({ length: 30 }, (_, n) => [Math.floor((n * 1000) / FPS) + 4_000, [0, 333, 666][n % 3]]));
  });

  it("every frame of a hold asks for the held time with 666, whatever its own part is", async () => {
    // The program plays 0 to 1 s of the recording, then the end card holds its last millisecond for 1 s.
    const asks = await asksOf(60, (t) => (t < 1_000 ? { at: t } : { held: 999 }));
    expect(asks.slice(0, 30)).toEqual(Array.from({ length: 30 }, (_, n) => [Math.floor((n * 1000) / FPS), [0, 333, 666][n % 3]]));
    expect(asks.slice(30)).toEqual(Array.from({ length: 30 }, () => [999, 666]));
  });
});
