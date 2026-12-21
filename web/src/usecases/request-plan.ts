// V6.2: asking the API for one clip's AI plan (v6.2implementation §8.1,
// D-466, D-494). The first use-case that sends transcript text (P-1, P-14):
// the words as heard, their timings and how they were said, and nothing the
// person typed. Every failure is the rules plan with its reason, never an
// error: the plan never blocks a clip (INV-24). The plan that comes back is
// not yet validated; the render worker does that, as for the rules plan (P193).

import { FEATURES } from "../config/features";
import type { ApiErrorCode, PlanRequest } from "../gen/api";
// V6.7 (P349, D-748, D-751): the music ask and its answer.
import type { MusicAsk } from "../gen/api";
import type { MusicAnswer } from "../gen/domain";
import { CATALOG_LOOK, CATALOG_VERSION, type DurMs, type EditPlan, type ErrorCode, type Prosody, type Transcript } from "../gen/domain";
import { PLAN_CLIENT_TIMEOUT_MS, requestPlan } from "../net/api-client";
import { useAuthStore } from "../state/auth-store";
// V6.6b (P296): the development hook's switch.
import { useCatalog2Store } from "../state/plan-store";

/** Why a clip uses the rules plan (D-466; the outcomes of `plan_result`, D-490). */
export type PlanFallback = "off" | "signed_out" | "offline" | "quota" | "unavailable" | "invalid" | "timeout" | "catalog";

export type PlanChoice =
  // V6.7 (P349, D-751): `music`, the AI's music answer, when the request carried `music` and the API gave one.
  | { source: "model"; plan: EditPlan; plansRemaining: number | null; music?: MusicAnswer }
  | { source: "rules"; why: PlanFallback };

export type PlanInput = {
  /** The transcript as heard: `transcriptRepo`'s, never one with the person's word edits applied. */
  transcript: Transcript;
  prosody: Prosody;
  /** The clip's length. */
  duration: DurMs;
  /** The settings switch (P193). With `ai_plan` off it is not read. */
  switchOn: boolean;
  signal: AbortSignal;
  /** V6.3 (F-8, §12.7): ask for cuts (prompt v3). Absent: V6.2's body. */
  cuts?: boolean;
  /** V6.7 (P349, D-748): with `music` on, the music ask; sent only at catalog 4. Absent: V6.6b's body. */
  music?: MusicAsk;
};

/**
 * V6.6b (v6.6bimplementation D-691): the catalog this build asks for: 4 with
 * `finished_look`, else 2, as before. The render worker validates against the
 * same one (`wasm/look-catalog.ts` reads the same build flag).
 */
export function planCatalog(): number {
  // P296: the development hook `startAsCatalog2` asks for catalog 2 on a build with the flag.
  return FEATURES.finished_look && !useCatalog2Store.getState().catalog2 ? CATALOG_LOOK : CATALOG_VERSION;
}

/**
 * The body of `POST /plan` (TS §40.7): each word's heard text, timings and
 * prosody, and each sentence's words. Nothing else of the clip or the person.
 * V6.6b (D-692): the only thing the look changes in it is the value of `catalog`.
 */
export function planRequestOf(
  transcript: Transcript,
  prosody: Prosody,
  duration: DurMs,
  o: { cuts: boolean; catalog?: number } = { cuts: false },
): PlanRequest {
  const body: PlanRequest = {
    catalog: o.catalog ?? planCatalog(),
    duration,
    words: transcript.words.map((word, i) => ({
      text: word.text,
      start: word.start_ms,
      end: word.end_ms,
      // `measure_prosody` gives one entry per word; a missing one reads as the speaker's average.
      energy_z: prosody.per_word[i]?.energy_z ?? 0,
      pitch_z: prosody.per_word[i]?.pitch_z ?? 0,
    })),
    sentences: transcript.sentences.map((sentence) => sentence.words),
  };
  // V6.3 (D-530, F-8): prompt v3 only when asked; otherwise no `cuts` key, so the body is V6.2's.
  return o.cuts ? { ...body, cuts: true } : body;
}

