// V6.9 P447 (v6.9implementation D-932, §6.4 "Later batches"): the marker that says a hand-picked short is styled
// by the rules. When `pickShort` writes the row it stores a plan record for the clip with `source: "rules"` and
// an empty plan. Today's code then asks nothing: the preparation finds a stored record whose source is the
// rules and uses the fresh rules plan (`choose-plan.ts`), and opening the short finds a record, so the late plan
// does not ask (`regenerate-plan.ts`). No line of either changes. "Improve with AI" is today's `regeneratePlan`,
// which replaces the record with the model's. **The plan store is touched only while it is in use (`ai_plan`
// on):** with it off nothing asks anyway, and nothing here opens the database. Reached only by `await import()`
// or from a file of the control.

import { FEATURES } from "../config/features";
import { CATALOG_VERSION, type ClipId, type EditPlan, PLAN_FORMAT } from "../gen/domain";
import * as plansRepo from "../persistence/plans-repo";

/** The marker's plan: nothing in it. It is never drawn; the preparation uses the fresh rules plan. */
const NOTHING: EditPlan = {
  format: PLAN_FORMAT,
  catalog: CATALOG_VERSION,
  source: { kind: "rules" },
  cuts: [],
  items: [],
  chapters: [],
  extras: { hook: null, post_caption: null, hashtags: [] },
  music: null,
};

/** The marker record for a hand-picked short's clip. A store that cannot keep it rejects: the pick is taken back. */
export async function markRulesPlan(clipId: ClipId): Promise<void> {
  if (!FEATURES.ai_plan) {
    return;
  }
  await plansRepo.put(clipId, { plan: NOTHING, source: "rules", requestedAt: Date.now(), catalog: CATALOG_VERSION });
}

/** Whether the clip's stored plan is still the marker: the rules', and empty. Unknown reads as no. */
export async function stillRulesPlan(clipId: ClipId): Promise<boolean> {
  if (!FEATURES.ai_plan) {
    return false;
  }
  const stored = await plansRepo.get(clipId).catch(() => undefined);
  return stored !== undefined && stored.source === "rules" && stored.plan.items.length === 0 && stored.plan.cuts.length === 0;
}

/** A cancelled pick takes its marker with it; a record that is no longer the marker stays. */
export async function unmarkRulesPlan(clipId: ClipId): Promise<void> {
  if (await stillRulesPlan(clipId)) {
    await plansRepo.remove(clipId).catch(() => undefined);
  }
}
