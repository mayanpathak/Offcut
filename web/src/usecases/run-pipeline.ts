// C-3, C-4: from an accepted clip to one that can be previewed. The audio is
// decoded, the speech model is made ready and hears it, the visual events are
// found and made the rules plan, and the scene is built from the plan on the
// clip's identity time map (TS §9, §40.8). Every step runs in a worker; this
// file puts them in order, keeps the clip store up to date and measures the
// stages around the calls (v2implementation D-35). A run can be cancelled
// (v4implementation D-152): it stops at its next step and ends with the clip
// `accepted`. Nothing here calls the API (INV-3), and nothing of what was
// said leaves in an analytics event. The one exception is cloud mode
// (cloudimplementation §8.5, D-375): `transcribe-cloud.ts` sends the clip's
// sound, and any failure there finishes the clip on the device.
// V6.2 (v6.2implementation D-467): with `ai_plan` on, an AI plan is asked for
// once the prosody is measured (`choose-plan.ts`), and step 12 uses it in
// place of the rules plan when it keeps an item; with the flag off, as before.
// V6.3 (D-550, P232): steps 11 to 14 are `processPrepared` in
// `pipeline-steps.ts`, moved as they were; this file runs steps 1 to 10.

import { track } from "../analytics/client";
import { FEATURES } from "../config/features";
import type { DownloadOutcome } from "../gen/api";
import type { ClipId, Transcript } from "../gen/domain";
import * as modelManager from "../models/model-manager";
import * as opfs from "../persistence/opfs";
import * as clipStore from "../state/clip-store";
import { useAuthStore } from "../state/auth-store";
import { useCloudStore } from "../state/cloud-store";
import { useModelStore } from "../state/model-store";
import { pool } from "../workers/pool";
import { WorkerCallError } from "../workers/pool"; // App (P472)
import { phoneState } from "../state/phone-store"; // App (P472)
import { holdAwake } from "../platform/wake-lock"; // App (P473)
import type { AppFailure } from "../workers/protocol";
import { failureShown, signalFor } from "./cancel-job";
// V6.5 (§11): the vision worker, warmed when a clip's run starts.
import { warmVision } from "./frame-clip";
import {
  answered,
  capMs,
  failureOf,
  goOn,
  owned,
  processPrepared,
  releaseAudio,
  type Run,
  RunCancelled,
  settle,
  type Settled,
} from "./pipeline-steps";
import { restartShort } from "./prepare-short";
import { startLook } from "./look-defaults";
// V6.7 (P349b): a new clip's sound.
import { startSound } from "./sound-defaults";
import { isNewEdit, startFillers } from "./filler-default";
import { isV5, startEnhance } from "./set-enhance";
import { transcribeInCloud } from "./transcribe-cloud";

// When the import of a clip began. `probe_audio` and the total are counted
// from there (D-35), and `importClip` is what knows the moment.
let importStarted: { clipId: ClipId; at: number } | undefined;

/** Called by `importClip` as the copy of the file begins: the clip's time is counted from now. */
export function startTimer(clipId: ClipId): void {
  importStarted = { clipId, at: performance.now() };
}

// --- The speech model (C-3) --------------------------------------------------

function outcomeOf(failure: AppFailure | null): DownloadOutcome {
  if (failure === null) {
    return "ok";
  }
  return failure.code === "E_MODEL_HASH" ? "hash_mismatch" : "failed";
}

/**
 * Makes the model ready and says how that went: `null`, or the failure. It
 * never rejects. When files had to be downloaded, `model_download` is
 * tracked once the download is over, whatever became of the clip meanwhile;
 * a download that was cancelled is not (`job_cancelled` says so, D-152), and
 * its bytes stay for the next run.
 */
async function waitForModel(): Promise<AppFailure | null> {
  const startedAt = performance.now();
  const signal = signalFor("model");
  // What was on this device when the download began. `undefined`: nothing was downloaded.
  let onDisk: number | undefined;
  let failure: AppFailure | null = null;
  try {
    await modelManager.ensureReady((p) => {
      onDisk ??= p.done;
    }, signal);
  } catch (error) {
    failure =
      error instanceof modelManager.ModelFailure
        ? error.failure
        : { code: "E_INTERNAL", stage: "model", retryable: false };
  }
  if (signal.aborted) {
    return failure;
  }
  if (onDisk !== undefined || failure !== null) {
    track({
      name: "model_download",
      props: {
        outcome: outcomeOf(failure),
        duration_ms: capMs(performance.now() - startedAt),
        resumed: (onDisk ?? 0) > 0,
      },
    });
  }
  return failure;
}

