// V6.8 (v6.8implementation §6.4, D-838, D-876; P391): the frames of the
// B-roll on screen. At most one of the person's files is open at a time, read
// by a `PartDemuxer` and a `VideoSource` of its own; a picture is one
// `VideoFrame`. The preview asks with `now` and never waits; the export asks
// with `wait`. `with-assets.ts` is the only one that asks.
//
// Nothing here throws: whatever goes wrong is `null`, and `null` is the
// speaker (plan §15.5). What failed stays failed until the play or the export
// it failed in is over (`closeFrames`).
//
// Who closes a frame: this file. A frame handed out stays open until the next
// one takes its place, or until a closing call. A picture's frame is counted
// in `liveFrames` as a decoder's are, so the worker's leak check covers both.

import type { AssetRef, ClipInfo, DurMs, Px, TimeMs } from "../../gen/domain";
import { fileHandle, paths } from "../../persistence/opfs";
import { loadRender, type PartDemuxer, type ShownBroll } from "../../wasm/load-render";
import { onPhone } from "../../wasm/phone-engine"; // App (D-1251)
import { toAppFailure } from "../rpc";
import { type Handlers, WorkerFailure } from "../rpc-worker";
import { BrollCopies } from "./phone-broll-copy"; // App (D-1251)
import { liveFrames, VideoSource } from "./video-source";

declare const __OFFCUT_FEATURES__: { layers?: boolean } | undefined;

/** Whether this build has `layers`, read as `wasm/look-catalog.ts` reads its flag. Without it there is no feed. */
export const LAYERS_ON = typeof __OFFCUT_FEATURES__ !== "undefined" && __OFFCUT_FEATURES__.layers === true;

/**
 * A loop's time is whole milliseconds rounded down (33, 66, 100), and the
 * frames of 30 a second stand at 33.3, 66.7, 100: asked as it is, every third
 * frame would come twice and the next not at all (TE-61).
 */
const ASK_LATE_MS = 1;
/** The longest side that is drawn (D-856): a larger picture ends the graphics device, which nothing can catch (TE-60). */
export const LONGEST_SIDE = 3_840;
/** How long the export waits for one frame before the B-roll is given up (plan §15.5). */
const WAIT_MS = 5_000;
/** The preview shows a B-roll's last frame again for at most this long while the next is late; then the speaker. */
const REPEAT_MS = 500;

/** What opening a file takes longer, for a development build's slow disk (P394). */
let slowMs = 0;
export function slowFiles(p: { ms: number }): Promise<void> {
  slowMs = p.ms;
  return Promise.resolve();
}

type Video = {
  readonly demuxer: PartDemuxer;
  readonly handle: FileSystemSyncAccessHandle;
  readonly info: ClipInfo;
  /** The time of the file's first frame: asked for an earlier one, the preview would get none. */
  readonly firstMs: number;
  source: VideoSource;
};

/** The one file that is open: a video, or a picture's only frame. */
type Opened = { readonly asset: string } & ({ readonly video: Video } | { readonly picture: VideoFrame });

// Chrome shares a file between readers. The option is not in the TypeScript
// library yet; a browser that does not know it opens the file for one reader.
type Shareable = { createSyncAccessHandle(o: { mode: "read-only" }): Promise<FileSystemSyncAccessHandle> };

function checkSize(width: number, height: number): void {
  if (Math.max(width, height) > LONGEST_SIDE) {
    throw new WorkerFailure("E_DECODE_VIDEO", "TooLarge");
  }
}

