// V6.7 (P349, D-748, D-751): the music ask on the plan request. With `music`
// on, a catalog-4 request carries `MusicAsk`; without it the body is V6.6b's.
// An API that refuses the ask (409 `plan_catalog`, or 400 `bad_request` from
// an API without V6.7) is asked once more without it, then today's catalog
// fallback. The answer's `music` comes back on the model's choice.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { MusicAsk } from "../gen/api";
import { CATALOG_LOOK, CATALOG_VERSION, type ClipInfo, type EditPlan, type Prosody, type Transcript } from "../gen/domain";
import { useAuthStore } from "../state/auth-store";
import { useCatalog2Store } from "../state/plan-store";
import { type PlanInput, planRequestOf, refusedTheMusic, withMusicAsk, withoutMusic, wordsInOrder } from "./request-plan";
import { type LookPlanDeps, planForLook, resetQueuePlaces } from "./request-plan-tries";

const m = vi.hoisted(() => ({
  flags: { cloud_transcribe: true, ai_plan: true, finished_look: true, music: true },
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
const ASK: MusicAsk = { library: 1, loudness_range_lu: 7.5 };
const MUSIC = { energy: "steady", tracks: ["steady-groove", "steady-podcast"] };

function failure(apiCode: string) {
  return { ok: false, failure: { code: "E_INTERNAL", stage: "api", retryable: false }, apiError: { code: apiCode, retry_after_secs: null } };
}

let clock = 0;
const deps: LookPlanDeps = {
  now: () => clock,
  sleep: (ms) => {
    clock += ms;
    return Promise.resolve();
  },
  random: () => 0.5,
};

function input(change: Partial<PlanInput> = {}): PlanInput {
  return { transcript: TRANSCRIPT, prosody: PROSODY, duration: DURATION, switchOn: true, signal: new AbortController().signal, ...change };
}

beforeEach(() => {
  m.send.mockReset();
  m.look.mockReset().mockResolvedValue({ ok: true, status: 200, data: { plan: PLAN, plans_remaining: 7, music: MUSIC } });
  clock = 1_000_000;
  resetQueuePlaces();
  useCatalog2Store.setState({ catalog2: false });
  useAuthStore.setState({ status: "signed_in", email: "a@example.invalid", accessToken: "token" });
  vi.stubGlobal("navigator", { onLine: true });
});

describe("the request's music ask", () => {
  it("with the ask: the catalog-4 body carries it, and the answer's music comes back on the choice", async () => {
    const choice = await planForLook(input({ music: ASK }), deps);
    expect(m.look).toHaveBeenCalledTimes(1);
    expect(m.look.mock.calls[0]?.[0]).toMatchObject({ catalog: CATALOG_LOOK, music: ASK });
    expect(choice).toEqual({ source: "model", plan: PLAN, plansRemaining: 7, music: MUSIC });
  });

  it("without the ask (the flag off): V6.6b's body, byte for byte, and no music on the choice", async () => {
    m.look.mockResolvedValue({ ok: true, status: 200, data: { plan: PLAN, plans_remaining: 7 } });
    const choice = await planForLook(input(), deps);
    const sent: unknown = m.look.mock.calls[0]?.[0];
    expect(JSON.stringify(sent)).toBe(JSON.stringify(planRequestOf(TRANSCRIPT, PROSODY, DURATION, { cuts: false })));
    expect(sent).not.toHaveProperty("music");
    expect(choice).toEqual({ source: "model", plan: PLAN, plansRemaining: 7 });
  });

  it("an answer with `music: null` (the model gave none) leaves the choice without music", async () => {
    m.look.mockResolvedValue({ ok: true, status: 200, data: { plan: PLAN, plans_remaining: 7, music: null } });
    expect(await planForLook(input({ music: ASK }), deps)).toEqual({ source: "model", plan: PLAN, plansRemaining: 7 });
  });

  it("the ask is sent at catalog 4 only", () => {
    const body = planRequestOf(TRANSCRIPT, PROSODY, DURATION, { cuts: false, catalog: CATALOG_VERSION });
    expect(withMusicAsk(body, ASK)).toBe(body);
    const look = planRequestOf(TRANSCRIPT, PROSODY, DURATION, { cuts: false, catalog: CATALOG_LOOK });
    expect(withoutMusic(withMusicAsk(look, ASK))).toEqual(look);
  });
});

// V6.7 QT10 (D-774): the API refuses a transcript in which a word starts
// before the word before it, and such a short lost its AI plan. A request
// that carries the music ask has its words' times in order.
describe("the ask's words in order (QT10)", () => {
  const word = (text: string, start_ms: number, end_ms: number) => ({ text, start_ms, end_ms, confidence: 0.9 });
  const transcriptOf = (...words: ReturnType<typeof word>[]) => ({ ...TRANSCRIPT, words }) as unknown as Transcript;
  const prosodyOf = (n: number): Prosody => ({ per_word: Array.from({ length: n }, () => ({ energy_z: 0, pitch_z: 0 })) });
  const times = (body: { words: { start: number; end: number }[] }) => body.words.map((w) => [w.start, w.end]);
  /** "back" starts 60 ms before the word before it; "short" would end before its moved start. */
  const FAULTY = transcriptOf(word("We", 0, 200), word("grew", 300, 500), word("back", 240, 420), word("short", 250, 290), word("fast.", 520, 800));

  it("a transcript in order is the same body: nothing is copied, nothing changes", () => {
    const body = planRequestOf(TRANSCRIPT, PROSODY, DURATION, { cuts: false, catalog: CATALOG_LOOK });
    expect(wordsInOrder(body)).toBe(body);
    expect(withMusicAsk(body, ASK).words).toBe(body.words);
  });

  it("a word that starts before the one before it takes that word's start, and an end never comes before its start", () => {
    const body = planRequestOf(FAULTY, prosodyOf(5), DURATION, { cuts: false, catalog: CATALOG_LOOK });
    const ordered = wordsInOrder(body);
    expect(times(ordered)).toEqual([
      [0, 200],
      [300, 500],
      [300, 420],
      [300, 300],
      [520, 800],
    ]);
    // The same words in the same places, with their text and how they were said; the body given is not changed.
    expect(ordered.words.map((w) => w.text)).toEqual(["We", "grew", "back", "short", "fast."]);
    expect(ordered.words[0]).toBe(body.words[0]);
    expect(times(body)[2]).toEqual([240, 420]);
    expect(ordered.sentences).toBe(body.sentences);
  });

  it("the request with the ask is sent in order, and so is the same request asked again without it", async () => {
    m.look.mockResolvedValueOnce(failure("bad_request")).mockResolvedValueOnce({ ok: true, status: 200, data: { plan: PLAN, plans_remaining: 6 } });
    await planForLook(input({ transcript: FAULTY, prosody: prosodyOf(5), music: ASK }), deps);
    const [first, second] = m.look.mock.calls.map((call) => call[0] as { words: { start: number; end: number }[] });
    expect(first === undefined ? [] : times(first)[2]).toEqual([300, 420]);
    expect(second).not.toHaveProperty("music");
    expect(second === undefined ? [] : times(second)[2]).toEqual([300, 420]);
  });

  it("a request without the ask is V6.6b's, a faulty transcript included: nothing is put in order", async () => {
    await planForLook(input({ transcript: FAULTY, prosody: prosodyOf(5) }), deps);
    const sent = m.look.mock.calls[0]?.[0] as { words: { start: number; end: number }[] };
    expect(JSON.stringify(sent)).toBe(JSON.stringify(planRequestOf(FAULTY, prosodyOf(5), DURATION, { cuts: false })));
    expect(times(sent)[2]).toEqual([240, 420]);
    const catalog2 = planRequestOf(FAULTY, prosodyOf(5), DURATION, { cuts: false, catalog: CATALOG_VERSION });
    expect(withMusicAsk(catalog2, ASK)).toBe(catalog2);
  });
});

describe("the ask refused: once more without it, then today's fallback", () => {
  it.each(["plan_catalog", "bad_request"])("a %s to the ask: asked again at catalog 4 without music", async (code) => {
    m.look.mockResolvedValueOnce(failure(code)).mockResolvedValueOnce({ ok: true, status: 200, data: { plan: PLAN, plans_remaining: 6 } });
    const choice = await planForLook(input({ music: ASK }), deps);
    expect(m.look).toHaveBeenCalledTimes(2);
    expect(m.look.mock.calls[0]?.[0]).toHaveProperty("music");
    expect(m.look.mock.calls[1]?.[0]).not.toHaveProperty("music");
    expect(m.look.mock.calls[1]?.[0]).toMatchObject({ catalog: CATALOG_LOOK });
    expect(m.send).not.toHaveBeenCalled();
    expect(choice).toEqual({ source: "model", plan: PLAN, plansRemaining: 6 });
  });

  it("catalog 4 refused again without the ask: catalog 2, without music, as today", async () => {
    m.look.mockResolvedValue(failure("plan_catalog"));
    m.send.mockResolvedValue({ ok: true, status: 200, data: { plan: PLAN, plans_remaining: 5 } });
    await planForLook(input({ music: ASK }), deps);
    expect(m.look).toHaveBeenCalledTimes(2);
    expect(m.send).toHaveBeenCalledTimes(1);
    expect(m.send.mock.calls[0]?.[0]).toMatchObject({ catalog: CATALOG_VERSION });
    expect(m.send.mock.calls[0]?.[0]).not.toHaveProperty("music");
  });

  it("a 400 to a request without the ask is not a music downgrade: answered as V6.6b answers it", async () => {
    m.look.mockResolvedValue(failure("bad_request"));
    await planForLook(input(), deps);
    expect(m.look.mock.calls.every((call) => !Object.hasOwn(call[0] as object, "music"))).toBe(true);
    expect(m.send).not.toHaveBeenCalled();
  });

  // QT12: the second ask is the music's alone. A refusal of a request that
  // carried no ask is not sent again: one call, as V6.6b makes.
  it("a refusal is the music's only when the request carried the ask", () => {
    const base = planRequestOf(TRANSCRIPT, PROSODY, DURATION, { cuts: false, catalog: CATALOG_LOOK });
    const asked = withMusicAsk(base, ASK);
    const ok = { ok: true as const, status: 200, data: { plan: PLAN, plans_remaining: 7 } };
    for (const code of ["plan_catalog", "bad_request"]) {
      expect(refusedTheMusic(failure(code) as never, asked)).toBe(true);
      expect(refusedTheMusic(failure(code) as never, base)).toBe(false);
    }
    expect(refusedTheMusic(failure("rate_limited") as never, asked)).toBe(false);
    expect(refusedTheMusic(ok as never, asked)).toBe(false);
    expect(refusedTheMusic("timeout", asked)).toBe(false);
  });

  it.each(["plan_catalog", "bad_request"])("a %s costs the ask one more call at catalog 4, and a request without it none", async (code) => {
    m.look.mockResolvedValue(failure(code));
    m.send.mockResolvedValue({ ok: true, status: 200, data: { plan: PLAN, plans_remaining: 5 } });
    await planForLook(input(), deps);
    const asToday = m.look.mock.calls.length;
    m.look.mockClear();
    resetQueuePlaces();
    await planForLook(input({ music: ASK }), deps);
    expect(m.look).toHaveBeenCalledTimes(asToday + 1);
  });
});
