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
