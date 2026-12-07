// The Style tab's cards as data (v4implementation D-186; Glow since V6.2,
// D-480; V6.6b P308, D-678): each style's id, name and one line, in the order
// the worker draws their frames. The four of before are always offered; the
// six presets only on a build with `finished_look` (`offeredStyles`).

import { FEATURES, type FeatureFlags } from "../../config/features";
import { messages } from "../../copy/messages";
import type { StyleId } from "../../gen/domain";
import { offeredStyles } from "../../usecases/style-thumbnails";

export interface StyleCard {
  id: StyleId;
  name: string;
  line: string;
}

/** Every style's name and line: a style added to `StyleId` does not compile without its own. */
const COPY: Record<StyleId, { name: string; line: string }> = {
  clean: { name: messages.style.clean, line: messages.style.cleanLine },
  bold: { name: messages.style.bold, line: messages.style.boldLine },
  tech: { name: messages.style.mono, line: messages.style.monoLine },
  glow: { name: messages.plan.glow, line: messages.plan.glowLine },
  ...messages.look.styles,
};

/** The cards the Style tab shows on a build with `flags`: four, or eleven with `finished_look` (the six presets and Silk). */
export function styleCards(flags: Pick<FeatureFlags, "finished_look"> = FEATURES): readonly StyleCard[] {
  return offeredStyles(flags).map((id) => ({ id, ...COPY[id] }));
}
