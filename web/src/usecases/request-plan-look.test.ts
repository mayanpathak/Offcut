// V6.6b (P295, v6.6bimplementation D-691, D-692): which catalog a build asks
// for, and the one downgrade. With `finished_look` off the body is the one of
// before, byte for byte; with it on, the only difference is the value of
// `catalog`. A 409 `plan_catalog` for a catalog-4 request is asked once more at
// catalog 2, never twice, and no other failure is asked again.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CATALOG_LOOK, CATALOG_VERSION, type ClipInfo, type EditPlan, type Prosody, type Transcript } from "../gen/domain";
import { useAuthStore } from "../state/auth-store";
import { setCatalog2 } from "../state/plan-store";
import { planCatalog, planFor, planRequestOf, type PlanInput } from "./request-plan";

const m = vi.hoisted(() => ({
  flags: { cloud_transcribe: true, long_video: false, high_res: false, ai_plan: true, motion: false, finished_look: false },
  send: vi.fn(),
}));

vi.mock("../config/features", () => ({ FEATURES: m.flags }));
vi.mock("../net/api-client", () => ({ PLAN_CLIENT_TIMEOUT_MS: 20_000, requestPlan: m.send }));

const TRANSCRIPT = {
  words: [
    { text: "We", start_ms: 0, end_ms: 200, confidence: 0.9 },
    { text: "grew", start_ms: 200, end_ms: 500, confidence: 0.9 },
    { text: "fast.", start_ms: 500, end_ms: 900, confidence: 0.4 },
    { text: "Really.", start_ms: 1_000, end_ms: 1_400, confidence: 0.8 },
  ],
  sentences: [
    { words: { start: 0, end: 3 }, start_ms: 0, end_ms: 900 },
    { words: { start: 3, end: 4 }, start_ms: 1_000, end_ms: 1_400 },
  ],
  numbers: [],
  model_version: "groq:whisper-large-v3-turbo",
} as unknown as Transcript;

const PROSODY: Prosody = {
  per_word: [
    { energy_z: 0.5, pitch_z: -0.25 },
    { energy_z: 1.5, pitch_z: 0 },
    { energy_z: -1, pitch_z: 2 },
    { energy_z: 0, pitch_z: 0.75 },
  ],
};

const DURATION = ({ duration: 1_500 } as unknown as ClipInfo).duration;

/** The body of before V6.6b for this transcript (`request-plan.test.ts` pins the same bytes as V6.2's). */
const BODY_OF_BEFORE =
  `{"catalog":2,"duration":1500,"words":[` +
  `{"text":"We","start":0,"end":200,"energy_z":0.5,"pitch_z":-0.25},` +
  `{"text":"grew","start":200,"end":500,"energy_z":1.5,"pitch_z":0},` +
  `{"text":"fast.","start":500,"end":900,"energy_z":-1,"pitch_z":2},` +
  `{"text":"Really.","start":1000,"end":1400,"energy_z":0,"pitch_z":0.75}],` +
  `"sentences":[{"start":0,"end":3},{"start":3,"end":4}]}`;

const planOf = (catalog: number): EditPlan =>
  ({ format: 1, catalog, source: { kind: "model", provider: "deepseek", model: "deepseek-flash" }, items: [] }) as unknown as EditPlan;

function input(change: Partial<PlanInput> = {}): PlanInput {
  return { transcript: TRANSCRIPT, prosody: PROSODY, duration: DURATION, switchOn: true, signal: new AbortController().signal, ...change };
}

const answer = (catalog: number) => ({ ok: true, status: 200, data: { plan: planOf(catalog), plans_remaining: 39 } });
const failure = (code: string, apiCode?: string) => ({
  ok: false,
  failure: { code, stage: "api", retryable: true },
  ...(apiCode === undefined ? {} : { apiError: { code: apiCode, retry_after_secs: null } }),
});
const REFUSED = failure("E_INTERNAL", "plan_catalog");

/** The body of the `n`-th request, as it is sent. */
const sentBody = (n: number): string => JSON.stringify(m.send.mock.calls[n]?.[0]);