/**
 * V6.7 (P349, D-748): `body` with the music ask, at catalog 4 only; otherwise
 * `body` itself, so a request without it is V6.6b's byte for byte.
 */
export function withMusicAsk(body: PlanRequest, music: MusicAsk | undefined): PlanRequest {
  return music !== undefined && body.catalog === CATALOG_LOOK ? { ...wordsInOrder(body), music } : body;
}

/**
 * V6.7 QT10 (D-774): `body` with its words' times in order, or `body` itself
 * when they are (every transcript but a faulty one: the request is then the
 * same, byte for byte). The API refuses a transcript in which a word starts
 * before the word before it (400 `bad_request`, a V6.2 rule this release
 * does not touch), and a short cut from a source with one such word lost its
 * AI plan and went out on the rules plan. A word that starts too early is
 * given the start of the word before it, and an end that would then come
 * before its start is given that start. The words keep their places (the
 * plan's items point at them by number) and their text; the clip's own
 * transcript is not touched. Only a request that carries the music ask is
 * made so (`withMusicAsk`), and the same request asked again without it.
 */
export function wordsInOrder(body: PlanRequest): PlanRequest {
  let previous = body.words[0]?.start;
  let moved = false;
  const words = body.words.map((word) => {
    const start = previous !== undefined && word.start < previous ? previous : word.start;
    const end = word.end < start ? start : word.end;
    previous = start;
    if (start === word.start && end === word.end) {
      return word;
    }
    moved = true;
    return { ...word, start, end };
  });
  return moved ? { ...body, words } : body;
}

/** V6.7 (P349, D-751): `body` without its music ask. */
export function withoutMusic(body: PlanRequest): PlanRequest {
  const plain: PlanRequest = { ...body };
  delete plain.music;
  return plain;
}

/**
 * V6.7 (P349, D-751): a request that carried `music` and was refused for it:
 * 409 `plan_catalog` (another library), or 400 `bad_request` (an API without
 * V6.7, whose body reader refuses the unknown field). Asked once more without it.
 */
export function refusedTheMusic(sent: Awaited<ReturnType<typeof requestPlan>> | "timeout", body: PlanRequest): boolean {
  const code = sent === "timeout" || sent.ok ? undefined : sent.apiError?.code;
  return body.music !== undefined && (code === "plan_catalog" || code === "bad_request");
}

/** V6.8 (P405, D-872): `body` without its B-roll ask. A body without one is copied as it is. */
export function withoutBroll(body: PlanRequest): PlanRequest {
  const plain: PlanRequest = { ...body };
  delete plain.broll;
  return plain;
}

/**
 * V6.8 (P405, D-872): a request that carried `broll` and was refused with 400
 * `bad_request`: an API without V6.8 (`deny_unknown_fields`), or a limit. It is
 * asked once more without `broll` first, and only then does the music step run.
 */
export function refusedTheBroll(sent: Awaited<ReturnType<typeof requestPlan>> | "timeout", body: PlanRequest): boolean {
  const code = sent === "timeout" || sent.ok ? undefined : sent.apiError?.code;
  return body.broll !== undefined && code === "bad_request";
}

/** V6.7 (P349, D-751): the answer's music, when it holds one. */
export function musicOfResponse(data: { music?: MusicAnswer | null }): { music?: MusicAnswer } {
  return data.music !== undefined && data.music !== null ? { music: data.music } : {};
}

/** The API's own answers, by their code (D-466). */
const BY_ANSWER: Partial<Record<ApiErrorCode, PlanFallback>> = {
  plan_quota: "quota",
  plan_catalog: "catalog",
  plan_invalid: "invalid",
  plan_unavailable: "unavailable",
};

/** A request with no such answer, by the client's failure. */
const BY_FAILURE: Partial<Record<ErrorCode, PlanFallback>> = {
  // A 401 after `authed`'s one refresh, or a refresh that found no session (D-466).
  E_AUTH_SESSION_EXPIRED: "signed_out",
  E_NET_OFFLINE: "offline",
};

