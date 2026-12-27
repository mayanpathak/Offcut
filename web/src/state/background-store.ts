// V6.11 (P577, P578; §6.6, D-1178, D-1212): the background that is being made in this tab, what the open clip shows,
// and the backgrounds that could not be opened. Types and zustand only.

import { create } from "zustand";

import type { ClipId, EditState } from "../gen/domain";
import type { AppFailure } from "../workers/protocol";

/** One bake at a time in a tab. `end` stops it. */
export type Bake = { clipId: ClipId; stage: "cut" | "compose" | "title"; done: number; total: number; leftMs?: number; end: () => void };

/** What a clip was opened with. `background`: the record's, when one is on, drawn or not (D-1176). `owed`: why the own room is drawn in its place. */
export type Shown = { clipId: ClipId; background: { id: string } | null; owed?: "plan" | "gone" };

/**
 * `broken`: for as long as the tab lives, the ids that could not be opened or decoded. `roomsLost`: how many videos of
 * the running batch show the own room, because the new one could not be opened.
 */
export type BackgroundState = { bake: Bake | null; shown: Shown | null; broken: ReadonlySet<string>; roomsLost: number };

export const useBackgroundStore = create<BackgroundState>(() => ({ bake: null, shown: null, broken: new Set(), roomsLost: 0 }));

/** Set at every opening of a clip; `null` when what it shows is not known to have a background. */
export function show(shown: Shown | null): void {
  useBackgroundStore.setState({ shown });
}

/** The background `id` cannot be opened: its clip shows the original from the next opening on. */
export function broke(id: string): void {
  useBackgroundStore.setState(({ broken, shown }) => ({
    broken: new Set([...broken, id]),
    shown: shown?.background?.id === id ? { ...shown, owed: "gone" } : shown,
  }));
}

/** A failure of the open clip's preview: a picture that cannot be decoded, while a finished file is open, is that file's (B2-12). */
export function undecoded(failure: AppFailure | undefined): void {
  const { shown, broken } = useBackgroundStore.getState();
  const id = shown?.owed === undefined ? shown?.background?.id : undefined;
  if (failure?.code === "E_DECODE_VIDEO" && id !== undefined) {
    useBackgroundStore.setState({ broken: new Set([...broken, id]) });
  }
}

/**
 * `edit` on its way to the scene and to the export's key: with the id of the background that is on, drawn or not
 * (D-1176): a saved copy with another room, or with the own one, is then never handed over as this one's. The same
 * object when none is on.
 */
export function backgroundedEdit(edit: EditState): EditState {
  const background = useBackgroundStore.getState().shown?.background ?? null;
  if (background === null) {
    return edit;
  }
  const drawn: EditState & { background: { id: string } } = { ...edit, background };
  return drawn;
}