beforeEach(() => {
  m.flags.ai_plan = true;
  m.flags.finished_look = false;
  setCatalog2(false);
  m.send.mockReset();
  m.send.mockResolvedValue(answer(CATALOG_VERSION));
  useAuthStore.setState({ status: "signed_in", email: "a@example.invalid", accessToken: "token" });
  vi.stubGlobal("navigator", { onLine: true });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the catalog a build asks for (D-691)", () => {
  it("without finished_look: catalog 2, and the body is the one of before byte for byte", async () => {
    expect(planCatalog()).toBe(CATALOG_VERSION);
    expect(JSON.stringify(planRequestOf(TRANSCRIPT, PROSODY, DURATION))).toBe(BODY_OF_BEFORE);
    expect(JSON.stringify(planRequestOf(TRANSCRIPT, PROSODY, DURATION, { cuts: true }))).toBe(BODY_OF_BEFORE.replace(/\}$/, `,"cuts":true}`));
    await planFor(input());
    expect(m.send).toHaveBeenCalledTimes(1);
    expect(sentBody(0)).toBe(BODY_OF_BEFORE);
  });

  it("with finished_look: catalog 4, and nothing else of the body differs (D-692)", async () => {
    m.flags.finished_look = true;
    m.send.mockResolvedValue(answer(CATALOG_LOOK));
    expect(planCatalog()).toBe(CATALOG_LOOK);
    const body = planRequestOf(TRANSCRIPT, PROSODY, DURATION);
    expect(JSON.stringify(body)).toBe(BODY_OF_BEFORE.replace(`"catalog":2`, `"catalog":4`));
    expect(Object.keys(body)).toEqual(["catalog", "duration", "words", "sentences"]);
    const withCuts = planRequestOf(TRANSCRIPT, PROSODY, DURATION, { cuts: true });
    expect(Object.keys(withCuts)).toEqual(["catalog", "duration", "words", "sentences", "cuts"]);
    expect(await planFor(input())).toEqual({ source: "model", plan: planOf(CATALOG_LOOK), plansRemaining: 39 });
    expect(m.send).toHaveBeenCalledTimes(1);
    expect(sentBody(0)).toBe(BODY_OF_BEFORE.replace(`"catalog":2`, `"catalog":4`));
  });

  it("a catalog given to planRequestOf is the one sent, whatever the flag", () => {
    m.flags.finished_look = true;
    expect(JSON.stringify(planRequestOf(TRANSCRIPT, PROSODY, DURATION, { cuts: false, catalog: CATALOG_VERSION }))).toBe(BODY_OF_BEFORE);
  });

  // V6.7 (P331, D-748, DC-34): `PlanRequest.music` exists in the types, and no body carries it while
  // `music` is off: every body is the one of before, with no `music` key, at either catalog.
  it("V6.7: no plan request body has a music key with the flag off", () => {
    for (const lookOn of [false, true]) {
      m.flags.finished_look = lookOn;
      for (const options of [undefined, { cuts: true }, { cuts: false, catalog: CATALOG_VERSION }]) {
        const body = planRequestOf(TRANSCRIPT, PROSODY, DURATION, options);
        expect("music" in body).toBe(false);
        expect(JSON.stringify(body)).not.toContain("music");
      }
    }
  });
});

