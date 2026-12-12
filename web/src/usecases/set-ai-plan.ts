// V6.2: the settings switch "AI edit plan" was changed (v6.2implementation
// D-466, §8; TS §40.8). The choice holds for this page at once, and for the
// next visit once it is written. The next run reads it; a run already
// asking keeps its request. Off: no clip sends its words for a plan.

import { setAiPlanSwitch } from "../persistence/prefs-repo";
import { setPlanSwitch } from "../state/plan-store";

export function chooseAiPlan(on: boolean): void {
  setPlanSwitch(on);
  void setAiPlanSwitch(on);
}

/**
 * V6.6b (Entry 304, known issue 2): the same choice, with the finished look,
 * written first and held for the page once it is stored. `chooseAiPlan`
 * shows the choice at once and writes it without waiting, so a page loaded
 * within that moment read it as absent, which is on (`ai-plan.spec.ts`, 1
 * run in 6 in P328; Entry 284). Here the switch moves when the choice is on
 * the device (`db.put` resolves once its transaction has committed). A write
 * that fails still holds the choice for this page, as before. Never rejects.
 */
export async function chooseAiPlanSaved(on: boolean): Promise<void> {
  await setAiPlanSwitch(on);
  setPlanSwitch(on);
}
