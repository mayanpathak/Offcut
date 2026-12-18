// V6.5 (v6.5implementation D-641, D-643, §6, §11): the vision pass of one
// clip, beside its plan. `processPrepared` starts it before anything else, so
// it runs through the levels, the detection and the wait for the plan, and
// reads `ready()` when the scene is set: a path that is there is given to the
// scene, and one that is not is waited for by nobody.
//
// A path that comes later is stored (`clips/<clipId>/frame.json`) and applied
// at once only when the clip is on screen, is not being exported and the
// person has changed nothing; otherwise it is the clip's at its next open. A
// short the queue prepares in the background is never touched again by a late
// path: its pass finishes inside its budget, also after its job, its file
// says `late`, and its row that its poster was drawn before it.
//
// P280a (CP 1's questions 7 and 8): a pass whose budget ended before the path
// was whole (`partial`: a source with a keyframe every few seconds) is read
// again, unhurried, where nobody waits for it: the clip or the opened short
// on screen once it is ready (`finish`), and a list's other shorts once the
// list is ready (`finishStored`, called by `frame-existing.ts`). The file
// then says `finished`, and the clip is not read a third time.
//
// Nothing here is a failure of the clip. A model that cannot be loaded, a
// worker that fails, a cancel, a device that refuses the file: the clip is
// framed as before V6.5. With `vision` off (or the development hook
// `visionOff`), `startFraming` answers a pass that is over, with nothing, and
// touches nothing: no worker, no file, no store.

import { DEV_HOOKS } from "../config/env";
import { FEATURES } from "../config/features";
import faceModel from "../config/models/face.json";
import type { ClipId, ClipInfo, EditPlan, FrameKey } from "../gen/domain";
// V6.6b (QT6): the clip's record, for the full read before an export.
import * as clipsRepo from "../persistence/clips-repo";
import * as frameStore from "../persistence/frame-store";
import * as opfs from "../persistence/opfs";
import * as shortsRepo from "../persistence/shorts-repo";
import * as textStore from "../persistence/text-store";
import { setFrame, useClipStore } from "../state/clip-store";
import { useExportStore } from "../state/export-store";
import { useCatalog2Store } from "../state/plan-store";
import { useShortsStore } from "../state/shorts-store";
import { useVisionStore } from "../state/vision-store";
import { pool, whenFree } from "../workers/pool";
import type { FrameRead, ShortMedia } from "../workers/protocol";
// V6.6b (D-673): the edit as this build draws it.
import { drawnEdit } from "./look-defaults";

/**
 * The pass's budget (D-630): TE-37 measured 3.0 s as the most that leaves a
 * short's readiness and the queue's pace where they are (plan §2.5, "As
 * measured (P272)"). What the budget does not reach is not refined.
 */
export const VISION_BUDGET_MS = 3000;

/**
 * The budget of the finishing pass (P279; assumption, TE-39). A source with a
 * keyframe only every few seconds has one stretch refined inside
 * `VISION_BUDGET_MS`; the clip on screen is then read again, unhurried, once
 * it is ready, and the fuller path is a late path under D-641's rule (plan
 * §8, "As measured (P272)": the choice the plan names for a speaker who
 * moves). About 1.5 s of work a stretch of 5 s on D1.
 */
export const VISION_FINISH_MS = 20_000;
/**
 * P280a: a longer clip gets longer, half its own length, up to this. Measured on the product (D1, a
 * keyframe every 5 s): nine shorts of a two-camera podcast were read again in 112 s, about a fifth of
 * their length each, and the one of them that 20 s did not cover stayed `partial`.
 */
export const VISION_FINISH_MAX_MS = 120_000;

/** The finishing pass's budget for a clip: `VISION_FINISH_MS` at least, half the clip's length, `VISION_FINISH_MAX_MS` at most. */
export function finishBudget(clipInfo: ClipInfo): number {
  return Math.min(VISION_FINISH_MAX_MS, Math.max(VISION_FINISH_MS, Math.round(clipInfo.duration / 2)));
}

/** The development hook `visionOff` writes it in the tab's session, so it survives a reload. */
export const VISION_OFF_KEY = "offcut.dev.visionOff";

export function setVisionOff(): void {
  sessionStorage.setItem(VISION_OFF_KEY, "1");
}

function visionOffInSession(): boolean {
  try {
    return sessionStorage.getItem(VISION_OFF_KEY) === "1";
  } catch {
    return false;
  }
}

