// V6.6b (QT29): the conversion loop with fake codecs and a fake core. Every planned frame is fed to
// the decoder in decode order with its times, every decoded frame is encoded (a key frame first and
// every 2 s), the encoder's frames are pushed in order and written by `convertRange`; the encoder is
// chosen down the ladder; a cancel, a codec error and a missing frame stop it, and the codecs are
// closed and the frames freed every time. The real codecs are the browser spec's.

import { describe, expect, it } from "vitest";

import type { DurMs, SourceSpan } from "../../gen/domain";
import type { ConvertibleVideo, CoreApi, CoreConvertedVideo, CoreSourceDemuxer, PartCopy, PlannedFrame } from "../../wasm/load-core";
import {
  type Codecs,
  CONVERT_BITRATE_1080P,
  CONVERT_KEY_EVERY_US,
  ConvertError,
  canDecode,
  chooseEncoder,
  convertBitrate,
  convertSpan,
  decoderConfig,
  encoderConfigs,
} from "./convert";

const AV1: ConvertibleVideo = { kind: "av1", codec: "av01.0.04M.08", description: new Uint8Array([0x81, 4, 12, 0]), width: 1280, height: 720 };
const VP9: ConvertibleVideo = { kind: "vp9", codec: "vp09.00.31.08", description: null, width: 640, height: 360 };
const SPAN = { start: 0, end: 4_000 } as unknown as SourceSpan;
const HANDLE = 0 as DurMs;

/** 30 fps for `seconds`, a key frame every second. */
function plan(seconds: number): PlannedFrame[] {
  return Array.from({ length: seconds * 30 }, (_, i) => ({ sample: i, pts_us: Math.round((i * 1_000_000) / 30), duration_us: 33_333, key: i % 30 === 0 }));
}

type Log = { decoded: { type: string; timestamp: number }[]; keys: boolean[]; closed: number; configs: VideoEncoderConfig[] };

/** Codecs that decode and encode at once; `supported` says which encoder codec strings the browser has. */
function fakeCodecs(log: Log, options: { supported?: (codec: string) => boolean; failAt?: number; drop?: number } = {}): Codecs {
  const supported = options.supported ?? (() => true);
  class Decoder {
    static isConfigSupported(config: VideoDecoderConfig) {
      return Promise.resolve({ supported: config.codec.startsWith("av01") || config.codec.startsWith("vp09"), config });
    }
    state: CodecState = "unconfigured";
    decodeQueueSize = 0;
    constructor(private readonly init: VideoDecoderInit) {}
    configure() {
      this.state = "configured";
    }
    decode(chunk: { type: string; timestamp: number }) {
      log.decoded.push({ type: chunk.type, timestamp: chunk.timestamp });
      if (options.failAt === log.decoded.length) {
        this.init.error(new DOMException("broken", "EncodingError"));
        return;
      }
      if (options.drop === log.decoded.length) {
        return;
      }
      this.init.output({ timestamp: chunk.timestamp, close() {} } as unknown as VideoFrame);
    }
    flush() {
      return Promise.resolve();
    }
    close() {
      this.state = "closed";
      log.closed += 1;
    }
  }
  class Encoder {
    static isConfigSupported(config: VideoEncoderConfig) {
      return Promise.resolve({ supported: supported(config.codec), config });
    }
    state: CodecState = "unconfigured";
    encodeQueueSize = 0;
    private first = true;
    constructor(private readonly init: VideoEncoderInit) {}
    configure(config: VideoEncoderConfig) {
      log.configs.push(config);
      this.state = "configured";
    }
    encode(frame: VideoFrame, opts?: VideoEncoderEncodeOptions) {
      const key = opts?.keyFrame === true;
      log.keys.push(key);
      const chunk = { type: key ? "key" : "delta", byteLength: 3, timestamp: frame.timestamp, copyTo: (d: Uint8Array) => d.set([1, 2, 3]) };
      const meta = this.first ? { decoderConfig: { codec: "avc1.640028", description: new Uint8Array([1, 0x64, 0, 0x28]) } } : undefined;
      this.first = false;
      this.init.output(chunk as unknown as EncodedVideoChunk, meta as EncodedVideoChunkMetadata | undefined);
    }
    flush() {
      return Promise.resolve();
    }
    close() {
      this.state = "closed";
      log.closed += 1;
    }
  }
  class Chunk {
    readonly type: string;
    readonly timestamp: number;
    constructor(init: EncodedVideoChunkInit) {
      this.type = init.type;
      this.timestamp = init.timestamp;
    }
  }
  return { VideoDecoder: Decoder, VideoEncoder: Encoder, EncodedVideoChunk: Chunk } as unknown as Codecs;
}

