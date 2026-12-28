// V6.11 (P585; D-1173, D-1178, D-1179, §6.9): the frame a new background is made in. While its `work` runs, and while
// the short is opened again after it, nothing can change the short, no second heavy thing starts, no second tab touches
// its files, and every way out ends it. Whatever happens in between, everything that was taken is given back.

import { FEATURES } from "../config/features";
import type { ClipId } from "../gen/domain";
import { markRunning, sweepHeld, unmarkRunning, whileRoomHeld } from "../persistence/room-files";
import { holdAwake, showProgressInTitle } from "../platform/wake-lock";
import { type Bake, setBake, stopBake, useBackgroundStore } from "../state/background-store";
import { forBake } from "../state/blockers";
import { useClipStore } from "../state/clip-store";
import { usePreviewStore } from "../state/preview-store";
import { pool, whenFree } from "../workers/pool";
import { keepLocked, lockForExport, type Opened, swapSession, unlockAfterExport } from "./control-preview";
import { settled } from "./review-update";

/** Cancel, and any way out of the editor. */
export const endBake = stopBake;

/** The clip is on the page, whole, and nothing of it has failed. */
function isReady(clipId: ClipId): boolean {
  const clip = useClipStore.getState();
  return clip.clipId === clipId && clip.status === "ready" && clip.failure === undefined;
}

/** The same, or a change of it is being drawn: `changesDone` waits for that. */
function isSoonReady(clipId: ClipId): boolean {
  return isReady(clipId) || (useClipStore.getState().clipId === clipId && useClipStore.getState().status === "updating");
}

/** The last change of the short, and the brand's last colour, are drawn and kept. */
export async function changesDone(): Promise<void> {
  await settled();
  if (FEATURES.brand_kit) {
    await import("./apply-brand").then(({ brandSettled }) => brandSettled()).catch(() => undefined);
    await settled();
  }
}

/** A session that was just opened still draws, and on a busy computer longer than one `whenFree` waits. */
async function closeSession(): Promise<void> {
  const close = () => whenFree(() => pool.render.closeSession());
  await close().catch(close).catch(close);
}

/** What stands while `work` runs: the mark of a running bake (another room put on the short is none: nothing of it can be left unfinished), the screen awake, the question on closing the tab, the per cent in its title. */
async function guarded<T>(clipId: ClipId, work: () => Promise<T>): Promise<T> {
  const { title } = document;
  const ask = (event: BeforeUnloadEvent): void => event.preventDefault();
  const untitled = useBackgroundStore.subscribe(({ bake }) => {
    if (bake !== null && bake.total > 0) {
      showProgressInTitle((100 * bake.done) / bake.total, title);
    }
  });
  const awake = holdAwake(() => undefined);
  window.addEventListener("beforeunload", ask);
  try {
    // D-1217. Nobody waits for the answer, and it changes nothing.
    void navigator.storage.persist().catch(() => undefined);
    await sweepHeld(clipId);
    if (useBackgroundStore.getState().bake?.stage !== "swap") {
      await markRunning(clipId);
    }
    return await work();
  } finally {
    untitled();
    showProgressInTitle(null, title);
    awake.release();
    window.removeEventListener("beforeunload", ask);
    await unmarkRunning(clipId).catch(() => undefined);
  }
}

type Held<T> = { done: T; opened: Opened } | "busy" | "cancelled";

/** The short closed, the work, and what came of it. */
async function closedFor<T>(clipId: ClipId, work: (signal: AbortSignal) => Promise<T>, signal: AbortSignal): Promise<{ done: T } | { thrown: unknown } | "busy" | "cancelled"> {
  try {
    await closeSession();
  } catch {
    return "busy";
  }
  if (signal.aborted) {
    return "cancelled";
  }
  try {
    return { done: await guarded(clipId, () => work(signal)) };
  } catch (thrown) {
    return signal.aborted ? "cancelled" : { thrown };
  }
}

async function held<T>(clipId: ClipId, work: (signal: AbortSignal) => Promise<T>, signal: AbortSignal): Promise<Held<T>> {
  // The face-finding pass reads the same files; it goes on at the next opening.
  await pool.cancel("vision");
  // Changes made since: one that still stood in the line when the lock comes would not be taken (P595).
  await settled();
  await lockForExport();
  const letGo = keepLocked();
  try {
    // A change that began while the lock was being taken (4H-6).
    await settled();
    if (!isReady(clipId)) {
      return "busy";
    }
    const run = await closedFor(clipId, work, signal);
    await settled();
    const { clipId: now, status } = useClipStore.getState();
    // `swapSession` holds the lock itself, until the short is there.
    letGo();
    const opened = now === clipId && status === "ready" ? await swapSession() : "another";
    if (run === "busy" || run === "cancelled") {
      return run;
    }
    if ("thrown" in run) {
      throw run.thrown;
    }
    return { ...run, opened };
  } finally {
    letGo();
    if (usePreviewStore.getState().status === "locked") {
      unlockAfterExport();
    }
  }
}

/**
 * `work` with the short closed and everything else waiting; then the short is open again, with whatever its record now
 * names. `"busy"`: it did not begin, here or in another tab something is in the way. `"cancelled"`: ended before there
 * was a result; a work that answers by itself that it was stopped is done. Rejects only with what `work` rejects with.
 * `stage`: what it begins with.
 */
export async function heldWhile<T>(clipId: ClipId, work: (signal: AbortSignal) => Promise<T>, stage: Bake["stage"] = "cut"): Promise<Held<T>> {
  if (useBackgroundStore.getState().bake !== null || forBake() !== null || !isSoonReady(clipId)) {
    return "busy";
  }
  const stop = new AbortController();
  // From here on nothing else begins (`blockers.ts`).
  setBake({ clipId, stage, done: 0, total: 0, end: () => stop.abort() });
  try {
    await changesDone();
    if (stop.signal.aborted) {
      return "cancelled";
    }
    if (!isReady(clipId)) {
      return "busy";
    }
    const run = await whileRoomHeld(clipId, () => held(clipId, work, stop.signal));
    return run === "taken" ? "busy" : run;
  } finally {
    setBake(null);
  }
}
