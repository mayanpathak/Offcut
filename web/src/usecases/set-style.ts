// The caption style (v4implementation D-186): Clean, Bold or Mono, chosen
// from the Style tab's cards, through the update rule in mode `scene`.

// V6.6b (P311): the look's presets are held to D-488's edit budget, by the page's own measure.
import { FEATURES } from "../config/features";
import type { StyleId } from "../gen/domain";
import { useClipStore } from "../state/clip-store";
import { update } from "./review-update";

/** V6.6b (P311): the name of the measure of a style's switch, as `ENHANCE_MEASURE` names a switch of the panel. */
export const STYLE_MEASURE = "offcut:style";

/** Sets the style. The style the clip has already changes nothing. */
export function setStyle(style: StyleId): Promise<void> {
  if (useClipStore.getState().edit.style === style) {
    return Promise.resolve();
  }
  // V6.6b (P311, D-488's budget): with the look on, how long the switch took to show, read on this
  // device only. With the look off nothing is measured and the call below is the call of before.
  if (FEATURES.finished_look) {
    const startedAt = performance.now();
    return update((edit) => ({ ...edit, style }), "scene", "style").then(() => {
      performance.measure(STYLE_MEASURE, { start: startedAt });
    });
  }
  return update((edit) => ({ ...edit, style }), "scene", "style");
}
