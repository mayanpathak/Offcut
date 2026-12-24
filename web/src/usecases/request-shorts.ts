// V6.4 (§10, D-574, D-579, D-580, D-595, D-599, D-602, P255): asking the API
// for a long source's shorts. **The AI switch first** (D-595, `/plan`'s own
// check): with it off, `ai_plan` off or nobody signed in, no request is made,
// no sentence text leaves the device (P-15), and the list is the rules'.
// Otherwise the body is the render worker's `shortsRequestOf` (no TypeScript
// builder: D-602), the allowance is read (no AI), and one `POST /shorts` is
// sent with the source's hash. Every outcome ends with a list (TS §45.6):
// the model's plan, or the rules' with the reason; neither is validated here
// (`validateShorts` checks both). Nothing is thrown. No analytics yet (P266).

import type { ApiErrorCode } from "../gen/api";
import type { DetectedEvent, DurMs, ErrorCode, ShortsPlan, ShortsRequest, Transcript } from "../gen/domain";
import { SHORTS_LIMITS } from "../gen/domain";
import { requestShorts, SHORTS_CLIENT_TIMEOUT_MS, shortsAllowance } from "../net/api-client";
import type { AllowanceLine } from "../state/source-store";
import type { ShortsInput as RenderShortsInput } from "../workers/protocol";
import { reasonNotToAsk } from "./request-plan";

/** Why a source's shorts are the rules' (D-595, D-579, D-574). */
export type ShortsFallback = "off" | "unavailable" | "quota" | "invalid" | "timeout" | "offline" | "signed_out" | "too_large";

/** What `shortsFor` ends with: always a plan to validate. */
export type ShortsChoice =
  | { outcome: "model"; plan: ShortsPlan; longVideosRemaining: number | null }
  | { outcome: "rules"; why: ShortsFallback; plan: ShortsPlan };

/** The render worker's two entries this use-case calls (P254). */
export type ShortsRender = {
  shortsRequestOf(p: { master: Transcript; silence: Float32Array }): Promise<ShortsRequest>;
  shortsFromRules(p: RenderShortsInput): Promise<ShortsPlan>;
};

export type ShortsAsk = {
  /** The master transcript, on source time. */
  master: Transcript;
  /** The detector's events on it, for the rules list. */
  events: DetectedEvent[];
  /** The source's length. */
  duration: DurMs;
  /** The whole source's profile (`sourceSilence`). */
  silence: Float32Array;
  /** The source's `sourceHashPrefix` (D-81); only its hash is sent (D-599). */
  sourceHashPrefix: string;
  /** The settings switch (`usePlanStore`), as `/plan` reads it. */
  switchOn: boolean;
  signal: AbortSignal;
  /** V6.9 (D-912): the request's id, handed on as `X-Offcut-Ask`; given only while the meter is on. */
  askId?: string;
};

/** The API's own answers, by their code (D-579). */
const BY_ANSWER: Partial<Record<ApiErrorCode, ShortsFallback>> = {
  shorts_quota: "quota",
  plan_invalid: "invalid",
  plan_unavailable: "unavailable",
};

/** A request with no such answer, by the client's failure. */
const BY_FAILURE: Partial<Record<ErrorCode, ShortsFallback>> = {
  E_AUTH_SESSION_EXPIRED: "signed_out",
  E_NET_OFFLINE: "offline",
};

type Failed = Extract<Awaited<ReturnType<typeof requestShorts>>, { ok: false }>;

/** What a failed request says about why; anything else (a proxy's 5xx, a 413, a rate limit) is `unavailable`. */
function fallbackOf(failed: Failed): ShortsFallback {
  const answered = failed.apiError === undefined ? undefined : BY_ANSWER[failed.apiError.code];
  return answered ?? BY_FAILURE[failed.failure.code] ?? "unavailable";
}

function isShortsResponse(data: unknown): data is { plan: ShortsPlan; long_videos_remaining: number | null } {
  return typeof data === "object" && data !== null && "plan" in data && typeof data.plan === "object" && data.plan !== null;
}

/** D-599: the lower-case hex SHA-256 of the source's `sourceHashPrefix`, as `X-Offcut-Source` carries it. */
export async function prefixHashOf(sourceHashPrefix: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(sourceHashPrefix)));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** D-574: the body's size as sent (UTF-8 JSON); above `SHORTS_BODY_LIMIT` it is never sent. */
export function bodyBytes(body: ShortsRequest): number {
  return new TextEncoder().encode(JSON.stringify(body)).length;
}

