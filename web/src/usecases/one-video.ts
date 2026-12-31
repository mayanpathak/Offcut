// App (docs/app D-1015, D-1016, D-1041, §6.8b): one video, a recording of 90 seconds to 3 minutes (AP-28; the engine holds 5) that is not cut into shorts.
// It is one short that covers the whole recording, made on the long path. The choice is made before the source has an id, so it
// waits here, is bound to the id the moment the store shows it, and is kept on the phone: a page loaded again still knows it.

import { FEATURES } from "../config/features";
import { LIMITS, type Transcript } from "../gen/domain";
import { freeBytes, OpfsError } from "../persistence/opfs";
import type { ShortRow, SourceRecord } from "../persistence/schema";
import * as shortsRepo from "../persistence/shorts-repo";
import * as sources from "../persistence/sources-repo";
import { phoneState } from "../state/phone-store";
import { type ListedShort, useShortsStore } from "../state/shorts-store";
import { useSourceStore } from "../state/source-store";
import { askWish, makeWish } from "../state/wish-store";
import { narrowBrowser } from "../workers/media/phone-hevc";
import { pool, WorkerCallError } from "../workers/pool";
import type { DirectOutcome } from "./direct-source";
import { dropSameFile } from "./continue-source";
import { newClipId } from "./import-clip";
import { pendingBytes, startSource } from "./import-source";
import { ONE_VIDEO_KEY } from "./one-video-plan";

/**
 * The longest recording that may stay one video: 3 minutes (the founder, 2026-12-31, AP-28). The engine reads up to 5
 * (`offcut_types::ONE_VIDEO_MAX`; a test holds this at or below it). No 64-bit phone was ever measured, so the first release
 * offers less than the engine holds; it is raised here when one was.
 */
export const ONE_VIDEO_MAX_MS = 180_000;

/**
 * The same on a phone whose Chrome is a 32-bit program, whatever its memory: 0, one video is not offered there (P521, D-1267).
 * One page has 4 GB of addresses there. Three minutes did not hold: the sound's mix found no room, or the music was left out.
 * 1:54 held, once (TE-79b): 120_000 would offer it.
 */
export const ONE_VIDEO_MAX_NARROW_MS = 0;

/** Chrome says 2, 4 or 8 (D-1042). One that says nothing is not turned away. */
export const ONE_VIDEO_MIN_MEMORY_GB = 4;

/** Whether the choice is offered for a recording this long: on a phone, longer than a clip, and no longer than this phone holds. */
export function canBeOneVideo(durationMs: number, narrow: () => boolean = narrowBrowser): boolean {
  const memory = (navigator as { deviceMemory?: number }).deviceMemory ?? ONE_VIDEO_MIN_MEMORY_GB;
  return (
    FEATURES.director && phoneState().phone && memory >= ONE_VIDEO_MIN_MEMORY_GB &&
    durationMs > LIMITS.MAX_CLIP_DURATION && durationMs <= (narrow() ? ONE_VIDEO_MAX_NARROW_MS : ONE_VIDEO_MAX_MS)
  );
}

/** A second of the video in the sound files, and in the finished file at 1080p (D-1042, D-1026). */
const BYTES_A_SECOND = 576_000 + 1_020_000;
const SPARE_BYTES = 200_000_000;

/** Room for the copy, the sound files and the export (D-1042). A phone that does not say how much it has is believed. */
export async function roomForOneVideo(durationMs: number): Promise<boolean> {
  const free = await freeBytes().catch(() => null);
  return free === null || free >= (pendingBytes() ?? 0) + Math.ceil(durationMs / 1000) * BYTES_A_SECOND + SPARE_BYTES;
}

/** An export's time for a second of video, measured on the founder's phone: 2.14 to 2.25 (TE-79b). A quicker phone needs less. */
const EXPORT_RATE = 2.3;

/** About how many minutes the export of a video this long takes: rounded up, never a promise (D-1026). */
export function exportMinutes(lengthMs: number): number {
  return Math.max(1, Math.ceil((lengthMs * EXPORT_RATE) / 60_000));
}

// --- The choice --------------------------------------------------------------

export { ONE_VIDEO_KEY };

type Choice = "one" | "shorts";
let pending: Choice | undefined;
/** For a phone that keeps nothing: the choice lives as long as the page. */
let bound: { sourceId: string; choice: Choice } | undefined;

/** Kept as "pending": the source has no id yet. */
export function chooseOneVideo(choice: Choice): void {
  pending = choice;
}

function keep(sourceId: string, choice: Choice): void {
  bound = { sourceId, choice };
  try {
    const keys = Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index));
    for (const key of keys) {
      if (key?.startsWith(ONE_VIDEO_KEY) === true) localStorage.removeItem(key);
    }
    localStorage.setItem(ONE_VIDEO_KEY + sourceId, choice);
  } catch {
    // `bound` holds it for this page, and `isOneVideo` has its fallback after it.
    return;
  }
}

