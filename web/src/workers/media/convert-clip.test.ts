// V6.6b (QT30, known issue 4): a dropped AV1 or VP9 clip converted into the
// clip's source before it is used. The core, the codecs, the file reader and
// the disk are fakes; what is proven is what convertClip answers and writes on
// each path, and that it always frees and closes what it opened.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Bytes, ClipId, DurMs } from "../../gen/domain";
import type { CoreApi, PartSink } from "../../wasm/load-core";
import { CANCELLED, type JobContext, WorkerFailure } from "../rpc-worker";

const fake = vi.hoisted(() => ({
  calls: [] as string[],
  written: [] as number[],
  writeReturns: undefined as number | undefined,
  canDecode: true,
  /** What the conversion does with its sink and progress; by default writes 3 bytes in 2 frames. */
  convert: undefined as
    | undefined
    | ((sink: PartSink, onProgress: (p: { done: number; total: number }) => void, signal: AbortSignal) => Promise<void>),
}));

vi.mock("./file-random-access", () => ({ fileRandomAccess: () => ({ size: 100 }) }));
vi.mock("./import", () => ({
  openSource: () =>
    Promise.resolve({
      write: (data: Uint8Array) => {
        fake.written.push(...data);
        return fake.writeReturns ?? data.length;
      },
      truncate: () => fake.calls.push("truncate"),
      flush: () => fake.calls.push("flush"),
      close: () => fake.calls.push("close"),
    }),
}));
vi.mock("./convert", async (actual) => {
  const real = await actual<typeof import("./convert")>();
  return {
    ...real,
    canDecode: () => Promise.resolve(fake.canDecode),
    convertSpan: (
      _core: unknown,
      _reader: unknown,
      _demuxer: unknown,
      _found: unknown,
      target: { span: { start: number; end: number }; handle: number; sink: PartSink },
      o: { signal: AbortSignal; onProgress: (p: { done: number; total: number }) => void },
    ) => {
      fake.calls.push(`convertSpan ${String(target.span.start)}..${String(target.span.end)} handle ${String(target.handle)}`);
      if (fake.convert !== undefined) {
        return fake.convert(target.sink, o.onProgress, o.signal);
      }
      target.sink.writeAt(0 as Bytes, new Uint8Array([1, 2]));
      o.onProgress({ done: 1, total: 2 });
      target.sink.writeAt(2 as Bytes, new Uint8Array([3]));
      o.onProgress({ done: 2, total: 2 });
      return Promise.resolve();
    },
  };
});

const { convertClip } = await import("./convert-clip");
const { ConvertError } = await import("./convert");

type Found = { kind: "av1" | "vp9" | "h264"; duration: number } | null;

function core(found: Found, opens = true): CoreApi {
  return {
    convertibleVideo: () =>
      found === null || found.kind === "h264"
        ? null
        : { kind: found.kind, codec: "av01.0.04M.08", description: null, width: 320, height: 180 },
    openDemuxerReader: () =>
      opens
        ? {
            probe: () => ({ duration: found?.duration ?? 0 }),
            free: () => fake.calls.push("free"),
          }
        : { rejected: "REJECT_CONTAINER" },
  } as unknown as CoreApi;
}

const progress: { done: number; total: number; stage: string; convert?: true }[] = [];
let cancelled = false;
const ctx: JobContext = {
  jobId: 1 as JobContext["jobId"],
  isCancelled: () => cancelled,
  progress: (p) => progress.push({ stage: p.stage, done: p.done, total: p.total, ...(p.convert === undefined ? {} : { convert: p.convert }) }),
};
const p = { clipId: "c1" as ClipId, file: new File([new Uint8Array(4)], "x.mp4"), maxDuration: 90_000 as DurMs };

beforeEach(() => {
  fake.calls.length = 0;
  fake.written.length = 0;
  fake.writeReturns = undefined;
  fake.canDecode = true;
  fake.convert = undefined;
  progress.length = 0;
  cancelled = false;
});

describe("convertClip", () => {
  it("leaves an H.264 file, and one that does not open, to today's path", async () => {
    expect(await convertClip(core({ kind: "h264", duration: 20_000 }), p, ctx)).toEqual({ none: true });
    expect(await convertClip(core({ kind: "av1", duration: 20_000 }, false), p, ctx)).toEqual({ none: true });
    expect(fake.calls).toEqual([]);
  });

  it("writes the whole clip as one span, with progress in frames, and hands back the open source", async () => {
    const out = await convertClip(core({ kind: "av1", duration: 20_000 }), p, ctx);
    expect(typeof out === "object" && "converted" in out).toBe(true);
    expect(fake.written).toEqual([1, 2, 3]);
    expect(progress).toEqual([
      { stage: "import", convert: true, done: 1, total: 2 },
      { stage: "import", convert: true, done: 2, total: 2 },
    ]);
    expect(fake.calls).toEqual(["truncate", "convertSpan 0..20000 handle 0", "flush", "free"]);
  });

  it("refuses a clip over the limit before converting, as a long file is refused today", async () => {
    expect(await convertClip(core({ kind: "vp9", duration: 90_001 }), p, ctx)).toEqual({ rejected: "REJECT_DURATION" });
    expect(fake.calls).toEqual(["free"]);
  });

  it("names the codec when this browser cannot decode it, and writes nothing", async () => {
    fake.canDecode = false;
    expect(await convertClip(core({ kind: "vp9", duration: 20_000 }), p, ctx)).toEqual({ unconvertible: "vp9" });
    expect(fake.calls).toEqual(["free"]);
  });

  it("a cancel read at a frame stops the conversion and closes the file", async () => {
    fake.convert = (_sink, onProgress, signal) => {
      cancelled = true;
      onProgress({ done: 1, total: 2 });
      return signal.aborted ? Promise.reject(new ConvertError("cancelled")) : Promise.resolve();
    };
    expect(await convertClip(core({ kind: "av1", duration: 20_000 }), p, ctx)).toBe(CANCELLED);
    expect(fake.calls.slice(-2)).toEqual(["close", "free"]);
  });

  it("a codec that fails is a file this browser cannot convert; the file is closed", async () => {
    fake.convert = () => Promise.reject(new ConvertError("encode_unsupported"));
    expect(await convertClip(core({ kind: "av1", duration: 20_000 }), p, ctx)).toEqual({ unconvertible: "av1" });
    expect(fake.calls.slice(-2)).toEqual(["close", "free"]);
  });

  it("a write that fails is a storage failure, as the copy's is", async () => {
    fake.writeReturns = 0;
    const thrown = await convertClip(core({ kind: "av1", duration: 20_000 }), p, ctx).catch((e: unknown) => e);
    expect(thrown).toBeInstanceOf(WorkerFailure);
    expect((thrown as WorkerFailure).code).toBe("E_STORAGE_IO");
    expect(fake.calls.slice(-2)).toEqual(["close", "free"]);
  });
});