/**
 * The source's shorts: the model's, or the rules' with the reason. Off,
 * signed out or offline: at once, with no request and no body built. A body
 * over 256 kB: `too_large`, never sent. The allowance first: none left and
 * this source not counted is `quota` with no `/shorts` request; an allowance
 * that cannot be read leaves the decision to `/shorts`, which checks the
 * quota itself. Then one `POST /shorts`, `SHORTS_CLIENT_TIMEOUT_MS` in all;
 * a cancel by the caller reads as `unavailable` (the caller reads its own
 * signal). Never rejects, unless the rules list itself cannot be made.
 */
export async function shortsFor(ask: ShortsAsk, render: ShortsRender): Promise<ShortsChoice> {
  const rules = async (why: ShortsFallback): Promise<ShortsChoice> => ({
    outcome: "rules",
    why,
    plan: await render.shortsFromRules({ transcript: ask.master, events: ask.events, duration: ask.duration, silence: ask.silence }),
  });

  const notAsked = reasonNotToAsk(ask.switchOn);
  if (notAsked !== undefined) {
    return rules(notAsked);
  }

  let answer: ShortsChoice | ShortsFallback;
  try {
    answer = await asked(ask, render);
  } catch {
    // Nothing of a failed request reaches the source (INV-24 extended).
    answer = "unavailable";
  }
  return typeof answer === "string" ? rules(answer) : answer;
}

/** The request itself; a string is the reason for the rules list. */
async function asked(ask: ShortsAsk, render: ShortsRender): Promise<ShortsChoice | ShortsFallback> {
  const body = await render.shortsRequestOf({ master: ask.master, silence: ask.silence });
  if (bodyBytes(body) > SHORTS_LIMITS.SHORTS_BODY_LIMIT) {
    return "too_large";
  }
  const source = await prefixHashOf(ask.sourceHashPrefix);

  const stop = new AbortController();
  const signal = AbortSignal.any([stop.signal, ask.signal]);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<"timeout">((resolve) => {
    timer = setTimeout(() => {
      resolve("timeout");
    }, SHORTS_CLIENT_TIMEOUT_MS);
  });
  try {
    const allowance = await Promise.race([shortsAllowance({ prefix_hash: source, duration: ask.duration }, signal), timedOut]);
    if (allowance === "timeout") {
      return "timeout";
    }
    if (allowance.ok && allowance.data.long_videos_remaining === 0 && !allowance.data.this_source_granted) {
      return "quota";
    }
    const sent = await Promise.race([requestShorts(body, source, signal, ask.askId), timedOut]);
    if (sent === "timeout") {
      return "timeout";
    }
    if (!sent.ok) {
      return fallbackOf(sent);
    }
    if (!isShortsResponse(sent.data)) {
      return "invalid";
    }
    return { outcome: "model", plan: sent.data.plan, longVideosRemaining: sent.data.long_videos_remaining };
  } finally {
    clearTimeout(timer);
    // The request, if it is still out, is not wanted any more.
    stop.abort();
  }
}

/** How long the gate's line waits for the allowance (D-591); Start never waits for it. */
export const GATE_ALLOWANCE_WAIT_MS = 15_000;

/**
 * V6.4 (D-591, D-595; the founder's B7 Q2): the gate's line, read once when
 * the gate is ready. With the AI switch (or `ai_plan`) off, the switch's
 * line and no request; signed out or offline, no line; otherwise one
 * `POST /shorts/allowance` (the source's hash and length, never its words).
 * Creator, an error or a slow answer: no line, and `/shorts` decides.
 */
export async function gateAllowance(sourceHashPrefix: string, duration: DurMs, switchOn: boolean): Promise<AllowanceLine | null> {
  const notAsked = reasonNotToAsk(switchOn);
  if (notAsked === "off") {
    return { kind: "switch_off" };
  }
  if (notAsked !== undefined) {
    return null;
  }
  const stop = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<"timeout">((resolve) => {
    timer = setTimeout(() => {
      resolve("timeout");
    }, GATE_ALLOWANCE_WAIT_MS);
  });
  try {
    const source = await prefixHashOf(sourceHashPrefix);
    const read = await Promise.race([shortsAllowance({ prefix_hash: source, duration }, stop.signal), timedOut]);
    if (read === "timeout" || !read.ok || read.data.long_videos_remaining === null) {
      return null;
    }
    if (read.data.this_source_granted) {
      return { kind: "counted" };
    }
    const left = read.data.long_videos_remaining;
    return left === 0 ? { kind: "none" } : { kind: "free", left };
  } catch {
    // A read that failed: the gate shows no count.
    return null;
  } finally {
    clearTimeout(timer);
    // A read still out after the wait is not wanted any more.
    stop.abort();
  }
}