/** The source has its id: the choice is its own now, and every other source's goes. One video's wish is "asked", so no card stops the job (D-1070). */
export function bindChoice(sourceId: string): void {
  if (pending === undefined) return;
  const choice = pending;
  pending = undefined;
  keep(sourceId, choice);
  if (choice === "one") askWish(sourceId);
}

/** "One video": chosen, started, and bound before the job's first step. */
export async function startOneVideo(): Promise<void> {
  chooseOneVideo("one");
  const stop = useSourceStore.subscribe(({ sourceId }) => { if (sourceId !== null) bindChoice(sourceId); });
  try {
    await startSource();
  } finally {
    stop();
    pending = undefined;
  }
}

function choiceOf(sourceId: string): string | null {
  if (bound?.sourceId === sourceId) return bound.choice;
  try {
    return localStorage.getItem(ONE_VIDEO_KEY + sourceId);
  } catch {
    return null;
  }
}

/** The kept choice first; where it is gone, one row longer than any short is one video. */
export function isOneVideo(sourceId: string | null, rows: readonly ListedShort[]): boolean {
  if (sourceId === null) return false;
  const choice = choiceOf(sourceId);
  if (choice !== null) return choice === "one";
  const [row] = rows;
  if (row === undefined || rows.length > 1 || row.sourceId !== sourceId) return false;
  return row.spec.assembly.parts.reduce((sum, part) => sum + part.src.end - part.src.start, 0) > LIMITS.MAX_SHORT_DURATION;
}

/** The short that is open in the editor is one video: there is no list behind it. */
export function oneVideoOpen({ open, sourceId, rows }: Pick<ReturnType<typeof useShortsStore.getState>, "open" | "sourceId" | "rows">): boolean {
  return open !== null && isOneVideo(sourceId, rows);
}

/**
 * "Choose the video again" (D-1074): the copy failed and the captions are kept. The source goes back to where a reload finds
 * it before the copy, in one step, so that no screen sees it empty; then the file is taken as any that is asked for again.
 */
export async function copyAgain(file: File): Promise<void> {
  const { sourceId, info, transcript, status } = useSourceStore.getState();
  const [row] = useShortsStore.getState().rows;
  if (sourceId === null || row === undefined || status !== "shorts_ready") return;
  const queued: ListedShort = { ...row, state: "queued" };
  delete queued.failure;
  await shortsRepo.put(queued);
  await sources.update(sourceId, { stage: "directed" });
  useShortsStore.getState().putRow(queued);
  useSourceStore.getState().clear();
  useSourceStore.getState().patch({ sourceId, info, transcript });
  useSourceStore.getState().send("restore_copying");
  await dropSameFile(file);
}

// --- From the transcript to the row ------------------------------------------

const STOPPED: DirectOutcome = { kind: "stopped" };

function failedWith(error: unknown): DirectOutcome {
  if (error instanceof WorkerCallError) {
    const { code, detail } = error.failure;
    return detail === undefined ? { kind: "failed", code } : { kind: "failed", code, detail };
  }
  return { kind: "failed", code: error instanceof OpfsError && error.kind === "quota" ? "E_STORAGE_QUOTA" : "E_STORAGE_IO" };
}

/**
 * What the branch inside `direct()` calls (D-1071): the one row in place of the Director's list, answered in
 * `direct-source.ts`' own type, so that today's lines handle every ending. Nothing is asked of a server. No rules marker is
 * written, so the AI's plan is asked for when the video opens. "not_one": this source becomes shorts, by today's way.
 */
export async function directOneVideo(record: SourceRecord, master: Transcript, signal: AbortSignal): Promise<DirectOutcome | "not_one"> {
  const { sourceId } = record;
  if (!isOneVideo(sourceId, await shortsRepo.listBySource(sourceId).catch(() => []))) {
    return "not_one";
  }
  try {
    const check = await pool.render.pickOneVideo({ transcript: master, duration: record.sourceInfo.duration, id: 0 });
    if (signal.aborted || "cancelled" in check) {
      return signal.aborted ? STOPPED : { kind: "failed", code: "E_INTERNAL", detail: "OneVideo" };
    }
    if ("refused" in check) {
      // Too few words, say: not a failure. Its wish is as nobody touched it, so today's Director goes on by itself.
      keep(sourceId, "shorts");
      makeWish(sourceId, false);
      return "not_one";
    }
    const row: ShortRow = { sourceId, shortId: check.short.id, spec: check.short, clipId: newClipId(), state: "queued", kept: false, deleted: false };
    await shortsRepo.removeBySource(sourceId);
    if (signal.aborted) return STOPPED;
    await shortsRepo.put(row);
    if (signal.aborted) return STOPPED;
    await sources.update(sourceId, { stage: "directed" });
    if (signal.aborted) return STOPPED;
    useShortsStore.getState().setRows(sourceId, [row]);
    return { kind: "directed", rows: [row], directedBy: { by: "rules", why: "off" } };
  } catch (error) {
    return signal.aborted ? STOPPED : failedWith(error);
  }
}
