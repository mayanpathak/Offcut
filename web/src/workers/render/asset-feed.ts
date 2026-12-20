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
import { toAppFailure } from "../rpc";
import { type Handlers, WorkerFailure } from "../rpc-worker";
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
const LONGEST_SIDE = 3_840;
/** How long the export waits for one frame before the B-roll is given up (plan §15.5). */
const WAIT_MS = 5_000;
/** The preview shows a B-roll's last frame again for at most this long while the next is late; then the speaker. */
const REPEAT_MS = 500;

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
async function openVideo(asset: AssetRef): Promise<Video> {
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

function closeVideo(video: Video): void {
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

  /** The B-roll frames are handed out for, the file's time asked for last, and the frame handed out last. */
  #serving: string | undefined;
  #asked = 0;
  #handed: { readonly frame: VideoFrame; readonly at: number } | undefined;

  readonly #failed = new Map<string, string>();

  /** The frame of `at` if it is there, for the preview; asks for its file, and for what comes next, as it goes. */
  now(at: ShownBroll): VideoFrame | null {
    if (this.#failed.has(at.id)) {
      return null;
    }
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
   * The B-roll that comes next, when none is on screen: its file is opened and
   * its first frames decoded. A file that is open already needs it too, or its
   * first two frames would be missed (TE-61).
   */
  openAhead(next: ShownBroll | null): void {
    if (next === null || this.#failed.has(next.id) || this.#serving === next.id) {
      return;
    }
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
    this.#run += 1;
    this.#failed.clear();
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
    this.#shut();
  }

  /** The frame of exactly `at`, however long it takes; it rejects when there is none. `null`: no longer wanted. */
  async #exact(at: ShownBroll): Promise<VideoFrame | null> {
    await this.#open(at);
    const opened = this.#openedFor(at);
    if (opened === undefined) {
      return null;
    }
    if ("picture" in opened) {
      return opened.picture;
    }
    const t = this.#turnTo(opened.video, at);
    return opened.video.source.frameAtBlocking(t);
  }

  #openedFor(at: ShownBroll): Opened | undefined {
    return this.#opened?.asset === at.asset.id ? this.#opened : undefined;
  }

  #videoNow(video: Video, at: ShownBroll): VideoFrame | null {
    const t = this.#turnTo(video, at);
    const frame = video.source.frameAt(t);
    if (frame !== null) {
      this.#handed = { frame, at: t };
      return frame;
    }
    // Late: the one before it, as the loops do with the speaker's. Still open: the source closes it with the next.
    const before = this.#handed;
    return before !== undefined && Math.abs(t - before.at) <= REPEAT_MS ? before.frame : null;
  }

  /** The time in the file to ask for. Another B-roll that starts earlier in the same file decodes anew. */
  #turnTo(video: Video, at: ShownBroll): TimeMs {
    const t = Math.max(at.at + ASK_LATE_MS, video.firstMs) as TimeMs;
    if (this.#serving !== at.id) {
      // `VideoSource` takes a little step back for the clock's, and would hand out the later frame.
      if (this.#serving !== undefined && t < this.#asked) {
        this.#renew();
      }
      this.#serving = at.id;
      this.#handed = undefined;
    }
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
 * them have not ended. Those of `uncounted` are handed on as they are. The
 * draw of a late B-roll on a paused preview waits for 0: `rpc-worker.ts` knows
 * the running job, and is closed to this release.
 */
export function countCalls<T extends Handlers<Record<string, never>>>(
  handlers: T,
  uncounted: readonly string[],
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
      }
    };
    return [method, wrapped] as const;
  });
  return { table: Object.fromEntries(counted) as T, running: () => running };
}
