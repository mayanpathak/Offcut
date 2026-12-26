// V6.10 (P545, v6.10implementation D-1123, D-1129, D-1147, §6.5): the one place that moves the drawn brand to what
// the person set. The scene in the worker and an export's key both read `drawn`, so it moves only where neither is
// being made: while no clip is at work, or as a change of the open short, inside the editor's own queue. **A short
// the list prepares, or draws a poster of, is nobody's open short:** the clip store holds it and says `ready`, and
// a change made on it would stop the list. Whether the moment has come is asked inside the stores' own
// notifications, because the one between two shorts of the list lasts only a few reads.

import { changeKit } from "../persistence/brand-repo";
import { type BrandKit, type BrandState, type DrawnBrand, useBrandStore } from "../state/brand-store";
import { useClipStore } from "../state/clip-store";
import * as clipStore from "../state/clip-store";
import { useExportStore } from "../state/export-store";
import { usePreviewStore } from "../state/preview-store";
import { useShortsStore } from "../state/shorts-store";
import { pool } from "../workers/pool";
import { drawnOf } from "./brand-colors";
import { redrawPosters } from "./brand-posters";
import { undoFailedChange, update } from "./review-update";
import { resumeShorts } from "./run-source-pipeline";

export { drawnOf };

/** The wait after the last movement of a control, and after a control is left. */
export const MOVING_MS = 300;
export const LEFT_MS = 200;
/** A click on Export waits no longer than this. */
export const SETTLE_MS = 2000;

/** Thrown out of `update()` before it has begun anything: the clip it would change is no longer the open one. */
class NotTheOpenClip extends Error {}

const same = (a: BrandKit | DrawnBrand | null, b: BrandKit | DrawnBrand | null): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);

// ── Whose clip it is ─────────────────────────────────────────────────────────

/** The last clip that began as a short of the list: "Start over" empties the list before that clip has let go. */
let fromTheList: string | undefined;

function inTheList(clipId: string): boolean {
  return clipId === fromTheList || useShortsStore.getState().rows.some((row) => row.clipId === clipId);
}

/** The clip in the store is a short of the list that nobody has opened (D-1147), or has open no longer. */
function ofTheBackground(clipId: string): boolean {
  const { rows, open } = useShortsStore.getState();
  return inTheList(clipId) && !rows.some((row) => row.shortId === open && row.clipId === clipId);
}

/** An export runs, or a batch whose first short has begun: every file of a batch has the brand of its press. */
function exporting(): boolean {
  const { status } = useExportStore.getState();
  if (status !== "idle" && status !== "done" && status !== "failed") {
    return true;
  }
  const batch = useShortsStore.getState().exporting;
  if (batch === null || batch.phase === "confirm" || batch.phase === "done") {
    return false;
  }
  return batch.at > 1 || batch.done > 0 || batch.failed.length > 0 || useClipStore.getState().clipId !== undefined;
}

/** Where the brand can move now: nowhere yet ("busy"), at once ("free"), or as a change of the open clip, by its id. */
function place(): "busy" | "free" | { clipId: string } {
  const { status, clipId, transcript, plan, timeMap } = useClipStore.getState();
  if (exporting() || usePreviewStore.getState().status === "locked") {
    return "busy";
  }
  if (clipId === undefined || status === "idle") {
    return "free";
  }
  if (status === "importing" || status === "processing" || status === "updating" || ofTheBackground(clipId)) {
    return "busy";
  }
  if (status !== "ready") {
    return "free";
  }
  return transcript === undefined || plan === undefined || timeMap === undefined ? "busy" : { clipId };
}

// ── The moment ───────────────────────────────────────────────────────────────

/** The change waits for its 200 or 300 ms, or for the release of what is pressed. */
let soon = false;
let timer: ReturnType<typeof setTimeout> | undefined;
/** The drawn brand is not yet the one that was set, and its wait is over. */
let owed = false;
/** The change of the open clip that is under way. */
let changing = false;
/** Goes up at every notification of the stores `place()` reads. */
let seen = 0;
/**
 * The kit the person set last in this tab, and the one that stood before their changes. A kit that was only read
 * (an account that signed in, another tab's) is not one: nobody chose it here, so nothing here may take it back.
 */
