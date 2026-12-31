// The long job (v6.1implementation §9.5, D-403, D-418, TS §43.7-§43.8): the
// sound written as `pcm16.f32` while the file is in hand, then the cloud
// windows, then the master transcript. Each stage records how far it got, so a
// reload continues: transcription without the file, extraction from its last
// checkpoint once the same file is dropped again. The wake lock and the tab's
// title follow the work. A cancel removes the source (D-415). V6.4 (D-582,
// D-600): with `director` on, a job started at the gate (its record's `direct`
// mark) goes on from `transcribed` to the directing stage (`direct-source.ts`),
// also after a reload; without the flag it ends at `transcribed` as before.
// (P259) Then the copying stage (`copy-short-parts.ts`) while the file is in
// hand: without it, or when it can no longer be read, the page asks for it
// (`awaiting_file`, D-601). (P260) Then the shorts are prepared one at a
// time without the file (`prepare-shorts.ts`, D-584), and the source is
// `shorts_ready` when none is left to prepare.

import { msBucket } from "../analytics/buckets";
import { track } from "../analytics/client";
import { DEV_HOOKS } from "../config/env";
import { FEATURES } from "../config/features";
import type { ShortId, SourceInfo } from "../gen/domain";
import type { Transcript } from "../gen/domain"; // App (D-1071)
import { holdAwake, showProgressInTitle, type WakeHold } from "../platform/wake-lock";
import type { SourceId, SourceRecord } from "../persistence/schema";
import { removeShortsOf } from "../persistence/source-shorts";
import * as sources from "../persistence/sources-repo";
import { phoneState } from "../state/phone-store"; // App (P503)
import { directorOffInSession } from "../state/plan-store";
// V6.5 (§11): the vision worker, warmed when a long job starts.
import { warmVision } from "./frame-clip";
import { finishFraming } from "./frame-existing";
import { useShortsStore } from "../state/shorts-store";
import { type PauseReason, useSourceStore } from "../state/source-store";
import { pool, WorkerCallError } from "../workers/pool";
import { cancelJob, releaseClipIfOpen } from "./cancel-job";
import { copySourceShorts } from "./copy-short-parts";
import { allowShorts, prepareShorts, retryShort, shortsRunning } from "./prepare-shorts";
import { drawShortPoster } from "./short-poster";
import { directSource } from "./direct-source";
import type { DirectOutcome } from "./direct-source"; // App (D-1071)
// V6.7 (P354a, CP 1 Q9): the source's bed, read once while the Director answers.
import { sourceBedRead, startSourceBed } from "./source-bed";
import { transcribeSourceWindows, windowCount } from "./transcribe-source";

/** A checkpoint is whole seconds of written sound, in steps of 10 (D-403). */
const CHECKPOINT_SECONDS = 10;

let controller: AbortController | undefined;
/** The dropped file while this page lives: Continue after a pause needs it. Memory only (P-11). */
let inHand: File | undefined;

export function fileInHand(): File | undefined {
  return inHand;
}
let wake: WakeHold | undefined;
let pageTitle: string | undefined;

function store() {
  return useSourceStore.getState();
}

function title(percent: number | null): void {
  pageTitle ??= document.title;
  showProgressInTitle(percent, pageTitle);
}

/** Lets go of the wake lock and the title: on pause, cancel, failure and the end (D-418). */
function settle(): void {
  wake?.release();
  wake = undefined;
  title(null);
}

/** App (docs/app D-1038): each stage ends with `settle()`; a phone would sleep in the later ones, so there the lock is taken again. */
function keepAwake(signal: AbortSignal): void {
  const { status } = store();
  if (phoneState().phone && wake === undefined && !signal.aborted && (status === "directing" || status === "copying_parts" || status === "preparing_shorts")) {
    wake = holdAwake(() => undefined);
  }
}

function pause(reason: PauseReason, from: "extracting_audio" | "transcribing"): void {
  settle();
  store().patch({ paused: { reason, from } });
  store().send("pause");
}