/**
 * What a failed request tells about why. Anything else (a proxy's 502 to 504
 * without the API's body, a 400, a 429 of the rate groups) is `unavailable`:
 * no plan could be had now.
 */
export function fallbackOf(failed: Extract<Awaited<ReturnType<typeof requestPlan>>, { ok: false }>): PlanFallback {
  const answered = failed.apiError === undefined ? undefined : BY_ANSWER[failed.apiError.code];
  return answered ?? BY_FAILURE[failed.failure.code] ?? "unavailable";
}

/** V6.6b (D-691): a request of catalog 4 that the API answered with 409 `plan_catalog`. */
export function refusedTheLook(sent: Awaited<ReturnType<typeof requestPlan>> | "timeout", body: PlanRequest): boolean {
  return sent !== "timeout" && !sent.ok && body.catalog === CATALOG_LOOK && sent.apiError?.code === "plan_catalog";
}

export function isPlanResponse(data: unknown): data is { plan: EditPlan; plans_remaining: number | null; music?: MusicAnswer | null } {
  return typeof data === "object" && data !== null && "plan" in data && typeof data.plan === "object" && data.plan !== null;
}

/**
 * Why no request would be sent now, or `undefined` when `planFor` sends one
 * (P193: the pipeline reads it to know whether a request was made). The flag
 * or the switch off, nobody signed in (D-494), or the browser offline.
 */
export function reasonNotToAsk(switchOn: boolean): "off" | "signed_out" | "offline" | undefined {
  if (!FEATURES.ai_plan || !switchOn) {
    return "off";
  }
  if (useAuthStore.getState().status !== "signed_in") {
    // D-494: AI plans are for signed-in people; nothing is sent.
    return "signed_out";
  }
  if (!navigator.onLine) {
    return "offline";
  }
  return undefined;
}

/**
 * The clip's AI plan, or the reason it uses the rules plan. Off, signed out
 * or offline: at once, with no request. Otherwise one `POST /plan`, given
 * `PLAN_CLIENT_TIMEOUT_MS` in all (D-498). A cancel by the caller aborts the
 * request and reads as `unavailable`; the caller, which cancelled, reads its
 * own signal and reports nothing.
 */
export async function planFor(input: PlanInput): Promise<PlanChoice> {
  const notAsked = reasonNotToAsk(input.switchOn);
  if (notAsked !== undefined) {
    return { source: "rules", why: notAsked };
  }

  const stop = new AbortController();
  const signal = AbortSignal.any([stop.signal, input.signal]);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<"timeout">((resolve) => {
    timer = setTimeout(() => {
      resolve("timeout");
    }, PLAN_CLIENT_TIMEOUT_MS);
  });
  try {
    const body = planRequestOf(input.transcript, input.prosody, input.duration, { cuts: input.cuts === true });
    const first = await Promise.race([requestPlan(body, signal), timedOut]);
    // V6.6b (D-691): the API may be older than the page for a minute during a deploy, or rolled
    // back. A refusal of catalog 4 is asked once more at catalog 2, the body of a build without
    // the look, inside the same 20 s; a second refusal is the rules plan as "catalog", as before.
    const sent = refusedTheLook(first, body) ? await Promise.race([requestPlan({ ...body, catalog: CATALOG_VERSION }, signal), timedOut]) : first;
    if (sent === "timeout") {
      return { source: "rules", why: "timeout" };
    }
    if (!sent.ok) {
      return { source: "rules", why: fallbackOf(sent) };
    }
    if (!isPlanResponse(sent.data)) {
      return { source: "rules", why: "invalid" };
    }
    return { source: "model", plan: sent.data.plan, plansRemaining: sent.data.plans_remaining };
  } catch {
    // Nothing of a failed plan reaches the clip (INV-24).
    return { source: "rules", why: "unavailable" };
  } finally {
    clearTimeout(timer);
    // The request, if it is still out, is not wanted any more.
    stop.abort();
  }
}