/** A video's file, open and described. What it opened is given back when it fails. */
export async function openVideo(asset: AssetRef): Promise<Video> {
  const api = await loadRender();
  const file = (await fileHandle(paths.assetSource(asset.id), { create: false })) as unknown as Shareable;
  const handle = await file.createSyncAccessHandle({ mode: "read-only" });
  let demuxer: PartDemuxer | undefined;
  try {
    const detail = api.describeAsset(handle);
    checkSize(detail.width, detail.height);
    demuxer = api.openPartDemuxer(handle);
    // What a `VideoSource` reads of a clip's record (As read (P386)), and the length.
    const read: Pick<ClipInfo, "video_codec_string" | "display_width" | "display_height" | "rotation" | "duration"> = {
      video_codec_string: detail.video_codec_string,
      display_width: detail.width,
      display_height: detail.height,
      rotation: detail.rotation,
      duration: detail.duration,
    };
    const info = read as ClipInfo;
    const firstMs = Math.ceil(demuxer.read_video_sample(0).ptsUs / 1000);
    return { demuxer, handle, info, firstMs, source: new VideoSource(demuxer, info) };
  } catch (thrown) {
    demuxer?.free();
    handle.close();
    throw thrown;
  }
}

/** The time in the file that `at` asks for. */
function timeIn(video: Video, at: ShownBroll): TimeMs {
  return Math.max(at.at + ASK_LATE_MS, video.firstMs) as TimeMs;
}

export function closeVideo(video: Video): void {
  video.source.close();
  video.demuxer.free();
  video.handle.close();
}

async function openPicture(asset: AssetRef): Promise<ImageBitmap> {
  const file = await fileHandle(paths.assetSource(asset.id), { create: false });
  return createImageBitmap(await file.getFile());
}

/** A picture's only frame, counted as open. The bitmap is used up. */
function frameOf(bitmap: ImageBitmap): VideoFrame {
  try {
    checkSize(bitmap.width, bitmap.height);
    const frame = new VideoFrame(bitmap, { timestamp: 0 });
    liveFrames.count += 1;
    return frame;
  } finally {
    bitmap.close();
  }
}

/** What the file stored as the item `id` is, as an edit names it: the development hook's read (`addBroll`). */
export async function describeStored({ id, picture }: { id: string; picture: boolean }): Promise<AssetRef> {
  const start = 0 as DurMs;
  const asset: AssetRef = { id, picture, width: 0 as Px, height: 0 as Px, rotation: "r0", duration: start, start };
  if (picture) {
    const bitmap = await openPicture(asset);
    const { width, height } = bitmap;
    bitmap.close();
    return { ...asset, width: width as Px, height: height as Px };
  }
  const video = await openVideo(asset);
  closeVideo(video);
  const { display_width, display_height, rotation, duration } = video.info;
  return { ...asset, width: display_width, height: display_height, rotation, duration };
}

/** Why a B-roll is not shown, for the development report: a code and a word, never a file's name. */
function reason(thrown: unknown): string {
  const { code, detail } = toAppFailure(thrown, "preview");
  return `${code} ${detail ?? ""}`.trim();
}

export class AssetFeed {
  #opened: Opened | undefined;
  #opening: { readonly asset: string; readonly done: Promise<void> } | undefined;
  /** Goes up whenever what is being opened is no longer wanted: it is then closed as soon as it is open. */
  #generation = 0;
  /** The last opening, over: the next one starts after it, so no file is ever open twice. */
  #settled: Promise<void> = Promise.resolve();
  /** Goes up with every play and export: a failure that comes after its own is nobody's. */
  #run = 0;

  /** Goes up whenever a source is closed here: whoever waited for it is no longer wanted, and did not fail. */
  #epoch = 0;
  /** The paused picture's frame that is being read, and the one asked for since: the last one asked is the one that counts. */
  #reading = false;
  #wanted: { readonly at: ShownBroll; readonly ready: () => void } | undefined;

  /** The B-roll frames are handed out for, the file's time asked for last, and the frame handed out last. */
  #serving: string | undefined;
  #asked = 0;
  #handed: { readonly frame: VideoFrame; readonly at: number; readonly exact: boolean } | undefined;

  readonly #failed = new Map<string, string>();
  /** App (D-1251, P501b): on a phone a play reads small copies. A computer has none, ever. */
  #copies: BrollCopies<Video> | undefined;

