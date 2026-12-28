// App (D-1099): a small copy of the clip, for playing it on a phone. On a slow phone every look at a picture that came out
// of the video hardware costs the graphics process about 28 ms, whatever its size and whichever way it is read (measured,
// experiments.md): with the drawing itself that is 25 pictures a second, unevenly. A picture that the processor decoded
// costs none of it. So, while the render worker has nothing else to do, the clip is written once as a small VP8 video in
// memory, and a play reads that. The paused picture and every export read the clip itself, and so does a play past the
// part that is copied. On a computer nothing here runs.

import type { ClipInfo, TimeMs } from "../../gen/domain";
import { onPhone } from "../../wasm/phone-engine";
import { FrameDecoder } from "./frame-decoder";
import { type DemuxerHandle, JOIN_LEAD_MS, type SourceMediaReader, VideoSource } from "./video-source";

/** The short side of the copy: the preview's own width, so an upright clip loses nothing in it. */
const SHORT_SIDE = 540;
/** A clip on its side is cut to an upright picture, which then has fewer points: it is copied larger. */
const SHORT_SIDE_WIDE = 720;
const BITS_PER_SECOND = 3_000_000;
/** A play or a seek starts at one of these: a second of a 30-a-second clip. */
const KEY_EVERY = 30;
/** The preview draws 30 pictures a second: of a clip with more, those between are left out. */
const APART_US = 28_000;
/** The copy's first frame shown is no older than this: two pictures of a 30-a-second clip. */
const NEAR_US = 67_000;
/** The clip's own decoder starts this long before the copy ends. */
const READY_MS = 1_000;
/** The copy ends here, whatever the clip's length (about 105 seconds): memory is what a phone has least of. */
const MOST_BYTES = 40_000_000;
const DECODED_AHEAD = 3;
const ENCODE_QUEUE_MAX = 3;
/** Looked at again this soon while the worker is busy. */
const BUSY_STEP_MS = 40;
/** Busy for longer than this, an export most of all: the decoder, the encoder and the canvas are given back until the worker is free again. */
const LET_GO_MS = 300;
/** Nothing came from the decoder in this time: looked at again. */
const NO_PICTURE_MS = 250;

type Sample = ReturnType<DemuxerHandle["read_video_sample"]>;
/** The copy of one file: what is written of it. */
type Copied = { samples: Sample[]; bytes: number; config?: VideoDecoderConfig; width: number; height: number; whole: boolean; fromUs: number };
/** `fromMs` and `untilMs`: only this stretch of the file (a B-roll, D-1251). */
export type CopyFile = { path: string; demuxer: DemuxerHandle; fromMs?: number; untilMs?: number };
type PlaySource = Pick<VideoSource, "frameAt" | "takeJoinStalls">;

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** The copying that was begun last, of every clip. */
let latest: Promise<void> = Promise.resolve();
/** Resolves once nothing that was begun until now is still being copied. */
export function copied(): Promise<void> {
  return latest;
}

/** The copy's sides for a frame as it is stored, both even. */
export function copySize(width: number, height: number, info: Pick<ClipInfo, "display_width" | "display_height">): { width: number; height: number } {
  const short = info.display_width > info.display_height ? SHORT_SIDE_WIDE : SHORT_SIDE;
  const scale = Math.min(1, short / Math.min(width, height));
  return { width: Math.round((width * scale) / 2) * 2, height: Math.round((height * scale) / 2) * 2 };
}

