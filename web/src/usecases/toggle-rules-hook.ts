// V6.7 QT14 (the audit's item 19): the hook title of a short planned by the rules, on or off.
// P359 gave such a short its title (the scene adds it under the look, `with_rules_hook`), but the
// plan holds no item for it, so the Visuals tab had no row and `toggleEvent` found nothing to
// switch. This is that switch: the user's choice for the title's id (`rulesHookId`), kept in
// `event_overrides` and through the update rule in mode `scene`, as any visual's (D-145, D-187).
// `review_action` carries the kind and the choice, never the words (INV-18).
//
// V6.11 (P567, D-1168, DC-92): validation adds a title to a model's plan too, when the plan has a
// hook text and none of its own title items was kept (`validate.rs`, D-503). Its id is one above
// the highest of ALL the plan's items, and only the scene's `kept` names it. `addedTitleId` finds
// the title of either kind; the row, the switch and `carry-overrides.ts` all take it from there.

import type { EditPlan, EditState, EventId } from "../gen/domain";
import { useClipStore } from "../state/clip-store";
import { addsRulesHook, hookIn, isRules } from "../state/short-hook";
import { rulesHookId } from "../workers/render/rules-hook-id";
import { update } from "./review-update";

/** The title's row: its id, its words and whether it is shown. */
export type RulesHookRow = { id: EventId; hook: string; on: boolean };

/**
 * The id a title added to a model's plan has: one above the highest of all the plan's items, kept
 * or not; none for a plan of the rules and for one without a hook text.
 */
export function modelTitleId(plan: EditPlan): EventId | undefined {
  return isRules(plan) || hookIn(plan) === null ? undefined : rulesHookId(plan.items.map((item) => item.id));
}

/** The id of the title that is shown and that `plan` holds no item for; none where there is none. */
export function addedTitleId(plan: EditPlan, kept: readonly EventId[], look: boolean): EventId | undefined {
  if (addsRulesHook(plan, kept, look)) {
    return rulesHookId(kept);
  }
  const id = modelTitleId(plan);
  const own = plan.items.some((item) => item.kind === "hook_title" && kept.includes(item.id));
  return id !== undefined && !own && kept.includes(id) ? id : undefined;
}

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
  if (plan === undefined || kept === undefined) {
    return undefined;
  }
  const id = addedTitleId(plan, kept, look);
  const hook = hookIn(plan);
  return id === undefined || hook === null ? undefined : { id, hook, on: edit.event_overrides[id] ?? true };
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