function fail(code: string, detail?: string): void {
  settle();
  store().patch({ failure: detail === undefined ? { code } : { code, detail } });
  store().send("fail");
}

/** The sound, from the checkpoint on. Returns the record as written, or `undefined` when the job stopped. */
async function extract(record: SourceRecord, file: File, signal: AbortSignal): Promise<SourceRecord | undefined> {
  const info: SourceInfo = record.sourceInfo;
  const startedAt = Date.now();
  let checkpoint = record.pcm16Seconds;
  let result: Awaited<ReturnType<typeof pool.media.extractSourcePcm16>>;
  try {
    result = await pool.media.extractSourcePcm16(
      { sourceId: record.sourceId, file, info, fromSeconds: record.pcm16Seconds },
      {
        onProgress: (p) => {
          const doneMs = Math.min(p.done, info.duration);
          store().patch({ progress: { stage: "audio", done: doneMs, total: info.duration, startedAt } });
          title((doneMs / info.duration) * 50);
          // What the worker has flushed, in whole steps of 10 s (D-403).
          const seconds = Math.floor(doneMs / 1000 / CHECKPOINT_SECONDS) * CHECKPOINT_SECONDS;
          if (seconds > checkpoint) {
            checkpoint = seconds;
            void sources.update(record.sourceId, { pcm16Seconds: seconds }).catch(() => undefined);
          }
        },
      },
    );
  } catch (error) {
    if (signal.aborted) {
      return undefined;
    }
    const failure = error instanceof WorkerCallError ? error.failure : undefined;
    fail(failure?.code ?? "E_INTERNAL", failure?.detail);
    return undefined;
  }
  if (signal.aborted || typeof result !== "object" || result === null || "cancelled" in result) {
    return undefined;
  }
  if ("failed" in result) {
    // A file that moved or changed asks for the file again (§9.5); a sound that cannot be decoded fails.
    fail(result.failed, result.detail);
    return undefined;
  }
  const written = await sources.update(record.sourceId, {
    pcm16Seconds: Math.floor(info.duration / 1000),
    levelP95: result.levelP95,
    stage: "transcribing",
    windowsTotal: windowCount(info.duration),
  });
  return written;
}

/** The windows, then the master transcript. */
async function transcribe(record: SourceRecord, signal: AbortSignal): Promise<void> {
  const total = windowCount(record.sourceInfo.duration);
  const startedAt = Date.now();
  store().patch({ progress: { stage: "transcribe", done: record.windowsDone, total, startedAt } });
  const result = await transcribeSourceWindows({
    sourceId: record.sourceId,
    durationMs: record.sourceInfo.duration,
    levelP95: record.levelP95 ?? Number.NEGATIVE_INFINITY,
    signal,
    onWindow: (done, all) => {
      store().patch({ progress: { stage: "transcribe", done, total: all, startedAt } });
      title(50 + (done / all) * 50);
      void sources.update(record.sourceId, { windowsDone: done, windowsTotal: all }).catch(() => undefined);
    },
  }).catch(() =>
    // A worker that could not start offline (its script is fetched at first use)
    // is the network's fault, not Offcut's: a pause, with Continue (D-410).
    navigator.onLine === false ? { paused: "offline" as const } : { failed: "error" as const },
  );
  if (signal.aborted || "cancelled" in result) {
    return;
  }
  if ("paused" in result) {
    // V6.9 (D-917): a failure, not a pause: "Continue" would be refused again.
    if (result.paused === "audio_quota") {
      fail("AUDIO_QUOTA");
      return;
    }
    pause(result.paused, "transcribing");
    return;
  }
  if ("rejected" in result) {
    settle();
    store().patch({ rejected: "REJECT_NO_SPEECH" });
    fail("REJECT_NO_SPEECH");
    return;
  }
  if ("failed" in result) {
    fail(result.failed === "encoder" ? "E_SOURCE_AUDIO" : "E_INTERNAL");
    return;
  }
  await sources.update(record.sourceId, { stage: "transcribed" }).catch(() => undefined);
  settle();
  store().patch({ transcript: result.transcript, progress: null });
  store().send("transcribed");
}

