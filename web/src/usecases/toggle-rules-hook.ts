// V6.7 QT14 (the audit's item 19): the hook title of a short planned by the rules, on or off.
// P359 gave such a short its title (the scene adds it under the look, `with_rules_hook`), but the
// plan holds no item for it, so the Visuals tab had no row and `toggleEvent` found nothing to
// switch. This is that switch: the user's choice for the title's id (`rulesHookId`), kept in
// `event_overrides` and through the update rule in mode `scene`, as any visual's (D-145, D-187).
// `review_action` carries the kind and the choice, never the words (INV-18).

import type { EditPlan, EditState, EventId } from "../gen/domain";
import { useClipStore } from "../state/clip-store";
import { addsRulesHook } from "../state/short-hook";
import { rulesHookId } from "../workers/render/rules-hook-id";
import { update } from "./review-update";

/** The title's row: its id, its words and whether it is shown. */
export type RulesHookRow = { id: EventId; hook: string; on: boolean };

/**
 * The row of the title the scene adds to `plan`, for a clip whose scene kept `kept` and whose edit
 * is `edit`; none where the scene adds no title. `look`: whether the clip is drawn with a look
 * (`effectiveLook`), as the scene reads it.
 */
export function rulesHookRow(
  plan: EditPlan | undefined,
  kept: readonly EventId[] | undefined,
  edit: EditState,
  look: boolean,
): RulesHookRow | undefined {
  if (plan === undefined || kept === undefined || !addsRulesHook(plan, kept, look) || !("extras" in plan) || plan.extras.hook === null) {
    return undefined;
  }
  const id = rulesHookId(kept);
  return { id, hook: plan.extras.hook, on: edit.event_overrides[id] ?? true };
}

/** Shows (`on`) or hides the added title. The choice the clip has already changes nothing. */
export function toggleRulesHook(on: boolean, look: boolean): Promise<void> {
  const { plan, planKept, edit } = useClipStore.getState();
  const row = rulesHookRow(plan, planKept, edit, look);
  if (row === undefined || row.on === on) {
    return Promise.resolve();
  }
  const { id } = row;
  return update(
    (current) => ({ ...current, event_overrides: { ...current.event_overrides, [id]: on } }),
    "scene",
    "event_toggle",
    { event_kind: "hook_title", enabled: on },
  );
}