  /** `running`: how many of the worker's calls have not ended; nothing is copied beside one. */
  copyFor(running: () => number): void {
    if (onPhone()) {
      this.#copies = new BrollCopies(running, { open: openVideo, close: closeVideo });
    }
  }

  /** The frame of `at` if it is there, for the preview; asks for its file, and for what comes next, as it goes. */
  now(at: ShownBroll): VideoFrame | null {
    if (this.#failed.has(at.id)) {
      return null;
    }
    this.#copies?.want(at);
    try {
      const opened = this.#openedFor(at);
      if (opened === undefined) {
        this.#start(at);
        return null;
      }
      return "picture" in opened ? opened.picture : this.#videoNow(opened.video, at);
    } catch (thrown) {
      this.fail(at, thrown);
      return null;
    }
  }

  /** The frame of `at`, waited for, for the export: at most `WAIT_MS`, and then never again for this B-roll. */
  async wait(at: ShownBroll): Promise<VideoFrame | null> {
    if (this.#failed.has(at.id)) {
      return null;
    }
    const run = this.#run;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        reject(new WorkerFailure("E_DECODE_VIDEO", "Late"));
      }, WAIT_MS);
    });
    try {
      return await Promise.race([this.#exact(at), late]);
    } catch (thrown) {
      if (run === this.#run) {
        this.fail(at, thrown);
      }
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * A play or an export starts: a paused picture's frame that is still being read is dropped, so that one asks at a
   * time. What failed while paused belongs to no play or export, and is tried again (P415).
   */
  begin(): void {
    this.#copies?.plays(true);
    this.#failed.clear();
    this.#wanted = undefined;
    if (this.#reading) {
      this.#run += 1;
      this.#renew();
    }
  }

  /**
   * The frame of `at` for a paused picture, without waiting: the very one
   * (`exact`), or one near it of the same B-roll while that is read, so that
   * moving about inside a B-roll does not flash the speaker. A B-roll that
   * failed has none, and that is final.
   */
  still(at: ShownBroll): { readonly frame: VideoFrame | null; readonly exact: boolean } {
    if (this.#failed.has(at.id)) {
      return { frame: null, exact: true };
    }
    const opened = this.#openedFor(at);
    if (opened !== undefined && "picture" in opened) {
      return { frame: opened.picture, exact: true };
    }
    const near = this.#handed;
    // A frame its source let go of has no size any more.
    if (opened === undefined || near === undefined || this.#serving !== at.id || near.frame.codedWidth === 0) {
      return { frame: null, exact: false };
    }
    return { frame: near.frame, exact: near.exact && near.at === timeIn(opened.video, at) };
  }

  /** Reads the very frame of `at`, and says when `still` has it. Only the last one asked for is read to its end. */
  ask(at: ShownBroll, ready: () => void): void {
    this.#wanted = { at, ready };
    this.#copies?.want(at);
    if (!this.#reading) {
      void this.#read();
    }
  }

  /**
   * The B-roll that comes next, when none is on screen: its file is opened and
   * its first frames decoded. A file that is open already needs it too, or its
   * first two frames would be missed (TE-61).
   */
  openAhead(next: ShownBroll | null): void {
    if (next === null || this.#failed.has(next.id) || this.#serving === next.id) {
      return;
    }
    this.#copies?.want(next);
    this.#start(next);
  }

  /** The export starts again at its first frame. What had failed stays failed. */
  rewind(): void {
    this.#renew();
  }

  /** Takes `at` out until this play or export is over. */
  fail(at: ShownBroll, thrown: unknown): void {
    if (!this.#failed.has(at.id)) {
      this.#failed.set(at.id, reason(thrown));
    }
    if (this.#opened?.asset === at.asset.id || this.#opening?.asset === at.asset.id) {
      this.#shut();
    }
  }

  hasFailed(id: string): boolean {
    return this.#failed.has(id);
  }

  /** What failed in this play or export, and why. */
  failures(): ReadonlyMap<string, string> {
    return this.#failed;
  }

  /** A play or an export is over: every frame is closed. A video's file stays open for what comes next. */
  closeFrames(): void {
    this.#copies?.plays(false);
    this.#run += 1;
    this.#failed.clear();
    this.#wanted = undefined;
    if (this.#opened !== undefined && "video" in this.#opened) {
      this.#renew();
    } else {
      this.#shut();
    }
  }

  /** The session is over: nothing stays open. */
  close(): void {
    this.#run += 1;
    this.#failed.clear();
    this.#wanted = undefined;
    this.#shut();
    this.#copies?.close();
  }

  /** What `ask` asked for, one after another. It rejects never. */
  async #read(): Promise<void> {
    this.#reading = true;
    for (let wanted = this.#wanted; wanted !== undefined; wanted = this.#wanted) {
      this.#wanted = undefined;
      const { at, ready } = wanted;
      const run = this.#run;
      try {
        if (!this.#failed.has(at.id) && (await this.#exact(at)) !== null) {
          ready();
        }
      } catch (thrown) {
        if (run === this.#run) {
          this.fail(at, thrown);
        }
      }
    }
    this.#reading = false;
  }

  /** The frame of exactly `at`, however long it takes; it rejects when there is none. `null`: no longer wanted. */
  async #exact(at: ShownBroll): Promise<VideoFrame | null> {
    const run = this.#run;
    await this.#open(at);
    const opened = this.#openedFor(at);
    if (opened === undefined || run !== this.#run) {
      return null;
    }
    if ("picture" in opened) {
      return opened.picture;
    }
    const t = this.#turnTo(opened.video, at, true);
    const epoch = this.#epoch;
    try {
      const frame = await opened.video.source.frameAtBlocking(t);
      if (epoch !== this.#epoch) {
        return null;
      }
      this.#handed = { frame, at: t, exact: true };
      return frame;
    } catch (thrown) {
      if (epoch !== this.#epoch) {
        return null;
      }
      throw thrown;
    }
  }

  #openedFor(at: ShownBroll): Opened | undefined {
    return this.#opened?.asset === at.asset.id ? this.#opened : undefined;
  }

  #videoNow(video: Video, at: ShownBroll): VideoFrame | null {
    const t = this.#turnTo(video, at);
    const small = this.#copies?.frameAt(at, t, video.source) ?? null;
    if (small !== null) {
      this.#handed = { frame: small, at: t, exact: false };
      return small;
    }
    const frame = video.source.frameAt(t);
    if (frame !== null) {
      this.#handed = { frame, at: t, exact: false };
      return frame;
    }
    // Late: the one before it, as the loops do with the speaker's. Still open: the source closes it with the next.
    const before = this.#handed;
    return before !== undefined && Math.abs(t - before.at) <= REPEAT_MS ? before.frame : null;
  }

  /** The time in the file to ask for. A step back that is not the clock's (`exact`, or another B-roll) decodes anew. */
  #turnTo(video: Video, at: ShownBroll, exact = false): TimeMs {
    const t = timeIn(video, at);
    const other = this.#serving !== at.id;
    // `VideoSource` takes a little step back for the clock's, and would hand out the later frame.
    if ((other || exact) && this.#serving !== undefined && t < this.#asked) {
      this.#renew();
    }
    if (other) {
      this.#handed = undefined;
    }
    this.#serving = at.id;
    this.#asked = t;
    return t;
  }

  /** Opens the file of `at`, unless it is open or being opened, and decodes ahead from there. */
  #start(at: ShownBroll): void {
    if (this.#opening?.asset === at.asset.id) {
      return;
    }
    const run = this.#run;
    this.#open(at).then(
      () => {
        const opened = this.#openedFor(at);
        if (run === this.#run && opened !== undefined && "video" in opened) {
          // First the place, which may put a new source in the old one's: then the source is read.
          const t = this.#turnTo(opened.video, at);
          opened.video.source.prefetch(t);
        }
      },
      (thrown: unknown) => {
        if (run === this.#run) {
          this.fail(at, thrown);
        }
      },
    );
  }

  /**
   * Resolves when the file of `at` is open, or no longer wanted; rejects when
   * it cannot be opened. What is open for another B-roll is closed first.
   */
  #open(at: ShownBroll): Promise<void> {
    const { asset } = at;
    if (this.#openedFor(at) !== undefined) {
      return Promise.resolve();
    }
    if (this.#opening?.asset === asset.id) {
      return this.#opening.done;
    }
    this.#shut();
    const mine = this.#generation;
    const done = this.#settled.then(async () => {
      if (mine !== this.#generation) {
        return;
      }
      try {
        if (slowMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, slowMs));
        }
        // Looked at and kept in one step: nothing can close the feed between the two.
        if (asset.picture) {
          const bitmap = await openPicture(asset);
          if (mine === this.#generation) {
            this.#opened = { asset: asset.id, picture: frameOf(bitmap) };
          } else {
            bitmap.close();
          }
        } else {
          const video = await openVideo(asset);
          if (mine === this.#generation) {
            this.#opened = { asset: asset.id, video };
          } else {
            closeVideo(video);
          }
        }
      } catch (thrown) {
        if (mine === this.#generation) {
          throw thrown;
        }
      } finally {
        if (mine === this.#generation) {
          this.#opening = undefined;
        }
      }
    });
    this.#settled = done.catch(() => undefined);
    this.#opening = { asset: asset.id, done };
    return done;
  }

  /** A new source on the same open file: every frame of the old one is closed. */
  #renew(): void {
    this.#epoch += 1;
    this.#copies?.stop();
    this.#serving = undefined;
    this.#handed = undefined;
    this.#asked = 0;
    const opened = this.#opened;
    if (opened === undefined || !("video" in opened)) {
      return;
    }
    const { video } = opened;
    try {
      video.source.close();
      video.source = new VideoSource(video.demuxer, video.info);
    } catch {
      this.#shut();
    }
  }

  /** Closes what is open, and what is being opened as soon as it is. */
  #shut(): void {
    this.#generation += 1;
    this.#epoch += 1;
    this.#copies?.stop();
    this.#opening = undefined;
    this.#serving = undefined;
    this.#handed = undefined;
    this.#asked = 0;
    const opened = this.#opened;
    this.#opened = undefined;
    if (opened === undefined) {
      return;
    }
    if ("picture" in opened) {
      opened.picture.close();
      liveFrames.count -= 1;
      return;
    }
    try {
      closeVideo(opened.video);
    } catch {
      // The module gave way while closing: the next `loadRender` call reports it, not a B-roll.
      opened.video.handle.close();
    }
  }
}

/**
 * The table of a worker's calls, counted (plan §6.4): `running` is how many of
 * them have not ended, and `idle` is told each time that is 0 again. Those of
 * `uncounted` are handed on as they are. The
 * draw of a late B-roll on a paused preview waits for 0: `rpc-worker.ts` knows
 * the running job, and is closed to this release.
 */
export function countCalls<T extends Handlers<Record<string, never>>>(
  handlers: T,
  uncounted: readonly string[],
  idle: () => void,
): { table: T; running(): number } {
  let running = 0;
  const counted = Object.entries(handlers).map(([method, handler]) => {
    if (uncounted.includes(method)) {
      return [method, handler] as const;
    }
    const wrapped: typeof handler = async (params, ctx) => {
      running += 1;
      try {
        return await handler(params, ctx);
      } finally {
        running -= 1;
        if (running === 0) {
          idle();
        }
      }
    };
    return [method, wrapped] as const;
  });
  return { table: Object.fromEntries(counted) as T, running: () => running };
}