/** App (D-1041): `directOneVideo`, fetched only on a phone; where it cannot load the source becomes shorts. */
async function oneVideoOutcome(record: SourceRecord, master: Transcript, signal: AbortSignal): Promise<DirectOutcome | "not_one"> {
  const file = await import("./one-video").catch(() => undefined);
  return file === undefined ? "not_one" : file.directOneVideo(record, master, signal);
}

/**
 * V6.4 (D-582): the directing stage, without the file: the master from the
 * store (or, after a reload, from the source stores), the list chosen and
 * kept, then on to copying (P259 copies the parts), or the empty list.
 */
async function direct(record: SourceRecord, signal: AbortSignal, resumed: boolean): Promise<void> {
  const startedAt = performance.now();
  const master = store().transcript ?? (await sources.getMaster(record.sourceId).catch(() => undefined));
  if (master === undefined) {
    fail("E_STORAGE_IO", "NoMaster");
    return;
  }
  store().patch({ transcript: master, progress: null });
  // V6.7 (P354a, CP 1 Q9, D-763): with `music` on, the source's bed is read now, while the Director answers.
  startSourceBed(record, master, signal);
  // App (D-1041, D-1071): one video has its own row and asks for no shorts; on a computer nothing is asked here.
  const one = phoneState().phone ? await oneVideoOutcome(record, master, signal) : "not_one";
  const outcome = one === "not_one" ? await directSource(record, master, signal) : one;
  if (signal.aborted || outcome.kind === "stopped" || store().status !== "directing") {
    return;
  }
  if (outcome.kind === "failed") {
    fail(outcome.code, outcome.detail);
    return;
  }
  settle();
  // V6.4 (D-592): how long the directing took; `resumed` when a reload ran it again.
  track({ name: "source_stage_timing", props: { stage: "directing", ms_bucket: msBucket(performance.now() - startedAt), resumed } });
  store().send(outcome.kind === "empty" ? "no_shorts" : "directed");
}

/** Copying with no file to copy from: the page asks for it (`awaiting_file`), as a reload does (D-582). */
function askForFile(): void {
  settle();
  store().send("fail");
  store().send("retry_copying");
}

/**
 * V6.4 (D-593, D-601, D-603, P259): the copying stage, with the file in hand.
 * Too little room fails with `B_STORAGE_LOW` and the amount (the founder's N2
 * Q2), and Continue checks again; a short whose copy fails is that short's
 * failure only; a file that can no longer be read is asked for again. Then
 * the stage `parts_copied`, on to preparing (P260).
 */
async function copy(record: SourceRecord, signal: AbortSignal, resumed: boolean): Promise<void> {
  const startedAt = performance.now();
  const file = inHand;
  if (file === undefined) {
    askForFile();
    return;
  }
  store().patch({ progress: null });
  const outcome = await copySourceShorts(record, file, signal);
  if (signal.aborted || outcome.kind === "stopped" || store().status !== "copying_parts") {
    return;
  }
  if (outcome.kind === "storage_low") {
    fail("B_STORAGE_LOW", String(outcome.neededBytes));
    return;
  }
  if (outcome.kind === "file_unreadable") {
    inHand = undefined;
    askForFile();
    return;
  }
  const written = await sources.update(record.sourceId, { stage: "parts_copied" }).catch(() => undefined);
  if (written === undefined) {
    fail("E_STORAGE_IO", "SourceStage");
    return;
  }
  settle();
  // V6.4 (D-592): how long the copying took; `resumed` after a reload or a pause (the file asked for again).
  track({ name: "source_stage_timing", props: { stage: "copying_parts", ms_bucket: msBucket(performance.now() - startedAt), resumed } });
  store().send("parts_copied");
}