let modelWait: Promise<AppFailure | null> | undefined;

/** One wait for one download: a second clip that comes while it runs joins it, and it is tracked once. */
function modelReady(): Promise<AppFailure | null> {
  modelWait ??= waitForModel().finally(() => {
    modelWait = undefined;
  });
  return modelWait;
}

// --- The pipeline (C-4) ------------------------------------------------------

/**
 * Cloud or device for this run (D-368): cloud only with the flag on, a
 * server that has not said no, the card on "Cloud", and a person signed in
 * now. Nothing waits here: a session still being restored is not signed in.
 */
function chooseMode(): "cloud" | "device" {
  if (!FEATURES.cloud_transcribe) {
    return "device";
  }
  const { availability, choice } = useCloudStore.getState();
  if (availability === "unavailable" || choice !== "cloud") {
    return "device";
  }
  return useAuthStore.getState().status === "signed_in" ? "cloud" : "device";
}

/**
 * 6. A model that cannot be had ends the clip, once the chain has settled.
 * A download that was cancelled ends the run as cancelled (D-152). `false`:
 * the run ended here.
 */
async function modelOrEnd(
  model: Promise<AppFailure | null>,
  chain: Promise<Settled<unknown>>,
  run: Run,
  signal: AbortSignal,
): Promise<boolean> {
  const modelFailure = await model;
  if (signal.aborted) {
    await chain;
    throw new RunCancelled();
  }
  if (modelFailure !== null) {
    await chain;
    releaseAudio(run);
    clipStore.failed(modelFailure);
    failureShown(modelFailure);
    return false;
  }
  return true;
}

/**
 * 7, 8. (B1, C) The model is loaded for this clip, hears it, and gives its
 * memory back before the render session opens (INV-12).
 */
async function hearOnDevice(
  pcm16: Float32Array<ArrayBuffer>,
  chain: Promise<Settled<unknown>>,
  run: Run,
  signal: AbortSignal,
): Promise<{ ok: Transcript } | { rejected: "NoSpeech" }> {
  run.stage = "asr";
  clipStore.processing("asr", false);
  let heard: { ok: Transcript } | { rejected: "NoSpeech" };
  try {
    const { modelId } = await modelManager.cacheInfo();
    goOn(signal);
    const asrStartedAt = performance.now();
    const { backend } = answered(await pool.asr.load({ modelId, backend: "webgpu" }), run.stage, signal);
    heard = answered(
      await pool.asr.transcribe(
        { pcm16 },
        {
          transfer: [pcm16.buffer],
          onProgress: (p) => {
            // "Transcribing…" comes with the first message.
            if (p.feed !== undefined) {
              clipStore.pushFeed(p.feed);
            }
          },
        },
      ),
      run.stage,
      signal,
    );
    track({
      name: "stage_timing",
      props: { stage: "asr", duration_ms: capMs(performance.now() - asrStartedAt), asr_backend: backend },
    });
    answered(await pool.asr.unload(), run.stage, signal);
  } catch (error) {
    // The chain is joined and the model unloaded; the earlier failure is stored (D-90).
    const failedAt = performance.now();
    const c = await chain;
    await pool.asr.unload().catch(() => undefined);
    throw "failure" in c && c.at < failedAt && failureOf(error) !== null ? c.failure : error;
  }
  return heard;
}

/**
 * Steps 2 to 14 of v3implementation §15.2. A failure is thrown; `runPipeline`
 * stores it. A cancel is thrown as `RunCancelled`, after the chain has
 * settled, as a failure is.
 */
