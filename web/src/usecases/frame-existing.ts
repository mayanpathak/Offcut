// V6.5 (P280a, P286; v6.5implementation D-644, §11): the shorts of a ready
// list, framed where nobody waits for it, and their posters drawn again.
//
// A short the queue prepares is framed inside `VISION_BUDGET_MS`, beside its
// plan (D-641). On a source with a keyframe only every few seconds that
// budget reads one stretch closely and the rest once every few seconds, and
// the pass ends `partial`: between two such samples a cut from one camera to
// another is not found, and the crop slides where it should jump (CP 1's
// questions 7 and 8). So once the list is ready, each ready short whose
// stored path is `partial` is read again, unhurried, one at a time
// (`frame-clip.ts` `finishStored`): its file then holds the whole path and
// says `finished`, and its row that its poster was drawn before it.
//
// P286 (D-644): a ready short with **no** stored path at all (made before
// V6.5, or prepared before the face model and its runtime had arrived) is
// framed the same way. And a short whose row says its poster was drawn
// before its path came (`posterStale`) has the poster drawn again
// (`redraw-poster.ts`), as the queue's resting work.
//
// Nothing waits for this and nothing is held back by it: it runs only while
// no short is open, the queue is not preparing and no export runs; opening a
// short, a new pass, an export or the job's signal stops it, and the next
// call goes on with the shorts not yet done. With `vision` off it does
// nothing at all.

import { FEATURES } from "../config/features";
import type { ClipId } from "../gen/domain";
import * as clipsRepo from "../persistence/clips-repo";
import * as frameStore from "../persistence/frame-store";
import type { SourceId } from "../persistence/schema";
import { useClipStore } from "../state/clip-store";
import { useShortsStore } from "../state/shorts-store";
import { useSourceStore } from "../state/source-store";
import { finishStored, visionOn } from "./frame-clip";
import { shortsRunning, whileResting } from "./prepare-shorts";
import { redrawPoster, stalePosters } from "./redraw-poster";

let running: Promise<void> | undefined;

/**
 * The shorts a pass could store nothing for (no detector on this device, a
 * file that cannot be read): not asked again on this page, so a list that
 * cannot be framed costs one try a short, not one at every return to it.
 */
const left = new Set<ClipId>();

/** Nobody is at work on `sourceId`'s list: it is the list shown, no short is open, the queue rests and no clip is in the editor. */
function quiet(sourceId: SourceId): boolean {
  const shorts = useShortsStore.getState();
  // V6.10 (P552, §6.5): and the video is still the one shown, so "Start over" ends every pass at the card in hand.
  if (FEATURES.brand_kit && useSourceStore.getState().sourceId !== sourceId) {
    return false;
  }
  return shorts.sourceId === sourceId && shorts.open === null && !shortsRunning() && useClipStore.getState().status === "idle";
}

async function loop(sourceId: SourceId, signal: AbortSignal): Promise<void> {
  /** The shorts this pass has looked at: each is read once a call, whatever came of it. */
  const seen = new Set<ClipId>();
  for (;;) {
    if (signal.aborted || !quiet(sourceId)) {
      return;
    }
    const row = useShortsStore.getState().rows.find((r) => r.state === "ready" && !r.deleted && !seen.has(r.clipId));
    if (row === undefined) {
      return;
    }
    seen.add(row.clipId);
    const stored = await frameStore.read(row.clipId);
    // No path at all (P286), or one its budget left partial and nobody has read again (P280a).
    const unread = stored === undefined ? !left.has(row.clipId) : stored.outcome === "partial" && stored.finished !== true;
    if (unread) {
      const record = await clipsRepo.get(row.clipId).catch(() => undefined);
      const short = record?.short;
      if (record === undefined || short === undefined) {
        continue;
      }
      const media = { clipInfo: record.clipInfo, short: { assembly: short.assembly, partFiles: short.partFiles }, mode: "background" as const };
      const outcome = await finishStored(row.clipId, media, signal, () => quiet(sourceId));
      if (outcome === "halted") {
        // Something else wants the worker: the next call goes on from this short.
        return;
      }
      if (outcome === "left" && stored === undefined) {
        left.add(row.clipId);
      }
    }
    if (signal.aborted || !quiet(sourceId)) {
      return;
    }
    // P286: its poster, when it was drawn before the path came (just now, or while the queue prepared it).
    if ((await stalePosters(sourceId)).has(row.shortId)) {
      await whileResting(signal, (stop) => redrawPoster(row, stop));
    }
  }
}

/**
 * Frames, one at a time, each ready short of `sourceId`'s list that has no
 * stored path or whose path ended `partial`, and draws again each poster
 * that was drawn before its short's path came. Resolves when none is left,
 * or when something else came first; never rejects. A second call while one
 * runs gets the same run.
 */
export function finishFraming(sourceId: SourceId, signal: AbortSignal): Promise<void> {
  if (!visionOn()) {
    return Promise.resolve();
  }
  running ??= loop(sourceId, signal)
    .catch(() => undefined)
    .finally(() => {
      running = undefined;
    });
  return running;
}

/** V6.10 (P552): once no pass is under way. */
export async function framingDone(): Promise<void> {
  while (running !== undefined) {
    await running;
  }
}

/** Tests only: the shorts given up on, forgotten. */
export function forgetLeft(): void {
  left.clear();
}