/** What a `VideoSource` reads the copy through: what was written when the play began. */
function readerOf(copied: Copied | undefined, config: VideoDecoderConfig): DemuxerHandle {
  const samples = copied?.samples.slice() ?? [];
  return {
    video_description: () => undefined,
    video_full_range: () => false,
    video_sample_count: () => samples.length,
    read_video_sample: (i) => {
      const sample = samples[i];
      if (sample === undefined) {
        throw new RangeError("NoSample");
      }
      return sample;
    },
    keyframe_at_or_before: (tMs) => Math.max(0, samples.findLastIndex((s) => s.isKeyframe && s.ptsUs <= tMs * 1000)),
    copy: {
      config: copied?.config ?? config,
      // The engine crops in the points of the clip's own frame: the small picture says it is as large.
      asShown: (frame) => {
        const { width, height } = copied ?? { width: frame.displayWidth, height: frame.displayHeight };
        try {
          return new VideoFrame(frame, { timestamp: frame.timestamp, displayWidth: width, displayHeight: height });
        } finally {
          frame.close();
        }
      },
    },
  };
}

export class SmallCopy {
  readonly #info: ClipInfo;
  readonly #busy: () => boolean;
  readonly #copies = new Map<string, Copied>();
  #closed = false;
  #started = false;
  #finished: Promise<void> = Promise.resolve();

  /** `busy`: a call of the worker runs, and the session may not be read. */
  constructor(info: ClipInfo, busy: () => boolean) {
    this.#info = info;
    this.#busy = busy;
  }

  /** Begins to copy the files, one after the other; once. It never fails: a clip that cannot be copied plays as before. */
  start(files: readonly CopyFile[]): void {
    if (this.#started) {
      return;
    }
    this.#started = true;
    this.#finished = this.#all(files).catch(() => undefined);
    const before = latest;
    const mine = this.#finished;
    latest = before.then(() => mine);
  }

  /** Resolves when nothing is being copied any more: all is copied, or it was given up. */
  get finished(): Promise<void> {
    return this.#finished;
  }

  /** Ends the copying and forgets the copy: the clip is closed, or its copy cannot be played. */
  close(): void {
    this.#closed = true;
    this.#copies.clear();
  }

