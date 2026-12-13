// V6.6b (QT31, known issue 4): an AV1 or VP9 long video routed as the H.264 it
// becomes, and its parts converted span by span. `convertSpan` is a fake here
// (`convert.test.ts` proves it); what is proven is what the route is told,
// what the long source keeps, and what a part's conversion is handed.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DurMs, ProbeInfo, SourceInfo, SourceSpan } from "../../gen/domain";
import type { ByteReader, ConvertibleVideo, CoreApi, PartCopy, PartSink, Routed } from "../../wasm/load-core";
import type { Codecs } from "./convert";

const fake = vi.hoisted(() => ({ calls: [] as string[] }));

vi.mock("./convert", async (actual) => {
  const real = await actual<typeof import("./convert")>();
  return {
    ...real,
    convertSpan: (_core: unknown, _reader: unknown, _demuxer: unknown, found: { kind: string }, part: { span: SourceSpan }, o: { signal?: AbortSignal }) => {
      fake.calls.push(`convertSpan ${found.kind} ${String(part.span.start)}..${String(part.span.end)} signal ${String(o.signal !== undefined)}`);
      return Promise.resolve({ covers: part.span, starts_at: part.span.start, bytes: 9 } as unknown as PartCopy);
    },
  };
});

const { asConverted, conversionCodec, convertibleOf, convertPart, keepKind } = await import("./convert-source");
const { ConvertError } = await import("./convert");

const AV1: ConvertibleVideo = { kind: "av1", codec: "av01.0.04M.08", description: new Uint8Array([0x81, 4, 12, 0]), width: 1280, height: 720 };
const reader: ByteReader = { size: () => 0, readAt: () => new Uint8Array(0) };
const sink: PartSink = { writeAt: () => undefined };
const SPAN = { start: 60_000, end: 90_000 } as unknown as SourceSpan;

function codecs(decodes: boolean, encodes: (codec: string) => boolean): Codecs {
  return {
    VideoDecoder: { isConfigSupported: () => Promise.resolve({ supported: decodes }) },
    VideoEncoder: { isConfigSupported: (c: VideoEncoderConfig) => Promise.resolve({ supported: encodes(c.codec) }) },
  } as unknown as Codecs;
}

function core(found: ConvertibleVideo | null | "throws", opens = true): CoreApi {
  return {
    convertibleVideo: () => {
      if (found === "throws") {
        throw new Error("unreadable");
      }
      return found;
    },
    openDemuxerReader: () => (opens ? { free: () => fake.calls.push("free") } : { rejected: "REJECT_CONTAINER" }),
  } as unknown as CoreApi;
}

beforeEach(() => {
  fake.calls.length = 0;
});

describe("the route of an AV1 or VP9 long video", () => {
  it("names the H.264 the conversion writes, and none when the browser cannot decode it or encode H.264", async () => {
    expect(await conversionCodec(AV1, 30, codecs(true, () => true))).toBe("avc1.640028");
    // High refused: Main.
    expect(await conversionCodec(AV1, 30, codecs(true, (c) => !c.startsWith("avc1.64")))).toBe("avc1.4d0028");
    expect(await conversionCodec(AV1, 30, codecs(false, () => true))).toBeNull();
    expect(await conversionCodec(AV1, 30, codecs(true, () => false))).toBeNull();
  });

  it("the rules read the track as H.264 with that string; nothing else of the probe changes", () => {
    const probe = { container: "mp4", duration: 1_076_000, video: { codec: "av1", codec_string: "av01.0.04M.08", coded_width: 1280 } } as unknown as ProbeInfo;
    const read = asConverted(probe, "avc1.640028");
    expect(read.video?.codec).toBe("h264");
    expect(read.video?.codec_string).toBe("avc1.640028");
    expect({ ...read, video: null }).toEqual({ ...probe, video: null });
    expect(read.video?.coded_width).toBe(1280);
    const none = { ...probe, video: null } as ProbeInfo;
    expect(asConverted(none, "avc1.640028")).toBe(none);
  });

  it("a long source keeps the file's own codec; a clip and a refusal pass as they are", () => {
    const long = { long: { video_codec: "h264", video_codec_string: "avc1.640028" } as SourceInfo } as Routed;
    expect(keepKind(long, "vp9")).toEqual({ long: { video_codec: "vp9", video_codec_string: "avc1.640028" } });
    const clip = { clip: { duration: 20_000 } } as unknown as Routed;
    expect(keepKind(clip, "av1")).toBe(clip);
  });

  it("a file that is not AV1 or VP9, or does not read, is today's route's", () => {
    expect(convertibleOf(core(null), reader)).toBeNull();
    expect(convertibleOf(core("throws"), reader)).toBeNull();
    expect(convertibleOf(core(AV1), reader)).toBe(AV1);
  });
});

describe("convertPart", () => {
  it("converts the span with the cancel signal given, and frees the demuxer", async () => {
    const signal = new AbortController().signal;
    const copy = await convertPart(core(AV1), reader, { span: SPAN, handle: 0 as DurMs, sink }, undefined, { signal });
    expect(copy.bytes).toBe(9);
    expect(fake.calls).toEqual(["convertSpan av1 60000..90000 signal true", "free"]);
  });

  it("refuses a source that is not AV1 or VP9, or does not open, before converting anything", async () => {
    await expect(convertPart(core(null), reader, { span: SPAN, handle: 0 as DurMs, sink })).rejects.toBeInstanceOf(ConvertError);
    await expect(convertPart(core(AV1, false), reader, { span: SPAN, handle: 0 as DurMs, sink })).rejects.toBeInstanceOf(ConvertError);
    expect(fake.calls).toEqual([]);
  });
});
