// The decoded frames of a clip, by time: the demuxer's samples through one
// `VideoDecoder` into a short queue (TS §20.1). The preview asks for the
// frame of a time without waiting; the export waits for it. The decoder
// itself is managed by `frame-decoder.ts` (v4implementation D-150).
//
// Who closes a frame: this file, and nothing else. A frame that was handed
// out stays open until a newer one takes its place, so the loop that holds
// it may draw it again, and must not close it (TS §21.4).
//
// V6.3 (§12.3, D-514, D-515, P230): a time is read where `source-position.ts`
// says, from the file that holds it (a short's part file, or the clip's own),
// at the time inside that file. A decoder and its queue are one run: frames
// of one file in ascending time. Before every program join, cut or stitch,
// a second run (`#next`) starts `JOIN_LEAD_MS` early at the keyframe of the
// time after the join, and the source swaps to it at the join, so the
// preview does not wait for a restart there. At most two runs exist. A time
// asked just after a join that has no frame yet is a join stall, counted
// here and nowhere else (local only). A clip with no media given reads its
// one demuxer at the recording time itself, as before.

import type { ClipInfo, TimeMs } from "../../gen/domain";
import { WorkerFailure } from "../rpc-worker";
import { decodeFailure, FrameDecoder } from "./frame-decoder";
import type { FilePosition, Join } from "./source-position";

/** What the decoder is fed through. `RenderSession` of the render bundle is one (D-30); a short's `PartDemuxer` too. */
export interface DemuxerHandle {
  /** The decoder configuration: the raw `avcC`, or an HEVC track's `hvcC` (V6.3, P233a). */
  video_description(): Uint8Array | undefined;
  video_sample_count(): number;
  /** Sample `index` in decoding order, with its place on the clip's timeline in microseconds. */
  read_video_sample(index: number): { data: Uint8Array; ptsUs: number; durationUs: number; isKeyframe: boolean };
  /** The number of the last keyframe at or before `tMs`. */
  keyframe_at_or_before(tMs: number): number;
  /** Whether the clip's video says it uses the whole brightness range, 0 to 255. */
  video_full_range(): boolean;
  /** App (D-1099): only a phone's small copy of a clip has it: how it is decoded, and its frame as the clip's own frame. */
  copy?: { config: VideoDecoderConfig; asShown(frame: VideoFrame): VideoFrame };
}

/**
 * V6.3 (§12.3): where a clip's frames are read from. `position` is
 * `source-position.ts`' answer for a recording time; `demuxerOf` the demuxer
 * of a file it names; `joins` the scene's joins as the recording sees them,
 * ascending (`joinsOf`).
 */
export type SourceMediaReader = {
  position(t: TimeMs): FilePosition;
  demuxerOf(path: string): DemuxerHandle;
  joins(): readonly Join[];
};

/**
 * The `VideoFrame`s that are open. Every code path that obtains one adds 1,
 * here for a decoder's output, and every `close()` takes 1 away. 0 at the end
 * of an export and after a preview stops, or a frame leaked (INV-11, D-45).
 */
export const liveFrames: { count: number } = { count: 0 };

/** The preview keeps up to this many decoded frames ahead of the time it shows. */
export const PREVIEW_QUEUE = 6;
/** The export keeps up to this many (TS §31). */
const EXPORT_QUEUE = 8;
/**
 * V6.9 (D-908): added to a time asked for with `lateUs`, in microseconds. A file may round a frame's time up by a
 * part of a millisecond; with this the frame that starts at the time asked for is still "at or before" it.
 */
const LATE_SLACK_US = 500;
/**
 * V6.3 (TS §44.3, D-514; assumption, V6.3): the next run's decoder starts
 * this long before its join. Two joins closer than this start the second
 * run at the first swap (D-517's 1,500 ms density; TE-22 measures it).
 */
export const JOIN_LEAD_MS = 2_000;

/** What was thrown, as the failure of this file. The demuxer throws `{ code, detail }`. */
function asFailure(thrown: unknown): WorkerFailure {
  if (thrown instanceof WorkerFailure) {
    return thrown;
  }
  if (typeof thrown === "object" && thrown !== null && "detail" in thrown && typeof thrown.detail === "string") {
    return decodeFailure(thrown.detail);
  }
  return decodeFailure(thrown instanceof Error ? thrown.name : "Error");
}

/** One decoder on one file, and the frames it decoded that were not handed out, in the order of their time. */
type Run = {
  readonly path: string;
  frames: FrameDecoder;
  queue: VideoFrame[];
  /** The time last asked of this run (the file's time, µs) and how many frames to keep ahead of it. */
  wantUs: number;
  ahead: number;
  /** The decoder asked to start again while the session was held. */
  restartWhenFree: boolean;
};

