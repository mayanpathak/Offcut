// Going on with a long source (v6.1implementation D-419, §9.4, §10.3): after a
// pause, after a failure, after a reload ("Continue your video"), and when the
// same file is dropped again for a source that was still extracting. A file is
// the same when its size and its hash prefix both match the record (D-81);
// another is refused with "This is a different file". V6.4 (D-582, D-600):
// with `director` on, a reload goes on with the Director's stages, and "Make
// shorts from it" directs a source a V6.1-era job left at `transcribed`.
// (P259) A source waiting for its file to copy the shorts' parts goes on with
// the same file (`copy_again`), or with the shorts already copied (D-601).

import { FEATURES } from "../config/features";
import * as clipsRepo from "../persistence/clips-repo";
import * as entitlementRepo from "../persistence/entitlement-repo";
import { getAiPlanSwitch } from "../persistence/prefs-repo";
import type { SourceRecord } from "../persistence/schema";
import * as shortsRepo from "../persistence/shorts-repo";
import * as sources from "../persistence/sources-repo";
import { useAuthStore } from "../state/auth-store";
import { forSource } from "../state/blockers";
import { usePlanStore } from "../state/plan-store";
import { useShortsStore } from "../state/shorts-store";
import { useSourceStore } from "../state/source-store";
import { keepCopiedOnly } from "./copy-short-parts";
import { gateAllowance } from "./request-shorts";
import { directs, fileInHand, runSourcePipeline, upgradeShorts } from "./run-source-pipeline";
import { resumeShorts } from "./run-source-pipeline"; // V6.9 (P444)

function store() {
  return useSourceStore.getState();
}

async function record(): Promise<SourceRecord | undefined> {
  const id = store().sourceId;
  return id === null ? undefined : sources.get(id).catch(() => undefined);
}

/**
 * At start (D-419): the newest source a reload left. One still working is
 * offered as "Continue your video"; a transcribed one shows its transcript.
 * Never called with `long_video` off, so production never opens the source stores.
 */
export async function restoreSource(): Promise<void> {
  if (!FEATURES.long_video || store().status !== "idle") {
    return;
  }
  const newest = await sources.newest().catch(() => undefined);
  if (newest === undefined) {
    return;
  }
  // V6.9 (D-923, D-937): the wish is read from the device before either path, so a reload has the draft too. A
  // transcribed source goes on by itself only by the one rule; no entry (after "Start over", or a device that
  // could not save) means wait.
  let waits = false;
  if (FEATURES.shorts_control) {
    waits = await import("../state/wish-store").then(
      (wish) => !wish.goesOnByItself(wish.restoreWish(newest.sourceId)),
      () => true,
    );
    if (store().status !== "idle") {
      return;
    }
  }
  // V6.4 (D-582, D-600): with `director` on, a source past `transcribed`, or one
  // a job started at the gate left there, goes on with the Director's stages.
  // DC-24 (P267): `directs` also holds the development hook `directorOff` back.
  if (FEATURES.director && (newest.stage !== "transcribed" || (directs(newest) && !waits))) {
    if (newest.stage !== "extracting_audio" && newest.stage !== "transcribing") {
      await restoreDirected(newest);
      return;
    }
  }
  // Any later stage with `director` off shows the transcript, as a transcribed source does (the kill switch, §2.3).
  if (newest.stage !== "extracting_audio" && newest.stage !== "transcribing") {
    const transcript = await sources.getMaster(newest.sourceId).catch(() => undefined);
    if (transcript !== undefined && store().status === "idle") {
      store().patch({ sourceId: newest.sourceId, info: newest.sourceInfo, transcript });
      store().send("restore_transcribed");
    }
    return;
  }
  store().patch({ resumable: { sourceId: newest.sourceId, stage: newest.stage }, info: newest.sourceInfo });
}

/** V6.10 (P558, D-1108): the longest a restored request waits for the session: the page after a sign-in link asks for none. */
const SESSION_WAIT_MS = 100_000;

/** Whether a request will leave at all: not with the AI switched off, and not after "I will pick them myself". */
async function asks(sourceId: SourceRecord["sourceId"]): Promise<boolean> {
  const { savedWish } = await import("../state/wish-store");
  return savedWish(sourceId)?.draft.way !== "pick" && (await getAiPlanSwitch());
}

