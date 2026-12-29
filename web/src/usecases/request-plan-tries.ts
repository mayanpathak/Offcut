// V6.6b (Entry 302, known issue 1): the finished look's AI plan request.
// Chosen only with `finished_look` (the call sites read the flag); without
// it, and for any request of catalog 2, `planFor` is used as before.
//
// `planFor` makes one request in 20 s and, on any failure, gives the rules
// plan: a busy minute or a slow answer left a short on the rules plan for
// good. Here the same request is tried up to three times inside 45 s (the
// founder's N1-Q3: "up to ~45 s, then keep trying"): again after an answer
// that says no plan could be had now (`unavailable`: a 502 to 504, a 5xx, a
// 429 of the rate groups), waiting what a 429 asks or 2 s, then 6 s (with up
// to 1 s of jitter). Nothing else is asked again: a quota, a signed-out or
// offline browser, a refused catalog, an answer that is not a plan, a 404
// (an API without the plan route: a lasting answer, Entry 311). The
// caller's cancel stops every try at once. The body is `planFor`'s, byte for
// byte (D-692).
//
// A short the shorts queue prepares (`background`) also takes one of six
// places a minute, so the person's own press of "Regenerate plan", or the
// short they open, still finds room in the server's ten a minute (F1.5).

import { CATALOG_LOOK, CATALOG_VERSION } from "../gen/domain";
import { LIMITS } from "../gen/domain"; // App (P520)
import { requestPlan, requestPlanLook } from "../net/api-client";
import { fallbackOf, isPlanResponse, type PlanChoice, type PlanFallback, type PlanInput, planFor, planRequestOf, reasonNotToAsk, refusedTheLook } from "./request-plan";
// V6.7 (P349, D-751): the music ask, its downgrade and its answer.
import { musicOfResponse, refusedTheMusic, withMusicAsk, withoutMusic } from "./request-plan";
// V6.8 (P405, D-868, D-872): the B-roll ask, only with `layers` (its code is a dynamic import), and its downgrade.
import { FEATURES } from "../config/features";
import type { AiBroll } from "./plan-broll";
import { refusedTheBroll, withoutBroll } from "./request-plan";

/** The whole plan's time on the page: the server's 40 s deadline and room for the answer to come back. */
export const LOOK_PLAN_BUDGET_MS = 45_000;
/** At most this many requests for one plan. */
export const LOOK_PLAN_TRIES = 3;
/** The wait before the second and the third try, when the server did not say how long. */
export const LOOK_PLAN_BACKOFF_MS = [2_000, 6_000] as const;
/** Up to this much is added to a wait, so two pages do not ask in step. */
export const LOOK_PLAN_JITTER_MS = 1_000;
/**
 * A try is started only with this much of the budget left: a whole call on the
 * server (15 s) and its way back. So a 504 after the server's own 35 s is not
 * followed by a try that could not finish, and costs no third call.
 */
export const LOOK_PLAN_MIN_TRY_MS = 20_000;
/** The shorts queue's requests a minute, under the server's ten (`rate_limit.rs`, `PlanUser`). */
export const QUEUE_PLANS_PER_MINUTE = 6;
const MINUTE_MS = 60_000;

/**
 * `PlanChoice`, and with a 429 the wait the server asked for, for the toast (Entry 303).
 * `lasting`: the API answered 404, it has no plan route (Entry 311); asking again
 * later would get the same answer, so the rules plan is kept as V6.5.1 keeps it.
 */
export type LookPlanChoice =
  | Exclude<PlanChoice, { source: "rules" }>
  // V6.8 (P405, §6.6): the model's plan with the AI's B-rolls and suggestions, the aliases replaced.
  | (Exclude<PlanChoice, { source: "rules" }> & { broll: AiBroll })
  | { source: "rules"; why: PlanFallback; retryAfterSecs?: number; lasting?: true };

