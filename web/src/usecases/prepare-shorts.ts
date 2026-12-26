// V6.4: preparing the shorts (v6.4implementation §11.1, D-584, D-598, F-5 A).
// Once every short's parts are copied, the file is no longer needed: each
// short still to prepare is made ready in list order, one at a time, through
// the clip pipeline (`prepareCopied`: the clip store, one render session, its
// own plan) as a background run, which sends no clip event and shows no
// notice (D-598). Between two shorts the session is closed and the audio
// worker lets go, so only one short is ever held. A short that fails keeps
// its failure on its card (Try again prepares it again); the list goes on.
// Opening a short pauses the queue after the short being prepared (F-5 A,
// the founder's N2 Q5: C is not built); "Back to all shorts" resumes it.
// A reload resumes from the first short not ready.
//
// V6.5 (P286, D-644): `whileResting` runs a piece of work that needs the
// render session while the queue rests (a poster drawn again). It belongs to
// the queue's turn: opening a short stops it and waits for it as for a short
// being prepared, and a pass that is asked for comes after it.

import { msBucket, shortActionProps } from "../analytics/buckets";
import { track } from "../analytics/client";
import { FEATURES } from "../config/features";
import type { ShortId } from "../gen/domain";
import * as shortsRepo from "../persistence/shorts-repo";
import type { SourceId } from "../persistence/schema";
import * as clipStore from "../state/clip-store";
import { type ListedShort, useShortsStore } from "../state/shorts-store";
import { pool } from "../workers/pool";
import { prepareCopied } from "./prepare-short";

/** How a pass of the queue ended: nothing left to prepare, paused at a boundary, or stopped by a cancel. */
export type QueueOutcome = "done" | "paused" | "stopped";

/** What the queue does with a short once it is ready, while its session is open (P261's poster). */
export type WhileOpen = (row: ListedShort) => Promise<Partial<Pick<ListedShort, "posterPath">>>;

let pauseAsked = false;
let running: Promise<QueueOutcome> | undefined;
/** V6.5 (P286): the resting work in hand, and how to stop it. */
let resting: Promise<void> | undefined;
let stopResting: (() => void) | undefined;

function shorts() {
  return useShortsStore.getState();
}

/** A row changed, in the shorts store and in the page's list. */
async function mark(row: ListedShort, change: shortsRepo.ShortRowChange): Promise<ListedShort> {
  const next: ListedShort = { ...row, ...change };
  // The page shows a failure only on a failed row; one that left `failed` shows none.
  if (change.state !== undefined && change.state !== "failed") {
    delete next.failure;
  }
  await shortsRepo.updateState(row.sourceId, row.shortId, change).catch(() => undefined);
  shorts().putRow(next);
  return next;
}

/** The next short to prepare, in list order: copied, or one a reload or a cancel left preparing. */
export function nextToPrepare(rows: readonly ListedShort[]): ListedShort | undefined {
  return rows.find((row) => row.state === "copied" || row.state === "preparing");
}

/** The session and the audio worker let go of the short, and the clip store emptied, before the next (D-584). */
async function letGo(): Promise<void> {
  await pool.render.closeSession().catch(() => undefined);
  pool.audio.notify("release", {});
  const status = clipStore.useClipStore.getState().status;
  if (status === "ready" || status === "failed" || status === "rejected" || status === "accepted") {
    clipStore.reset();
  }
}

/** One short, from its part files to ready (or failed), then let go of. `undefined`: stopped. */
async function prepareOne(row: ListedShort, signal: AbortSignal, whileOpen: WhileOpen | undefined): Promise<ListedShort | undefined> {
  const startedAt = performance.now();
  // A short a reload or a cancel left preparing is prepared again: the stage went on (TS §53.5).
  const resumed = row.state === "preparing";
  const preparing = await mark(row, { state: "preparing" });
  clipStore.begin(row.clipId, "user");
  let outcome: Awaited<ReturnType<typeof prepareCopied>>;
  try {
    outcome = await prepareCopied(row.clipId, { background: true });
  } catch {
    outcome = { kind: "failed", code: "E_INTERNAL" };
  }
  let change: shortsRepo.ShortRowChange;
  if (outcome.kind === "ready") {
    const extra = whileOpen === undefined ? {} : await whileOpen(preparing).catch(() => ({}));
    change = { state: "ready", ...extra };
  } else if (outcome.kind === "cancelled" || signal.aborted) {
    change = { state: "copied" };
  } else {
    change = { state: "failed", failure: outcome.kind === "rejected" ? "REJECT_NO_SPEECH" : outcome.code };
  }
  await letGo();
  if (signal.aborted) {
    return undefined;
  }
  // V6.9 P451 (D-956; the founder at CP 1): a short picked by hand sends nothing at all (plan §12, "What leaves
  // the device": "Never"), so its preparation is not timed. With the flag off this is today's line below.
  if (FEATURES.shorts_control && row.picked === true) {
    return mark(preparing, change);
  }
  if (change.state !== "copied") {
    // D-598: the queue's own timing, once per short, instead of the clip's events.
    track({ name: "source_stage_timing", props: { stage: "preparing_shorts", ms_bucket: msBucket(performance.now() - startedAt), resumed } });
  }
  return mark(preparing, change);
}

