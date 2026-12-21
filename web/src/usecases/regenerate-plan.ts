// V6.2: "Regenerate plan" (v6.2implementation §8.3, D-469): the only request
// for a clip that already has a plan. It asks again with the transcript as
// heard, checks the answer as the pipeline does, and on success puts it in
// place of the clip's plan (`review-update.ts`, in the queue of changes) and
// keeps it for the clip. On any failure nothing changes, and the reason comes
// back for the interface to tell (P194). It never throws.

import { FEATURES } from "../config/features";
import type { PlanOutcome } from "../gen/api";
import { CATALOG_VERSION } from "../gen/domain";
import * as plansRepo from "../persistence/plans-repo";
import { setPlanExtras, useClipStore } from "../state/clip-store";
import { usePlanStore } from "../state/plan-store";
// V6.3 (§12.7, F-11): the cuts path.
import type { EditPlan } from "../gen/domain";
import { useCutsOffStore } from "../state/plan-store";
import { pool, whenFree } from "../workers/pool";
import { planFor } from "./request-plan";
import { replacePlan } from "./review-update";
// V6.6b (Entry 303): the finished look's planner, and the plan asked for again after a clip opened on the rules plan.
import type { ClipId } from "../gen/domain";
import { clearLatePlan, setLatePlan, useLatePlanStore } from "../state/late-plan-store";
import { useShortsStore } from "../state/shorts-store";
import type { PlanExtras } from "../workers/protocol";
import { reasonNotToAsk } from "./request-plan";
import { planForLook } from "./request-plan-tries";
// V6.7 (P349): the music ask, and the music answer kept with the plan.
import type { MusicAnswer } from "../gen/domain";
import { musicAskFor, musicKept } from "./sound-defaults";
// V6.8 (P406, D-877, D-883): the AI's B-rolls and suggestions go with the plan into its swap.
import type { AiBroll } from "./plan-broll";

// --- V6.7 QT4 (D-751, D-758): with `music` on, the plan's record is kept before the swap ---
//
// The record was written after `replacePlan`, and the swap's own readers (the
// Music row, on the clip's new plan; the preview's mix) read the suggestion
// from a record that still held the answer before: the row and the preview
// kept the old track and the export took the new one. With `music` on the
// record is kept first, and what was there is put back when the swap does not
// happen. An answer without music keeps the music answer the record had:
// Regenerate asks for another edit, not for the rules' track in place of the
// AI's. Without the flag nothing here runs and the record is written where
// it always was.

/** Puts back what the clip's record was before `keepFirst`. */
type KeptFirst = { undo: () => Promise<void> };

/** The record of `plan` kept now, before its swap; `undefined` (the record is written after, as before) when the one there cannot be read. */
async function keepFirst(clipId: ClipId, plan: EditPlan, requestedAt: number, answer: { music?: MusicAnswer }): Promise<KeptFirst | undefined> {
  let before: Awaited<ReturnType<typeof plansRepo.get>>;
  try {
    before = await plansRepo.get(clipId);
  } catch {
    return undefined;
  }
  const music = answer.music ?? before?.music;
  await plansRepo
    .put(clipId, { plan, source: "model", requestedAt, catalog: CATALOG_VERSION, ...(music !== undefined && { music }) })
    .catch(() => undefined);
  const was = before;
  return { undo: () => (was === undefined ? plansRepo.remove(clipId) : plansRepo.put(clipId, was)).catch(() => undefined) };
}

/**
 * How a regeneration ended. `busy`: the clip was not ready, went, or could
 * not take the plan; `failed`: the render worker could not check it.
 */
export type RegenerateOutcome =
  | { ok: true }
  // V6.6b (Entry 303): with the finished look, a 429's wait, for the toast.
  | { ok: false; why: Exclude<PlanOutcome, "ok"> | "busy" | "failed"; retryAfterSecs?: number };

