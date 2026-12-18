// V6.2: which plan a clip's run builds its scene from (v6.2implementation
// D-467, D-469, D-490, §8.2). Step 11 of `run-pipeline.ts` starts `startPlan`
// once the prosody is measured; step 12 hands its answer and the rules plan
// to `choosePlan`. A model's plan is used when it keeps at least one item
// against the transcript as edited; otherwise the rules plan, and the reason
// is told once. Only with `ai_plan` on: the pipeline calls neither otherwise.

import { track } from "../analytics/client";
// V6.6b (Entry 302): the finished look's planner and its rule for what is kept.
import { FEATURES } from "../config/features";
import type { LatencyBucket, PlanOutcome } from "../gen/api";
// V6.7 (P349, D-748): the music ask.
import type { MusicAsk } from "../gen/api";
import {
  CATALOG_VERSION,
  type ClipId,
  type DropReason,
  type Dropped,
  type DurMs,
  type EditPlan,
  type Prosody,
  type Transcript,
} from "../gen/domain";
import * as plansRepo from "../persistence/plans-repo";
import type { PlanRecord } from "../persistence/schema";
import * as clipStore from "../state/clip-store";
import { usePlanStore } from "../state/plan-store";
// V6.6b (Entry 302): a short the queue prepares is asked for with the queue running.
import { useShortsStore } from "../state/shorts-store";
import type { PlanCheck } from "../workers/protocol";
import { type PlanChoice, planFor, reasonNotToAsk } from "./request-plan";
import { planForLook } from "./request-plan-tries";

/** `plan_result`'s caps (TS §22.6, D-490): the items, and each count of drops. */
const MAX_COUNT = 10_000;
const MAX_DROPPED = 99;

/** What step 11 started: the plan an earlier run of this clip kept, or a choice made now. */
export type Planned =
  | { stored: PlanRecord }
  | { choice: PlanChoice; asked: boolean; latencyMs: number; requestedAt: number };

/** The server's buckets of the provider's time (`plan/route.rs`), for the whole request. */
function latencyBucket(ms: number): LatencyBucket {
  if (ms < 2_000) {
    return "lt2";
  }
  if (ms < 5_000) {
    return "lt5";
  }
  if (ms < 10_000) {
    return "lt10";
  }
  return ms < 20_000 ? "lt20" : "gte20";
}

/** Each reason's count of drops, capped (D-490). */
function droppedByReason(dropped: readonly Dropped[]): Partial<Record<DropReason, number>> {
  const counts: Partial<Record<DropReason, number>> = {};
  for (const { reason } of dropped) {
    counts[reason] = Math.min(MAX_DROPPED, (counts[reason] ?? 0) + 1);
  }
  return counts;
}

/**
 * Step 11b: the plan an earlier run of this clip kept, used with no request
 * (Retry, Process again; D-469), or `planFor`'s answer now. A stored plan is
 * read only while the switch is on. Never rejects: a store that cannot be
 * read asks again.
 */
export async function startPlan(
  clipId: ClipId,
  transcript: Transcript,
  prosody: Prosody,
  duration: DurMs,
  signal: AbortSignal,
  // V6.7 (P349, D-748): `music`, the music ask, with the `music` flag on.
  o: { cuts?: boolean; music?: MusicAsk } = {},
): Promise<Planned> {
  const { switchOn } = usePlanStore.getState();
  if (switchOn) {
    const stored = await plansRepo.get(clipId).catch(() => undefined);
    if (stored !== undefined) {
      return { stored };
    }
  }
  const asked = reasonNotToAsk(switchOn) === undefined;
  const requestedAt = Date.now();
  const startedAt = performance.now();
  // V6.3 (D-521): the card shows "Planning the edit" while a request is out.
  if (asked) {
    clipStore.planningEdit("asking");
  }
  // V6.3 (§12.7): with the cuts path on, the request asks for cuts (F-8); otherwise V6.2's.
  const request = { transcript, prosody, duration, switchOn, signal, ...(o.cuts === true && { cuts: true }), ...(o.music !== undefined && { music: o.music }) };
  // V6.6b (Entry 302): with the finished look, tried up to three times in 45 s; otherwise one request, as before.
  // A run while the shorts queue runs is the queue's short (an opened short asks for nothing, D-585).
  const queued = useShortsStore.getState().queue === "running";
  const choice = FEATURES.finished_look ? await planForLook({ ...request, ...(queued && { background: true }) }) : await planFor(request);
  if (asked) {
    clipStore.planningEdit("answered");
  }
  return { choice, asked, latencyMs: performance.now() - startedAt, requestedAt };
}

