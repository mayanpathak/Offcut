// The export: every output frame of the program drawn and encoded once, and
// the program's audio beside it, written as one MP4 through the sink (TS §21.3,
// §40.9 S-8). The loop goes over the program's timeline, and the scene says what
// of the recording each frame shows. No frame is left out or shown twice and no
// sample of the audio is removed (INV-5, INV-8, INV-10). An encoder that fails
// starts the file again on the next entry of the ladder (TS §21.4).
//
// The frames are captured with method A of TS §21.4, `new VideoFrame(canvas)`
// straight after the draw. TE-3 chose it over a readback of the pixels, which
// took 2.8 times as long and wrote full-range brightness into a stream that
// does not say so. The choice is this file's alone.
//
// V6.3 (§12.3, §44.3, P231): a frame is read where the recording time says,
// through the source's one door (`source-position.ts`): the session's
// `Assembly::to_source`, then `SourceMedia::file_at`. For a short that is a
// part file, and the frame is the one of the time inside that file, so its
// index comes from the part file's own time; for a dropped clip it is the
// clip's own file at the same time. The loop sums the time each stage takes
// over its frames (D-515), local only: never an event.

import { type Bytes, type DurMs, type ExportProfile, LIMITS, type OutMs } from "../../gen/domain";
import { loadRender, type Mp4MuxerHandle, type RenderSession } from "../../wasm/load-render";
import type { ExportStageTimes } from "../protocol";
import { toAppFailure } from "../rpc";
import { DEV_FAULTS, takeEncoderFault, WorkerFailure } from "../rpc-worker";
import {
  AAC_ENCODE_CONFIG,
  AAC_PRIMING_SAMPLES,
  ENCODE_QUEUE_MAX,
  KEYFRAME_INTERVAL_FRAMES,
  supportedConfigs,
} from "./encoders";
import type { OpfsSink } from "./opfs-sink";
// V6.9 (D-908): the part of a millisecond the rounding below takes from a frame's time.
import { lateOf } from "./late-us";
import { recorded } from "./preview-loop";
import { liveFrames, type VideoSource } from "./video-source";

const MICROS_PER_SEC = 1_000_000;
const AUDIO_RATE = AAC_ENCODE_CONFIG.sampleRate;
const AUDIO_CHANNELS = AAC_ENCODE_CONFIG.numberOfChannels;
/** The audio that goes with one output frame: 1,600 samples. */
const SAMPLES_PER_FRAME = AUDIO_RATE / LIMITS.OUTPUT_FPS;
/** An AAC frame holds this many samples of each channel. */
const AAC_FRAME_SAMPLES = 1_024;
const AAC_FRAME_US = Math.round((AAC_FRAME_SAMPLES * MICROS_PER_SEC) / AUDIO_RATE);
/** How long an output frame is shown, as WebCodecs wants it: 33,333. */
const FRAME_DURATION_US = Math.floor(MICROS_PER_SEC / LIMITS.OUTPUT_FPS);
/** What the encoder puts in front of the audio, as a time (D-33). */
const PRIMING_US = (AAC_PRIMING_SAMPLES * MICROS_PER_SEC) / AUDIO_RATE;
/**
 * The audio frames encoded before the first video frame, about one second.
 * The muxer cannot be made without the audio encoder's description, which
 * comes with that encoder's first chunk. The rest of the audio follows the
 * video, as TS §21.3 has it.
 */
const AUDIO_HEAD_FRAMES = 47;
/** The audio encoder is given more only while it holds fewer frames than this. */
const AUDIO_QUEUE_MAX = 32;

type EncodeCode = "E_ENCODE_VIDEO" | "E_ENCODE_AUDIO";

/** What was thrown, as an error. The render bundle throws the plain object `{ code, detail }`. */
function named(thrown: unknown): Error {
  if (thrown instanceof Error) {
    return thrown;
  }
  const failure = toAppFailure(thrown, "render_encode");
  return new WorkerFailure(failure.code, failure.detail ?? "");
}

