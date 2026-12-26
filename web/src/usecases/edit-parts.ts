// V6.4 (D-587, F-10, P264): removing a part of a short, and restoring it, as
// review changes. Each makes a new `EditState` and goes through the one update
// rule (review-update.ts), which builds the map again with the removed parts
// (`buildTimeMap`'s `removedParts`) and is one step of the history, so undo
// and redo work as they do for a cut, and a restore is instant (D-516). The
// edit keeps `part_removals` sorted and without duplicates, and leaves it out
// while it is empty, so an edit without a removal stores, hashes and caches
// byte for byte as before. A short keeps at least one part.

import { shortActionProps } from "../analytics/buckets";
import { track } from "../analytics/client";
import type { EditState } from "../gen/domain";
import { useClipStore } from "../state/clip-store";
import { removedOf } from "../state/short-parts";
import { useShortsStore } from "../state/shorts-store";
import { update } from "./review-update";

/** `edit` with `parts` as its removed parts: sorted, each once, the field left out when there is none (D-587). */
export function withPartRemovals(edit: EditState, parts: Iterable<number>): EditState {
  const sorted = [...new Set(parts)].sort((a, b) => a - b);
  const rest: EditState = { ...edit };
  delete rest.part_removals;
  return sorted.length === 0 ? rest : { ...rest, part_removals: sorted };
}

/** Whether part `index` of the open short can be removed: it is there, not removed, and another part stays. */
export function canRemovePart(index: number): boolean {
  const { cuts, edit } = useClipStore.getState();
  const assembly = cuts?.assembly;
  if (assembly === undefined || index < 0 || index >= assembly.parts.length) {
    return false;
  }
  const removed = removedOf(edit, assembly);
  return !removed.includes(index) && assembly.parts.length - removed.length > 1;
}

/** "Remove part": part `index` leaves the program; the last part kept, or one already removed, changes nothing. */
export function removePart(index: number): Promise<void> {
  if (!canRemovePart(index)) {
    return Promise.resolve();
  }
  // V6.4 (D-592, TS §45.9): a part removed is counted with its short's style and parts.
  const { open, rows } = useShortsStore.getState();
  const row = rows.find((r) => r.shortId === open);
  // V6.10 (P556, D-1107): nor is a short picked by hand.
  if (row !== undefined && row.picked !== true) {
    track({ name: "short_action", props: shortActionProps("part_deleted", row.spec) });
  }
  return update((edit) => withPartRemovals(edit, [...(edit.part_removals ?? []), index]), "scene", null);
}

/** "Restore part": the removed part `index` plays again; a part not removed changes nothing. */
export function restorePart(index: number): Promise<void> {
  if (!(useClipStore.getState().edit.part_removals ?? []).includes(index)) {
    return Promise.resolve();
  }
  return update(
    (edit) =>
      withPartRemovals(
        edit,
        (edit.part_removals ?? []).filter((n) => n !== index),
      ),
    "scene",
    null,
  );
}