let chosen: { kit: BrandKit; before: BrandKit | null } | undefined;
/** A kit that was only read, and the open clip whose scene failed with it: it waits until that clip is left. */
let refused: { kit: BrandKit | null; clipId: string } | undefined;
/** The list looked for its next short while the clip that closed was still there, and stopped. */
let turnedAway = false;
let stopWatching: (() => void)[] = [];
const waiting: (() => void)[] = [];

/** The change is of the open clip, under way or after the edit in hand: what an Export waits for. */
function ofTheOpenClip(): boolean {
  if (changing) {
    return true;
  }
  const { status, clipId } = useClipStore.getState();
  return owed && !exporting() && status === "updating" && clipId !== undefined && !ofTheBackground(clipId);
}

function noticed(): void {
  seen += 1;
  look();
}

function watch(): void {
  if (stopWatching.length > 0) {
    return;
  }
  stopWatching = [
    useClipStore.subscribe(noticed),
    useExportStore.subscribe(noticed),
    usePreviewStore.subscribe(noticed),
    useShortsStore.subscribe((now, before) => {
      // The list says "paused" each time it is turned away, also when it said so before.
      if (now.queue === "paused" && now.open === null && before.open === null && now.rows === before.rows && now.exporting === before.exporting) {
        turnedAway = true;
      }
      noticed();
    }),
  ];
}

function rest(): void {
  owed = false;
  for (const stop of stopWatching.splice(0)) {
    stop();
  }
}

/** The steps of §6.5, from the first: asked at the end of the wait, and at every notification while a change is owed. */
function look(): void {
  if (owed && !changing) {
    const { kit, drawn, applied } = useBrandStore.getState();
    const next = drawnOf(kit);
    const at = same(drawn, next) ? "drawn" : place();
    if (at === "busy" || (typeof at === "object" && refused?.clipId === at.clipId && refused.kit === kit)) {
      watch();
    } else if (typeof at === "object") {
      changing = true;
      watch();
      void changeTheOpenClip(at.clipId);
    } else {
      rest();
      if (at === "free" || !same(applied, kit)) {
        useBrandStore.setState({ applied: kit, ...(at === "free" && { drawn: next }), ...(refused !== undefined && { notDrawn: false }) });
      }
      refused = undefined;
      // Step 5: the pictures of the list, when it rests.
      void redrawPosters();
    }
  }
  if (!ofTheOpenClip()) {
    for (const go of waiting.splice(0)) {
      go();
    }
  }
}

// ── The open clip ────────────────────────────────────────────────────────────

/** The clip was closed while its change ran: its session is let go of, and the list goes on if it was turned away. */
async function letGoOf(clipId: string): Promise<void> {
  // The close's own call may have been refused, because the worker was busy with this change.
  await pool.render.closeSession().catch(() => undefined);
  const { clipId: held, status } = useClipStore.getState();
  if (held !== clipId || !ofTheBackground(clipId) || status !== "ready") {
    return;
  }
  clipStore.reset();
  if (turnedAway) {
    void resumeShorts();
  }
}

/**
 * A kit that could not be drawn leaves the form and the record too, unless something newer stands there. One that
 * was only read stays in both: it is saved, and one scene that failed says little about it.
 */
async function putBack(failed: BrandKit | null, before: BrandState, clipId: string): Promise<void> {
  const { kit, sub } = useBrandStore.getState();
  if (sub !== before.sub || !same(kit, failed)) {
    return;
  }
  if (kit === null || chosen?.kit !== kit) {
    refused = { kit, clipId };
    useBrandStore.setState({ notDrawn: kit !== null });
    return;
  }
  const back = before.applied ?? chosen.before;
  useBrandStore.setState({ kit: back, notDrawn: true });
  if (sub !== null) {
    // A record that cannot be written keeps the kit that failed: the next page tries it, and comes back here.
    await changeKit(sub, (stored) => (same(stored, failed) ? back : stored)).catch(() => undefined);
  }
}