/**
 * V6.4 (D-585, P262): an opened short's plan, with no request. With the AI
 * switch on, the plan its preparation kept (as `startPlan` finds a stored
 * plan); with it off, or none kept, the rules plan, as a clip's run would
 * use with the switch off. Nothing is asked for and nothing is written.
 */
export async function storedPlanOnly(clipId: ClipId): Promise<Planned> {
  if (usePlanStore.getState().switchOn) {
    const stored = await plansRepo.get(clipId).catch(() => undefined);
    if (stored !== undefined) {
      return { stored };
    }
  }
  return { choice: { source: "rules", why: "off" }, asked: false, latencyMs: 0, requestedAt: Date.now() };
}

/**
 * Step 12b: the plan the scene is built from (D-467). `check` is the render
 * worker's `validatePlan` with the clip's word edits, as the pipeline calls
 * it. A plan asked for now is kept for this clip, the rules plan too when the
 * model's could not be used, so a run again asks for nothing (D-469). A
 * stored plan sends no `plan_result`: its run sent one.
 */
export async function choosePlan(
  planned: Planned,
  rules: EditPlan,
  clipId: ClipId,
  check: (plan: EditPlan) => Promise<PlanCheck>,
  backfill?: (model: EditPlan) => Promise<EditPlan>,
  // V6.4 (D-598, P260): a short the queue prepares: no fallback notice, no `plan_result`.
  o: { background?: boolean } = {},
): Promise<EditPlan> {
  if ("stored" in planned) {
    if (planned.stored.source === "rules") {
      return rules;
    }
    const kept = await check(planned.stored.plan);
    if ("kept" in kept && kept.kept > 0) {
      // P194: the panel shows the extras that passed (D-454).
      clipStore.setPlanExtras(kept.extras);
      return planned.stored.plan;
    }
    return rules;
  }

  const { choice, asked, latencyMs, requestedAt } = planned;
  let plan = rules;
  let outcome: PlanOutcome;
  let dropped: readonly Dropped[] = [];
  let items = rules.items.length;
  if (choice.source === "model") {
    // V6.3 (F-11, D-535): with the cuts path on, the rules' lead, tail and
    // long-pause cuts the model left alone join its plan, before it is
    // checked and kept, so a reload finds the same cuts.
    const model = backfill === undefined ? choice.plan : await backfill(choice.plan);
    const checked = await check(model);
    if ("refused" in checked) {
      // DC-7: a plan of a newer catalog than this build's is refused whole.
      outcome = checked.refused === "PlanCatalog" ? "catalog" : "invalid";
    } else if (checked.kept > 0) {
      dropped = checked.dropped;
      outcome = "ok";
      plan = model;
      items = checked.kept;
      // P194: the panel shows the extras that passed (D-454).
      clipStore.setPlanExtras(checked.extras);
    } else {
      // Every item dropped: the rules plan, and the drops are still counted.
      dropped = checked.dropped;
      outcome = "invalid";
    }
  } else {
    outcome = choice.why;
  }

  const source = plan === rules ? "rules" : "model";
  // V6.6b (Entry 302): with the finished look, a rules plan the AI could not be reached for
  // (timeout, unavailable) is not kept, so the short asks again when it is next opened or run.
  // Entry 311: an API without the plan route (404) is a lasting answer: the rules plan is kept, as before.
  const lasting = "lasting" in choice && choice.lasting === true;
  const unreached = FEATURES.finished_look && source === "rules" && !lasting && (outcome === "timeout" || outcome === "unavailable");
  if (asked && !unreached) {
    // V6.7 (P349, D-751): the AI's music answer is kept with the record, written only where one is written today.
    const music = choice.source === "model" && choice.music !== undefined ? { music: choice.music } : {};
    const record: PlanRecord = { plan, source, requestedAt, catalog: CATALOG_VERSION, ...music };
    // A plan that cannot be kept is still this run's: a later run asks again.
    await plansRepo.put(clipId, record).catch(() => undefined);
  }
  if (o.background === true) {
    return plan;
  }
  if (outcome !== "ok" && outcome !== "off") {
    clipStore.planFellBack(outcome);
  }
  track({
    name: "plan_result",
    props: {
      source,
      outcome,
      ...(asked && { latency_bucket: latencyBucket(latencyMs) }),
      items: Math.min(MAX_COUNT, items),
      dropped_by_reason: droppedByReason(dropped),
    },
  });
  return plan;
}