/** Whether this build frames clips, and the development hook has not said otherwise (read only where `DEV_HOOKS` holds). */
export function visionOn(): boolean {
  return FEATURES.vision === true && !(DEV_HOOKS && visionOffInSession());
}

/**
 * What a pass reads. `mode`: a clip on screen (the default); `"background"`, a
 * short the queue prepares while nobody watches it; `"opened"`, a prepared
 * short opened from the list, whose stored path is read and no pass is run.
 */
export type FramedMedia = { clipInfo: ClipInfo; short?: ShortMedia; mode?: "clip" | "background" | "opened" };

export type Framing = {
  /** The path's keys if the pass has ended with any; `undefined` while it runs, and when it found nothing to follow. */
  ready(): FrameKey[] | undefined;
  /** Resolves when the pass has ended, however it ended. Never rejects. */
  whenDone: Promise<FrameKey[] | undefined>;
  /** The clip's scene has been set, with `ready()` as it was then: a path that comes after this is late. */
  sceneSet(): void;
  /** The job that started the pass has ended. A failed job's pass is stopped; any other finishes inside its budget, and its path is then a late one. */
  jobEnded(ok: boolean): void;
};

/** With `vision` off: a pass that is over, with nothing. */
const OFF: Framing = {
  ready: () => undefined,
  whenDone: Promise.resolve(undefined),
  sceneSet: () => undefined,
  jobEnded: () => undefined,
};

const MODEL = { modelId: faceModel.modelId, path: faceModel.path, bytes: faceModel.bytes, sha256: faceModel.sha256 };

/**
 * The worker's model fetched and checked and its session made, ahead of the
 * first pass (§11): when a long job starts, and when a clip is accepted. One
 * call; nothing waits for it and its failure is nobody's. P286 (D-647):
 * while the worker says the files are fetched for the first time, the
 * vision store says so, for the one-line note; it is taken back when the
 * call ends, however it ends.
 */
export function warmVision(): void {
  if (!visionOn()) {
    return;
  }
  const note = useVisionStore.getState();
  void pool.vision
    .warm({ model: MODEL }, { onProgress: () => note.setFirstRun(true) })
    .catch(() => undefined)
    .finally(() => note.setFirstRun(false));
}

/**
 * What the pass decodes: a clip's one source file, whole; a short's parts in
 * play order, each from the part file that holds it (the rule of
 * `prepare-short.ts` `regionsOf`), with the joins between them.
 */
export function readsOf(clipId: ClipId, media: FramedMedia): { files: FrameRead[]; joins: number[] } {
  const short = media.short;
  if (short === undefined) {
    return { files: [{ path: opfs.paths.clipSource(clipId), startsAt: 0, fromMs: 0, toMs: media.clipInfo.duration, at: 0 }], joins: [] };
  }
  const files: FrameRead[] = [];
  const joins: number[] = [];
  let at = 0;
  for (const part of short.assembly.parts) {
    const file = short.partFiles.find((f) => f.covers.start <= part.src.start && part.src.end <= f.covers.end);
    if (file === undefined) {
      // The session's own check names this failure; the pass just has nothing to read.
      return { files: [], joins: [] };
    }
    if (at > 0) {
      joins.push(at);
    }
    files.push({ path: file.path, startsAt: file.starts_at, fromMs: part.src.start, toMs: part.src.end, at });
    at += part.src.end - part.src.start;
  }
  return { files, joins };
}

/** One pass at a time: the worker takes one job, and a clip's pass waits for the one before it. */
let line: Promise<unknown> = Promise.resolve();

/** Stops the finishing pass in flight, if there is one: it has the lowest priority there is. */
let haltFinishing: (() => void) | undefined;
/** How many passes have been asked for: a finishing pass that waited in line does not start once another was. */
let asked = 0;

const exportingNow = (): boolean => !["idle", "done", "failed"].includes(useExportStore.getState().status);

const onScreen = (clipId: ClipId): boolean => {
  const clip = useClipStore.getState();
  return clip.clipId === clipId && clip.status === "ready";
};

type Pass = { keys: FrameKey[]; outcome: "ok" | "partial" | "none"; found: number[] };

