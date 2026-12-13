// V6.6b (QT29; Night 2, issue 4; the founder's decision C and Q1, 2026-12-12: "convert the
// YouTube download", MP4 and MOV only): a span of an AV1 or VP9 file decoded with WebCodecs,
// encoded to H.264 at its own coded size, and written as a part file whose audio is the source's,
// byte for byte (`convert_range`, the twin of `remux_range`). The page converts a whole clip as
// one span, and a long source's shorts span by span. Nothing leaves the device. Only a build with
// `finished_look` calls it; every file of before takes the path it took.

import type { DurMs, SourceSpan } from "../../gen/domain";
import type {
  ByteReader,
  ConvertibleVideo,
  CoreApi,
  CoreConvertedVideo,
  CoreSourceDemuxer,
  PartCopy,
  PartSink,
  PlannedFrame,
} from "../../wasm/load-core";

/** The H.264 profiles tried, in order, at the level the size needs (assumption): High, Main, Constrained Baseline. */
const PROFILES = ["6400", "4d00", "42e0"] as const;
/** Level 4.0 holds a coded frame up to 8,192 macroblocks (1080p); level 5.1 up to 36,864 (4K). */
const LEVEL_40_MACROBLOCKS = 8_192;
/**
 * The bitrate of a 1080p conversion: a little over a Creator export's 8 Mb/s, since the converted
 * file is encoded again when a short is exported (assumption, TE-4's ladder); scaled by area,
 * between `MIN_BITRATE` and `MAX_BITRATE`.
 */
export const CONVERT_BITRATE_1080P = 10_000_000;
const MIN_BITRATE = 2_000_000;
const MAX_BITRATE = 40_000_000;
/** A key frame every 2 s of source frames, as an export has (`KEYFRAME_INTERVAL_FRAMES` at 30 fps). */
export const CONVERT_KEY_EVERY_US = 2_000_000;
/** The most frames waiting in the decoder or the encoder before the next sample is fed. */
const QUEUE_LIMIT = 8;

/** The WebCodecs classes a conversion uses: the browser's, or a test's. */
export type Codecs = {
  VideoDecoder: typeof VideoDecoder;
  VideoEncoder: typeof VideoEncoder;
  EncodedVideoChunk: typeof EncodedVideoChunk;
};

/** What a conversion reports while it runs: frames encoded of the plan's. */
export type ConvertProgress = { done: number; total: number };

export type ConvertOptions = {
  signal?: AbortSignal;
  onProgress?: (progress: ConvertProgress) => void;
  codecs?: Codecs;
};

/** Why a conversion stopped: the browser cannot decode or encode it, it was cancelled, or a codec failed. */
export class ConvertError extends Error {
  constructor(
    readonly reason: "decode_unsupported" | "encode_unsupported" | "cancelled" | "codec",
    detail?: string,
  ) {
    super(detail === undefined ? reason : `${reason}: ${detail}`);
    this.name = "ConvertError";
  }
}

function browserCodecs(): Codecs {
  return { VideoDecoder, VideoEncoder, EncodedVideoChunk };
}

/** The decoder configuration of a convertible track. */
export function decoderConfig(found: ConvertibleVideo): VideoDecoderConfig {
  return {
    codec: found.codec,
    codedWidth: found.width,
    codedHeight: found.height,
    ...(found.description === null ? {} : { description: found.description }),
  };
}

/** Whether this browser can decode `found`: the question a page asks before it offers to convert. */
export async function canDecode(found: ConvertibleVideo, codecs?: Codecs): Promise<boolean> {
  // A browser without WebCodecs cannot convert: the file is refused as today, the import does not fail.
  if (codecs === undefined && typeof VideoDecoder === "undefined") {
    return false;
  }
  try {
    const answer = await (codecs ?? browserCodecs()).VideoDecoder.isConfigSupported(decoderConfig(found));
    return answer.supported === true;
  } catch {
    return false;
  }
}

/** The bitrate of a conversion at `width` x `height`. */
export function convertBitrate(width: number, height: number): number {
  const scaled = Math.round((CONVERT_BITRATE_1080P * width * height) / (1920 * 1080));
  return Math.min(MAX_BITRATE, Math.max(MIN_BITRATE, scaled));
}

/** The encoder configurations tried, in order, for a frame of `width` x `height`. */
export function encoderConfigs(width: number, height: number, framerate: number): VideoEncoderConfig[] {
  const macroblocks = Math.ceil(width / 16) * Math.ceil(height / 16);
  const level = macroblocks <= LEVEL_40_MACROBLOCKS ? "28" : "33";
  const accelerations = ["prefer-hardware", "prefer-software"] as const;
  return accelerations.flatMap((hardwareAcceleration) =>
    PROFILES.map((profile) => ({
      codec: `avc1.${profile}${level}`,
      hardwareAcceleration,
      width,
      height,
      bitrate: convertBitrate(width, height),
      bitrateMode: "variable" as const,
      latencyMode: "quality" as const,
      framerate,
      avc: { format: "avc" as const },
    })),
  );
}