/** The same join: the scene's joins are made again at every `setScene`. */
function sameJoin(a: Join, b: Join): boolean {
  return a.at === b.at && a.next === b.next;
}

export class VideoSource {
  readonly #info: ClipInfo;
  readonly #media: SourceMediaReader;
  /** The run frames are handed out from. */
  #run: Run;
  /** D-514: the run after the join ahead, started before it; at most one. */
  #next: { run: Run; join: Join } | undefined;
  /** The frame that was handed out last. */
  #shown: VideoFrame | null = null;
  /** `#shown` is from before a jump: still open for the loop that holds it, and not handed out again. */
  #shownIsOld = false;

  #failed: WorkerFailure | undefined;
  #closed = false;
  #waiters: (() => void)[] = [];

  /** A call that holds the session is waiting (`whileSessionHeld`): nothing may read the session now. */
  #sessionHeld = false;

  /** D-515: a join was crossed and no frame of the run after it was handed out yet; and the stalls since last asked. */
  #sinceJoin = false;
  #joinStalls = 0;

  constructor(demuxer: DemuxerHandle, info: ClipInfo, media?: SourceMediaReader) {
    this.#info = info;
    this.#media = media ?? {
      position: (t) => ({ path: "", at: t }),
      demuxerOf: () => demuxer,
      joins: () => [],
    };
    this.#run = this.#newRun(media === undefined ? "" : this.#media.position(0 as TimeMs).path);
  }

  /**
   * The latest decoded frame at or before `t`, or `null` while it is still
   * being decoded. Never waits. The frame stays this object's: do not close it.
   */
  frameAt(t: TimeMs, lateUs?: number): VideoFrame | null {
    const tUs = this.#locate(t, lateUs);
    this.#ask(tUs, PREVIEW_QUEUE);
    this.#ahead(t);
    const frame = this.#take(tUs);
    if (frame === null) {
      if (this.#sinceJoin) {
        this.#joinStalls += 1;
      }
    } else {
      this.#sinceJoin = false;
    }
    return frame;
  }

  /**
   * The frame of `t`: the latest at or before it, known to be the latest
   * because the one after it is decoded too, or the clip has ended. Waits for
   * the decoder; never returns the frame of an earlier time in its place. For
   * the export. The frame stays this object's: do not close it.
   */
  async frameAtBlocking(t: TimeMs, lateUs?: number): Promise<VideoFrame> {
    for (;;) {
      // The export waits for every frame: it starts no run ahead of a join.
      const tUs = this.#locate(t, lateUs);
      this.#closeNext();
      this.#ask(tUs, EXPORT_QUEUE);
      if (this.#run.frames.drained || this.#run.queue.some((frame) => frame.timestamp > tUs)) {
        // A clip whose first frame is after `t` starts with that frame.
        const frame = this.#take(tUs) ?? this.#takeFirst();
        if (frame === null) {
          throw decodeFailure("NoFrame");
        }
        return frame;
      }
      await new Promise<void>((resolve) => {
        this.#waiters.push(resolve);
      });
    }
  }

  /**
   * Starts decoding at the keyframe at or before `from`, before a frame of
   * it is asked for, and hands no frame out (v4implementation §15.3): a play
   * or a seek that follows finds its frames decoded. A failure is kept for
   * the next `frameAt` to throw.
   */
  prefetch(from: TimeMs, lateUs?: number): void {
    if (this.#closed || this.#failed !== undefined) {
      return;
    }
    try {
      this.#ask(this.#locate(from, lateUs), PREVIEW_QUEUE);
      this.#ahead(from);
    } catch (thrown) {
      this.#failed ??= asFailure(thrown);
    }
  }

  /**
   * V6.3 (D-515): the join stalls since the last call, and starts counting
   * again. Local only: the preview's stats and the development log.
   */
  takeJoinStalls(): number {
    const stalls = this.#joinStalls;
    this.#joinStalls = 0;
    return stalls;
  }

  /**
   * Runs `step`, a call that holds the session while it waits: `attach_canvas`
   * takes it mutably across an await. The decoder runs by itself, and reading
   * the session meanwhile would throw wasm-bindgen's "recursive use of an
   * object", which is no decode failure and would end the clip's preview. So
   * nothing is fed until `step` is over, and feeding then goes on from where it
   * was. In a browser whose GPU is cold, attaching takes long enough for this
   * to be the usual case.
   */
  async whileSessionHeld<T>(step: () => Promise<T>): Promise<T> {
    this.#sessionHeld = true;
    try {
      return await step();
    } finally {
      this.#sessionHeld = false;
      this.#resume();
    }
  }

  /** What had to wait for the session. A failure is kept for the next call that asks for a frame. */
  #resume(): void {
    if (this.#closed || this.#failed !== undefined) {
      return;
    }
    try {
      for (const run of this.#runs()) {
        if (run.restartWhenFree) {
          run.restartWhenFree = false;
          this.#restart(run, run.wantUs);
        }
        run.frames.feed();
      }
    } catch (thrown) {
      this.#fail(thrown);
    }
    this.#wake();
  }

  /**
   * Decoding starts again at the clip's first frame. `#ask` takes a time less
   * than 100 ms back for the clock stepping back, not a jump, and would then
   * hand out a later frame in place of the first: so an export, which needs
   * every frame from the first, says so. A failure is kept for the next ask.
   */
  rewind(): void {
    if (this.#closed || this.#failed !== undefined) {
      return;
    }
    try {
      this.#closeNext();
      const first = this.#media.position(0 as TimeMs);
      if (first.path !== this.#run.path) {
        this.#switchTo(first.path);
      }
      this.#run.wantUs = first.at * 1000;
      this.#restart(this.#run, this.#run.wantUs);
    } catch (thrown) {
      this.#fail(thrown);
    }
  }

  /** Closes every frame this object holds, the one handed out last too, and the decoders. */
  close(): void {
    if (this.#closed) {
      return;
    }
    this.#closed = true;
    this.#closeNext();
    this.#dropQueue(this.#run);
    if (this.#shown !== null) {
      this.#release(this.#shown);
      this.#shown = null;
    }
    this.#run.frames.close();
    this.#wake();
  }

  /** The runs that exist: the one frames are handed out from, and the next one. */
  #runs(): Run[] {
    return this.#next === undefined ? [this.#run] : [this.#run, this.#next.run];
  }

  /** A run on `path`, not started: its decoder is made when it starts. */
  #newRun(path: string): Run {
    const run: Run = {
      path,
      queue: [],
      wantUs: 0,
      ahead: PREVIEW_QUEUE,
      restartWhenFree: false,
      // Set just below: the decoder's sink needs the run.
      frames: undefined as unknown as FrameDecoder,
    };
    run.frames = new FrameDecoder(this.#media.demuxerOf(path), this.#info, {
      opened: () => {
        liveFrames.count += 1;
      },
      keep: (frame) => {
        this.#keep(run, frame);
      },
      release: (frame) => {
        this.#release(frame);
      },
      wake: () => {
        this.#wake();
      },
      fail: (thrown) => {
        this.#fail(thrown);
      },
      failed: () => this.#failed !== undefined,
      wantsMore: () => this.#framesAhead(run) < run.ahead,
      sessionHeld: () => this.#sessionHeld,
      startAgain: () => {
        if (this.#sessionHeld) {
          run.restartWhenFree = true;
          return;
        }
        try {
          this.#restart(run, run.wantUs);
          run.frames.feed();
        } catch (thrown) {
          this.#fail(thrown);
        }
      },
    });
    return run;
  }

  /**
   * Where `t` is read: its file's time in µs. Swaps to the next run when `t`
   * is past its join, and moves to another file when `t` is in one and no
   * run is ready there.
   */
  #locate(t: TimeMs, lateUs?: number): number {
    if (this.#closed) {
      throw decodeFailure("Closed");
    }
    if (this.#failed !== undefined) {
      throw this.#failed;
    }
    try {
      const position = this.#media.position(t);
      const next = this.#next;
      if (next !== undefined && t >= next.join.next && position.path === next.run.path) {
        this.#swap(next.run);
      } else if (position.path !== this.#run.path) {
        this.#switchTo(position.path);
      }
      // V6.9 (D-908): with `lateUs`, the output frame's exact time, and 500 µs for a file that rounds a frame's time up.
      return lateUs === undefined ? position.at * 1000 : position.at * 1000 + lateUs + LATE_SLACK_US;
    } catch (thrown) {
      this.#failed ??= asFailure(thrown);
      throw this.#failed;
    }
  }

  /** After the run of `t` is served: the run of the join ahead (D-514). A failure is this ask's. */
  #ahead(t: TimeMs): void {
    try {
      this.#prepareNext(t);
    } catch (thrown) {
      this.#failed ??= asFailure(thrown);
      throw this.#failed;
    }
  }

  /** D-514: the run after the join `t` is within `JOIN_LEAD_MS` of, started at its keyframe; any other is closed. */
  #prepareNext(t: TimeMs): void {
    const join = this.#media.joins().find((j) => t < j.next && t >= j.at - JOIN_LEAD_MS);
    if (join === undefined) {
      this.#closeNext();
      return;
    }
    const next = this.#next;
    if (next !== undefined && sameJoin(next.join, join)) {
      next.run.frames.feed();
      return;
    }
    this.#closeNext();
    const after = this.#media.position(join.next);
    const run = this.#newRun(after.path);
    run.wantUs = after.at * 1000;
    this.#next = { run, join };
    run.frames.start(run.wantUs);
    run.frames.feed();
  }

  /** Frames are handed out from `next` from now on; the run before it is closed (D-514). */
  #swap(next: Run): void {
    this.#next = undefined;
    this.#dropQueue(this.#run);
    this.#run.frames.close();
    this.#shownIsOld = this.#shown !== null;
    this.#run = next;
    this.#sinceJoin = true;
  }

  /** `t` is in another file and no run is ready there: a run on it, started by the next ask. */
  #switchTo(path: string): void {
    this.#closeNext();
    this.#dropQueue(this.#run);
    this.#run.frames.close();
    this.#shownIsOld = this.#shown !== null;
    this.#run = this.#newRun(path);
    this.#sinceJoin = true;
  }

  #closeNext(): void {
    const next = this.#next;
    if (next === undefined) {
      return;
    }
    this.#next = undefined;
    this.#dropQueue(next.run);
    next.run.frames.close();
  }

  #release(frame: VideoFrame): void {
    frame.close();
    liveFrames.count -= 1;
  }

  #dropQueue(run: Run): void {
    for (const frame of run.queue) {
      this.#release(frame);
    }
    run.queue = [];
  }

  #wake(): void {
    const waiters = this.#waiters;
    this.#waiters = [];
    for (const resolve of waiters) {
      resolve();
    }
  }

  #fail(thrown: unknown): void {
    this.#failed ??= asFailure(thrown);
    this.#wake();
  }

  /** Notes what is asked for, starts decoding somewhere else when the time jumped, and feeds the decoders. */
  #ask(tUs: number, ahead: number): void {
    if (this.#closed) {
      throw decodeFailure("Closed");
    }
    if (this.#failed !== undefined) {
      throw this.#failed;
    }
    const run = this.#run;
    run.wantUs = tUs;
    run.ahead = ahead;
    // Of the frames at or before the time asked for, only the latest can be
    // shown: the others are closed now, not when the next frame arrives. A
    // decoder gives out a frame only while it has one free (it has a few),
    // so after a seek forward the next frame would otherwise never come.
    this.#dropDue(run);
    try {
      // The time of the oldest frame that is still held, if any: a time
      // before it is a jump back (`FrameDecoder.jumped`).
      const held = this.#shown !== null && !this.#shownIsOld ? this.#shown.timestamp : run.queue[0]?.timestamp;
      if (run.frames.jumped(tUs, held)) {
        this.#restart(run, tUs);
      }
      run.frames.feed();
      this.#next?.run.frames.feed();
    } catch (thrown) {
      this.#failed ??= asFailure(thrown);
      throw this.#failed;
    }
  }

  /** Decoding of `run` starts again at the keyframe at or before `tUs`. What was decoded for another place is closed. */
  #restart(run: Run, tUs: number): void {
    run.frames.stop();
    this.#dropQueue(run);
    if (run === this.#run) {
      this.#shownIsOld = this.#shown !== null;
    }
    run.frames.start(tUs);
  }

  #framesAhead(run: Run): number {
    return run.queue.reduce((count, frame) => count + (frame.timestamp > run.wantUs ? 1 : 0), 0);
  }

  /** Puts a decoded frame in its place. Of the frames at or before the time asked for, only the latest is kept. */
  #keep(run: Run, frame: VideoFrame): void {
    const after = run.queue.findIndex((queued) => queued.timestamp > frame.timestamp);
    run.queue.splice(after === -1 ? run.queue.length : after, 0, frame);
    this.#dropDue(run);
  }

  /** Closes the queued frames at or before the time asked for, all but the latest of them. */
  #dropDue(run: Run): void {
    const due = run.queue.filter((queued) => queued.timestamp <= run.wantUs).length;
    for (const old of run.queue.splice(0, Math.max(0, due - 1))) {
      this.#release(old);
    }
  }

  /** Hands out the latest frame at or before `tUs`, closing the ones before it; or the one handed out last, if it still is that frame. */
  #take(tUs: number): VideoFrame | null {
    const run = this.#run;
    const due = run.queue.filter((frame) => frame.timestamp <= tUs).length;
    if (due > 0) {
      const taken = run.queue.splice(0, due);
      const chosen = taken.pop();
      for (const old of taken) {
        this.#release(old);
      }
      if (chosen !== undefined) {
        return this.#show(chosen);
      }
    }
    return this.#shown !== null && !this.#shownIsOld && this.#shown.timestamp <= tUs ? this.#shown : null;
  }

  /** Hands out the earliest decoded frame, when none is at or before the time asked for. */
  #takeFirst(): VideoFrame | null {
    const first = this.#run.queue.shift();
    return first === undefined ? null : this.#show(first);
  }

  #show(frame: VideoFrame): VideoFrame {
    if (this.#shown !== null) {
      this.#release(this.#shown);
    }
    this.#shown = frame;
    this.#shownIsOld = false;
    return frame;
  }
}
