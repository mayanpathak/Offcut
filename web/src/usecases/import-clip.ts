// C-2: a clip arrives. A dropped file, or the sample clip from the asset
// host, is copied to this device, probed and validated in the media worker;
// an accepted clip goes on to the pipeline. An import can be cancelled
// (v4implementation D-152): it ends with no clip and nothing of it on this
// device. The name of a dropped file is never read, stored or sent (TS
// §25.1 P-11).

import { track } from "../analytics/client";
import { FEATURES } from "../config/features";
import type { ClipSource, DurationBucket } from "../gen/api";
import type { ClipId, DurMs } from "../gen/domain";
import { fetchAsset, SAMPLE_CLIP_PATH } from "../net/asset-fetch";
import * as clipsRepo from "../persistence/clips-repo";
import * as editsRepo from "../persistence/edits-repo";
import * as opfs from "../persistence/opfs";
import * as plansRepo from "../persistence/plans-repo";
import * as renderCacheRepo from "../persistence/render-cache-repo";
import { currentShorts, shortClips, sweepKeeping } from "../persistence/source-shorts";
import * as transcriptRepo from "../persistence/transcript-repo";
import { forImport } from "../state/blockers";
import * as clipStore from "../state/clip-store";
import * as exportStore from "../state/export-store";
import { phoneState } from "../state/phone-store";
import { pool, WorkerCallError, whenReleased } from "../workers/pool";
import type { AppFailure } from "../workers/protocol";
import { signalFor } from "./cancel-job";
import { handOff } from "./import-source";
import { hdrOk, phoneRefusal } from "./phone-video";
import { runPipeline, startTimer } from "./run-pipeline";

// Where a clip's length falls, for `clip_accepted`.
const BUCKET_LT30_MS = 30_000;
const BUCKET_LT60_MS = 60_000;

/** The name given to the sample clip's file. A name is never read back. */
const SAMPLE_FILE_NAME = "sample";

/** The one place of this file that makes a clip's id (v2implementation D-59). */
export function newClipId(): ClipId {
  return crypto.randomUUID() as ClipId;
}

function bucketOf(duration: DurMs): DurationBucket {
  if (duration < BUCKET_LT30_MS) {
    return "lt30";
  }
  return duration < BUCKET_LT60_MS ? "lt60" : "lte90";
}

function status(): clipStore.ClipState["status"] {
  return clipStore.useClipStore.getState().status;
}

/**
 * Whether a render session was opened for the clip: it is `ready`, or it
 * failed while its scene was built or after. The pipeline closes the session
 * of a clip that fails; a second close does nothing.
 */
function sessionOpened(clip: clipStore.ClipState): boolean {
  if (clip.status === "ready" || clip.status === "updating") {
    return true;
  }
  const stage = clip.failure?.stage;
  return clip.status === "failed" && (stage === "detect_scene" || stage === "storage");
}

/**
 * "Start over": lets go of the clip that is here, and of what it left on this
 * device. Nothing happens while a clip is being imported or processed, or
 * while an export runs: there is no way back to `idle` from there. V6.4
 * (D-581, DECLARED CHANGE): a short's session is closed the same way, but its
 * folder is kept: it is one of the source's list, which it goes back to.
 */
export async function dismissClip(): Promise<void> {
  const clip = clipStore.useClipStore.getState();
  if (clip.status === "idle" || forImport() !== null) {
    return;
  }
  const hadSession = sessionOpened(clip);

  // The page lets go of the clip at once: the player unmounts and detaches the preview.
  clipStore.reset();
  // An export that is over was this clip's.
  const exported = exportStore.useExportStore.getState().status;
  if (exported === "done" || exported === "failed") {
    exportStore.reset();
  }

  // What follows is tidying up. A failure in it is stored nowhere and stops
  // nothing: the next import removes the directory again.
  if (hadSession) {
    // The worker does one thing at a time: a preview that still plays would refuse the close.
    await pool.render.previewPause().catch(() => undefined);
    await pool.render.closeSession().catch(() => undefined);
  }
  if (clip.clipId !== undefined && clip.short !== true) {
    await opfs.remove(opfs.paths.clipDir(clip.clipId)).catch(() => undefined);
  }
}

/** The clip could not be brought in: it fails, and what was copied of it goes. */
async function importFailed(clipId: ClipId, failure: AppFailure): Promise<void> {
  clipStore.failed(failure);
  await opfs.remove(opfs.paths.clipDir(clipId)).catch(() => undefined);
}

/**
 * The import was cancelled (D-152): what was copied and written of the clip
 * goes first, then the clip, so that nothing of it is left once the page
 * shows the drop zone again. A failure to remove is ignored: the next
 * import sweeps the clips' directory.
 */