/** The pass itself: `undefined` when it did not run to its end (no model, a cancel, a failure). */
async function pass(
  clipId: ClipId,
  media: FramedMedia,
  budgetMs: number,
  stopped: () => boolean,
  running: (on: boolean) => void,
): Promise<Pass | undefined> {
  const { files, joins } = readsOf(clipId, media);
  if (files.length === 0 || stopped()) {
    return undefined;
  }
  running(true);
  try {
    const warm = await pool.vision.warm({ model: MODEL });
    if ("cancelled" in warm || !warm.ready || stopped()) {
      return undefined;
    }
    // V6.6b (QT2): a build with `finished_look` asks the look's entry (the clip's one speaker's window);
    // without the look the call is the one of before, member for member.
    const ask = { files, clipInfo: media.clipInfo, joins, budgetMs };
    const framed = lookRead() ? await pool.vision.frameClipLook(ask) : await pool.vision.frameClip(ask);
    if ("cancelled" in framed || stopped()) {
      return undefined;
    }
    // V6.7 part T (P361, F3): the look's pass gives the clip's cut above its burnt-in subtitles, kept
    // beside its path before any scene is set with that path (the render worker reads it there).
    if (lookRead()) {
      await textStore.writeTop(clipId, textStore.topOf(framed));
    }
    return { keys: framed.keys, outcome: framed.outcome, found: framed.found };
  } catch {
    return undefined;
  } finally {
    running(false);
  }
}

/**
 * P280a: a prepared short whose stored path ended `partial`, read again with `VISION_FINISH_MS` while
 * nothing else wants the worker, and stored as `late` and `finished` with its row's poster marked.
 * `idle` is the caller's rule for "nobody is at work" (no short open, no queue, the same list): the
 * pass does not start, and is stopped in its worker, when it no longer holds, when a pass is asked
 * for, when an export starts, or at `signal`. "finished": the file is written (the short is not read
 * again); "halted": something else came first, and the short is as it was; "left": nothing to store.
 */
export function finishStored(clipId: ClipId, media: FramedMedia, signal: AbortSignal, idle: () => boolean): Promise<"finished" | "halted" | "left"> {
  if (!visionOn()) {
    return Promise.resolve("left");
  }
  const since = asked;
  const job = line.then(async (): Promise<"finished" | "halted" | "left"> => {
    if (signal.aborted || asked !== since || !idle() || exportingNow()) {
      return "halted";
    }
    let halted = false;
    let reading = false;
    const halt = (): void => {
      if (halted) {
        return;
      }
      halted = true;
      if (reading) {
        void pool.cancel("vision");
      }
    };
    haltFinishing = halt;
    const offExport = useExportStore.subscribe(() => {
      if (exportingNow()) {
        halt();
      }
    });
    const offClip = useClipStore.subscribe(() => {
      if (!idle()) {
        halt();
      }
    });
    const offShorts = useShortsStore.subscribe(() => {
      if (!idle()) {
        halt();
      }
    });
    signal.addEventListener("abort", halt, { once: true });
    try {
      const more = await pass(
        clipId,
        media,
        finishBudget(media.clipInfo),
        () => halted,
        (on) => {
          reading = on;
        },
      );
      if (halted) {
        return "halted";
      }
      if (more === undefined) {
        return "left";
      }
      // Stored whatever it found: the short was read with all the time it needs, and is not read again.
      const kept = await frameStore.write(clipId, { keys: more.keys, outcome: more.outcome, found: more.found, late: true, finished: true });
      if (!kept) {
        return "left";
      }
      if (more.keys.length > 0) {
        await markPosterStale(clipId);
      }
      return "finished";
    } finally {
      offExport();
      offClip();
      offShorts();
      signal.removeEventListener("abort", halt);
      if (haltFinishing === halt) {
        haltFinishing = undefined;
      }
    }
  });
  // The line never breaks.
  const settledJob = job.catch((): "left" => "left");
  line = settledJob;
  return settledJob;
}

/**
 * V6.6b (QT6): whether this page's clips get the look's read (`frameClipLook`, and an export that waits for it):
 * on a build with `finished_look`, but for a clip the development hook `startAsCatalog2` starts as a build without
 * the flag does (v6.6bimplementation §15.1 (3): the identity proof's clip uses nothing of the release, its framing
 * included). No person can reach that hook, so with the flag every clip is read the look's way.
 */
function lookRead(): boolean {
  return FEATURES.finished_look === true && !useCatalog2Store.getState().catalog2;
}

