// V6.3 (v6.3implementation §12.8, D-541, D-516, P236): the review's cut
// changes. Restoring a cut, cutting it again and the filler switch each make
// a new `EditState` and go through the one update rule (review-update.ts),
// which builds the map again and is one step of the history. The edit keeps
// `cut_restores` sorted (`a < b`) and without duplicates, and leaves both
// fields out while they are empty or false, so a V5 edit stores, hashes and
// caches byte for byte as before. No `review_action` of their own: the
// server's list names none for cuts.

import type { CutKey, EditState } from "../gen/domain";
import { useClipStore } from "../state/clip-store";
import { rememberFillers } from "./filler-default";
import { update } from "./review-update";

/** `edit` with `restores` as its restored cuts: sorted, each once, the field left out when there is none (D-541). */
export function withRestores(edit: EditState, restores: Iterable<CutKey>): EditState {
  const sorted = [...new Set(restores)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const rest: EditState = { ...edit };
  delete rest.cut_restores;
  return sorted.length === 0 ? rest : { ...rest, cut_restores: sorted };
}

/** `edit` with the filler switch `on`: the field left out while it is off (D-541). */
export function withFillers(edit: EditState, on: boolean): EditState {
  const rest: EditState = { ...edit };
  delete rest.filler_cuts;
  return on ? { ...rest, filler_cuts: true } : rest;
}

/** "Keep this": the cut `key` removes nothing; a key already restored changes nothing. */
export function restoreCut(key: CutKey): Promise<void> {
  if ((useClipStore.getState().edit.cut_restores ?? []).includes(key)) {
    return Promise.resolve();
  }
  return update((edit) => withRestores(edit, [...(edit.cut_restores ?? []), key]), "scene", null);
}

/** "Cut this": the restored cut `key` removes again; a key not restored changes nothing. */
export function removeCut(key: CutKey): Promise<void> {
  if (!(useClipStore.getState().edit.cut_restores ?? []).includes(key)) {
    return Promise.resolve();
  }
  return update(
    (edit) =>
      withRestores(
        edit,
        (edit.cut_restores ?? []).filter((k) => k !== key),
      ),
    "scene",
    null,
  );
}

/** "Remove filler words": the plan's `words` cuts apply while it is on (D-519); the same setting changes nothing. */
export async function setFillerCuts(on: boolean): Promise<void> {
  if ((useClipStore.getState().edit.filler_cuts === true) === on) {
    return;
  }
  await update((edit) => withFillers(edit, on), "scene", null);
  // App (D-1257): once the clip shows it, it is the start of the next one.
  if ((useClipStore.getState().edit.filler_cuts === true) === on) {
    await rememberFillers(on);
  }
}