/** Runs one step of an encoder. Whatever it throws is that encoder's failure. */
function encoding<T>(code: EncodeCode, step: () => T): T {
  try {
    return step();
  } catch (thrown) {
    const detail = thrown instanceof Error ? thrown.name : "Error";
    throw thrown instanceof WorkerFailure ? thrown : new WorkerFailure(code, detail);
  }
}

/** Waits until an encoder has given out everything it was given. */
async function flushed(code: EncodeCode, encoder: VideoEncoder | AudioEncoder): Promise<void> {
  try {
    await encoder.flush();
  } catch (thrown) {
    throw new WorkerFailure(code, thrown instanceof Error ? thrown.name : "Error");
  }
}

function bytesOf(chunk: EncodedVideoChunk | EncodedAudioChunk): Uint8Array {
  const data = new Uint8Array(chunk.byteLength);
  chunk.copyTo(data);
  return data;
}

/** The description an encoder gives with its first chunk: the `avcC`, or the `AudioSpecificConfig`. */
function describedBy(config: { description?: AllowSharedBufferSource } | undefined): Uint8Array | undefined {
  const description = config?.description;
  if (description === undefined) {
    return undefined;
  }
  const view = ArrayBuffer.isView(description) ? description : new Uint8Array(description);
  return new Uint8Array(view.buffer, view.byteOffset, view.byteLength).slice();
}

/** Closes a frame this loop made, and takes it off the count of open frames (D-45). */
function closeFrame(frame: VideoFrame): void {
  frame.close();
  liveFrames.count -= 1;
}

/**
 * The first thing that went wrong in a callback, and the loop that waits to
 * hear of it: an encoder reports a failure, and gives out its chunks, between
 * two steps of the loop.
 */
class Watch {
  failure: Error | undefined;
  #waiters: (() => void)[] = [];

  fail(thrown: unknown): void {
    this.failure ??= named(thrown);
    this.wake();
  }

  /** A callback that reports what `step` throws, in place of throwing it into the browser. */
  guard<A extends unknown[]>(step: (...args: A) => void): (...args: A) => void {
    return (...args) => {
      try {
        step(...args);
      } catch (thrown) {
        this.fail(thrown);
      }
    };
  }

  /** Throws what a callback reported, if one did. */
  check(): void {
    if (this.failure !== undefined) {
      throw this.failure;
    }
  }

  wake = (): void => {
    const waiters = this.#waiters;
    this.#waiters = [];
    for (const resolve of waiters) {
      resolve();
    }
  };

  /** Resolves when an encoder has taken work off its queue, or something failed. */
  woken(): Promise<void> {
    return new Promise((resolve) => {
      this.#waiters.push(resolve);
    });
  }
}

/**
 * The file. The muxer is made when the first chunk of each encoder has come,
 * because it needs the description of both; the few chunks that come before
 * that wait here. After it, every chunk goes through the sink at once and is
 * not kept (TS §31).
 */
class Writer {
  readonly #makeMuxer: (avcc: Uint8Array, asc: Uint8Array) => Mp4MuxerHandle;
  readonly #frames: number;
  #muxer: Mp4MuxerHandle | undefined;
  #avcc: Uint8Array | undefined;
  #asc: Uint8Array | undefined;
  /** The samples that came before the muxer was made, in the order they came. */
  #waiting: ((muxer: Mp4MuxerHandle) => void)[] = [];
  /** The video frames that are in the file. */
  #written = 0;

  constructor(makeMuxer: (avcc: Uint8Array, asc: Uint8Array) => Mp4MuxerHandle, frames: number) {
    this.#makeMuxer = makeMuxer;
    this.#frames = frames;
  }