export type LookPlanInput = PlanInput & {
  /** A short the queue prepares: it takes a place of `QUEUE_PLANS_PER_MINUTE` first. */
  background?: boolean;
};

export type LookPlanDeps = {
  now: () => number;
  /** Resolves after `ms`, or at once when `signal` is aborted. */
  sleep: (ms: number, signal: AbortSignal) => Promise<void>;
  random: () => number;
};

function sleepFor(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve();
      return;
    }
    const done = (): void => {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener("abort", done, { once: true });
  });
}

const DEFAULT_DEPS: LookPlanDeps = { now: () => Date.now(), sleep: sleepFor, random: () => Math.random() };

/** When the queue's last requests were sent, oldest first (this page only). */
let queueSent: number[] = [];

/** For tests: the queue's places all free again. */
export function resetQueuePlaces(): void {
  queueSent = [];
}

/** Waits for one of the queue's places in the last minute and takes it; `false` when cancelled first. */
export async function takeQueuePlace(signal: AbortSignal, deps: LookPlanDeps = DEFAULT_DEPS): Promise<boolean> {
  for (;;) {
    if (signal.aborted) {
      return false;
    }
    const now = deps.now();
    queueSent = queueSent.filter((at) => now - at < MINUTE_MS);
    const oldest = queueSent[0];
    if (queueSent.length < QUEUE_PLANS_PER_MINUTE || oldest === undefined) {
      queueSent.push(now);
      return true;
    }
    await deps.sleep(oldest + MINUTE_MS - now, signal);
  }
}

type Sent = Awaited<ReturnType<typeof requestPlan>>;

/** A 404: the API has no plan route (an older deploy), so no try would be answered. */
function noPlanRoute(sent: Sent): boolean {
  return !sent.ok && sent.apiError?.code === "not_found";
}

/** How long to wait before the next try after `sent`, or `undefined` when it is not tried again. */
function waitBefore(sent: Sent, tried: number, deps: LookPlanDeps): number | undefined {
  if (sent.ok || tried >= LOOK_PLAN_TRIES || noPlanRoute(sent) || fallbackOf(sent) !== "unavailable") {
    return undefined;
  }
  const asked = sent.apiError?.code === "rate_limited" ? sent.apiError.retry_after_secs : null;
  if (asked !== null && asked !== undefined) {
    return asked * 1_000;
  }
  const backoff = tried <= 1 ? LOOK_PLAN_BACKOFF_MS[0] : LOOK_PLAN_BACKOFF_MS[1];
  return backoff + Math.floor(deps.random() * LOOK_PLAN_JITTER_MS);
}

/** The choice a settled request gives. */
function choiceOf(sent: Sent): LookPlanChoice {
  if (!sent.ok) {
    const why = fallbackOf(sent);
    if (noPlanRoute(sent)) {
      return { source: "rules", why, lasting: true };
    }
    const asked = sent.apiError?.code === "rate_limited" ? sent.apiError.retry_after_secs : null;
    return asked === null || asked === undefined ? { source: "rules", why } : { source: "rules", why, retryAfterSecs: asked };
  }
  if (!isPlanResponse(sent.data)) {
    return { source: "rules", why: "invalid" };
  }
  return { source: "model", plan: sent.data.plan, plansRemaining: sent.data.plans_remaining, ...musicOfResponse(sent.data) };
}

/**
 * The clip's AI plan, or the reason it uses the rules plan, as `planFor`
 * gives it, tried up to `LOOK_PLAN_TRIES` times inside `LOOK_PLAN_BUDGET_MS`.
 * A request of catalog 2 (the development hook) is `planFor`'s, unchanged.
 */
