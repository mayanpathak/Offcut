// V6.6b (v6.6bimplementation F-2, D-673, §13; P313): the Style tab's switch
// "Progress bar". A switch is a review change in mode `scene`, one step of the
// history, as an Enhance switch is (set-enhance.ts). Once the clip shows it,
// the bar's state is remembered on this device (`meta.lookDefault`) as the
// start of the next clip; settings' "Back to recommended" forgets it. Nothing
// is sent. Without the `finished_look` flag there is no switch, and no memory
// is read or written. Its own file: `review-update.ts` reads `look-defaults.ts`.

import { FEATURES } from "../config/features";
import { clearLookDefault, setLookDefault } from "../persistence/prefs-repo";
import { useClipStore } from "../state/clip-store";
import { withProgressBar } from "./look-defaults";
import { update } from "./review-update";

/** The name of the `performance` measure of a switch, from the call to the change shown. */
export const PROGRESS_BAR_MEASURE = "offcut:look:progress_bar";

/**
 * Turns the progress bar on or off on the open clip. The value the clip has
 * already changes nothing. Remembered once the clip shows it; a change
 * refused or failed is not.
 */
export async function setProgressBar(on: boolean): Promise<void> {
  if (!FEATURES.finished_look) {
    return;
  }
  const current = useClipStore.getState().edit.look?.progress_bar ?? false;
  if (current === on) {
    return;
  }
  const startedAt = performance.now();
  await update((edit) => withProgressBar(edit, on), "scene", null);
  // D-488's budget, read on this device only: how long the switch took to show.
  performance.measure(PROGRESS_BAR_MEASURE, { start: startedAt });
  const shown = useClipStore.getState().edit.look?.progress_bar ?? false;
  if (shown === on) {
    await setLookDefault({ progress_bar: on });
  }
}

/** Settings' "Back to recommended": the next clip starts with the bar off. The clip open now keeps its own. */
export async function resetLook(): Promise<void> {
  if (!FEATURES.finished_look) {
    return;
  }
  await clearLookDefault();
}