  video(chunk: EncodedVideoChunk, metadata: EncodedVideoChunkMetadata | undefined): void {
    this.#avcc ??= describedBy(metadata?.decoderConfig);
    const data = bytesOf(chunk);
    // The frame's number is read from its timestamp: an encoder with B-frames
    // gives a chunk before the frames shown ahead of it, and the muxer places it
    // by this number (v5implementation D-211).
    const frame = Math.round((chunk.timestamp * LIMITS.OUTPUT_FPS) / MICROS_PER_SEC);
    const key = chunk.type === "key";
    this.#write((muxer) => {
      muxer.add_video_sample(data, frame, key);
      this.#written += 1;
    });
  }

  audio(chunk: EncodedAudioChunk, metadata: EncodedAudioChunkMetadata | undefined): void {
    this.#asc ??= describedBy(metadata?.decoderConfig);
    const data = bytesOf(chunk);
    const ptsUs = chunk.timestamp - PRIMING_US;
    const durationUs = chunk.duration ?? AAC_FRAME_US;
    this.#write((muxer) => {
      muxer.add_audio_sample(data, ptsUs, durationUs);
    });
  }

  /** Throws unless every output frame is in the file, once (TS §21.4). For when both encoders are flushed. */
  assertComplete(): void {
    if (this.#avcc === undefined || this.#asc === undefined) {
      throw new WorkerFailure(this.#avcc === undefined ? "E_ENCODE_VIDEO" : "E_ENCODE_AUDIO", "NoDescription");
    }
    if (this.#written !== this.#frames) {
      throw new WorkerFailure("E_ENCODE_VIDEO", "FrameCount");
    }
  }

  /** Writes what makes the file whole, and returns its size. The muxer is used up. */
  finalize(): Bytes {
    const muxer = this.#muxer;
    this.#muxer = undefined;
    if (muxer === undefined) {
      throw new WorkerFailure("E_MUX", "NoMuxer");
    }
    return muxer.finalize() as Bytes;
  }

  /** Gives back the muxer's memory, if `finalize` did not. */
  free(): void {
    this.#muxer?.free();
    this.#muxer = undefined;
  }

  #write(sample: (muxer: Mp4MuxerHandle) => void): void {
    this.#waiting.push(sample);
    if (this.#avcc === undefined || this.#asc === undefined) {
      return;
    }
    this.#muxer ??= this.#makeMuxer(this.#avcc, this.#asc);
    for (const write of this.#waiting.splice(0)) {
      write(this.#muxer);
    }
  }
}

type ExportArgs = {
  session: Pick<RenderSession, "frame_count" | "source_at" | "render_frame">;
  source: Pick<VideoSource, "frameAtBlocking" | "rewind">;
  profile: ExportProfile;
  prog48: Float32Array;
  /** V6.7 (P344, D-759): the stereo program's right channel, as long as `prog48` (its left); absent, the mono program in both planes as before. */
  right?: Float32Array;
  sink: OpfsSink;
  canvas: OffscreenCanvas;
  onProgress: (done: number, total: number) => void;
  onEncoded: () => void;
  isCancelled: () => boolean;
  /** V6.3 (D-515): the stage times of the attempt that encoded everything, once, just after `onEncoded`. */
  onStages?: (stages: ExportStageTimes) => void;
};

type ExportResult = { bytes: Bytes } | { cancelled: true };

/** The stages one attempt sums, in milliseconds as `performance.now()` gives them. */
type StageClock = { decode: number; draw: number; encode: number; audio: number; flush: number };

/** Runs `step` and adds the time it took to `stage` of `clock`, however it ends. */
async function timed<T>(clock: StageClock, stage: keyof StageClock, step: () => Promise<T> | T): Promise<T> {
  const started = performance.now();
  try {
    return await step();
  } finally {
    clock[stage] += performance.now() - started;
  }
}

/** What an attempt's clock says, in whole milliseconds. */
function stagesOf(clock: StageClock, frames: number): ExportStageTimes {
  const ms = (value: number) => Math.round(value) as DurMs;
  return {
    decodeMs: ms(clock.decode),
    drawMs: ms(clock.draw),
    encodeMs: ms(clock.encode),
    audioMs: ms(clock.audio),
    flushMs: ms(clock.flush),
    frames,
  };
}

/**
 * Renders, encodes and writes the whole clip with this video configuration.
 * The encoders, the muxer and what watches them are this attempt's, and are
 * gone when it ends, however it ends. The file is given empty.
 */
