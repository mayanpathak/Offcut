// V6.4: opening a prepared short (v6.4implementation §12, D-585, F-5 A). A
// short the queue made ready opens in the editor without redoing its work:
// the queue stops after the short being prepared, any session is let go of,
// the voice its preparation stored (`out48.f32`, and `lvl48.f32` when there
// is one, so `takeLevel` gives the levelled voice back as after a chain) is
// adopted by the audio worker, and steps 11 to 14 run on the stored
// transcript and edit with `opened`: nothing is written, no clip event is
// sent, no plan is asked for (the stored plan under the switch rule). No
// chain, no recognition. "Back to all shorts" lets go of the short and the
// queue goes on.

import { shortActionProps } from "../analytics/buckets";
import { track } from "../analytics/client";
import { FEATURES } from "../config/features";
import type { ShortId } from "../gen/domain";
import * as clipsRepo from "../persistence/clips-repo";
import * as editsRepo from "../persistence/edits-repo";
import * as opfs from "../persistence/opfs";
import * as transcriptRepo from "../persistence/transcript-repo";
import * as clipStore from "../state/clip-store";
import { useShortsStore } from "../state/shorts-store";
import { pool } from "../workers/pool";
import { cancelJob, failureShown, signalFor } from "./cancel-job";
import { answered, failureOf, processPrepared, releaseAudio, type Run } from "./pipeline-steps";
import { pauseShorts } from "./prepare-shorts";
import { resumeShorts } from "./run-source-pipeline";

/** How an open ended: the short in the editor (or its failure there), or nothing done (not a ready short). */
export type OpenOutcome = "opened" | "failed" | "ignored";

/** Whatever clip the store holds is let go of: its preview, its session, its audio, its state. */
async function letGoOfClip(): Promise<void> {
  if (clipStore.useClipStore.getState().status === "processing") {
    await cancelJob("pipeline").catch(() => undefined);
  }
  // The worker does one thing at a time: a preview that still plays would refuse the close.
  await pool.render.previewPause().catch(() => undefined);
  await pool.render.closeSession().catch(() => undefined);
  pool.audio.notify("release", {});
  const status = clipStore.useClipStore.getState().status;
  if (status === "ready" || status === "failed" || status === "rejected" || status === "accepted") {
    clipStore.reset();
  }
}

/**
 * D-585: the ready short `shortId` of the list, open in the editor as its
 * preparation left it. Resolves once it is ready (or failed there).
 */
export async function openShort(shortId: ShortId): Promise<OpenOutcome> {
  const row = useShortsStore.getState().rows.find((r) => r.shortId === shortId);
  if (row?.state !== "ready") {
    return "ignored";
  }
  // F-5 A: the queue stops after the short being prepared; this one has the session and the audio to itself.
  await pauseShorts();
  await letGoOfClip();
  const [record, stored, edits] = await Promise.all([
    clipsRepo.get(row.clipId).catch(() => undefined),
    transcriptRepo.get(row.clipId).catch(() => undefined),
    editsRepo.get(row.clipId).catch(() => undefined),
  ]);
  const short = record?.short;
  clipStore.begin(row.clipId, "user");
  clipStore.markShort();
  useShortsStore.getState().setOpen(shortId);
  if (record === undefined || short === undefined || stored === undefined) {
    const failure = { code: "E_STORAGE_IO" as const, stage: "storage" as const, retryable: false, detail: "NoShortRecord" };
    clipStore.failed(failure);
    failureShown(failure);
    return "failed";
  }
  clipStore.accepted(record.clipInfo);
  const edit = edits?.editState ?? clipStore.useClipStore.getState().edit;
  clipStore.restoreEdit(edit);
  clipStore.processing("probe_audio", false);

  const signal = signalFor("pipeline");
  const run: Run = { stage: "storage", sessionOpened: false, audioStarted: false };
  try {
    const out48 = await opfs.readAudio(row.clipId);
    const lvl48 = FEATURES.motion ? await opfs.readLevel(row.clipId).catch(() => undefined) : undefined;
    run.stage = "audio_chain";
    run.audioStarted = true;
    const transfer = lvl48 === undefined ? [out48.buffer] : [out48.buffer, lvl48.buffer];
    answered(await pool.audio.adoptVoice({ out48, ...(lvl48 !== undefined && { lvl48 }) }, { transfer }), run.stage, signal);
    await processPrepared(
      row.clipId,
      { transcript: stored.transcript, clipInfo: record.clipInfo, edit, startedAt: performance.now(), short: { assembly: short.assembly, partFiles: short.partFiles } },
      run,
      signal,
      { opened: true },
    );
    return "opened";
  } catch (error) {
    releaseAudio(run);
    if (run.sessionOpened) {
      await pool.render.closeSession().catch(() => undefined);
    }
    if (signal.aborted) {
      clipStore.cancelledRun();
      return "failed";
    }
    const failure = failureOf(error) ?? { code: "E_INTERNAL" as const, stage: run.stage, retryable: false };
    clipStore.failed(failure);
    // A failure on the screen is reported once, as any clip's (D-153).
    failureShown(failure);
    if (failureOf(error) === null) {
      throw error;
    }
    return "failed";
  }
}

/**
 * V6.4 (D-592): "Open" on a card of the list, which counts as `short_action`
 * "opened" once it is open. A batch's export opens its shorts with
 * `openShort` itself and counts them as exported instead.
 */
export async function openShortFromList(shortId: ShortId): Promise<OpenOutcome> {
  const outcome = await openShort(shortId);
  const row = useShortsStore.getState().rows.find((r) => r.shortId === shortId);
  if (outcome === "opened" && row !== undefined) {
    track({ name: "short_action", props: shortActionProps("opened", row.spec) });
  }
  return outcome;
}

/**
 * "Back to all shorts" (§12, F-5 A): the open short's session closed, its
 * audio let go of, the editor emptied, then the queue goes on where it
 * stopped. The short's own edits were kept as it was edited.
 */
export async function backToShorts(): Promise<void> {
  await letGoOfClip();
  useShortsStore.getState().setOpen(null);
  await resumeShorts();
}