async function loop(sourceId: SourceId, signal: AbortSignal, whileOpen: WhileOpen | undefined): Promise<QueueOutcome> {
  for (;;) {
    if (signal.aborted) {
      return "stopped";
    }
    // F-5 A: a short open (or any clip at work) waits for the queue to stop at this boundary.
    if (pauseAsked || clipStore.useClipStore.getState().status !== "idle") {
      shorts().setQueue("paused");
      return "paused";
    }
    const { sourceId: listed, rows } = shorts();
    const next = listed === sourceId ? nextToPrepare(rows) : undefined;
    if (next === undefined) {
      shorts().setQueue("done");
      return "done";
    }
    shorts().setQueue("running");
    const done = await prepareOne(next, signal, whileOpen);
    if (done === undefined) {
      return "stopped";
    }
  }
}

/**
 * Prepares the source's shorts still to prepare, one at a time, until none
 * is left ("done"), a pause is asked for ("paused", after the short being
 * prepared), or `signal` stops it. A second call while a pass runs gets the
 * same pass.
 */
export function prepareShorts(sourceId: SourceId, signal: AbortSignal, whileOpen?: WhileOpen): Promise<QueueOutcome> {
  if (running === undefined && resting !== undefined) {
    // V6.5 (P286): the resting work gives way, and the pass starts when it has let go.
    stopResting?.();
    running = resting
      .then(() => loop(sourceId, signal, whileOpen))
      .finally(() => {
        running = undefined;
      });
    return running;
  }
  running ??= loop(sourceId, signal, whileOpen).finally(() => {
    running = undefined;
  });
  return running;
}

/**
 * V6.5 (P286, D-644): `work` done while the queue rests: started only when
 * no pass runs, no pause is asked for and no clip is at work, one at a time.
 * Its signal is aborted at `signal`, when a short is opened (`pauseShorts`)
 * and when a pass is asked for; each of those then waits for `work` to end,
 * so `work` must let go of the session before it resolves. Resolves when
 * the work has ended, or at once when it was not started; never rejects.
 */
export function whileResting(signal: AbortSignal, work: (signal: AbortSignal) => Promise<unknown>): Promise<void> {
  if (signal.aborted || running !== undefined || resting !== undefined || pauseAsked || clipStore.useClipStore.getState().status !== "idle") {
    return Promise.resolve();
  }
  const stop = new AbortController();
  const halt = (): void => {
    stop.abort();
  };
  signal.addEventListener("abort", halt, { once: true });
  stopResting = halt;
  const mine: Promise<void> = Promise.resolve()
    .then(() => work(stop.signal))
    .then(
      () => undefined,
      () => undefined,
    )
    .finally(() => {
      signal.removeEventListener("abort", halt);
      if (resting === mine) {
        resting = undefined;
        stopResting = undefined;
      }
    });
  resting = mine;
  return mine;
}

/**
 * F-5 A: the queue stops after the short being prepared. Resolves once it
 * has (at once when nothing runs), so the short to open has the render
 * session and the audio worker to itself.
 */
export async function pauseShorts(): Promise<void> {
  pauseAsked = true;
  // V6.5 (P286): the resting work stops too, and has let go before the short opens.
  stopResting?.();
  await (running ?? resting ?? Promise.resolve());
}

/** "Back to all shorts": the queue may go on; the caller starts its next pass. */
export function allowShorts(): void {
  pauseAsked = false;
}

/** Try again on a failed short: back to "copied", so the next pass prepares it again. */
export async function retryShort(shortId: ShortId): Promise<boolean> {
  const row = shorts().rows.find((r) => r.shortId === shortId);
  if (row?.state !== "failed") {
    return false;
  }
  await mark(row, { state: "copied" });
  return true;
}

/** V6.4 (P263, §1.3 step 4): a card's Keep, Delete or Restore, kept with its row. */
export async function markShortRow(shortId: ShortId, change: { kept?: boolean; deleted?: boolean }): Promise<void> {
  const row = shorts().rows.find((r) => r.shortId === shortId);
  if (row !== undefined) {
    await mark(row, change);
    // V6.4 (D-592, TS §45.9): Keep and Delete are counted; taking either back is not.
    // V6.10 (P556, D-1107): and nothing of a short picked by hand, as the privacy page says.
    if (change.kept === true && row.picked !== true) {
      track({ name: "short_action", props: shortActionProps("kept", row.spec) });
    }
    if (change.deleted === true && row.picked !== true) {
      track({ name: "short_action", props: shortActionProps("deleted", row.spec) });
    }
  }
}

/** Whether a pass runs now. */
export function shortsRunning(): boolean {
  return running !== undefined;
}