/**
 * V6.4 (D-584, P260): the preparing stage, without the file: the queue
 * prepares the shorts one at a time; paused (a short open, F-5 A) the source
 * stays `preparing_shorts` and lets go of the screen; with none left, the
 * stage `shorts_ready`.
 */
async function prepare(record: SourceRecord, signal: AbortSignal): Promise<void> {
  store().patch({ progress: null });
  // V6.7 (P354a, CP 1 Q9): with `music` on, the shorts wait for the source's bed (the audio worker takes one job at a time).
  if (FEATURES.music) {
    await sourceBedRead(record, signal);
  }
  // P261 (D-586): each ready short's poster, while its session is open.
  const outcome = await prepareShorts(record.sourceId, signal, drawShortPoster);
  if (signal.aborted || outcome === "stopped" || store().status !== "preparing_shorts") {
    return;
  }
  settle();
  if (outcome === "paused") {
    return;
  }
  const written = await sources.update(record.sourceId, { stage: "shorts_ready" }).catch(() => undefined);
  if (written === undefined) {
    fail("E_STORAGE_IO", "SourceStage");
    return;
  }
  store().send("prepared");
  // V6.5 (P280a): the shorts whose path the budget left partial are read again now that nobody waits (off: nothing).
  void finishFraming(record.sourceId, signal);
}

/**
 * V6.4 (F-5 A, P260): the queue goes on ("Back to all shorts", Try again):
 * while the source is still preparing, the job runs on from there; once the
 * list is ready, a pass prepares what Try again put back.
 */
export async function resumeShorts(): Promise<void> {
  allowShorts();
  const { status, sourceId } = store();
  if (!FEATURES.director || sourceId === null || shortsRunning()) {
    return;
  }
  if (status === "preparing_shorts") {
    const row = await sources.get(sourceId).catch(() => undefined);
    if (row !== undefined) {
      await runSourcePipeline(row, undefined);
    }
  } else if (status === "shorts_ready") {
    controller = new AbortController();
    await prepareShorts(sourceId, controller.signal, drawShortPoster);
    // V6.5 (P280a): back on a ready list, the reading of its partial paths goes on (off: nothing).
    void finishFraming(sourceId, controller.signal);
  }
}

/**
 * V6.5 (P287; D-644): a finished list shown again after a reload: its shorts
 * without a path are framed, and the posters drawn before their paths are
 * drawn again, as after `shorts_ready` (with `vision` off: nothing).
 */
export function upgradeShorts(sourceId: SourceId): void {
  controller = new AbortController();
  void finishFraming(sourceId, controller.signal);
}

/** V6.4 (D-584, P260): Try again on a failed short's card: prepared again by the queue. */
export async function retryShortAt(shortId: ShortId): Promise<void> {
  if (await retryShort(shortId)) {
    // V6.9 (P454, D-957; D-938): while a later batch asks or copies, the queue is paused for it: the short waits as
    // "copied" and is prepared when the batch ends and starts the queue. `later` is never set with `shorts_control` off.
    if (FEATURES.shorts_control && useShortsStore.getState().later === true) {
      return;
    }
    await resumeShorts();
  }
}

/**
 * D-600: whether this job goes on to the Director after `transcribed`: a
 * director build, and a job started at the gate (or by the button). DC-24
 * (P267): not in a tab where the development hook `directorOff` was called;
 * a production build never reads it (`DEV_HOOKS` is false there).
 */
export function directs(record: Pick<SourceRecord, "direct">): boolean {
  return FEATURES.director && record.direct === true && !(DEV_HOOKS && directorOffInSession());
}

/**
 * Runs the job from the stage the store is in: `extracting_audio` (with the
 * file) or `transcribing` (without it). Resolves when the job ends, pauses,
 * fails or is cancelled; the store says which. V6.4: then `directing`, for a
 * job `directs` lets (D-600), or from `directing` itself after a reload.
 */
