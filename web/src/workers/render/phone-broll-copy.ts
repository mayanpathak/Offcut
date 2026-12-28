// App (D-1251, P501b): on a phone a play reads small copies of the B-rolls too. Over a B-roll the preview showed 18 to 22
// pictures a second where the speaker had 26 (TE-80), for the reason in `phone-copy.ts`: a picture that comes out of the
// video hardware costs about 28 ms to read. So, while nothing plays and no call runs, the seconds a B-roll shows are
// written once by the same `SmallCopy`, one B-roll after the other, after the clip's own copy. Until a copy is whole, and
// wherever it does not reach, the play reads the clip itself, as before. The paused picture and every export never ask here.

import type { AssetRef, ClipInfo, TimeMs } from "../../gen/domain";
import type { ShownBroll } from "../../wasm/load-render";
import { copied, SmallCopy } from "./phone-copy";
import type { DemuxerHandle, SourceMediaReader, VideoSource } from "./video-source";

/** Copied past the end of what is shown: words may be moved a little, and a play is ready for the clip itself there. */
const MORE_MS = 1_000;
/** As many as a short can hold. The one copied longest ago goes first. */
const MOST_COPIES = 12;

type Opened = { readonly demuxer: DemuxerHandle; readonly info: ClipInfo };
type Files<V extends Opened> = { open: (asset: AssetRef) => Promise<V>; close: (file: V) => void };
type Kept = { readonly copy: SmallCopy; readonly path: string; readonly info: ClipInfo };
type Playing = { readonly key: string; readonly own: VideoSource; readonly played: NonNullable<ReturnType<SmallCopy["play"]>> };

/** One copy for one stretch of one clip: moved elsewhere in the clip, or made longer, it is another. */
function stretchOf({ asset, span }: ShownBroll): { key: string; fromMs: number; untilMs: number } {
  const seconds = Math.ceil((span.end - span.start) / 1000);
  return { key: `${asset.id}@${String(asset.start)}+${String(seconds)}`, fromMs: asset.start, untilMs: asset.start + seconds * 1000 + MORE_MS };
}

/** What a copy and its play read a B-roll's file through: one file, its time as it is, no joins. */
function mediaOf(path: string, demuxer: DemuxerHandle | undefined): SourceMediaReader {
  return {
    position: (t) => ({ path, at: t }),
    demuxerOf: () => {
      if (demuxer === undefined) {
        throw new RangeError("NoFile");
      }
      return demuxer;
    },
    joins: () => [],
  };
}

export class BrollCopies<V extends Opened> {
  readonly #running: () => number;
  readonly #files: Files<V>;
  readonly #kept = new Map<string, Kept>();
  /** Being copied, or waiting for it, or not to be copied at all. */
  readonly #asked = new Set<string>();
  #last: Promise<void> = Promise.resolve();
  /** A play or an export goes on: nothing is copied beside it. */
  #plays = false;
  #playing: Playing | undefined;
  /** The copy that is being written: it ends at once when the files are let go. */
  #writing: SmallCopy | undefined;
  /** Goes up with `close`: what was asked for before it is not wanted any more. */
  #generation = 0;

  /** `running`: how many of the worker's calls have not ended. */
  constructor(running: () => number, files: Files<V>) {
    this.#running = running;
    this.#files = files;
  }

  /** This B-roll is on the screen, or comes next: its copy is made as soon as there is time. */
  want(at: ShownBroll): void {
    const stretch = stretchOf(at);
    if (at.asset.picture || this.#kept.has(stretch.key) || this.#asked.has(stretch.key)) {
      return;
    }
    this.#asked.add(stretch.key);
    const mine = this.#generation;
    this.#last = this.#last.then(() => this.#write(at.asset, stretch, mine)).catch(() => undefined);
  }

  /** A play or an export begins, or is over. */
  plays(on: boolean): void {
    this.#plays = on;
  }

  /** The picture of `at` for a play, from the copy; `null` where there is none to show, and the clip itself is asked. */
  frameAt(at: ShownBroll, t: TimeMs, own: VideoSource): VideoFrame | null {
    const { key } = stretchOf(at);
    if (this.#playing !== undefined && (this.#playing.key !== key || this.#playing.own !== own)) {
      this.stop();
    }
    if (this.#playing === undefined) {
      const kept = this.#kept.get(key);
      const played = kept?.copy.play(own, mediaOf(kept.path, undefined));
      if (played === undefined) {
        return null;
      }
      this.#playing = { key, own, played };
    }
    return this.#playing.played.source.frameAt(t);
  }

  /** The play's decoder and its frames are given back: always before the clip's own are. */
  stop(): void {
    const playing = this.#playing;
    this.#playing = undefined;
    playing?.played.close();
  }

  /** Every copy is forgotten and no file stays open. */
  close(): void {
    this.#generation += 1;
    this.#plays = false;
    this.stop();
    this.#writing?.close();
    for (const { copy } of this.#kept.values()) {
      copy.close();
    }
    this.#kept.clear();
    this.#asked.clear();
  }

  #busy(): boolean {
    return this.#plays || this.#running() !== 0;
  }

  async #write(asset: AssetRef, { key, fromMs, untilMs }: ReturnType<typeof stretchOf>, mine: number): Promise<void> {
    // The clip's own copy first: it is what plays most of the time.
    await copied();
    if (mine !== this.#generation) {
      return;
    }
    const file = await this.#files.open(asset);
    const copy = new SmallCopy(file.info, () => this.#busy());
    this.#writing = copy;
    try {
      // `close` may have come while the file was being opened.
      if (mine === this.#generation) {
        copy.start([{ path: key, demuxer: file.demuxer, fromMs, untilMs }]);
        await copy.finished;
      }
    } finally {
      this.#writing = undefined;
      this.#files.close(file);
    }
    if (mine !== this.#generation) {
      copy.close();
      return;
    }
    this.#kept.set(key, { copy, path: key, info: file.info });
    const [oldest] = this.#kept.keys();
    if (this.#kept.size > MOST_COPIES && oldest !== undefined && this.#playing?.key !== oldest) {
      this.#kept.get(oldest)?.copy.close();
      this.#kept.delete(oldest);
      this.#asked.delete(oldest);
    }
  }
}