/**
 * V6.10 (P558, D-1108): resolves when the page knows whether the person is
 * signed in. Nothing at the start waits for the refresh, and a request that
 * leaves before it reads "signed out". A device with no token has nobody to
 * wait for. The refresh's own end ends the wait, whatever it is.
 */
async function sessionKnown(sourceId: SourceRecord["sourceId"]): Promise<void> {
  const known = (): boolean => useAuthStore.getState().status !== "unknown";
  if (known() || !(await asks(sourceId)) || (await entitlementRepo.get().catch(() => undefined)) === undefined) {
    return;
  }
  await new Promise<void>((resolve) => {
    const done = (): void => {
      clearTimeout(timer);
      stop();
      resolve();
    };
    const timer = setTimeout(done, SESSION_WAIT_MS);
    const stop = useAuthStore.subscribe(() => {
      if (known()) {
        done();
      }
    });
    // It came while the device was read.
    if (known()) {
      done();
    }
  });
}

/**
 * V6.4 (D-582): a reload of a director build's source past `transcribed`:
 * directing and preparing go on at once without the file; copying waits for
 * it (`awaiting_file`, P259); a finished list is shown. The list's rows come
 * from the shorts store.
 */
async function restoreDirected(newest: SourceRecord): Promise<void> {
  const transcript = await sources.getMaster(newest.sourceId).catch(() => undefined);
  if (transcript === undefined || store().status !== "idle") {
    return;
  }
  const rows = await shortsRepo.listBySource(newest.sourceId).catch(() => []);
  useShortsStore.getState().setRows(newest.sourceId, rows);
  store().patch({ sourceId: newest.sourceId, info: newest.sourceInfo, transcript });
  if (newest.stage === "transcribed") {
    store().send("restore_directing");
    // V6.10 (P558, D-1108): the session first; the source may have been left meanwhile ("Start over").
    if (FEATURES.shorts_control) {
      await sessionKnown(newest.sourceId);
      if (store().status !== "directing" || store().sourceId !== newest.sourceId) {
        return;
      }
    }
    await runSourcePipeline(newest, undefined);
  } else if (newest.stage === "directed") {
    store().send("restore_copying");
  } else if (newest.stage === "parts_copied") {
    store().send("restore_preparing");
    // P260: preparing goes on at once, from the first short not ready.
    await runSourcePipeline(newest, undefined);
  } else {
    store().send("restore_shorts_ready");
    // V6.5 (P287; D-644): the list is shown again: what its shorts are owed of framing goes on (off: nothing).
    upgradeShorts(newest.sourceId);
    // V6.9 (D-938, §6.4): a later batch's shorts that were copied and not yet prepared start the queue again.
    if (FEATURES.shorts_control && rows.some((row) => row.state === "copied" || row.state === "preparing")) void resumeShorts();
  }
}

/**
 * V6.4 (D-600): "Make shorts from it" on a transcribed source a V6.1-era job
 * left: the source is marked as directing (so a reload goes on), then directs.
 * P266 (D-591, the founder's B7 Q3): the gate's allowance line is shown
 * above the button first (`readMakeShortsAllowance`); one click directs.
 */
export async function makeShortsFrom(): Promise<void> {
  if (!FEATURES.director || store().status !== "transcribed" || forSource() !== null) {
    return;
  }
  const row = await record();
  if (row === undefined) {
    return;
  }
  store().patch({ allowance: null });
  const marked = (await sources.update(row.sourceId, { direct: true }).catch(() => undefined)) ?? { ...row, direct: true as const };
  store().send("direct");
  await runSourcePipeline(marked, undefined);
}

/**
 * V6.4 (D-591, D-600; B7 Q3): the line above "Make shorts from it", read
 * once when the transcript screen shows the button: the same line, and the
 * same single read, as the gate's.
 */
export async function readMakeShortsAllowance(): Promise<void> {
  if (!FEATURES.director || store().status !== "transcribed" || store().allowance !== null) {
    return;
  }
  const row = await record();
  if (row === undefined) {
    return;
  }
  const line = await gateAllowance(row.sourceHashPrefix, row.sourceInfo.duration, usePlanStore.getState().switchOn);
  if (store().status === "transcribed" && store().sourceId === row.sourceId) {
    store().patch({ allowance: line });
  }
}