/**
 * V6.6b (QT6; the founder, 2026-12-11: "no frame which is out of focus and no speaker is there", and an export
 * with the look on first finishes the full read). Called by `startExport` only, and only on a build with
 * `finished_look`: a clip whose stored path its budget left `partial` and nobody has read again is read now, with
 * `finishBudget`, ahead of any pass that only makes a path finer; and the clip on screen then takes its stored
 * path: the worker's scene is set with it, then the store's `frame` (the export draws that scene, and its key
 * holds that `frame`). A clip whose crop the person moved by hand is left as they saw it: nothing is read and
 * nothing is set. `signal` is the export's: its abort stops the read. Never fails and never stops an export: with
 * no model, a worker that fails, a scene that cannot be set or a cancel, the clip is exported with the path it has.
 */
export async function readWholeForExport(clipId: ClipId, signal: AbortSignal): Promise<void> {
  if (!visionOn() || !lookRead()) {
    return;
  }
  // Nothing here is a failure of the export.
  await wholeRead(clipId, signal).catch(() => undefined);
  held = undefined;
}

/**
 * V6.6b (QT6): the clip an export under the look is about to wait for. Its own finishing pass, where one runs
 * (the short was opened a moment ago), is then not stopped by that export: `readWholeForExport` waits for it
 * and reads nothing twice. Never set without `finished_look`, so without it an export halts every pass (P280a).
 */
let held: ClipId | undefined;

/** Called by `startExport` before its export is in the store, and only on a build with `finished_look`. */
export function holdReadForExport(clipId: ClipId): void {
  held = visionOn() && lookRead() ? clipId : undefined;
}

/** `readWholeForExport`'s work. What it throws is dropped by its caller. */
async function wholeRead(clipId: ClipId, signal: AbortSignal): Promise<void> {
  const shown = useClipStore.getState();
  if (shown.clipId === clipId && shown.edit.crop_offset !== 0) {
    // The person moved the crop by hand, on the path they saw: that is what is exported (D-641's rule, kept).
    return;
  }
  if (held === clipId && !signal.aborted) {
    // Whatever is in the line: the clip's own finishing pass (not halted), or passes that end at once.
    const gone = new Promise<void>((resolve) => {
      signal.addEventListener("abort", () => resolve(), { once: true });
    });
    await Promise.race([line.catch(() => undefined), gone]);
  }
  let stored = await frameStore.read(clipId);
  if (stored !== undefined && stored.outcome === "partial" && stored.finished !== true && !signal.aborted) {
    const record = await clipsRepo.get(clipId).catch(() => undefined);
    if (record !== undefined) {
      const short = record.short;
      const media: FramedMedia = { clipInfo: record.clipInfo, ...(short !== undefined && { short: { assembly: short.assembly, partFiles: short.partFiles } }) };
      // A pass that is asked for comes before one that only makes a path finer.
      asked += 1;
      haltFinishing?.();
      let reading = false;
      const stop = (): void => {
        if (reading) {
          void pool.cancel("vision");
        }
      };
      signal.addEventListener("abort", stop, { once: true });
      const job = line.then(() =>
        pass(
          clipId,
          media,
          finishBudget(record.clipInfo),
          () => signal.aborted,
          (on) => {
            reading = on;
          },
        ),
      );
      // The line never breaks.
      const more = await (line = job.catch(() => undefined)).then(
        (done) => done,
        () => undefined,
      );
      signal.removeEventListener("abort", stop);
      if (more !== undefined && !signal.aborted) {
        // Read with all the time it needs: with nothing to follow the first pass's path stays, and the clip is not read again.
        const next = more.keys.length > 0 ? { keys: more.keys, outcome: more.outcome, found: more.found, late: true, finished: true } : { ...stored, finished: true };
        if (await frameStore.write(clipId, next)) {
          stored = next;
        }
      }
    }
  }
  const clip = useClipStore.getState();
  const { transcript, plan, timeMap, edit } = clip;
  if (stored === undefined || stored.keys.length === 0 || clip.clipId !== clipId || signal.aborted || JSON.stringify(clip.frame ?? []) === JSON.stringify(stored.keys)) {
    return;
  }
  if (transcript === undefined || plan === undefined || timeMap === undefined) {
    return;
  }
  // The export draws the worker's scene (its key holds the store's `frame`): the scene first, then the store, as `applyLate`.
  const keys = stored.keys;
  const applied = clip.cuts === undefined ? {} : { appliedCuts: [...clip.cuts.applied] };
  const report = await whenFree(() => pool.render.setScene({ transcript, plan, edit: drawnEdit(edit), timeMap, profile: "preview", ...applied, frame: keys }));
  if (!("cancelled" in report) && useClipStore.getState().clipId === clipId) {
    setFrame(keys);
  }
}

