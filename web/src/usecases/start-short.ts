// V6.6b (P324a; the founder's addition of 2026-12-09): what a short made
// from a long video starts with.
//
// Until now a short started from the clip store's empty edit: it had no
// Enhance settings (so no Motion, and with it no opening reveal, D-674) and
// no look, whatever the person had chosen on their clips. With
// `finished_look` a short starts as a clip does at `run-pipeline.ts`' step
// 1a: its Enhance settings are the remembered ones, else the recommended
// ones, and its look is `lookDefaults` with the remembered progress bar.
// A run that starts again keeps the short's own, as a clip's does.
//
// Without the flag nothing is read and nothing is set: the short's edit is
// the empty one, and is stored as V6.5.1 stores it. A short that is opened
// from its records (`load-prepared.ts`) never comes here: it is drawn from
// the edit it was stored with.

import { FEATURES, type FeatureFlags } from "../config/features";
import * as clipStore from "../state/clip-store";
import { JOIN_ZOOM_NEW } from "./join-zoom-on";
import { startLook } from "./look-defaults";
// V6.7 (P349b): a new short's sound.
import { startSound } from "./sound-defaults";
import { isV5, startEnhance } from "./set-enhance";

/**
 * Sets the start of the short the clip store holds, before its first scene.
 * Each part is set only where the short's edit has none: `startEnhance`
 * (nothing with `motion` off, and V5's settings leave the edit as it is,
 * DC-16), then `startLook` (nothing for a clip started by the development
 * hook `startAsCatalog2`).
 */
export async function startShortEdit(flags: Pick<FeatureFlags, "finished_look"> = FEATURES): Promise<void> {
  if (!flags.finished_look) {
    return;
  }
  if (clipStore.useClipStore.getState().edit.enhance === undefined) {
    const start = await startEnhance();
    if (start !== undefined && !isV5(start)) {
      clipStore.setStartEnhance(start);
    }
  }
  if (clipStore.useClipStore.getState().edit.look === undefined) {
    const look = await startLook(flags);
    if (look !== undefined) {
      clipStore.setStartLook(look);
    }
  }
  // V6.7 (P349b, F-2): with `music` on, a short starts with the sound a clip starts with.
  if (clipStore.useClipStore.getState().edit.sound === undefined) {
    const sound = await startSound();
    if (sound !== undefined) {
      clipStore.setStartSound(sound);
    }
  }
  // V6.8 (P409, D-855, DC-54): with `layers` on, a new short starts with the join zoom;
  // a short made before has none, and looks as it did. Held off by TE-64's fallback
  // until CP 1 (`join-zoom-on.ts`).
  if (FEATURES.layers && JOIN_ZOOM_NEW && clipStore.useClipStore.getState().edit.join_zoom === undefined) {
    clipStore.setStartJoinZoom();
  }
}
