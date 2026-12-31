// App (docs/app P520; D-1018): the one block in `planForLook`. A clip of 90 seconds sends today's one body, byte for byte; a
// longer video sends one body a section, each as for a clip with those words; without the file, the rules' plan.

import { beforeEach, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ look: vi.fn(), isLost: false }));
vi.mock("../config/features", () => ({ FEATURES: { ai_plan: true, finished_look: true } }));
vi.mock("../net/api-client", () => ({ PLAN_CLIENT_TIMEOUT_MS: 20_000, requestPlan: vi.fn(), requestPlanLook: m.look }));
vi.mock("../persistence/plans-repo", () => ({ get: () => Promise.resolve(undefined) }));
vi.mock("./plan-sections", async (actual) => {
  const real = await actual<typeof import("./plan-sections")>();
  return { ...real, get planInSections() { if (m.isLost) throw new Error("the file did not come"); return real.planInSections; } };
});

import type { Prosody, Transcript } from "../gen/domain";
import { useAuthStore } from "../state/auth-store";
import { lengthOf } from "../workers/plan-units";
import { cutSections, sectionInput } from "./plan-sections";
import { planRequestOf } from "./request-plan";
import { planForLook } from "./request-plan-tries";

const talk = (ms: number): Transcript =>
  ({ words: Array.from({ length: Math.floor(ms / 500) }, (_, i) => ({ text: `w${String(i)}`, start_ms: i * 500, end_ms: i * 500 + 400, confidence: 1 })), sentences: [], numbers: [], model_version: "m" }) as unknown as Transcript;
const voices = (t: Transcript): Prosody => ({ per_word: t.words.map((_, i) => ({ energy_z: i, pitch_z: 0 })) });
const ask = (ms: number, spoken = ms) => {
  const transcript = talk(spoken);
  return planForLook({ transcript, prosody: voices(transcript), duration: lengthOf(ms), switchOn: true, signal: new AbortController().signal, cuts: true });
};
const sent = (): string[] => m.look.mock.calls.map(([body]) => JSON.stringify(body));

beforeEach(() => {
  m.isLost = false;
  m.look.mockReset();
  m.look.mockResolvedValue({ ok: true, status: 200, data: { plan: { format: 1, catalog: 4, source: { kind: "model", provider: "p", model: "m" }, items: [], cuts: [], chapters: [], extras: { hook: null, post_caption: null, hashtags: [] }, music: null }, plans_remaining: 7 } });
  useAuthStore.setState({ status: "signed_in", email: "a@example.invalid", accessToken: "token" });
  vi.stubGlobal("navigator", { onLine: true });
});

it("90 seconds: one request, today's body", async () => {
  await ask(90_000);
  const t = talk(90_000);
  expect(sent()).toEqual([JSON.stringify(planRequestOf(t, voices(t), lengthOf(90_000), { cuts: true }))]);
});

it("four minutes: three requests, each the body of a clip with those words", async () => {
  expect(await ask(240_000)).toMatchObject({ source: "model", plansRemaining: 7 });
  const t = talk(240_000);
  expect(sent()).toEqual(cutSections(t, 240_000).map((section) => {
    const { transcript, prosody, duration } = sectionInput(t, voices(t), section);
    return JSON.stringify(planRequestOf(transcript, prosody, duration, { cuts: true }));
  }));
  expect(m.look).toHaveBeenCalledTimes(3);
});

it("a long video with little speech in it is asked once", async () => {
  expect(await ask(170_000, 60_000)).toMatchObject({ source: "model" });
  expect(m.look).toHaveBeenCalledTimes(1);
});

it("the file does not load: the rules' plan, and no request", async () => {
  m.isLost = true;
  expect(await ask(240_000)).toEqual({ source: "rules", why: "unavailable" });
  expect(m.look).not.toHaveBeenCalled();
});
