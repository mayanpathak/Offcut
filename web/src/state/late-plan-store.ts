// V6.6b (Entry 303, known issue 1): where the AI plan asked for again after a
// clip opened on the rules plan stands, for the Visuals panel's line. Only
// with `finished_look` (`usecases/late-plan.ts` is its one writer). Nothing
// here is kept: a reload starts empty.

import { create } from "zustand";

import type { ClipId, EditPlan, MusicAnswer } from "../gen/domain";
import type { PlanExtras } from "../workers/protocol";
// V6.8 (P406, D-877, D-883): what waits carries the AI's B-rolls and suggestions.
import type { AiBroll } from "../usecases/plan-broll";

/**
 * `trying`: a request is out. `failed`: none could be had (`quota` says why).
 * `ready`: the AI plan is in use. `offered`: it came after the person's own
 * edits, so it waits for "Use the AI plan".
 */
export type LatePlanStatus = "trying" | "failed" | "ready" | "offered";

export type LatePlanState = {
  clipId: ClipId | null;
  status: LatePlanStatus | null;
  /** With `failed`: this month's AI plans are used, so trying again would not help. */
  quota?: true;
  // V6.7 (P349, D-751): `music`, the model's music answer, kept with the plan when it is used.
  // V6.8 (D-883): `broll`, the AI's B-rolls and suggestions, when the request asked for them.
  offered?: { plan: EditPlan; extras: PlanExtras; music?: MusicAnswer; broll?: AiBroll };
};

export const useLatePlanStore = create<LatePlanState>(() => ({ clipId: null, status: null }));

/** The clip's late plan now stands at `status` (any other clip's is forgotten). */
export function setLatePlan(clipId: ClipId, status: LatePlanStatus, more: Pick<LatePlanState, "quota" | "offered"> = {}): void {
  useLatePlanStore.setState({ clipId, status, ...more }, true);
}

/** Nothing stands: no line is shown. */
export function clearLatePlan(): void {
  useLatePlanStore.setState({ clipId: null, status: null }, true);
}