export async function planForLook(input: LookPlanInput, deps: LookPlanDeps = DEFAULT_DEPS): Promise<LookPlanChoice> {
  const notAsked = reasonNotToAsk(input.switchOn);
  if (notAsked !== undefined) {
    return { source: "rules", why: notAsked };
  }
  // App (P520, D-1018): one video, longer than a clip can be, is asked in sections. A computer has none.
  if (input.duration > LIMITS.MAX_CLIP_DURATION) {
    return import("./plan-sections").then((m) => m.planInSections(input, planForLook)).catch((): LookPlanChoice => ({ source: "rules", why: "unavailable" }));
  }
  // V6.7 (P349, D-748): with `music` on, the music ask rides on the catalog-4 body.
  let body = withMusicAsk(planRequestOf(input.transcript, input.prosody, input.duration, { cuts: input.cuts === true }), input.music);
  if (body.catalog !== CATALOG_LOOK) {
    return planFor(input);
  }
  // V6.8 (P405, D-868): with `layers`, the person's labelled clips (or stock) ride on the catalog-4 body.
  // Nothing to ask, or a box that cannot be read: the body is today's. Never costs the plan.
  const planBroll = FEATURES.layers ? await import("./plan-broll").catch(() => undefined) : undefined;
  const brollAsked = planBroll === undefined ? undefined : await planBroll.brollAsked();
  if (planBroll !== undefined && brollAsked !== undefined) {
    body = planBroll.withBrollAsk(body, brollAsked);
  }

  const stop = new AbortController();
  const signal = AbortSignal.any([stop.signal, input.signal]);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    if (input.background === true && !(await takeQueuePlace(signal, deps))) {
      return { source: "rules", why: "unavailable" };
    }
    const deadline = deps.now() + LOOK_PLAN_BUDGET_MS;
    const timedOut = new Promise<"timeout">((resolve) => {
      timer = setTimeout(() => {
        resolve("timeout");
      }, LOOK_PLAN_BUDGET_MS);
    });
    for (let tried = 1; ; tried += 1) {
      const left = Math.max(1, deadline - deps.now());
      let asked = await Promise.race([requestPlanLook(body, signal, left), timedOut]);
      // V6.8 (P405, D-872): an API that refuses the B-roll ask (400) is asked once more without it, first,
      // and every later try goes without it; then the music step and the catalog's, as before.
      if (refusedTheBroll(asked, body)) {
        body = withoutBroll(body);
        asked = await Promise.race([requestPlanLook(body, signal, left), timedOut]);
      }
      // V6.7 (P349, D-751): an API that refuses the music ask (409, or 400 without V6.7) is asked once
      // more without it, and every later try goes without it; then the catalog's fallback, as before.
      const musicRefused = refusedTheMusic(asked, body);
      if (musicRefused) {
        body = withoutMusic(body);
      }
      const first = musicRefused ? await Promise.race([requestPlanLook(body, signal, left), timedOut]) : asked;
      // D-691: an API older than the page refuses catalog 4; asked once at catalog 2, as `planFor` does.
      const sent = refusedTheLook(first, body) ? await Promise.race([requestPlan({ ...withoutBroll(body), catalog: CATALOG_VERSION }, signal), timedOut]) : first;
      if (sent === "timeout") {
        return { source: "rules", why: "timeout" };
      }
      if (input.signal.aborted) {
        return { source: "rules", why: "unavailable" };
      }
      const wait = sent === first ? waitBefore(sent, tried, deps) : undefined;
      if (wait === undefined || deps.now() + wait > deadline - LOOK_PLAN_MIN_TRY_MS) {
        // V6.8 (P405, §6.6): the plan of a request that asked carries the answer's B-roll, the aliases replaced.
        if (planBroll !== undefined && brollAsked !== undefined && body.broll !== undefined) {
          return planBroll.withAnswerBroll(choiceOf(sent), sent, brollAsked);
        }
        return choiceOf(sent);
      }
      await deps.sleep(wait, signal);
      if (input.signal.aborted) {
        return { source: "rules", why: "unavailable" };
      }
    }
  } catch {
    // Nothing of a failed plan reaches the clip (INV-24).
    return { source: "rules", why: "unavailable" };
  } finally {
    clearTimeout(timer);
    stop.abort();
  }
}