export async function regeneratePlan(): Promise<RegenerateOutcome> {
  if (!FEATURES.ai_plan) {
    return { ok: false, why: "off" };
  }
  const { status, clipId, transcript, prosody, clipInfo } = useClipStore.getState();
  if (status !== "ready" || clipId === undefined || transcript === undefined || prosody === undefined || clipInfo === undefined) {
    return { ok: false, why: "busy" };
  }
  const requestedAt = Date.now();
  // V6.3 (§12.7): with the cuts path on, the request asks for cuts (F-8).
  const cuts = FEATURES.cuts === true && !useCutsOffStore.getState().cutsOff;
  const music = await musicAskFor(clipId);
  const request = {
    transcript,
    prosody,
    duration: clipInfo.duration,
    switchOn: usePlanStore.getState().switchOn,
    signal: new AbortController().signal,
    ...(cuts && { cuts: true }),
    // V6.7 (P349, D-748): with `music` on, the music ask, with the clip's kept loudness range.
    ...(music !== undefined && { music }),
  };
  // V6.6b (Entry 303): with the finished look, tried again inside 45 s (Entry 302); otherwise one request, as before.
  const choice = FEATURES.finished_look ? await planForLook(request) : await planFor(request);
  if (choice.source === "rules") {
    const wait = "retryAfterSecs" in choice && typeof choice.retryAfterSecs === "number" ? choice.retryAfterSecs : undefined;
    return wait === undefined ? { ok: false, why: choice.why } : { ok: false, why: choice.why, retryAfterSecs: wait };
  }
  // The clip may have gone while the request was out.
  if (useClipStore.getState().clipId !== clipId) {
    return { ok: false, why: "busy" };
  }
  // What is kept for the clip: the plan as used.
  let stored = choice.plan;
  // V6.7 QT4: with `music` on, the record kept before the swap.
  let first: KeptFirst | undefined;
  try {
    const wordEdits = useClipStore.getState().edit.word_edits;
    // V6.3 (F-11, D-544): the rules' cuts the model left alone join its plan
    // before it is checked, used and kept; V-7 checks it on the clip's length.
    const model = cuts ? await withRulesCuts(choice.plan) : choice.plan;
    if (model === null) {
      return { ok: false, why: "busy" };
    }
    const checked = await whenFree(() =>
      cuts
        ? pool.render.validateClip({ transcript, plan: model, wordEdits, duration: clipInfo.duration })
        : pool.render.validatePlan({ transcript, plan: model, wordEdits }),
    );
    if ("cancelled" in checked) {
      return { ok: false, why: "busy" };
    }
    if ("refused" in checked) {
      return { ok: false, why: checked.refused === "PlanCatalog" ? "catalog" : "invalid" };
    }
    if (checked.kept === 0) {
      return { ok: false, why: "invalid" };
    }
    first = FEATURES.music ? await keepFirst(clipId, model, requestedAt, choice) : undefined;
    if (!(await replacePlan(model, aiBrollOf(choice)))) {
      await first?.undo();
      return { ok: false, why: "busy" };
    }
    stored = model;
    // P194: the panel shows the new plan's extras that passed (D-454).
    if (useClipStore.getState().clipId === clipId) {
      setPlanExtras(checked.extras);
    }
  } catch {
    await first?.undo();
    // A worker that failed or crashed: the clip keeps the plan it has.
    return { ok: false, why: "failed" };
  }
  // A plan that cannot be kept still shows now; a run again would ask for it again.
  // V6.7 (P349, D-751): the model's music answer is kept with it. QT4: already kept, before the swap, with `music` on.
  if (first === undefined) {
    await plansRepo.put(clipId, { plan: stored, source: "model", requestedAt, catalog: CATALOG_VERSION, ...musicKept(choice) }).catch(() => undefined);
  }
  // V6.6b (Entry 303): the clip has its AI plan now; the late plan's line has nothing left to say.
  if (FEATURES.finished_look && useLatePlanStore.getState().clipId === clipId) {
    clearLatePlan();
  }
  return { ok: true };
}

/**
 * V6.3 (F-11): `model` with the rules' lead, tail and long-pause cuts it left
 * alone, from the clip's events; `null` when the worker was busy.
 */