export async function runSourcePipeline(record: SourceRecord, file: File | undefined): Promise<void> {
  inHand = file ?? inHand;
  controller = new AbortController();
  const signal = controller.signal;
  wake?.release();
  wake = holdAwake(() => {
    const status = store().status;
    if (status === "extracting_audio" || status === "transcribing") {
      controller?.abort();
      void pool.cancel("media");
      pause("wake_lost", status);
    }
  });
  // V6.5 (§11): the vision worker's model and session are made while the audio is read (one call; off, nothing).
  warmVision();
  let current: SourceRecord | undefined = record;
  // V6.4 (D-592, TS §53.5): the stage this run starts in went on after a reload or a pause.
  const entered = store().status;
  if (store().status === "extracting_audio") {
    file ??= inHand;
    if (file === undefined) {
      fail("E_SOURCE_READ", "NoFile");
      return;
    }
    current = await extract(record, file, signal);
    if (current === undefined) {
      if (!signal.aborted && store().status === "extracting_audio") {
        settle();
      }
      return;
    }
    store().send("audio_done");
  }
  if (store().status === "transcribing") {
    if (FEATURES.link_source) {
      // Link release (docs/link D-803): a link's good captions fill the windows first; then nothing is missing below.
      // A chunk that cannot be fetched is "no captions": the windows are transcribed as today.
      const source = current;
      await import("./captions-windows").then((file) => file.prefillFromCaptions(source, signal)).catch(() => undefined);
      if (signal.aborted) {
        return;
      }
    }
    await transcribe(current, signal);
    // The mark is the job's, as it was started (the record given to this run).
    // V6.9 (D-923): with the control on, the job goes on by itself only when the wish in memory is "Best moments"
    // and untouched, or "Make shorts" was pressed. No entry means wait. The rule never reads the record.
    let waits = false;
    if (FEATURES.shorts_control) {
      waits = await import("../state/wish-store").then(
        (wish) => !wish.goesOnByItself(wish.savedWish(record.sourceId)),
        () => true,
      );
    }
    if (!signal.aborted && store().status === "transcribed" && directs(record) && !waits) {
      store().send("direct");
    }
  }
  keepAwake(signal);
  if (store().status === "directing" && FEATURES.director) {
    await direct(current, signal, entered === "directing");
  }
  keepAwake(signal);
  if (store().status === "copying_parts" && FEATURES.director) {
    await copy(current, signal, entered === "copying_parts");
  }
  keepAwake(signal);
  if (store().status === "preparing_shorts" && FEATURES.director) {
    await prepare(current, signal);
  }
}

/** Stops the job and removes the source: nothing of it is left (D-415). */
export async function cancelSource(): Promise<void> {
  const { status, sourceId } = store();
  // V6.4 (D-582): and the Director's working stages.
  const director = status === "directing" || status === "copying_parts" || status === "preparing_shorts";
  if (!director && status !== "extracting_audio" && status !== "transcribing" && status !== "paused" && status !== "awaiting_file" && status !== "failed") {
    return;
  }
  controller?.abort();
  settle();
  store().send("cancel");
  if (status === "extracting_audio" || status === "copying_parts") {
    await pool.cancel("media").catch(() => undefined);
  }
  // V6.4 (D-584): the short being prepared runs as the clip pipeline's job.
  if (status === "preparing_shorts") {
    await cancelJob("pipeline").catch(() => undefined);
  }
  inHand = undefined;
  if (sourceId !== null) {
    // V6.4 (D-581): its shorts too (D-415's "nothing of it is left").
    await removeShortsOf(sourceId, { rows: FEATURES.director, release: releaseClipIfOpen }).catch(() => undefined);
    await sources.removeSource(sourceId).catch(() => undefined);
    if (FEATURES.shorts_control) {
      // V6.9 (D-937): the source is deleted, and its wish with it.
      await import("../state/wish-store").then((wish) => wish.removeWish(sourceId)).catch(() => undefined);
    }
  }
  useShortsStore.getState().clear();
}
