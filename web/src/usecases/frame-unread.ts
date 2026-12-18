// V6.7 (v6.7implementation §13, P355, F1, D-765): "Export all" sent every
// short out letterboxed (14 December, the roadmap's six shorts). A short
// opened from a ready list reads only the path its background pass stored
// (`frame-clip.ts`' `opened` mode), and an export under the look reads whole
// only a path its budget left `partial` (`readWholeForExport`, V6.6b QT6).
// A short whose framing the list had not reached yet (the list just ready,
// its unhurried pass not there yet) went out with no path at all.
//
// With the look, an export of a short with no stored path now records it as
// unread: a `partial` path with no key, which is what such a short is (its
// pass has read none of it). The export then reads it whole first, as any
// partial path, and frames the short before it is drawn; each export of
// "Export all" waits there for its short's framing. Only for clips with a
// look (`finished_look`, not the identity hook's clip) and with `vision`; a
// clip that is not a short, a short with a stored path, and a short whose
// crop the person moved by hand are left as they are. Never fails an export.

import { FEATURES, type FeatureFlags } from "../config/features";
import type { ClipId } from "../gen/domain";
import * as clipsRepo from "../persistence/clips-repo";
import * as frameStore from "../persistence/frame-store";
import { useClipStore } from "../state/clip-store";
import { useCatalog2Store } from "../state/plan-store";
import { visionOn } from "./frame-clip";

/** A short no pass has read: no key, not finished, nothing found yet. */
export function unread(): frameStore.StoredFrame {
  return { keys: [], outcome: "partial", found: [] };
}

/**
 * Before an export reads the clip whole (`readWholeForExport`): a short
 * with no stored path is recorded as unread, so that the read frames it.
 * `true` when it did. Never throws.
 */
export async function unreadAsPartial(clipId: ClipId, flags: Pick<FeatureFlags, "finished_look"> = FEATURES): Promise<boolean> {
  try {
    if (flags.finished_look !== true || useCatalog2Store.getState().catalog2 || !visionOn()) {
      return false;
    }
    const shown = useClipStore.getState();
    if (shown.clipId === clipId && shown.edit.crop_offset !== 0) {
      // The person moved the crop by hand, on what they saw: that is exported (D-641's rule, kept).
      return false;
    }
    if ((await frameStore.read(clipId)) !== undefined) {
      return false;
    }
    const record = await clipsRepo.get(clipId);
    if (record?.short === undefined) {
      return false;
    }
    return await frameStore.write(clipId, unread());
  } catch {
    return false;
  }
}