async function withRulesCuts(model: EditPlan): Promise<EditPlan | null> {
  const { transcript, events, clipInfo } = useClipStore.getState();
  if (transcript === undefined || clipInfo === undefined) {
    return null;
  }
  const rules = await whenFree(() => pool.render.rulesPlanCuts({ transcript, events: [...events], duration: clipInfo.duration }));
  if ("cancelled" in rules) {
    return null;
  }
  const merged = await whenFree(() => pool.render.backfillRulesCuts({ model, rules }));
  return "cancelled" in merged ? null : merged;
}

// --- V6.6b (Entry 303, known issue 1): the AI plan asked for again --------------------
//
// With the finished look, a clip that is ready with no plan kept for it (its
// AI plan could not be reached: `choosePlan` keeps none then, Entry 302; or a
// short opened before its queue asked) asks once more, in the background,
// through `planForLook`. The answer is checked as "Regenerate plan" checks
// one. If the person has not edited the clip's words, visuals or cuts, it
// takes the rules plan's place at once ("AI plan ready", the founder's N1-Q2:
// "Swap if unedited"); otherwise it waits for "Use the AI plan". A clip whose
// plan is kept (a model's, or a rules plan for a reason a new request would
// not change) asks nothing. Once a clip per page visit, and again on "Try
// again". Not while the shorts are exported one after another.

/** The clips asked for in this visit. */
const lateAsked = new Set<ClipId>();
let lateStop: AbortController | undefined;

/** V6.8 (P406, D-877): the AI's B-rolls of a model's choice, when its request asked for them (`planForLook`). */
function aiBrollOf(choice: object): AiBroll | undefined {
  return "broll" in choice ? (choice.broll as AiBroll) : undefined;
}

/** V6.8 (P406, D-877): a B-roll the person placed counts as an edit; a suggestion of the AI does not. */
function personPlaced(edit: { broll?: readonly { by: string }[] }): boolean {
  return edit.broll?.some((row) => row.by === "person") ?? false;
}

/** Whether the person has changed the clip's words, visuals or restored cuts. */
function editedByPerson(): boolean {
  const { edit } = useClipStore.getState();
  return Object.keys(edit.word_edits).length > 0 || Object.keys(edit.event_overrides).length > 0 || (edit.cut_restores?.length ?? 0) > 0 || personPlaced(edit);
}

/** A model's plan checked as `regeneratePlan` checks it; `undefined` when nothing of it can be used. */
async function checkedLate(plan: EditPlan, cuts: boolean): Promise<{ plan: EditPlan; extras: PlanExtras } | undefined> {
  const { transcript, clipInfo, edit } = useClipStore.getState();
  if (transcript === undefined || clipInfo === undefined) {
    return undefined;
  }
  try {
    const model = cuts ? await withRulesCuts(plan) : plan;
    if (model === null) {
      return undefined;
    }
    const checked = await whenFree(() =>
      cuts
        ? pool.render.validateClip({ transcript, plan: model, wordEdits: edit.word_edits, duration: clipInfo.duration })
        : pool.render.validatePlan({ transcript, plan: model, wordEdits: edit.word_edits }),
    );
    if ("cancelled" in checked || "refused" in checked || checked.kept === 0) {
      return undefined;
    }
    return { plan: model, extras: checked.extras };
  } catch {
    return undefined;
  }
}

/** The checked plan in place of the clip's, kept for it; offered instead when the clip cannot take it now. */
async function swapIn(clipId: ClipId, late: { plan: EditPlan; extras: PlanExtras; music?: MusicAnswer; broll?: AiBroll }, requestedAt: number): Promise<boolean> {
  // V6.7 QT4: with `music` on, the record kept before the swap, and put back for a swap that did not happen.
  const first = FEATURES.music ? await keepFirst(clipId, late.plan, requestedAt, late) : undefined;
  let took = false;
  try {
    took = await swapped(clipId, late, requestedAt, first !== undefined);
    return took;
  } finally {
    if (!took) {
      await first?.undo();
    }
  }
}

