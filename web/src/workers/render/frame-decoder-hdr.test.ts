// App (D-1086): the first HDR frame of a phone may come before the engine can make it normal. Decoding stops, and starts
// again when it can; no frame is shown unconverted, none stays open, and nobody who waits is forgotten.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ClipInfo, TimeMs } from "../../gen/domain";
import type { DemuxerHandle } from "./video-source";

const hdr = vi.hoisted(() => ({ ready: undefined as Promise<void> | undefined, expected: [] as string[] }));
vi.mock("./phone-hdr", () => ({
  expectHdr: (codec: string) => hdr.expected.push(codec),
  hdrWait: () => hdr.ready,
}));
const { liveFrames, VideoSource } = await import("./video-source");

const FRAME_US = 33_333;
const made: Decoder[] = [];
class Decoder {
  state = "unconfigured";
  decodeQueueSize = 0;
  fed = 0;
  endFlush: ((error: Error) => void) | undefined;
  constructor(readonly init: { output: (frame: unknown) => void; error: (error: Error) => void }) {
    made.push(this);
  }
  addEventListener(): void {
    return undefined;
  }
  configure(): void {
    this.state = "configured";
  }
  decode(): void {
    this.fed += 1;
  }
  flush(): Promise<void> {
    return new Promise((_resolve, reject) => {
      this.endFlush = reject;
    });
  }
  close(): void {
    this.state = "closed";
    this.endFlush?.(new DOMException("closed", "AbortError"));
  }
  emit(n: number) {
    const frame = { timestamp: n * FRAME_US, colorSpace: { transfer: "hlg" }, close: vi.fn() };
    this.init.output(frame);
    return frame;
  }
}

const demuxer = {
  video_description: () => undefined,
  video_full_range: () => false,
  // Fewer than the decoder takes at once: it is told to flush at once, and closing it fails that flush.
  video_sample_count: () => 2,
  keyframe_at_or_before: () => 0,
  read_video_sample: (i: number) => ({ data: new Uint8Array(1), ptsUs: i * FRAME_US, durationUs: FRAME_US, isKeyframe: i === 0 }),
} as unknown as DemuxerHandle;
const info = { rotation: "r0", display_width: 8, display_height: 8, video_codec_string: "hvc1.2.4.L123.B0" } as unknown as ClipInfo;

beforeEach(() => {
  made.length = 0;
  vi.stubGlobal("VideoDecoder", Decoder);
  vi.stubGlobal("EncodedVideoChunk", class {});
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("an HDR clip on a phone", () => {
  it("waits for the engine, then decodes again from the time asked for and shows that frame", async () => {
    let come = (): void => undefined;
    hdr.ready = new Promise((resolve) => {
      come = resolve;
    });
    const before = liveFrames.count;
    const source = new VideoSource(demuxer, info);
    const asked = source.frameAtBlocking(0 as TimeMs);
    // The engine was told when the clip was opened.
    expect(hdr.expected).toEqual(["hvc1.2.4.L123.B0"]);
    const first = made[0]?.emit(0);
    expect(first?.close).toHaveBeenCalledTimes(1);
    expect(made[0]?.state).toBe("closed");
    expect([liveFrames.count - before, made.length]).toEqual([0, 1]);

    hdr.ready = undefined;
    come();
    await vi.waitFor(() => expect(made).toHaveLength(2));
    expect(made[1]?.fed).toBe(2);
    const again = made[1]?.emit(0);
    made[1]?.emit(1);
    expect(await asked).toBe(again);
    expect(again?.close).not.toHaveBeenCalled();
    source.close();
    expect(liveFrames.count).toBe(before);
  });

  it("closed while it waits, it starts nothing", async () => {
    hdr.ready = Promise.resolve();
    const source = new VideoSource(demuxer, info);
    source.prefetch(0 as TimeMs);
    made[0]?.emit(0);
    source.close();
    await hdr.ready;
    await Promise.resolve();
    expect(made).toHaveLength(1);
  });
});