/** The first of `encoderConfigs` this browser supports; `null` with none. */
export async function chooseEncoder(
  width: number,
  height: number,
  framerate: number,
  codecs: Codecs = browserCodecs(),
): Promise<VideoEncoderConfig | null> {
  for (const config of encoderConfigs(width, height, framerate)) {
    try {
      const answer = await codecs.VideoEncoder.isConfigSupported(config);
      if (answer.supported === true) {
        return config;
      }
    } catch (error) {
      // A configuration the browser finds invalid is refused with a TypeError: not this one, the
      // next. Anything else is a failure.
      if (!(error instanceof TypeError)) {
        throw error;
      }
    }
  }
  return null;
}

/** The frames a second of `plan`, from its times: what the encoder's rate control is told. */
function framerateOf(plan: readonly PlannedFrame[]): number {
  const first = plan[0];
  const last = plan.at(-1);
  if (first === undefined || last === undefined || plan.length < 2 || last.pts_us <= first.pts_us) {
    return 30;
  }
  return Math.round(((plan.length - 1) * 1_000_000) / (last.pts_us - first.pts_us));
}

/** Waits until both queues are short enough, or the run has failed. */
async function drain(decoder: VideoDecoder, encoder: VideoEncoder, failed: () => Error | null): Promise<void> {
  while (failed() === null && (decoder.decodeQueueSize > QUEUE_LIMIT || encoder.encodeQueueSize > QUEUE_LIMIT)) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
}

/**
 * `span` of the source behind `reader` (its `demuxer` opened on the same reader), widened by
 * `handle`, converted and written into `sink`. Throws `ConvertError`; a failure of the part's
 * writing is thrown as `remuxRange`'s is.
 */
export async function convertSpan(
  core: CoreApi,
  reader: ByteReader,
  demuxer: CoreSourceDemuxer,
  found: ConvertibleVideo,
  part: { span: SourceSpan; handle: DurMs; sink: PartSink },
  options: ConvertOptions = {},
): Promise<PartCopy> {
  const codecs = options.codecs ?? browserCodecs();
  const plan = core.convertPlan(reader, part.span, part.handle);
  const encoderConfig = await chooseEncoder(found.width, found.height, framerateOf(plan), codecs);
  if (encoderConfig === null) {
    throw new ConvertError("encode_unsupported");
  }
  // Set by the encoder's first output; a holder, since the callbacks assign it.
  const out: { video: CoreConvertedVideo | null } = { video: null };
  // A holder, not a variable: the codecs' callbacks set it, and TypeScript does not see them.
  const state: { failure: Error | null } = { failure: null };
  let done = 0;
  let nextKeyAt = Number.NEGATIVE_INFINITY;
  const fail = (error: unknown) => {
    state.failure ??= error instanceof Error ? error : new ConvertError("codec", String(error));
  };
  const encoder = new codecs.VideoEncoder({
    output: (chunk, metadata) => {
      const avcc = metadata?.decoderConfig?.description;
      if (out.video === null) {
        if (avcc === undefined) {
          fail(new ConvertError("codec", "no avcC"));
          return;
        }
        const bytes = ArrayBuffer.isView(avcc) ? new Uint8Array(avcc.buffer, avcc.byteOffset, avcc.byteLength) : new Uint8Array(avcc);
        out.video = core.newConvertedVideo(bytes.slice());
      }
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      out.video.push(data, chunk.type === "key");
      done += 1;
      options.onProgress?.({ done, total: plan.length });
    },
    error: fail,
  });
  const decoder = new codecs.VideoDecoder({
    output: (frame) => {
      try {
        const keyFrame = frame.timestamp >= nextKeyAt;
        if (keyFrame) {
          nextKeyAt = frame.timestamp + CONVERT_KEY_EVERY_US;
        }
        encoder.encode(frame, { keyFrame });
      } catch (error) {
        fail(error);
      } finally {
        frame.close();
      }
    },
    error: fail,
  });
  const close = () => {
    for (const codec of [decoder, encoder]) {
      if (codec.state !== "closed") {
        codec.close();
      }
    }
  };
  try {
    encoder.configure(encoderConfig);
    decoder.configure(decoderConfig(found));
    for (const frame of plan) {
      if (options.signal?.aborted === true) {
        throw new ConvertError("cancelled");
      }
      if (state.failure !== null) {
        throw state.failure;
      }
      const data = demuxer.readVideoSample(frame.sample);
      decoder.decode(
        new codecs.EncodedVideoChunk({
          type: frame.key ? "key" : "delta",
          timestamp: frame.pts_us,
          duration: frame.duration_us,
          data,
        }),
      );
      await drain(decoder, encoder, () => state.failure);
    }
    await decoder.flush();
    await encoder.flush();
    if (state.failure !== null) {
      throw state.failure;
    }
    if (options.signal?.aborted === true) {
      throw new ConvertError("cancelled");
    }
    const encoded = out.video;
    if (encoded === null || encoded.frames() !== plan.length) {
      throw new ConvertError("codec", `${encoded?.frames() ?? 0} of ${plan.length} frames`);
    }
    return core.convertRange(reader, part.span, part.handle, encoded, part.sink);
  } finally {
    close();
    out.video?.free();
  }
}