/** The state of the clip's edit when its scene was set: a late path is applied only while it still holds. */
type Snapshot = { edit: string; plan: EditPlan | undefined };

function snapshot(): Snapshot {
  const { edit, plan } = useClipStore.getState();
  return { edit: JSON.stringify(edit), plan };
}

/** Resolves when `clipId` is no longer being prepared on screen: ready, failed, or another clip's turn. */
function settled(clipId: ClipId): Promise<void> {
  const over = (): boolean => {
    const clip = useClipStore.getState();
    return clip.clipId !== clipId || clip.status !== "processing";
  };
  return new Promise((resolve) => {
    if (over()) {
      resolve();
      return;
    }
    const stop = useClipStore.subscribe(() => {
      if (over()) {
        stop();
        resolve();
      }
    });
  });
}

/**
 * D-641: a late path of the clip on screen is applied at once only when the
 * clip is still that clip and ready, no export runs, and the person has
 * changed nothing since its scene was set. `inScene` is the path this pass
 * knows the scene to have (none, or its own earlier keys): a scene framed by
 * anything else is left alone. `false` when the path was left for the next
 * open; a scene that cannot be set leaves the clip as it is.
 */
async function applyLate(clipId: ClipId, keys: FrameKey[], before: Snapshot, inScene: readonly FrameKey[] | undefined): Promise<boolean> {
  await settled(clipId);
  const clip = useClipStore.getState();
  const { transcript, plan, timeMap, edit } = clip;
  if (!onScreen(clipId) || exportingNow() || clip.frame !== inScene) {
    return false;
  }
  if (transcript === undefined || plan === undefined || timeMap === undefined || plan !== before.plan || JSON.stringify(edit) !== before.edit) {
    return false;
  }
  try {
    const applied = clip.cuts === undefined ? {} : { appliedCuts: [...clip.cuts.applied] };
    const report = await whenFree(() => pool.render.setScene({ transcript, plan, edit: drawnEdit(edit), timeMap, profile: "preview", ...applied, frame: keys }));
    if ("cancelled" in report || useClipStore.getState().clipId !== clipId) {
      return false;
    }
    setFrame(keys);
    return true;
  } catch {
    return false;
  }
}

/** A background short's poster was drawn before its path came: its row says so (P286 redraws it). */
async function markPosterStale(clipId: ClipId): Promise<void> {
  const row = useShortsStore.getState().rows.find((r) => r.clipId === clipId);
  if (row !== undefined) {
    await shortsRepo.markPosterStale(row.sourceId, row.shortId).catch(() => undefined);
  }
}

/**
 * Starts the clip's pass (or, for an opened short, the read of its stored
 * path) and answers at once. `signal` is the job's: its abort stops the pass.
 */