  async #all(files: readonly CopyFile[]): Promise<void> {
    for (const { path, demuxer, fromMs = 0, untilMs = Number.POSITIVE_INFINITY } of files) {
      if (this.#closed) {
        return;
      }
      const copied: Copied = { samples: [], bytes: 0, width: 0, height: 0, whole: false, fromUs: fromMs * 1000 };
      this.#copies.set(path, copied);
      await this.#write(demuxer, copied, untilMs * 1000);
    }
  }

  #bytes(): number {
    return [...this.#copies.values()].reduce((sum, { bytes }) => sum + bytes, 0);
  }

  async #write(demuxer: DemuxerHandle, copied: Copied, untilUs: number): Promise<void> {
    const got: VideoFrame[] = [];
    let failed = false;
    let wake = (): void => undefined;
    let decoder: FrameDecoder | undefined;
    let encoder: VideoEncoder | undefined;
    let canvas: OffscreenCanvas | undefined;
    let lastUs = Number.NEGATIVE_INFINITY;
    let count = 0;
    const letGo = async (): Promise<void> => {
      decoder?.close();
      decoder = undefined;
      for (const frame of got.splice(0)) {
        frame.close();
      }
      canvas = undefined;
      const ended = encoder;
      encoder = undefined;
      // The encoder that comes after it starts with a picture of its own.
      count = 0;
      if (ended !== undefined && ended.state !== "closed") {
        await ended.flush().catch(() => undefined);
        ended.close();
      }
    };
    const begin = (): FrameDecoder => {
      const fromUs = Math.max(copied.fromUs, lastUs);
      const made: FrameDecoder = new FrameDecoder(demuxer, this.#info, {
        // These frames are this file's own: they are closed here, and are not in the preview's count.
        opened: () => undefined,
        keep: (frame) => got.push(frame),
        release: (frame) => {
          frame.close();
        },
        wake: () => {
          wake();
        },
        fail: () => {
          failed = true;
          wake();
        },
        failed: () => failed,
        wantsMore: () => got.length < DECODED_AHEAD,
        sessionHeld: () => this.#closed || this.#busy(),
        startAgain: () => {
          made.stop();
          made.start(fromUs);
        },
      });
      made.start(fromUs);
      return made;
    };
    try {
      let busySince: number | undefined;
      while (!this.#closed && !failed && this.#bytes() < MOST_BYTES) {
        if (this.#busy()) {
          busySince ??= performance.now();
          if (performance.now() - busySince > LET_GO_MS) {
            await letGo();
          }
          await wait(BUSY_STEP_MS);
          continue;
        }
        busySince = undefined;
        decoder ??= begin();
        decoder.feed();
        const frame = got.shift();
        if (frame === undefined) {
          if (decoder.drained) {
            await encoder?.flush();
            copied.whole = !failed;
            return;
          }
          await Promise.race([wait(NO_PICTURE_MS), new Promise<void>((resolve) => (wake = resolve))]);
          continue;
        }
        try {
          // The decoder begins at a keyframe, which may stand before the stretch.
          if (frame.timestamp - lastUs < APART_US || frame.timestamp < copied.fromUs - NEAR_US) {
            continue;
          }
          if (frame.timestamp > untilUs) {
            await encoder?.flush();
            return;
          }
          // An HDR picture is made normal by the engine alone: its clip plays as before.
          if (["hlg", "pq"].includes(String(frame.colorSpace.transfer))) {
            return;
          }
          if (encoder === undefined || canvas === undefined) {
            const size = copySize(frame.displayWidth, frame.displayHeight, this.#info);
            [copied.width, copied.height] = [frame.displayWidth, frame.displayHeight];
            canvas = new OffscreenCanvas(size.width, size.height);
            encoder = await this.#encoderFor(size, copied, () => {
              failed = true;
            });
          }
          const context = canvas.getContext("2d", { alpha: false });
          if (encoder === undefined || context === null) {
            return;
          }
          // Through a canvas: an encoder that reads the hardware's picture itself takes more than twice as long.
          context.drawImage(frame, 0, 0, canvas.width, canvas.height);
          const small = new VideoFrame(canvas, { timestamp: frame.timestamp });
          encoder.encode(small, { keyFrame: count % KEY_EVERY === 0 });
          small.close();
          lastUs = frame.timestamp;
          count += 1;
        } finally {
          frame.close();
        }
        while (encoder.encodeQueueSize > ENCODE_QUEUE_MAX && !failed) {
          await wait(2);
        }
        // Between two pictures the worker hears its calls.
        await wait(0);
      }
    } finally {
      await letGo();
    }
  }

  async #encoderFor(size: { width: number; height: number }, copied: Copied, fail: () => void): Promise<VideoEncoder | undefined> {
    const config: VideoEncoderConfig = {
      codec: "vp8",
      ...size,
      bitrate: BITS_PER_SECOND,
      framerate: 30,
      latencyMode: "realtime",
      hardwareAcceleration: "prefer-software",
    };
    if ((await VideoEncoder.isConfigSupported(config)).supported !== true) {
      return undefined;
    }
    const encoder = new VideoEncoder({
      output: (chunk, meta) => {
        const colorSpace = meta?.decoderConfig?.colorSpace;
        copied.config ??= {
          codec: "vp8",
          codedWidth: size.width,
          codedHeight: size.height,
          hardwareAcceleration: "prefer-software",
          ...(colorSpace === undefined ? {} : { colorSpace }),
        };
        const data = new Uint8Array(chunk.byteLength);
        chunk.copyTo(data);
        copied.samples.push({ data, ptsUs: chunk.timestamp, durationUs: chunk.duration ?? 0, isKeyframe: chunk.type === "key" });
        copied.bytes += data.byteLength;
      },
      error: fail,
    });
    encoder.configure(config);
    return encoder;
  }

  /** The end of what is copied of a file, in its own time; the whole of it has none. */
  #endUs(path: string): number {
    const copied = this.#copies.get(path);
    return copied?.whole === true ? Number.POSITIVE_INFINITY : (copied?.samples.at(-1)?.ptsUs ?? Number.NEGATIVE_INFINITY);
  }

  /**
   * What a play reads: the copy where there is one, the clip itself (`own`) elsewhere, made ready before the copy ends.
   * `undefined` while nothing is copied. The caller closes it before `own`'s frames.
   */
  play(own: VideoSource, media: SourceMediaReader): { source: PlaySource; close(): void } | undefined {
    const config = [...this.#copies.values()].find((copied) => copied.config !== undefined)?.config;
    if (this.#closed || config === undefined) {
      return undefined;
    }
    const readers = new Map([...this.#copies].map(([path, copied]) => [path, readerOf(copied, config)]));
    const none = readerOf(undefined, config);
    const small = new VideoSource(none, { ...this.#info, video_codec_string: "vp8" }, { ...media, demuxerOf: (path) => readers.get(path) ?? none });
    const covers = (t: TimeMs): boolean => {
      const { path, at } = media.position(t);
      return at * 1000 >= (this.#copies.get(path)?.fromUs ?? 0) && at * 1000 < this.#endUs(path);
    };
    /** Where the clip itself is needed next, if that is soon: after a join, or where the copy ends. */
    const uncoveredAhead = (t: TimeMs): TimeMs | undefined => {
      const join = media.joins().find((j) => t < j.next && t >= j.at - JOIN_LEAD_MS);
      if (join !== undefined) {
        return covers(join.next) ? undefined : join.next;
      }
      const { path, at } = media.position(t);
      const leftMs = this.#endUs(path) / 1000 - at;
      return leftMs < READY_MS ? (Math.ceil(t + leftMs) as TimeMs) : undefined;
    };
    let smallShows = false;
    let broken = false;
    const fromCopy = (t: TimeMs, lateUs?: number): VideoFrame | null => {
      try {
        return small.frameAt(t, lateUs);
      } catch {
        // The copy cannot be played: this clip goes on without one.
        broken = true;
        this.close();
        return null;
      }
    };
    const source: PlaySource = {
      frameAt: (t, lateUs) => {
        if (broken || !covers(t)) {
          smallShows = false;
          return own.frameAt(t, lateUs);
        }
        const frame = fromCopy(t, lateUs);
        // The play's first moments: the copy is decoded from its keyframe on, up to a second back, and the clip's own
        // frames of here are ready.
        smallShows ||= frame !== null && frame.timestamp > media.position(t).at * 1000 - NEAR_US;
        if (!smallShows) {
          return own.frameAt(t, lateUs);
        }
        const from = uncoveredAhead(t);
        if (from !== undefined) {
          own.prefetch(from);
        }
        return frame;
      },
      takeJoinStalls: () => small.takeJoinStalls() + own.takeJoinStalls(),
    };
    return {
      source,
      close: () => {
        small.close();
      },
    };
  }
}

// --- What the worker and the preview call ---------------------------------------

/** The copy of an open clip, by the reader its session was opened with. On a computer there never is one. */
const copies = new WeakMap<SourceMediaReader, SmallCopy>();

/** A clip is opened. `running`: how many of the worker's calls have not ended; without it nothing is copied. */
export function openCopy(info: ClipInfo, media: SourceMediaReader, running: (() => number) | undefined): void {
  if (onPhone() && running !== undefined) {
    copies.set(media, new SmallCopy(info, () => running() !== 0));
  }
}

/** Begins the copy, once a clip: the file it starts in first, then the short's other files. */
export function startCopy(media: SourceMediaReader, others: readonly string[]): void {
  const copy = copies.get(media);
  if (copy !== undefined) {
    const first = media.position(0 as TimeMs).path;
    const paths = [first, ...others.filter((path) => path !== first)];
    copy.start(paths.map((path) => ({ path, demuxer: media.demuxerOf(path) })));
  }
}

/** What a play reads in place of `own`; `undefined`: `own` itself. */
export function playedCopy(own: VideoSource, media: SourceMediaReader): ReturnType<SmallCopy["play"]> {
  return copies.get(media)?.play(own, media);
}

/** The clip is closed. */
export function closeCopy(media: SourceMediaReader): void {
  copies.get(media)?.close();
  copies.delete(media);
}
