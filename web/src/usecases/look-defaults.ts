// V6.6b (v6.6bimplementation D-673, DC-29, P291): a clip's Look as this build draws it.
//
// `EditState.look` holds the finished look's switches of one clip. A build
// without the `finished_look` flag never sets it, and draws none of it
// whatever a record holds: a look stored by a build with the flag (the flag
// was on, and was turned off again: plan §15.6) stays in the record, and is
// left out of what the render worker and the export's cache key are given.
// So with the flag off the scene, the frames and the key are V6.5.1's.
//
// `effectiveLook` is the one place that decides it. `drawnEdit` applies it
// to an edit at every hand-off: each `setScene`, and the cache key.

import { FEATURES, type FeatureFlags } from "../config/features";
import type { EditState, Look } from "../gen/domain";
import { getLookDefault } from "../persistence/prefs-repo";
import { useCatalog2Store } from "../state/plan-store";
// V6.10 (D-1122): the person's brand, added at the one door.
import { backgroundedEdit } from "../state/background-store";
import { brandedEdit } from "../state/brand-store";

/** `Look::none()`: nothing of the finished look. An edit without the member is this. */
export const LOOK_NONE: Look = Object.freeze({ progress_bar: false, reveal: false, glass: false });

/** `Look::is_none`: no switch on. An edit leaves such a look out, as the Rust side does. */
export function isNone(look: Look | undefined): boolean {
  return look === undefined || (!look.progress_bar && !look.reveal && !look.glass);
}

/**
 * The look this build draws for a clip whose record holds `stored`: `stored`
 * itself with the flag, and none without it, whatever is stored. None is
 * `undefined`: the member is then left out of the edit, which is how every
 * edit of before V6.6b is written (DC-29).
 */
export function effectiveLook(flags: Pick<FeatureFlags, "finished_look">, stored: Look | undefined): Look | undefined {
  return flags.finished_look && stored !== undefined && !isNone(stored) ? stored : undefined;
}

/**
 * `edit` as the worker draws it and as the export is keyed: its look is
 * `effectiveLook`'s. An edit whose look is already that one is returned as it
 * is, the same object: on every clip of a build without a stored look, this
 * changes nothing. The clip's own edit, and its record, keep what they hold.
 */
export function drawnEdit(edit: EditState, flags: Pick<FeatureFlags, "finished_look"> = FEATURES): EditState {
  edit = brandedEdit(edit);
  edit = withDrawnLayers(edit);
  // V6.11 (P578b, D-1176): the new background that is on, by its id: the same object with none.
  edit = backgroundedEdit(edit);
  if (edit.look === undefined) {
    return edit;
  }
  const look = effectiveLook(flags, edit.look);
  if (look !== undefined) {
    return edit;
  }
  const drawn: EditState = { ...edit };
  delete drawn.look;
  return drawn;
}

/**
 * V6.8 (P391, D-854, D-855, D-880): `edit` with what this build draws of its
 * layers: the AI's suggestions never (they are no picture, and do not change
 * an export's key), the B-rolls and the join zoom only with `layers`, whatever
 * a record holds. An edit with none of them is returned as it is, the same object.
 */
export function withDrawnLayers(edit: EditState, flags: Pick<FeatureFlags, "layers"> = FEATURES): EditState {
  const hidden = flags.layers ? edit.broll_ideas : (edit.broll_ideas ?? edit.broll ?? edit.join_zoom);
  if (hidden === undefined) {
    return edit;
  }
  const drawn: EditState = { ...edit };
  delete drawn.broll_ideas;
  if (!flags.layers) {
    delete drawn.broll;
    delete drawn.join_zoom;
  }
  return drawn;
}

/**
 * `Look::defaults` (P304a, P313): a new clip's look on a build with the flag:
 * the reveal on, the glass off (CP 1), the progress bar as remembered (F-2).
 */
export function lookDefaults(progressBar: boolean): Look {
  return { progress_bar: progressBar, reveal: true, glass: false };
}

/**
 * V6.6b (P313, D-673, F-2): what a new clip's look starts as: `lookDefaults`
 * with the remembered progress bar (off when nothing is remembered).
 * `undefined` without the flag (the clip keeps `Look::none()` and its edit
 * is written as V6.5.1 writes it; no memory is read), and for a clip started
 * by the development hook `startAsCatalog2`, which starts a clip as a build
 * without the flag does (§15.1 (3): a catalog-2 plan and `Look::none()`).
 */
export async function startLook(flags: Pick<FeatureFlags, "finished_look"> = FEATURES): Promise<Look | undefined> {
  if (!flags.finished_look || useCatalog2Store.getState().catalog2) {
    return undefined;
  }
  const remembered = await getLookDefault();
  return lookDefaults(remembered?.progress_bar ?? false);
}

/**
 * V6.6b (P313): `edit` with its look's progress bar `on`, the look's other
 * switches kept. A look left with nothing on is left out (DC-29).
 */
export function withProgressBar(edit: EditState, on: boolean): EditState {
  const look: Look = { ...(edit.look ?? LOOK_NONE), progress_bar: on };
  if (!isNone(look)) {
    return { ...edit, look };
  }
  const plain: EditState = { ...edit };
  delete plain.look;
  return plain;
}

/**
 * V6.6b (P304): `edit` with its look's glass `on`, the look's other switches
 * kept. A look left with nothing on is left out, as every edit of before
 * V6.6b is written (DC-29).
 */
export function withGlass(edit: EditState, on: boolean): EditState {
  const look: Look = { ...(edit.look ?? LOOK_NONE), glass: on };
  if (!isNone(look)) {
    return { ...edit, look };
  }
  const plain: EditState = { ...edit };
  delete plain.look;
  return plain;
}