async function importCancelled(clipId: ClipId): Promise<void> {
  // A media worker restarted by the cancel may hold the copy a moment (D-152).
  await whenReleased(() => opfs.remove(opfs.paths.clipDir(clipId))).catch(() => undefined);
  // V6.4 (D-581, DECLARED CHANGE): only this clip's record goes, so the
  // source's shorts keep theirs; with no short on the device, as before.
  const shortsHere = (await shortClips().catch(() => [])).length > 0;
  await (shortsHere ? clipsRepo.remove(clipId) : clipsRepo.clear()).catch(() => undefined);
  clipStore.cancelledImport();
}

/**
 * Brings a clip in: the steps of v3implementation §15.1. Resolves when the
 * clip is accepted, rejected or failed; the pipeline of an accepted clip runs
 * on after that.
 */
export async function importClip(file: File, source: ClipSource): Promise<void> {
  // 1. The component shows the words of the blocker.
  if (forImport() !== null) {
    return;
  }
  // 2. One clip at a time: the one that is here goes first.
  if (status() !== "idle") {
    await dismissClip();
  }
  // That took a moment: another clip may have come meanwhile.
  if (forImport() !== null || status() !== "idle") {
    return;
  }

  // 3.
  const clipId = newClipId();
  clipStore.begin(clipId, source);
  const signal = signalFor("import");

  // 4. V7: `quota.ensureFree` takes this sweep's place (v2implementation §25).
  //    Until then one clip is kept (D-40), and so are its records: those of the
  //    clip before go with its files (v3implementation §23, item 26), and the
  //    cached export with them, or the same file dropped again would hit it
  //    (v5implementation D-228). A failure is ignored: step 7 reports a full
  //    disk, step 9 a database that fails.
  //    V6.4 (D-581, DECLARED CHANGE): the current source's shorts are kept,
  //    whatever the flag; with no short on the device the sweep is today's.
  const keep = ((await currentShorts().catch(() => null))?.clips ?? []).map((short) => short.clipId);
  if (keep.length > 0) {
    await sweepKeeping(keep).catch(() => undefined);
  } else {
    await opfs.remove(opfs.paths.clipsRoot()).catch(() => undefined);
    await Promise.all([clipsRepo.clear(), transcriptRepo.clear(), editsRepo.clear(), renderCacheRepo.clear()]).catch(() => undefined);
    // V6.2 (D-469): the plan the clip before kept, only in a build that may have
    // kept one: with `ai_plan` off the database is never upgraded to hold it.
    if (FEATURES.ai_plan) {
      await plansRepo.clear().catch(() => undefined);
    }
  }

  // 5. `probe_audio` and the total are counted from here (D-35).
  startTimer(clipId);

  // 6. Before the file is posted: the media worker may take it (D-81).
  let sourceHashPrefix: string;
  try {
    sourceHashPrefix = await clipsRepo.hashPrefix(file);
  } catch (error) {
    if (!(error instanceof DOMException && error.name === "NotReadableError")) {
      await importFailed(clipId, { code: "E_INTERNAL", stage: "import", retryable: false });
      throw error;
    }
    await importFailed(clipId, { code: "E_STORAGE_IO", stage: "import", retryable: true });
    return;
  }
  if (signal.aborted) {
    await importCancelled(clipId);
    return;
  }

  // 7. A cancel stops the copy (D-152); a media worker restarted because the
  //    copy did not stop in time fails the call as a crash, which is the cancel too.
  let probed: Awaited<
    ReturnType<typeof pool.media.importAndProbe | typeof pool.media.importAndRoute | typeof pool.media.importConvertAndRoute>
  >;
  try {
    if (FEATURES.high_res && FEATURES.finished_look) {
      // V6.6b (QT30, known issue 4): an AV1 or VP9 clip is converted to H.264 first, with the finished look.
      probed = await pool.media.importConvertAndRoute(
        {
          clipId,
          file,
          flags: { long_video: FEATURES.long_video, high_res: true, hdr_ok: hdrOk() },
          accept: { opus: FEATURES.opus_audio },
        },
        {
          onProgress: (p) => {
            if (p.convert === true) {
              clipStore.setConverting(p.done, p.total);
            }
          },
        },
      );
    } else if (FEATURES.high_res) {
      // V6.1 (D-427, DC-2, DC-3): 4K H.264 and the 16 GB limit, through `route_probe`.
      probed = await pool.media.importAndRoute({
        clipId,
        file,
        flags: { long_video: FEATURES.long_video, high_res: true, hdr_ok: hdrOk() },
        // V6.4 (D-562): the build's acceptance of Opus; the worker reads no flag.
        accept: { opus: FEATURES.opus_audio },
      });
    } else {
      probed = await pool.media.importAndProbe({ clipId, file });
    }
  } catch (error) {
    clipStore.convertDone();
    if (signal.aborted) {
      await importCancelled(clipId);
      return;
    }
    if (!(error instanceof WorkerCallError)) {
      await importFailed(clipId, { code: "E_INTERNAL", stage: "import", retryable: false });
      throw error;
    }
    await importFailed(clipId, error.failure);
    return;
  }
  clipStore.convertDone();
  if (signal.aborted) {
    await importCancelled(clipId);
    return;
  }
  if ("cancelled" in probed) {
    // Only this import's signal asks for a cancel: one that comes otherwise has gone wrong.
    await importFailed(clipId, { code: "E_INTERNAL", stage: "import", retryable: false, detail: "Cancelled" });
    return;
  }

  // App (D-1087): what this phone's video hardware cannot play is refused here, before anything is paid for.
  if (phoneState().phone && "ok" in probed) {
    const refusal = await phoneRefusal(probed.ok);
    if (refusal !== undefined) {
      probed = { rejected: refusal };
    }
  }

  // 8. A clip that cannot be used is not an error (TS §11.3). Its code alone is sent (D-97, INV-18).
  if ("rejected" in probed) {
    if ("unconvertible" in probed && probed.unconvertible !== undefined) {
      clipStore.rejectedUnconvertible(probed.unconvertible);
    } else {
      clipStore.rejected(probed.rejected);
    }
    // V6.1: REJECT_HDR is not an analytics value yet (open item 26); every V5 code is sent as before.
    if (probed.rejected !== "REJECT_HDR") {
      track({ name: "clip_rejected", props: { reject_reason: probed.rejected } });
    }
    // V6.1 (DC-1, D-421): a long file may go to the long page, the File still in memory.
    if (FEATURES.long_video && probed.rejected === "REJECT_DURATION") {
      handOff(file, "long");
    }
    await opfs.remove(opfs.paths.clipDir(clipId)).catch(() => undefined);
    return;
  }

  // 9. The clip's record, written while it is still importing: an accepted
  // clip can only go on to processing (TS §12.2). A record that cannot be
  // written fails the import, and `clip_accepted` is not sent.
  const now = Date.now();
  try {
    await clipsRepo.put({
      clipId,
      createdAt: now,
      lastOpenedAt: now,
      clipInfo: probed.ok,
      sourceBytes: clipsRepo.toBytes(file.size),
      sourceHashPrefix,
    });
  } catch (error) {
    const quota = error instanceof opfs.OpfsError && error.kind === "quota";
    await importFailed(clipId, { code: quota ? "E_STORAGE_QUOTA" : "E_STORAGE_IO", stage: "storage", retryable: true });
    return;
  }
  if (signal.aborted) {
    await importCancelled(clipId);
    return;
  }

  // 10.
  clipStore.accepted(probed.ok);
  track({
    name: "clip_accepted",
    props: { duration_bucket: bucketOf(probed.ok.duration), orientation: probed.ok.orientation, source },
  });

  // 11. Not waited for: the page shows the feed while it runs.
  void runPipeline(clipId);
}