/** Step 4: a change of the editor that leaves the edit as it is and makes no step of the person's history. */
async function changeTheOpenClip(clipId: string): Promise<void> {
  const before = useBrandStore.getState();
  let made: { kit: BrandKit | null; failure: unknown } | undefined;
  turnedAway = false;
  const at = seen;
  await update(
    (edit) => {
      // It waited in the editor's queue: the clip may be another by now, or an export may have begun.
      const now = place();
      if (typeof now !== "object" || now.clipId !== clipId) {
        throw new NotTheOpenClip();
      }
      const { kit } = useBrandStore.getState();
      made = { kit, failure: useClipStore.getState().failure };
      useBrandStore.setState({ drawn: drawnOf(kit), applied: kit });
      return edit;
    },
    "scene",
    null,
    undefined,
    () => true,
  ).catch(() => undefined);
  if (made !== undefined) {
    await ended(clipId, made, before);
  }
  changing = false;
  // Nothing was done and nothing has moved since: the next notification asks again.
  if (made !== undefined || seen !== at) {
    look();
  }
}

/** How it ended. "Closed" is asked before "failed", because a session that is gone answers with a failure too. */
async function ended(clipId: string, made: { kit: BrandKit | null; failure: unknown }, before: BrandState): Promise<void> {
  const { clipId: held, failure } = useClipStore.getState();
  if (held !== clipId) {
    return;
  }
  if (ofTheBackground(clipId)) {
    await letGoOf(clipId);
    return;
  }
  if (failure === undefined || failure === made.failure) {
    return;
  }
  // Another person's brand is nothing to go back to.
  const applied = useBrandStore.getState().sub === before.sub ? before.applied : null;
  useBrandStore.setState({ drawn: drawnOf(applied), applied });
  // The scene of before, and this change's own card taken away.
  await undoFailedChange().catch(() => undefined);
  await putBack(made.kit, before, clipId);
}

// ── What the person holds pressed ────────────────────────────────────────────

/**
 * The press that leaves a field may be on "Export", and a button that goes grey between press and release never
 * hears its click: a change waits for the release, however long it takes, and then its `LEFT_MS`.
 */
let pressed = false;

function pressing(event: Event): void {
  const was = pressed;
  if (event instanceof KeyboardEvent) {
    if (event.key !== " " && event.key !== "Enter") {
      return;
    }
    pressed = event.type === "keydown";
  } else if (event.type === "blur" && event.target instanceof Element) {
    // A field that is left, by the very press this waits for.
    return;
  } else {
    pressed = event instanceof MouseEvent && event.buttons > 0;
  }
  if (was && !pressed && soon) {
    later(LEFT_MS);
  }
}

function later(ms: number): void {
  clearTimeout(timer);
  timer = setTimeout(() => {
    timer = undefined;
    // Pressed: the release asks again.
    if (!pressed) {
      begin();
    }
  }, ms);
}

function begin(): void {
  clearTimeout(timer);
  timer = undefined;
  soon = false;
  owed = true;
  look();
}

if (typeof window !== "undefined") {
  for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel", "keydown", "keyup", "blur"]) {
    window.addEventListener(type, pressing, { capture: true, passive: true });
  }
  useClipStore.subscribe((now, before) => {
    if (now.clipId !== before.clipId && now.clipId !== undefined) {
      const { clipId } = now;
      fromTheList = useShortsStore.getState().rows.some((row) => row.clipId === clipId) ? clipId : undefined;
    }
  });
}

/**
 * Moves the drawn brand to the one that is set, when its moment has come. "moving": 300 ms after the last call,
 * while a control moves. "left": 200 ms after it, when the control was left or a choice was made. `set`: the person's
 * own change in this tab, and what stood before it.
 */
export function applyBrand(how: "moving" | "left" = "left", set?: { kit: BrandKit; before: BrandKit | null }): void {
  if (set !== undefined) {
    // Several changes, one after the other: what stood before the first of them.
    chosen = { kit: set.kit, before: chosen !== undefined && chosen.kit === set.before ? chosen.before : set.before };
  }
  soon = true;
  later(how === "moving" ? MOVING_MS : LEFT_MS);
}

/**
 * For a click that exports: what still waits begins now, and this resolves when the change of the open clip has
 * ended, or after `SETTLE_MS`. It never waits for a short of the background: the list has let go of it, and the
 * brand has moved, before a batch opens its first one.
 */
export function brandSettled(): Promise<void> {
  if (soon) {
    begin();
  }
  if (!ofTheOpenClip()) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const limit = setTimeout(resolve, SETTLE_MS);
    waiting.push(() => {
      clearTimeout(limit);
      resolve();
    });
  });
}