async function attempt(a: ExportArgs, config: VideoEncoderConfig): Promise<ExportResult> {
  const render = await loadRender();
  const total = a.session.frame_count();
  const watch = new Watch();
  const clock: StageClock = { decode: 0, draw: 0, encode: 0, audio: 0, flush: 0 };
  // Why the sink refused a write is kept: the muxer reports such a write as
  // a failure of its own, without the reason.
  const sink = {
    writeAt: (offset: number, data: Uint8Array): void => {
      try {
        a.sink.writeAt(offset as Bytes, data);
      } catch (thrown) {
        watch.fail(thrown);
        throw named(thrown);
      }
    },
  };
  const { width, height } = a.profile;
  const writer = new Writer(
    (avcc, asc) => render.newMuxer(sink, { width, height, avcc, frameCountHint: total }, asc),
    total,
  );

  const reported = (code: EncodeCode) => (error: DOMException) => {
    watch.fail(new WorkerFailure(code, error.name));
  };
  const venc = new VideoEncoder({
    output: watch.guard((chunk: EncodedVideoChunk, metadata?: EncodedVideoChunkMetadata) => {
      writer.video(chunk, metadata);
    }),
    error: reported("E_ENCODE_VIDEO"),
  });
  const aenc = new AudioEncoder({
    output: watch.guard((chunk: EncodedAudioChunk, metadata?: EncodedAudioChunkMetadata) => {
      writer.audio(chunk, metadata);
    }),
    error: reported("E_ENCODE_AUDIO"),
  });
  venc.addEventListener("dequeue", watch.wake);
  aenc.addEventListener("dequeue", watch.wake);

  // The audio is padded with silence to the end of the last video frame,
  // which is less than one frame of it. No sample is ever removed.
  const samples = Math.max(a.prog48.length, total * SAMPLES_PER_FRAME);
  const audioFrames = Math.ceil(samples / AAC_FRAME_SAMPLES);
  let fed = 0;
  /** Gives the audio encoder its frames up to number `until`. `false` when the job was cancelled. */
  const feedAudio = async (until: number): Promise<boolean> => {
    while (fed < until) {
      if (a.isCancelled()) {
        return false;
      }
      watch.check();
      if (aenc.encodeQueueSize >= AUDIO_QUEUE_MAX) {
        await watch.woken();
        continue;
      }
      const start = fed * AAC_FRAME_SAMPLES;
      const count = Math.min(AAC_FRAME_SAMPLES, samples - start);
      // One plane for each channel, the mono program in every one.
      const planes = new Float32Array(count * AUDIO_CHANNELS);
      planes.set(a.prog48.subarray(start, start + count));
      for (let channel = 1; channel < AUDIO_CHANNELS; channel += 1) {
        planes.copyWithin(channel * count, 0, count);
      }
      // V6.7 (P344, D-759): a stereo program's right channel over the second plane; it is as long as `prog48`, so the padded tail stays silent.
      if (a.right !== undefined) planes.set(a.right.subarray(start, start + count), count);
      encoding("E_ENCODE_AUDIO", () => {
        const data = new AudioData({
          format: "f32-planar",
          sampleRate: AUDIO_RATE,
          numberOfFrames: count,
          numberOfChannels: AUDIO_CHANNELS,
          timestamp: Math.round((start * MICROS_PER_SEC) / AUDIO_RATE),
          data: planes,
        });
        try {
          aenc.encode(data);
        } finally {
          data.close();
        }
      });
      fed += 1;
    }
    return true;
  };

  try {
    a.source.rewind();
    encoding("E_ENCODE_VIDEO", () => {
      venc.configure(config);
    });
    encoding("E_ENCODE_AUDIO", () => {
      aenc.configure(AAC_ENCODE_CONFIG);
    });
    if (!(await timed(clock, "audio", () => feedAudio(Math.min(AUDIO_HEAD_FRAMES, audioFrames))))) {
      return { cancelled: true };
    }

    for (let n = 0; n < total; n += 1) {
      if (a.isCancelled()) {
        return { cancelled: true };
      }
      watch.check();
      // Output frame n is the program at n x 1000 / 30 ms, in whole
      // milliseconds; its own timestamp is the same in microseconds. The scene
      // says what of the recording it shows (TS §40.9 S-8): with the identity
      // map, the same time.
      const t = Math.floor((n * 1000) / LIMITS.OUTPUT_FPS) as OutMs;
      const timestamp = Math.floor((n * MICROS_PER_SEC) / LIMITS.OUTPUT_FPS);
      const pos = a.session.source_at(t);
      if (pos === null) {
        throw new WorkerFailure("E_INTERNAL", "NoScene");
      }
      // The recording time `recorded(pos)` goes to the source, which reads it
      // in the file `to_source` and `SourceMedia::file_at` name, at the time
      // inside that file (§44.3). The frame stays the source's: it is not
      // closed here.
      const frame = await timed(clock, "decode", () => a.source.frameAtBlocking(recorded(pos), lateOf(pos, t)));
      await timed(clock, "draw", () => {
        a.session.render_frame(frame, t);
      });
      const vf = encoding("E_ENCODE_VIDEO", () => new VideoFrame(a.canvas, { timestamp, duration: FRAME_DURATION_US }));
      liveFrames.count += 1;
      try {
        await timed(clock, "encode", async () => {
          while (venc.encodeQueueSize > ENCODE_QUEUE_MAX) {
            await watch.woken();
            watch.check();
          }
          if (DEV_FAULTS && takeEncoderFault(n)) {
            throw new WorkerFailure("E_ENCODE_VIDEO", "DevFault");
          }
          encoding("E_ENCODE_VIDEO", () => {
            venc.encode(vf, { keyFrame: n % KEYFRAME_INTERVAL_FRAMES === 0 });
          });
        });
      } finally {
        closeFrame(vf);
      }
      a.onProgress(n + 1, total);
    }

    await timed(clock, "flush", () => flushed("E_ENCODE_VIDEO", venc));
    watch.check();
    if (!(await timed(clock, "audio", () => feedAudio(audioFrames)))) {
      return { cancelled: true };
    }
    await timed(clock, "flush", () => flushed("E_ENCODE_AUDIO", aenc));
    watch.check();
    writer.assertComplete();

    a.onEncoded();
    a.onStages?.(stagesOf(clock, total));
    return { bytes: writer.finalize() };
  } catch (thrown) {
    // The reason is what happened first: a write the sink refused, before the
    // muxer's word for it; a failure an encoder reported, before the call
    // that then found the encoder closed.
    throw watch.failure ?? named(thrown);
  } finally {
    for (const encoder of [venc, aenc]) {
      if (encoder.state !== "closed") {
        encoder.close();
      }
    }
    writer.free();
    watch.wake();
  }
}