export function startFraming(clipId: ClipId, media: FramedMedia, signal: AbortSignal): Framing {
  if (!visionOn()) {
    return OFF;
  }
  // A pass that is asked for comes before one that only makes a path finer.
  asked += 1;
  haltFinishing?.();
  const mode = media.mode ?? "clip";
  let keys: FrameKey[] | undefined;
  let stopped = signal.aborted;
  let running = false;
  /** The clip's edit when its scene was set, and whether the pass had given nothing by then. */
  let before: Snapshot | undefined;
  let late = false;
  /** The keys this pass knows the scene to be built with. */
  let inScene: FrameKey[] | undefined;
  const stop = (): void => {
    if (stopped) {
      return;
    }
    stopped = true;
    if (running) {
      void pool.cancel("vision");
    }
  };
  signal.addEventListener("abort", stop, { once: true });

  const work = async (): Promise<FrameKey[] | undefined> => {
    if (mode === "opened") {
      // A prepared short's own file: read, never made here (D-585: an opened short writes nothing).
      const stored = await frameStore.read(clipId);
      keys = stored !== undefined && stored.keys.length > 0 && !stopped ? stored.keys : undefined;
      if (stored?.outcome === "partial" && stored.finished !== true && !stopped) {
        // P280a: its budget ended before the path was whole, and the list has not read it again yet:
        // the short the person is looking at is read again here, after everything else.
        const since = asked;
        line = line.then(() => finish(since)).catch(() => undefined);
      }
      return keys;
    }
    const done = await pass(
      clipId,
      media,
      VISION_BUDGET_MS,
      () => stopped,
      (on) => {
        running = on;
      },
    );
    if (done === undefined || stopped) {
      return undefined;
    }
    if (!late && done.keys.length > 0) {
      // In time: the scene that is set from now on takes it, also while its file is written.
      keys = done.keys;
    }
    // A path with no key is kept too: the pass ran, and found nothing to follow.
    const kept = await frameStore.write(clipId, { keys: done.keys, outcome: done.outcome, found: done.found, ...(late && { late: true }) });
    if (done.outcome === "partial" && mode === "clip" && !stopped) {
      // The budget ended before the path was whole: the clip on screen is read again, after everything else.
      const since = asked;
      line = line.then(() => finish(since)).catch(() => undefined);
    }
    if (done.keys.length === 0 || stopped) {
      return keys;
    }
    keys = done.keys;
    if (late && kept) {
      if (mode === "background") {
        await markPosterStale(clipId);
      } else if (before !== undefined && (await applyLate(clipId, done.keys, before, undefined))) {
        inScene = done.keys;
      }
    }
    return keys;
  };

  /**
   * The finishing pass (`VISION_FINISH_MS`): only for the clip on screen, once
   * it is ready, and only while nothing else wants the worker or the
   * processor: a new pass, an export, a change by the person (a finer path
   * would not be applied any more), the clip leaving the screen or its job's
   * signal stops it, and then the path stays the one of the first pass.
   */
  const finish = async (since: number): Promise<void> => {
    await settled(clipId);
    if (stopped || asked !== since || !onScreen(clipId) || (exportingNow() && held !== clipId)) {
      return;
    }
    let halted = false;
    let reading = false;
    const halt = (): void => {
      if (halted) {
        return;
      }
      halted = true;
      if (reading) {
        void pool.cancel("vision");
      }
    };
    haltFinishing = halt;
    const offExport = useExportStore.subscribe(() => {
      // V6.6b (QT6): `held` is the clip an export under the look waits for (`holdReadForExport`); never set without the look.
      if (exportingNow() && held !== clipId) {
        halt();
      }
    });
    const offClip = useClipStore.subscribe(() => {
      if (!onScreen(clipId)) {
        halt();
      }
    });
    signal.addEventListener("abort", halt, { once: true });
    try {
      const more = await pass(
        clipId,
        media,
        finishBudget(media.clipInfo),
        () => halted,
        (on) => {
          reading = on;
        },
      );
      if (more === undefined || halted) {
        return;
      }
      if (more.keys.length === 0) {
        // Read with all the time it needs, and nothing to follow: the first pass's path stays, and the clip is not read again.
        const first = await frameStore.read(clipId);
        if (first !== undefined) {
          await frameStore.write(clipId, { ...first, finished: true });
        }
        return;
      }
      const kept = await frameStore.write(clipId, { keys: more.keys, outcome: more.outcome, found: more.found, late: true, finished: true });
      if (kept && before !== undefined && (await applyLate(clipId, more.keys, before, inScene))) {
        inScene = more.keys;
      }
    } finally {
      offExport();
      offClip();
      signal.removeEventListener("abort", halt);
      if (haltFinishing === halt) {
        haltFinishing = undefined;
      }
    }
  };

  // The line never breaks: a pass that throws is a pass with nothing. An opened short's path is a
  // file to read, not a pass: it does not wait in the line (P280a: a finishing pass may be in it).
  const whenDone = (mode === "opened" ? Promise.resolve().then(work) : line.then(work)).catch(() => undefined);
  if (mode !== "opened") {
    line = whenDone;
  }
  void whenDone.finally(() => {
    signal.removeEventListener("abort", stop);
  });
  let over = false;
  void whenDone.then(() => {
    over = true;
  });

  return {
    ready: () => keys,
    whenDone,
    sceneSet: () => {
      before = snapshot();
      // What `ready()` gave is in the scene; a pass that has given nothing yet and still runs is late.
      inScene = keys;
      late = keys === undefined && !over;
    },
    jobEnded: (ok) => {
      // A job that ended well leaves its pass to finish inside its budget: what it gives is a late path.
      if (!over && !ok) {
        stop();
      }
    },
  };
}