async function steps(clipId: ClipId, startedAt: number, run: Run, signal: AbortSignal): Promise<void> {
  // 1a. V6.2 (D-486, P208): with `motion` on, a clip's Enhance settings are
  //     set once, before its first scene: the remembered state, else the
  //     recommended one. A run that starts again keeps the clip's own.
  //     V5's settings leave the edit as V6.1 wrote it (DC-16).
  if (clipStore.useClipStore.getState().edit.enhance === undefined) {
    const start = await startEnhance();
    if (start !== undefined && !isV5(start)) {
      clipStore.setStartEnhance(start);
    }
  }
  // 1a. V6.6b (D-673, F-2, P313): with `finished_look`, a new clip's look is
  //     set the same way: `Look::defaults` with the remembered progress bar.
  //     A run that starts again keeps the clip's own. Without the flag no
  //     look is set and the edit is written as V6.5.1 wrote it (DC-29).
  if (clipStore.useClipStore.getState().edit.look === undefined) {
    const look = await startLook();
    if (look !== undefined) {
      clipStore.setStartLook(look);
    }
  }
  // 1a'. V6.7 (P349b, F-2): with `music` on, a new clip's sound is set the
  //      same way: both switches as last left (both on by default), no track
  //      (the suggestion). A run that starts again keeps the clip's own.
  //      Without the flag no sound is set and the edit is V6.6b's (D-726).
  // App (D-1257): and a new clip's filler words leave it, unless the person turned that off.
  if (isNewEdit(clipStore.useClipStore.getState().edit)) {
    await startFillers();
  }
  if (clipStore.useClipStore.getState().edit.sound === undefined) {
    const sound = await startSound();
    if (sound !== undefined) {
      clipStore.setStartSound(sound);
    }
  }
  const { clipInfo, edit } = clipStore.useClipStore.getState();
  if (clipInfo === undefined) {
    throw new Error("runPipeline: the clip has no ClipInfo");
  }

  // 1b. Cloud or device, once for this run (D-368).
  const mode = chooseMode();
  // App (D-1031): a phone never loads the speech model. Nothing has started yet: the clip ends here, with "Try again".
  if (mode === "device" && phoneState().phone) {
    throw new WorkerCallError({ code: "E_MODEL_DOWNLOAD", stage: "asr", retryable: true, detail: "CloudOnly" });
  }
  clipStore.setAsrMode(mode);

  // 2. The model, beside the audio (C-3). The clip waits for it at step 6.
  //    In cloud mode it is not wanted, and not downloaded (D-369).
  let model = mode === "device" ? modelReady() : undefined;
  if (model !== undefined && useModelStore.getState().status !== "ready") {
    clipStore.processing("probe_audio", true);
  }

  // 3. (A) The audio, at both rates. The stage began with the import (D-35).
  const audio = answered(await pool.media.extractAudio({ clipId }), run.stage, signal);
  track({ name: "stage_timing", props: { stage: "probe_audio", duration_ms: capMs(performance.now() - startedAt) } });
  const pcm16 = owned(audio.pcm16);
  const pcm48 = owned(audio.pcm48);

  // 4, 5. (B2) The voice chain runs beside the model wait and ASR, and owns
  //    `pcm48` from here (D-90). Every path below waits for it.
  clipStore.pushFeed({ kind: "cleaning_voice" });
  const chainAt = performance.now();
  run.audioStarted = true;
  const chain = settle(
    pool.audio
      // V6.7 (D-763, P350): with `music` on, the source is kept for its bed.
      .runChain({ pcm48, ...(FEATURES.motion && { level: true }), ...(FEATURES.music && { keepSource: true }) }, { transfer: [pcm48.buffer] })
      .then((r) => answered(r, "audio_chain", signal)),
  ).then((c) => {
    if ("ok" in c) {
      track({ name: "stage_timing", props: { stage: "audio_chain", duration_ms: capMs(c.at - chainAt) } });
    }
    return c;
  });

  // 7c. (cloud) The clip's sound is sent, its words come back (D-372). Any
  //     failure falls back, once, to the device path below (D-348, D-369).
  let heard: { ok: Transcript } | { rejected: "NoSpeech" } | undefined;
  if (mode === "cloud") {
    run.stage = "asr";
    clipStore.processing("asr", false);
    const asrStartedAt = performance.now();
    const cloud = await transcribeInCloud(pcm16, signal);
    if (signal.aborted) {
      await chain;
      throw new RunCancelled();
    }
    if ("fallback" in cloud) {
      if (phoneState().phone) {
        // App (D-1031): nor after the cloud failed. The voice chain settles first, as on every path that throws (D-90).
        await chain;
        throw new WorkerCallError({ code: cloud.fallback === "limited" ? "E_API_RATE_LIMITED" : "E_MODEL_DOWNLOAD", stage: "asr", retryable: true, detail: "CloudOnly" });
      }
      clipStore.cloudFellBack(cloud.fallback);
      model = modelReady();
      if (useModelStore.getState().status !== "ready") {
        clipStore.processing("asr", true);
      }
    } else {
      heard = cloud;
      track({
        name: "stage_timing",
        props: { stage: "asr", duration_ms: capMs(performance.now() - asrStartedAt), asr_backend: "cloud" },
      });
    }
  }

  if (heard === undefined) {
    // 6. The device path, as before cloud transcription.
    if (!(await modelOrEnd(model ?? modelReady(), chain, run, signal))) {
      return;
    }
    // 7, 8.
    heard = await hearOnDevice(pcm16, chain, run, signal);
  }

  // 9. Too few words to caption: once the chain has settled, the clip cannot
  //    be used, and its file goes. Its record stays until the next import.
  if ("rejected" in heard) {
    await chain;
    releaseAudio(run);
    clipStore.noSpeech();
    track({ name: "clip_rejected", props: { reject_reason: "REJECT_NO_SPEECH" } });
    await opfs.remove(opfs.paths.clipDir(clipId)).catch(() => undefined);
    return;
  }
  const transcript = heard.ok;

  // 10. The chain's failure, if it had one.
  run.stage = "audio_chain";
  const c = await chain;
  goOn(signal);
  if ("failure" in c) {
    throw c.failure;
  }

  // 11 to 14 (D-550): `pipeline-steps.ts`.
  await processPrepared(clipId, { transcript, clipInfo, edit, startedAt }, run, signal);
}

