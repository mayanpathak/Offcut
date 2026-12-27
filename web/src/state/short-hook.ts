// V6.7 part T (P359, F8b; v6.7implementation §13): every short with the look shows a hook title.
// A model's plan has one (D-503); a plan of the rules has none, and "Export all" met the plan
// call's rate limit live (`0016-2`, `0016-5`: no hook title). Such a short's plan carries its
// Director title as `extras.hook`, which validation checks as any hook (D-454); the scene draws
// it under the look (`ValidPlan::with_rules_hook`). A clip, a model's plan, a plan that has a
// hook, a build without the look and a source started as catalog 2: the plan as it is.

import type { ClipId, EditPlan, EventId } from "../gen/domain";
import { useCatalog2Store } from "./plan-store";
import { useShortsStore } from "./shorts-store";

/** D-454's bounds on a hook: at most this many characters, and 2 to 9 words. */
export const HOOK_MAX_CHARS = 48;
const HOOK_WORDS_MIN = 2;
const HOOK_WORDS_MAX = 9;

/** `title` as a hook: its whole words from the start that fit D-454's bounds; none under 2 words. */
export function hookOf(title: string): string | undefined {
  const kept: string[] = [];
  for (const word of title.split(/\s+/).filter((w) => w.length > 0)) {
    const next = [...kept, word].join(" ");
    if (next.length > HOOK_MAX_CHARS || kept.length === HOOK_WORDS_MAX) {
      break;
    }
    kept.push(word);
  }
  if (kept.length < HOOK_WORDS_MIN) {
    return undefined;
  }
  // A title cut short does not end on a comma or a dash.
  return kept.join(" ").replace(/[\s,;:\-–—]+$/u, "");
}

/** `plan` with the short's title as its hook, when it is the rules' plan of a short with the look. */
export function withShortHook(
  plan: EditPlan,
  clipId: ClipId,
  look: boolean,
): EditPlan {
  if (
    !look ||
    useCatalog2Store.getState().catalog2 ||
    !isRules(plan) ||
    hookIn(plan) !== null
  ) {
    return plan;
  }
  const row = useShortsStore.getState().rows.find((r) => r.clipId === clipId);
  const hook = row === undefined ? undefined : hookOf(row.spec.title);
  return hook === undefined
    ? plan
    : { ...plan, extras: { ...plan.extras, hook } };
}

/** A plan of the rules made again (a word edit) keeps the hook `before` carried. */
export function keptHook(plan: EditPlan, before: EditPlan): EditPlan {
  const hook = hookIn(before);
  if (
    !isRules(plan) ||
    hookIn(plan) !== null ||
    !isRules(before) ||
    hook === null
  ) {
    return plan;
  }
  return { ...plan, extras: { ...plan.extras, hook } };
}

/**
 * QT14 (the audit's item 19): whether the scene adds a hook title to `plan`
 * (`ValidPlan::with_rules_hook`): the rules' plan with a hook and no kept hook title of its own,
 * on a clip with the look, once the scene has said what it kept. The plan holds no item for that
 * title, so the editor gives it a row of its own (`toggle-rules-hook.ts`).
 */
export function addsRulesHook(
  plan: EditPlan | undefined,
  kept: readonly EventId[] | undefined,
  look: boolean,
): boolean {
  return (
    plan !== undefined &&
    kept !== undefined &&
    look &&
    isRules(plan) &&
    hookIn(plan) !== null &&
    !plan.items.some(
      (item) => item.kind === "hook_title" && kept.includes(item.id),
    )
  );
}

/** Whether `plan` is the rules' (a plan of before V6.2 may have no `source`, as `isModelPlan` reads it). */
export function isRules(plan: EditPlan): boolean {
  return "source" in plan && plan.source.kind === "rules";
}

/** `plan`'s hook; none for a plan with no extras. */
export function hookIn(plan: EditPlan): string | null {
  return "extras" in plan ? plan.extras.hook : null;
}