/** "Continue your video": transcription goes on at once; extraction waits for the file (D-419). */
export async function resumeSource(): Promise<void> {
  const resumable = store().resumable;
  if (resumable === null || store().status !== "idle" || forSource() !== null) {
    return;
  }
  const row = await sources.get(resumable.sourceId).catch(() => undefined);
  if (row === undefined) {
    store().patch({ resumable: null });
    return;
  }
  store().patch({ sourceId: row.sourceId, info: row.sourceInfo, resumable: null });
  await sources.update(row.sourceId, { lastOpenedAt: Date.now() }).catch(() => undefined);
  if (row.stage === "transcribing") {
    store().send("restore_transcribe");
    await runSourcePipeline(row, undefined);
  } else {
    store().send("restore_audio");
  }
}

/** A file dropped while the source waits for it: the same file continues; another is refused. */
export async function dropSameFile(file: File): Promise<"continued" | "different" | "ignored"> {
  if (store().status !== "awaiting_file" || forSource() !== null) {
    return "ignored";
  }
  const row = await record();
  if (row === undefined) {
    return "ignored";
  }
  let hash: string;
  try {
    hash = await clipsRepo.hashPrefix(file);
  } catch {
    store().patch({ differentFile: true });
    return "different";
  }
  if (file.size !== row.sourceBytes || hash !== row.sourceHashPrefix) {
    store().patch({ differentFile: true });
    return "different";
  }
  store().patch({ differentFile: false, failure: null });
  // V6.4 (P259): a source that waits to copy its shorts' parts copies them; one that was extracting extracts.
  store().send(FEATURES.director && row.stage === "directed" ? "copy_again" : "file_again");
  await runSourcePipeline(row, file);
  return "continued";
}

/**
 * V6.4 (D-601, P259): "Continue with the shorts already kept": while the
 * source waits for its file to copy, the shorts not yet copied are dropped
 * and preparing starts on the others. Not offered, and nothing done, with
 * none copied.
 */
export async function continueWithKept(): Promise<"continued" | "ignored"> {
  if (!FEATURES.director || store().status !== "awaiting_file" || forSource() !== null) {
    return "ignored";
  }
  const row = await record();
  if (row?.stage !== "directed") {
    return "ignored";
  }
  const kept = await keepCopiedOnly(row.sourceId).catch(() => 0);
  if (kept === 0 || store().status !== "awaiting_file") {
    return "ignored";
  }
  const written = (await sources.update(row.sourceId, { stage: "parts_copied" }).catch(() => undefined)) ?? { ...row, stage: "parts_copied" as const };
  store().patch({ differentFile: false, failure: null });
  store().send("keep_copied");
  await runSourcePipeline(written, undefined);
  return "continued";
}

/** Continue, from a pause or a failure: back to the stage it left, the file asked for when it is gone. */
export async function continueSource(): Promise<void> {
  const state = store();
  if (forSource() !== null) {
    return;
  }
  const row = await record();
  if (row === undefined) {
    return;
  }
  if (state.status === "paused") {
    const from = state.paused?.from ?? "transcribing";
    store().patch({ paused: null });
    if (from === "extracting_audio" && fileInHand() === undefined) {
      // A pause while the sound was read, and the file is no longer in hand: ask for it.
      store().send("fail");
      store().send("retry_audio");
      return;
    }
    store().send(from === "extracting_audio" ? "continue_audio" : "continue_transcribe");
    await runSourcePipeline(row, fileInHand());
    return;
  }
  if (state.status === "failed") {
    store().patch({ failure: null });
    // V6.4 (D-593, P259): a failure while copying (too little room) checks again: with the file in
    // hand at once, without it the file is asked for.
    if (FEATURES.director && row.stage === "directed") {
      store().send("retry_copying");
      const file = fileInHand();
      if (file !== undefined) {
        store().send("copy_again");
        await runSourcePipeline(row, file);
      }
      return;
    }
    // V6.4 (D-582): a failure while directing goes back to directing, without the file.
    if (FEATURES.director && row.stage === "transcribed" && row.direct === true) {
      store().send("retry_directing");
      await runSourcePipeline(row, undefined);
      return;
    }
    if (row.stage === "extracting_audio") {
      store().send("retry_audio");
      return;
    }
    store().send("retry_transcribe");
    await runSourcePipeline(row, undefined);
  }
}