/**
 * Takes the accepted clip to `ready`, or to `failed` or `rejected`. A clip
 * that failed goes through the same steps again (`retry`, D-153), and so does
 * one whose run was cancelled. A failure of a worker, of the model or of the
 * storage is stored on the clip and sends `client_error` once (D-153,
 * `failureShown`; the card that shows it reports the same failure, which
 * is not sent again). A cancelled run ends with the clip `accepted` (D-152).
 */
export async function runPipeline(clipId: ClipId): Promise<void> {
  const clip = clipStore.useClipStore.getState();
  if (clip.clipId !== clipId) {
    throw new Error("runPipeline: this is not the clip in work");
  }
  // V6.3 (§12.6, P234): a short has no source file of its own: Retry and
  // "Process again" start it again from its record and part files.
  if (clip.short === true) {
    await restartShort(clipId);
    return;
  }
  // A clip that did not come through `importClip`, or runs again, is timed from here.
  const first = importStarted?.clipId === clipId && clip.status === "accepted" && !clip.cancelled;
  const startedAt = first ? (importStarted?.at ?? performance.now()) : performance.now();

  // 1. accepted → processing, or failed → processing. The store refuses the step from any other state (INV-16).
  if (clip.status === "failed") {
    clipStore.retried();
  } else {
    clipStore.processing("probe_audio", false);
  }
  if (clipStore.useClipStore.getState().status !== "processing") {
    return;
  }

  // V6.5 (§11): an accepted clip's run warms the vision worker (one call; off, nothing).
  warmVision();
  const signal = signalFor("pipeline");
  const run: Run = { stage: "probe_audio", sessionOpened: false, audioStarted: false };
  const awake = phoneState().phone ? holdAwake(() => undefined) : undefined; // App (D-1000, D-1038)
  try {
    await steps(clipId, startedAt, run, signal);
  } catch (error) {
    // Every path that throws has let the chain settle (D-90): the audio is let
    // go. The model was unloaded where it failed; the render session is closed here.
    releaseAudio(run);
    if (run.sessionOpened) {
      await pool.render.closeSession().catch(() => undefined);
    }
    // A worker restarted by the cancel (Prompt 118) fails its call as a crash: that is the cancel too.
    if (signal.aborted) {
      clipStore.cancelledRun();
      return;
    }
    const failure = failureOf(error);
    const shown = failure ?? { code: "E_INTERNAL", stage: run.stage, retryable: false };
    clipStore.failed(shown);
    // The stage shows every failure of a clip: it is reported now, once (the card's report is the same failure).
    failureShown(shown);
    if (failure === null) {
      // A fault of this file. The clip is shown as failed, and the fault is not hidden behind that.
      throw error;
    }
  } finally {
    awake?.release();
  }
}
