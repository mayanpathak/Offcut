// V6.5 (P280a; v6.5implementation D-644, §11): the shorts of a ready list,
// framed again where nobody waits for it.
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
// Nothing waits for this and nothing is held back by it: it runs only while
// no short is open, the queue is not preparing and no export runs; opening a
// short, a new pass, an export or the job's signal stops it in its worker,
// and the next call goes on with the shorts not yet read. With `vision` off
// it does nothing at all.

import type { ClipId } from "../gen/domain";
import * as clipsRepo from "../persistence/clips-repo";
import * as frameStore from "../persistence/frame-store";
import type { SourceId } from "../persistence/schema";
import { useClipStore } from "../state/clip-store";
import { useShortsStore } from "../state/shorts-store";
import { finishStored, visionOn } from "./frame-clip";
import { shortsRunning } from "./prepare-shorts";

let running: Promise<void> | undefined;

/** Nobody is at work on `sourceId`'s list: it is the list shown, no short is open, the queue rests and no clip is in the editor. */
function quiet(sourceId: SourceId): boolean {
  const shorts = useShortsStore.getState();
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
    if (stored?.outcome !== "partial" || stored.finished === true) {
      continue;
    }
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
  }
}

/**
 * Reads again, one at a time, each ready short of `sourceId`'s list whose
 * stored path ended `partial`. Resolves when none is left, or when something
 * else came first; never rejects. A second call while one runs gets the same
 * run.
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