type Written = { avcc: Uint8Array | null; frames: { data: number[]; key: boolean }[]; freed: boolean; ranges: number };

function fakeCore(planned: PlannedFrame[], written: Written): CoreApi {
  const copy: PartCopy = { covers: SPAN, starts_at: 0, bytes: 1_000 } as unknown as PartCopy;
  const api: Pick<CoreApi, "convertPlan" | "newConvertedVideo" | "convertRange"> = {
    convertPlan: () => planned,
    newConvertedVideo: (avcc: Uint8Array): CoreConvertedVideo => {
      written.avcc = avcc;
      return {
        push: (data, key) => written.frames.push({ data: [...data], key }),
        frames: () => written.frames.length,
        free: () => {
          written.freed = true;
        },
      };
    },
    convertRange: (_reader, span, handle, video) => {
      written.ranges += 1;
      expect([span, handle, video.frames()]).toEqual([SPAN, HANDLE, planned.length]);
      return copy;
    },
  };
  return api as unknown as CoreApi;
}

const reader = { size: () => 0, readAt: () => new Uint8Array(0) };
const demuxer = { readVideoSample: (i: number) => new Uint8Array([i % 256]) } as unknown as CoreSourceDemuxer;
const sink = { writeAt: () => {} };

function fresh(): { log: Log; written: Written } {
  return { log: { decoded: [], keys: [], closed: 0, configs: [] }, written: { avcc: null, frames: [], freed: false, ranges: 0 } };
}

describe("convertSpan", () => {
  it("decodes every planned frame in order, encodes each with a key frame every 2 s, and writes the part", async () => {
    const { log, written } = fresh();
    const frames = plan(5);
    const progress: number[] = [];
    const copy = await convertSpan(fakeCore(frames, written), reader, demuxer, AV1, { span: SPAN, handle: HANDLE, sink }, {
      codecs: fakeCodecs(log),
      onProgress: ({ done, total }) => {
        expect(total).toBe(frames.length);
        progress.push(done);
      },
    });
    expect(copy.bytes).toBe(1_000);
    expect(log.decoded).toEqual(frames.map((f) => ({ type: f.key ? "key" : "delta", timestamp: f.pts_us })));
    const keyAt = log.keys.flatMap((key, i) => (key ? [i] : []));
    expect(keyAt).toEqual([0, 60, 120]);
    expect(CONVERT_KEY_EVERY_US).toBe(2_000_000);
    expect(written.avcc).toEqual(new Uint8Array([1, 0x64, 0, 0x28]));
    expect(written.frames).toHaveLength(frames.length);
    expect(written.frames.map((f) => f.key)).toEqual(log.keys);
    expect(progress.at(-1)).toBe(frames.length);
    expect(written.ranges).toBe(1);
    expect(log.closed).toBe(2);
    expect(written.freed).toBe(true);
    // The 1280 x 720 track: High at level 4.0, hardware first, at its own size.
    expect(log.configs[0]).toMatchObject({ codec: "avc1.640028", hardwareAcceleration: "prefer-hardware", width: 1280, height: 720, framerate: 30 });
  });

  it("stops when cancelled, writes nothing, and closes and frees everything", async () => {
    const { log, written } = fresh();
    const cancel = new AbortController();
    const run = convertSpan(fakeCore(plan(3), written), reader, demuxer, VP9, { span: SPAN, handle: HANDLE, sink }, {
      codecs: fakeCodecs(log),
      signal: cancel.signal,
      onProgress: ({ done }) => {
        if (done === 10) {
          cancel.abort();
        }
      },
    });
    await expect(run).rejects.toMatchObject({ name: "ConvertError", reason: "cancelled" });
    expect(written.ranges).toBe(0);
    expect(log.decoded.length).toBeLessThan(90);
    expect(log.closed).toBe(2);
    expect(written.freed).toBe(true);
  });

  it("throws a codec's error, and a frame the decoder never gave back", async () => {
    const broken = fresh();
    const failing = convertSpan(fakeCore(plan(2), broken.written), reader, demuxer, AV1, { span: SPAN, handle: HANDLE, sink }, {
      codecs: fakeCodecs(broken.log, { failAt: 20 }),
    });
    await expect(failing).rejects.toMatchObject({ name: "EncodingError" });
    expect(broken.written.ranges).toBe(0);
    expect(broken.log.closed).toBe(2);

    const lost = fresh();
    const short = convertSpan(fakeCore(plan(2), lost.written), reader, demuxer, AV1, { span: SPAN, handle: HANDLE, sink }, {
      codecs: fakeCodecs(lost.log, { drop: 7 }),
    });
    await expect(short).rejects.toMatchObject({ reason: "codec", message: "codec: 59 of 60 frames" });
    expect(lost.written.ranges).toBe(0);
  });

  it("refuses when no encoder configuration is supported", async () => {
    const { log, written } = fresh();
    const run = convertSpan(fakeCore(plan(1), written), reader, demuxer, AV1, { span: SPAN, handle: HANDLE, sink }, {
      codecs: fakeCodecs(log, { supported: () => false }),
    });
    await expect(run).rejects.toEqual(new ConvertError("encode_unsupported"));
    expect(log.decoded).toEqual([]);
  });
});