/**
 * Exports the whole clip. `canvas` is the one the session draws to. `onEncoded`
 * is called once, when everything is encoded and before the file is made whole:
 * what comes after it is the `mux` stage. The sink and the frames of `source`
 * stay the caller's. A video encoder that fails starts the file again on the
 * next entry of the ladder, and an audio encoder that fails, once more on the
 * same entry (TS §11, §21.4). Anything else is not the encoder's to mend, and is
 * thrown as it was reported: a `WorkerFailure`, or the sink's own error.
 */
export async function runExport(a: ExportArgs): Promise<ExportResult> {
  let lastFailure: unknown = new WorkerFailure("E_ENCODE_VIDEO", "NoSupportedConfig");
  let audioRetried = false;
  for await (const config of supportedConfigs(a.profile)) {
    for (;;) {
      try {
        return await attempt(a, config);
      } catch (thrown) {
        const code = thrown instanceof WorkerFailure ? thrown.code : undefined;
        if (code !== "E_ENCODE_VIDEO" && (code !== "E_ENCODE_AUDIO" || audioRetried)) {
          throw thrown;
        }
        lastFailure = thrown;
        // The partial file goes (TS §21.4), and the bar says the work started again.
        a.sink.reset();
        a.onProgress(0, a.session.frame_count());
        if (code === "E_ENCODE_VIDEO") {
          break;
        }
        audioRetried = true;
      }
    }
  }
  throw lastFailure;
}
