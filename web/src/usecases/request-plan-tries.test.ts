// V6.6b (Entry 302): the finished look's plan request, with a fake API client,
// a fake clock and the real auth store: which failures are tried again and
// how long it waits, the 45 s budget, a cancel, the queue's six a minute, and
// catalog 2 left to `planFor`.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CATALOG_LOOK, CATALOG_VERSION, type ClipInfo, type EditPlan, type Prosody, type Transcript } from "../gen/domain";
import { useAuthStore } from "../state/auth-store";
import { useCatalog2Store } from "../state/plan-store";
import { planRequestOf, type PlanInput } from "./request-plan";
import {
  LOOK_PLAN_BUDGET_MS,
  type LookPlanDeps,
  planForLook,
  QUEUE_PLANS_PER_MINUTE,
  resetQueuePlaces,
  takeQueuePlace,
} from "./request-plan-tries";

const m = vi.hoisted(() => ({
  flags: { cloud_transcribe: true, long_video: false, high_res: false, ai_plan: true, motion: false, finished_look: true },
  send: vi.fn(),
  look: vi.fn(),
}));

vi.mock("../config/features", () => ({ FEATURES: m.flags }));
vi.mock("../net/api-client", () => ({ PLAN_CLIENT_TIMEOUT_MS: 20_000, requestPlan: m.send, requestPlanLook: m.look }));

const TRANSCRIPT = {
  words: [
    { text: "We", start_ms: 0, end_ms: 200, confidence: 0.9 },
    { text: "grew.", start_ms: 200, end_ms: 500, confidence: 0.9 },
  ],
  sentences: [{ words: { start: 0, end: 2 }, start_ms: 0, end_ms: 500 }],
  numbers: [],
  model_version: "groq:whisper-large-v3-turbo",
} as unknown as Transcript;
const PROSODY: Prosody = { per_word: [{ energy_z: 0, pitch_z: 0 }, { energy_z: 1, pitch_z: 0 }] };
const DURATION = ({ duration: 900 } as unknown as ClipInfo).duration;
const PLAN = { format: 1, catalog: CATALOG_LOOK, items: [] } as unknown as EditPlan;

const ANSWER = { ok: true, status: 200, data: { plan: PLAN, plans_remaining: 7 } };
function failure(code: string, apiCode?: string, retryAfter: number | null = null) {
  return {
    ok: false,
    failure: { code, stage: "api", retryable: true },
    ...(apiCode === undefined ? {} : { apiError: { code: apiCode, retry_after_secs: retryAfter } }),
  };
}
const UNAVAILABLE = failure("E_NET_TIMEOUT", "plan_unavailable");

/** A fake clock: `sleep` records each wait and moves the clock on by it. */
let clock = 0;
let waits: number[] = [];
const deps: LookPlanDeps = {
  now: () => clock,
  sleep: (ms) => {
    waits.push(ms);
    clock += ms;
    return Promise.resolve();
  },
  random: () => 0.5,
};

function input(change: Partial<PlanInput> = {}): PlanInput {
  return { transcript: TRANSCRIPT, prosody: PROSODY, duration: DURATION, switchOn: true, signal: new AbortController().signal, ...change };
}