describe("the encoder and the decoder asked", () => {
  it("tries High, Main and Baseline, hardware then software, at the level the size needs", () => {
    const hd = encoderConfigs(1920, 1080, 30);
    expect(hd.map((c) => `${c.codec} ${c.hardwareAcceleration}`)).toEqual([
      "avc1.640028 prefer-hardware",
      "avc1.4d0028 prefer-hardware",
      "avc1.42e028 prefer-hardware",
      "avc1.640028 prefer-software",
      "avc1.4d0028 prefer-software",
      "avc1.42e028 prefer-software",
    ]);
    expect(hd[0]).toMatchObject({ bitrate: CONVERT_BITRATE_1080P, bitrateMode: "variable", latencyMode: "quality", avc: { format: "avc" } });
    expect(encoderConfigs(3840, 2160, 30)[0]?.codec).toBe("avc1.640033");
    expect(convertBitrate(640, 360)).toBe(2_000_000);
    expect(convertBitrate(1280, 720)).toBe(4_444_444);
    expect(convertBitrate(7680, 4320)).toBe(40_000_000);
  });

  it("takes the first supported encoder, and none when none is", async () => {
    const { log } = fresh();
    const software = await chooseEncoder(1280, 720, 30, fakeCodecs(log, { supported: (codec) => codec === "avc1.42e028" }));
    expect(software).toMatchObject({ codec: "avc1.42e028", hardwareAcceleration: "prefer-hardware" });
    expect(await chooseEncoder(1280, 720, 30, fakeCodecs(log, { supported: () => false }))).toBeNull();
  });

  it("answers no, without throwing, in a browser with no WebCodecs", async () => {
    expect(typeof VideoDecoder).toBe("undefined");
    expect(await canDecode(AV1)).toBe(false);
  });

  it("asks the decoder with the AV1 description, and VP9 without one", async () => {
    const { log } = fresh();
    expect(decoderConfig(AV1)).toEqual({ codec: "av01.0.04M.08", codedWidth: 1280, codedHeight: 720, description: AV1.description });
    expect(decoderConfig(VP9)).toEqual({ codec: "vp09.00.31.08", codedWidth: 640, codedHeight: 360 });
    expect(await canDecode(AV1, fakeCodecs(log))).toBe(true);
    expect(await canDecode({ ...AV1, codec: "hvc1.1.6.L93.90" }, fakeCodecs(log))).toBe(false);
    const throwing = { ...fakeCodecs(log), VideoDecoder: { isConfigSupported: () => Promise.reject(new TypeError("bad")) } } as unknown as Codecs;
    expect(await canDecode(AV1, throwing)).toBe(false);
  });
});
