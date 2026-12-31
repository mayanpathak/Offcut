// App (D-1257, the founder 2026-12-28): a new clip starts with "Remove filler words" on, as it starts with music and
// sound effects on; turned off once, the next clip starts with it off (their choice: "Keep remembering").
// A clip made before this keeps the switch as its record holds it.

import { FEATURES, type FeatureFlags } from "../config/features";
import type { EditState } from "../gen/domain";
import { clearFillerDefault, getFillerDefault, setFillerDefault } from "../persistence/prefs-repo";
import { useClipStore } from "../state/clip-store";
import { useCatalog2Store, useCutsOffStore } from "../state/plan-store";

type Flags = Pick<FeatureFlags, "cuts">;

/** Whether the clip in the store has been given a start before: its settings are then its own. */
export function isNewEdit({ sound, filler_cuts }: EditState): boolean {
  return sound === undefined && filler_cuts === undefined;
}

/** The start of a new clip, before its first scene. Nothing to undo. Without `cuts`, or for a development start, nothing. */
export async function startFillers(flags: Flags = FEATURES): Promise<void> {
  if (!flags.cuts || useCutsOffStore.getState().cutsOff || useCatalog2Store.getState().catalog2) return;
  if ((await getFillerDefault()) === false) return;
  useClipStore.setState(({ edit }) => ({ edit: { ...edit, filler_cuts: true } }));
}

/** The switch as the person left it: the start of the next clip. */
export async function rememberFillers(on: boolean, flags: Flags = FEATURES): Promise<void> {
  if (flags.cuts) await setFillerDefault(on);
}

/** Settings' "Back to recommended": the next clip starts with it on. */
export async function resetFillers(flags: Flags = FEATURES): Promise<void> {
  if (flags.cuts) await clearFillerDefault();
}