/** The sample clip as a file, or why it could not be fetched; `null` when the fetch was cancelled. */
async function fetchSample(): Promise<File | { offline: boolean } | null> {
  // The import's signal: no clip is shown while the sample is fetched, so
  // nothing offers its cancel yet, and an aborted fetch leaves the page as it is.
  const result = await fetchAsset(SAMPLE_CLIP_PATH, { signal: signalFor("import") });
  if (!result.ok && result.cause === "aborted") {
    return null;
  }
  if (!result.ok) {
    return { offline: result.cause === "offline" };
  }
  try {
    return new File([await result.response.blob()], SAMPLE_FILE_NAME);
  } catch (error) {
    // A `TypeError` is how a body reports that the network went away under it.
    if (error instanceof TypeError) {
      return { offline: true };
    }
    throw error;
  }
}

async function runSampleImport(): Promise<void> {
  if (forImport() !== null) {
    return;
  }
  const sample = await fetchSample();
  if (sample === null) {
    return;
  }
  if (sample instanceof File) {
    await importClip(sample, "sample");
    return;
  }
  // The fetch took a while: a clip that came meanwhile is left alone.
  if (forImport() !== null || status() !== "idle") {
    return;
  }
  // idle → importing → failed: the page shows the failure where it shows any other.
  clipStore.begin(newClipId(), "sample");
  clipStore.failed(
    sample.offline
      ? { code: "E_NET_OFFLINE", stage: "import", retryable: true }
      : { code: "E_INTERNAL", stage: "import", retryable: false },
  );
}

let sampleImport: Promise<void> | undefined;

/**
 * Fetches the sample clip from the asset host and imports it (D-48). A
 * second call while the first still fetches joins it: the clip is fetched
 * once.
 */
export function importSampleClip(): Promise<void> {
  sampleImport ??= runSampleImport().finally(() => {
    sampleImport = undefined;
  });
  return sampleImport;
}