/** `swapIn`'s swap; `kept`: the record is there already (QT4). */
async function swapped(
  clipId: ClipId,
  late: { plan: EditPlan; extras: PlanExtras; music?: MusicAnswer; broll?: AiBroll },
  requestedAt: number,
  kept: boolean,
): Promise<boolean> {
  if (!(await replacePlan(late.plan, late.broll))) {
    if (useClipStore.getState().clipId === clipId) {
      setLatePlan(clipId, "offered", { offered: late });
    }
    return false;
  }
  if (useClipStore.getState().clipId === clipId) {
    setPlanExtras(late.extras);
  }
  // V6.7 (P349, D-751): the model's music answer is kept with it.
  if (!kept) {
    await plansRepo.put(clipId, { plan: late.plan, source: "model", requestedAt, catalog: CATALOG_VERSION, ...musicKept(late) }).catch(() => undefined);
  }
  setLatePlan(clipId, "ready");
  return true;
}

/**
 * Asks for the ready clip's AI plan once more, as above. `again`: the
 * person's "Try again", which asks even if this visit asked already. Never
 * throws; a clip that went meanwhile is left alone.
 */
export async function tryLatePlan(o: { again?: boolean } = {}): Promise<void> {
  if (!FEATURES.finished_look || !FEATURES.ai_plan) {
    return;
  }
  const { status, clipId, transcript, prosody, clipInfo } = useClipStore.getState();
  if (status !== "ready" || clipId === undefined || transcript === undefined || prosody === undefined || clipInfo === undefined) {
    return;
  }
  const switchOn = usePlanStore.getState().switchOn;
  if ((lateAsked.has(clipId) && o.again !== true) || useShortsStore.getState().exporting !== null || reasonNotToAsk(switchOn) !== undefined) {
    return;
  }
  lateAsked.add(clipId);
  if ((await plansRepo.get(clipId).catch(() => undefined)) !== undefined) {
    return;
  }
  lateStop?.abort();
  const stop = new AbortController();
  lateStop = stop;
  const gone = (): boolean => stop.signal.aborted || useClipStore.getState().clipId !== clipId;
  setLatePlan(clipId, "trying");
  const cuts = FEATURES.cuts === true && !useCutsOffStore.getState().cutsOff;
  const requestedAt = Date.now();
  // V6.7 (P349, D-748): with `music` on, the music ask.
  const music = await musicAskFor(clipId);
  const choice = await planForLook({
    transcript,
    prosody,
    duration: clipInfo.duration,
    switchOn,
    signal: stop.signal,
    ...(cuts && { cuts: true }),
    ...(music !== undefined && { music }),
  });
  if (gone()) {
    // Not answered for this clip: its next opening asks again.
    lateAsked.delete(clipId);
    return;
  }
  if (choice.source === "rules") {
    setLatePlan(clipId, "failed", choice.why === "quota" ? { quota: true } : {});
    return;
  }
  const checked = await checkedLate(choice.plan, cuts);
  // V6.7 (P349, D-751): the late plan carries the model's music answer to its record.
  const late = checked === undefined ? undefined : { ...checked, ...musicKept(choice), ...("broll" in choice && { broll: choice.broll }) };
  if (gone()) {
    lateAsked.delete(clipId);
    return;
  }
  if (late === undefined) {
    setLatePlan(clipId, "failed");
    return;
  }
  if (editedByPerson()) {
    setLatePlan(clipId, "offered", { offered: late });
    return;
  }
  await swapIn(clipId, late, requestedAt);
}

/** "Use the AI plan": the offered plan in place of the clip's. `false` when there is none or the clip cannot take it now. */
export async function takeOfferedPlan(): Promise<boolean> {
  const { clipId, status, offered } = useLatePlanStore.getState();
  if (status !== "offered" || offered === undefined || clipId === null || clipId !== useClipStore.getState().clipId) {
    return false;
  }
  return swapIn(clipId, offered, Date.now());
}

/** The clip was left (another opened, or the editor closed): its request stops and its line goes. */
export function stopLatePlan(): void {
  lateStop?.abort();
  lateStop = undefined;
  clearLatePlan();
}

/** For tests: this visit asked for nothing yet. */
export function resetLatePlan(): void {
  lateAsked.clear();
  stopLatePlan();
}