describe("the downgrade (D-691)", () => {
  beforeEach(() => {
    m.flags.finished_look = true;
  });

  it("a 409 plan_catalog for catalog 4: one more request, at catalog 2 with the body of before, and its plan is used", async () => {
    m.send.mockResolvedValueOnce(REFUSED).mockResolvedValueOnce(answer(CATALOG_VERSION));
    expect(await planFor(input())).toEqual({ source: "model", plan: planOf(CATALOG_VERSION), plansRemaining: 39 });
    expect(m.send).toHaveBeenCalledTimes(2);
    expect(sentBody(0)).toBe(BODY_OF_BEFORE.replace(`"catalog":2`, `"catalog":4`));
    expect(sentBody(1)).toBe(BODY_OF_BEFORE);
    // The second request has the first's signal: one cancel, one timer.
    expect(m.send.mock.calls[1]?.[1]).toBe(m.send.mock.calls[0]?.[1]);
  });

  it("with cuts, the second request still asks for cuts", async () => {
    m.send.mockResolvedValueOnce(REFUSED).mockResolvedValueOnce(answer(CATALOG_VERSION));
    await planFor(input({ cuts: true }));
    expect(m.send).toHaveBeenCalledTimes(2);
    expect(sentBody(1)).toBe(BODY_OF_BEFORE.replace(/\}$/, `,"cuts":true}`));
  });

  it("refused again: the rules plan as catalog, and never a third request", async () => {
    m.send.mockResolvedValue(REFUSED);
    expect(await planFor(input())).toEqual({ source: "rules", why: "catalog" });
    expect(m.send).toHaveBeenCalledTimes(2);
  });

  it("the second request's own failure is its own reason", async () => {
    m.send.mockResolvedValueOnce(REFUSED).mockResolvedValueOnce(failure("E_API_RATE_LIMITED", "plan_quota"));
    expect(await planFor(input())).toEqual({ source: "rules", why: "quota" });
    expect(m.send).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["429 plan_quota", "E_API_RATE_LIMITED", "plan_quota", "quota"],
    ["502 plan_invalid", "E_NET_TIMEOUT", "plan_invalid", "invalid"],
    ["502 plan_unavailable", "E_NET_TIMEOUT", "plan_unavailable", "unavailable"],
    ["a 401 after the one refresh", "E_AUTH_SESSION_EXPIRED", "unauthorized", "signed_out"],
    ["no network", "E_NET_OFFLINE", undefined, "offline"],
    ["a 409 that is not the API's", "E_INTERNAL", undefined, "unavailable"],
    ["a 500", "E_API_5XX", "internal", "unavailable"],
  ])("%s is not asked again", async (_, code, apiCode, why) => {
    m.send.mockResolvedValue(failure(code, apiCode));
    expect(await planFor(input())).toEqual({ source: "rules", why });
    expect(m.send).toHaveBeenCalledTimes(1);
  });

  it("a 200 without a plan is not asked again", async () => {
    m.send.mockResolvedValue({ ok: true, status: 200, data: {} });
    expect(await planFor(input())).toEqual({ source: "rules", why: "invalid" });
    expect(m.send).toHaveBeenCalledTimes(1);
  });

  it("both requests share the 20 s: a second that never answers is a timeout at 20 s, and it is aborted", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    let second: AbortSignal | undefined;
    m.send.mockResolvedValueOnce(REFUSED).mockImplementationOnce((_body: unknown, signal: AbortSignal) => {
      second = signal;
      return new Promise(() => undefined);
    });
    const pending = planFor(input());
    let settled = false;
    void pending.then(() => {
      settled = true;
    });
    await vi.advanceTimersByTimeAsync(19_999);
    expect(settled).toBe(false);
    expect(m.send).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(await pending).toEqual({ source: "rules", why: "timeout" });
    expect(second?.aborted).toBe(true);
  });
});

describe("the development hook's switch (P296, startAsCatalog2)", () => {
  it("with finished_look and the switch: catalog 2 is asked, with the body of before, once", async () => {
    m.flags.finished_look = true;
    setCatalog2(true);
    expect(planCatalog()).toBe(CATALOG_VERSION);
    expect(JSON.stringify(planRequestOf(TRANSCRIPT, PROSODY, DURATION))).toBe(BODY_OF_BEFORE);
    expect(await planFor(input())).toEqual({ source: "model", plan: planOf(CATALOG_VERSION), plansRemaining: 39 });
    expect(m.send).toHaveBeenCalledTimes(1);
    expect(sentBody(0)).toBe(BODY_OF_BEFORE);
    // A refusal is then the fallback of before: nothing is asked again.
    m.send.mockReset();
    m.send.mockResolvedValue(REFUSED);
    expect(await planFor(input())).toEqual({ source: "rules", why: "catalog" });
    expect(m.send).toHaveBeenCalledTimes(1);
  });

  it("the switch set back: catalog 4 again; without finished_look it changes nothing", () => {
    m.flags.finished_look = true;
    setCatalog2(true);
    setCatalog2(false);
    expect(planCatalog()).toBe(CATALOG_LOOK);
    m.flags.finished_look = false;
    setCatalog2(true);
    expect(planCatalog()).toBe(CATALOG_VERSION);
    expect(JSON.stringify(planRequestOf(TRANSCRIPT, PROSODY, DURATION))).toBe(BODY_OF_BEFORE);
  });
});

describe("without finished_look nothing is asked again", () => {
  it("a 409 plan_catalog is the rules plan as catalog, with one request, as before", async () => {
    m.send.mockResolvedValue(REFUSED);
    expect(await planFor(input())).toEqual({ source: "rules", why: "catalog" });
    expect(m.send).toHaveBeenCalledTimes(1);
    expect(sentBody(0)).toBe(BODY_OF_BEFORE);
  });
});