beforeEach(() => {
  m.flags.ai_plan = true;
  m.send.mockReset();
  m.look.mockReset();
  m.look.mockResolvedValue(ANSWER);
  clock = 1_000_000;
  waits = [];
  resetQueuePlaces();
  useCatalog2Store.setState({ catalog2: false });
  useAuthStore.setState({ status: "signed_in", email: "a@example.invalid", accessToken: "token" });
  vi.stubGlobal("navigator", { onLine: true });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("planForLook: the first answer", () => {
  it("a plan at the first try: one request, catalog 4, the body of planFor, the whole budget for it", async () => {
    expect(await planForLook(input(), deps)).toEqual({ source: "model", plan: PLAN, plansRemaining: 7 });
    expect(m.look).toHaveBeenCalledTimes(1);
    const [body, , timeout] = m.look.mock.calls[0] as [unknown, AbortSignal, number];
    expect(body).toEqual(planRequestOf(TRANSCRIPT, PROSODY, DURATION));
    expect(body).toMatchObject({ catalog: CATALOG_LOOK });
    expect(timeout).toBe(LOOK_PLAN_BUDGET_MS);
    expect(m.send).not.toHaveBeenCalled();
  });

  it("off, signed out or offline: no request, as planFor", async () => {
    expect(await planForLook(input({ switchOn: false }), deps)).toEqual({ source: "rules", why: "off" });
    useAuthStore.setState({ status: "anonymous", email: null, accessToken: null });
    expect(await planForLook(input(), deps)).toEqual({ source: "rules", why: "signed_out" });
    expect(m.look).not.toHaveBeenCalled();
  });

  it("a request of catalog 2 (the development hook) is planFor's: one request, never tried again", async () => {
    useCatalog2Store.setState({ catalog2: true });
    m.send.mockResolvedValue(UNAVAILABLE);
    expect(await planForLook(input(), deps)).toEqual({ source: "rules", why: "unavailable" });
    expect(m.send).toHaveBeenCalledTimes(1);
    expect(m.send.mock.calls[0]?.[0]).toMatchObject({ catalog: CATALOG_VERSION });
    expect(m.look).not.toHaveBeenCalled();
  });
});

describe("planForLook: tried again", () => {
  it("unavailable twice, then a plan: three requests, after 2 s and 6 s (with the jitter)", async () => {
    m.look.mockResolvedValueOnce(UNAVAILABLE).mockResolvedValueOnce(UNAVAILABLE);
    expect(await planForLook(input(), deps)).toMatchObject({ source: "model" });
    expect(m.look).toHaveBeenCalledTimes(3);
    expect(waits).toEqual([2_500, 6_500]);
    // Each try gets what is left of the 45 s.
    const timeouts = m.look.mock.calls.map((call) => call[2] as number);
    expect(timeouts).toEqual([LOOK_PLAN_BUDGET_MS, LOOK_PLAN_BUDGET_MS - 2_500, LOOK_PLAN_BUDGET_MS - 9_000]);
  });

  it("unavailable three times: the rules plan as unavailable, never a fourth request", async () => {
    m.look.mockResolvedValue(UNAVAILABLE);
    expect(await planForLook(input(), deps)).toEqual({ source: "rules", why: "unavailable" });
    expect(m.look).toHaveBeenCalledTimes(3);
  });

  it("a 429 of the rate groups waits what it asks, then tries again", async () => {
    m.look.mockResolvedValueOnce(failure("E_API_RATE_LIMITED", "rate_limited", 5));
    expect(await planForLook(input(), deps)).toMatchObject({ source: "model" });
    expect(waits).toEqual([5_000]);
  });

  it("a 429 asking longer than the budget allows: no wait, the rules plan with the seconds for the toast", async () => {
    m.look.mockResolvedValue(failure("E_API_RATE_LIMITED", "rate_limited", 30));
    expect(await planForLook(input(), deps)).toEqual({ source: "rules", why: "unavailable", retryAfterSecs: 30 });
    expect(m.look).toHaveBeenCalledTimes(1);
    expect(waits).toEqual([]);
  });

  it("an answer that took the server's whole deadline is not followed by a try that could not finish", async () => {
    m.look.mockImplementationOnce(() => {
      clock += 35_000;
      return Promise.resolve(UNAVAILABLE);
    });
    expect(await planForLook(input(), deps)).toEqual({ source: "rules", why: "unavailable" });
    expect(m.look).toHaveBeenCalledTimes(1);
  });
});

describe("planForLook: never tried again", () => {
  for (const [name, answer, why] of [
    ["this month's plans used", failure("E_INTERNAL", "plan_quota"), "quota"],
    ["the session gone", failure("E_AUTH_SESSION_EXPIRED"), "signed_out"],
    ["offline", failure("E_NET_OFFLINE"), "offline"],
    ["an answer the server could not use", failure("E_API_5XX", "plan_invalid"), "invalid"],
  ] as const) {
    it(`${name}: one request, ${why}`, async () => {
      m.look.mockResolvedValue(answer);
      expect(await planForLook(input(), deps)).toEqual({ source: "rules", why });
      expect(m.look).toHaveBeenCalledTimes(1);
    });
  }

  it("a 404 (an API without the plan route): one request, the rules plan as a lasting answer (Entry 311)", async () => {
    m.look.mockResolvedValue(failure("E_API_4XX", "not_found"));
    expect(await planForLook(input(), deps)).toEqual({ source: "rules", why: "unavailable", lasting: true });
    expect(m.look).toHaveBeenCalledTimes(1);
    expect(waits).toEqual([]);
  });

  it("a 200 that is not a plan: invalid, one request", async () => {
    m.look.mockResolvedValue({ ok: true, status: 200, data: { nothing: true } });
    expect(await planForLook(input(), deps)).toEqual({ source: "rules", why: "invalid" });
    expect(m.look).toHaveBeenCalledTimes(1);
  });

  it("catalog 4 refused (an older API): asked once at catalog 2, and that answer is final", async () => {
    m.look.mockResolvedValue(failure("E_INTERNAL", "plan_catalog"));
    m.send.mockResolvedValue(UNAVAILABLE);
    expect(await planForLook(input(), deps)).toEqual({ source: "rules", why: "unavailable" });
    expect(m.look).toHaveBeenCalledTimes(1);
    expect(m.send).toHaveBeenCalledTimes(1);
    expect(m.send.mock.calls[0]?.[0]).toMatchObject({ catalog: CATALOG_VERSION });
  });
});

describe("planForLook: the budget and a cancel", () => {
  it("no answer in 45 s: the rules plan as timeout", async () => {
    vi.useFakeTimers();
    m.look.mockReturnValue(new Promise(() => undefined));
    const result = planForLook(input(), deps);
    await vi.advanceTimersByTimeAsync(LOOK_PLAN_BUDGET_MS);
    expect(await result).toEqual({ source: "rules", why: "timeout" });
  });

  it("a cancel during a wait: no further request", async () => {
    const cancel = new AbortController();
    m.look.mockResolvedValue(UNAVAILABLE);
    const cancelling: LookPlanDeps = {
      ...deps,
      sleep: (ms) => {
        waits.push(ms);
        cancel.abort();
        return Promise.resolve();
      },
    };
    expect(await planForLook(input({ signal: cancel.signal }), cancelling)).toEqual({ source: "rules", why: "unavailable" });
    expect(m.look).toHaveBeenCalledTimes(1);
  });

  it("a request that throws: unavailable, never a throw", async () => {
    m.look.mockRejectedValue(new Error("worker gone"));
    expect(await planForLook(input(), deps)).toEqual({ source: "rules", why: "unavailable" });
  });
});

describe("the shorts queue: six requests a minute (F1.5)", () => {
  it("the seventh waits until the first of the minute is a minute old", async () => {
    const signal = new AbortController().signal;
    for (let i = 0; i < QUEUE_PLANS_PER_MINUTE; i += 1) {
      expect(await takeQueuePlace(signal, deps)).toBe(true);
      clock += 1_000;
    }
    expect(waits).toEqual([]);
    expect(await takeQueuePlace(signal, deps)).toBe(true);
    expect(waits).toEqual([54_000]);
  });

  it("a queued short takes a place before its request; one opened or pressed takes none", async () => {
    const signal = new AbortController().signal;
    for (let i = 0; i < QUEUE_PLANS_PER_MINUTE; i += 1) {
      await takeQueuePlace(signal, deps);
    }
    await planForLook(input(), deps);
    expect(waits).toEqual([]);
    await planForLook({ ...input(), background: true }, deps);
    expect(waits).toEqual([60_000]);
    expect(m.look).toHaveBeenCalledTimes(2);
  });

  it("a cancel while waiting for a place: no request", async () => {
    const cancel = new AbortController();
    cancel.abort();
    expect(await takeQueuePlace(cancel.signal, deps)).toBe(false);
    expect(await planForLook({ ...input({ signal: cancel.signal }), background: true }, deps)).toEqual({ source: "rules", why: "unavailable" });
    expect(m.look).not.toHaveBeenCalled();
  });
});
