// V6.10 (P552, v6.10implementation D-1128, §6.5 step 5): after the brand has moved, the pictures in the list are
// drawn again, quietly. Nothing is marked: a row remembers the brand its picture was drawn with, `stalePosters` names
// the ones that differ, and the pass that exists (`finishFraming`) draws them one at a time, giving way to a person as
// it always does. That pass comes by itself after the queue, after "Back to all shorts" and when a list is restored;
// this only starts one more when the list rests. It has a stop signal of its own: the one of the page's job belongs
// to "Cancel" on a new video.

import type { SourceId } from "../persistence/schema";
import { useShortsStore } from "../state/shorts-store";
import { useSourceStore } from "../state/source-store";
import { finishFraming, framingDone } from "./frame-existing";
import { shortsRunning } from "./prepare-shorts";

/** The source whose list is shown and at rest: nobody opens, prepares, asks for or exports a short of it. */
function resting(): SourceId | null {
  const { sourceId, open, opening, exporting, later } = useShortsStore.getState();
  const batch = exporting !== null && exporting.phase !== "confirm" && exporting.phase !== "done";
  const busy = open !== null || opening === true || later === true || batch || shortsRunning();
  return busy || useSourceStore.getState().sourceId !== sourceId ? null : sourceId;
}

/** A call waits for the pass under way: the ones that come meanwhile are the same call. */
let waiting = false;

/** Starts one pass over the list's pictures if the list rests, also after a pass under way has ended. Never rejects. */
export async function redrawPosters(): Promise<void> {
  if (waiting || resting() === null) {
    return;
  }
  waiting = true;
  await framingDone();
  waiting = false;
  // Asked again: a person may have begun something, or started over.
  const sourceId = resting();
  if (sourceId === null) {
    return;
  }
  const stop = new AbortController();
  const unwatch = useSourceStore.subscribe((now) => {
    if (now.sourceId !== sourceId) {
      stop.abort();
    }
  });
  await finishFraming(sourceId, stop.signal).finally(unwatch);
}
