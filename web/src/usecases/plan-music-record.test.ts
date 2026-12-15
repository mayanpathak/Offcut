// V6.7 (P349, D-751): the model's music answer is kept on the plan record,
// written only where a record is written today; `startPlan` passes the music
// ask on to the look's planner.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ClipInfo, EditPlan, MusicAnswer, Prosody, Transcript } from "../gen/domain";
import { setPlanSwitch } from "../state/plan-store";
import { useShortsStore } from "../state/shorts-store";
import { choosePlan, type Planned, startPlan } from "./choose-plan";
import type { PlanChoice } from "./request-plan";

const m = vi.hoisted(() => ({
  flags: { ai_plan: true, finished_look: true, music: true },
  look: vi.fn(),
  put: vi.fn(),
}));

vi.mock("../config/features", () => ({ FEATURES: m.flags }));
vi.mock("../analytics/client", () => ({ track: () => undefined }));
vi.mock("./request-plan", () => ({ reasonNotToAsk: () => undefined, planFor: vi.fn() }));
vi.mock("./request-plan-tries", () => ({ planForLook: m.look }));
vi.mock("../persistence/plans-repo", () => ({ get: () => Promise.resolve(undefined), put: m.put }));

const transcript = { words: [], sentences: [], numbers: [], model_version: "test" } as unknown as Transcript;
const prosody = {} as unknown as Prosody;
const { duration } = { duration: 20_000 } as unknown as ClipInfo;
const RULES = { items: [{ id: "r" }] } as unknown as EditPlan;
const MODEL = { items: [{ id: "m" }] } as unknown as EditPlan;
const MUSIC: MusicAnswer = { energy: "upbeat", tracks: ["upbeat-funk"] };

function asked(choice: PlanChoice): Planned {
  return { choice, asked: true, latencyMs: 10, requestedAt: 1 };
}
const keeps = () => Promise.resolve({ kept: 1, dropped: [], extras: undefined } as never);

beforeEach(() => {
  m.look.mockReset().mockResolvedValue({ source: "rules", why: "timeout" });
  m.put.mockReset().mockResolvedValue(undefined);
  setPlanSwitch(true);
  useShortsStore.getState().setQueue("idle");
});

describe("startPlan with the music ask", () => {
  it("passes the ask on to the look's planner", async () => {
    const music = { library: 1, loudness_range_lu: 6 };
    await startPlan("c1" as never, transcript, prosody, duration, new AbortController().signal, { music });
    expect(m.look.mock.calls[0]?.[0]).toMatchObject({ music });
  });

  it("without it, the request of before (no `music`)", async () => {
    await startPlan("c1" as never, transcript, prosody, duration, new AbortController().signal, { cuts: true });
    expect(m.look.mock.calls[0]?.[0]).not.toHaveProperty("music");
  });
});

describe("choosePlan: the music answer on the record", () => {
  it("a model's plan with a music answer: kept with it", async () => {
    await choosePlan(asked({ source: "model", plan: MODEL, plansRemaining: 3, music: MUSIC }), RULES, "c1" as never, keeps, undefined, { background: true });
    expect(m.put.mock.calls[0]?.[1]).toMatchObject({ source: "model", music: MUSIC });
  });

  it("a model's plan without one: the record of before (no `music`)", async () => {
    await choosePlan(asked({ source: "model", plan: MODEL, plansRemaining: 3 }), RULES, "c1" as never, keeps, undefined, { background: true });
    expect(m.put.mock.calls[0]?.[1]).not.toHaveProperty("music");
  });

  it.each(["timeout", "unavailable"] as const)("no record where none is written today (%s): the music ask writes none", async (why) => {
    await choosePlan(asked({ source: "rules", why }), RULES, "c1" as never, keeps, undefined, { background: true });
    expect(m.put).not.toHaveBeenCalled();
  });

  it("a rules plan kept as before carries no music", async () => {
    await choosePlan(asked({ source: "rules", why: "signed_out" }), RULES, "c1" as never, keeps, undefined, { background: true });
    expect(m.put).toHaveBeenCalledTimes(1);
    expect(m.put.mock.calls[0]?.[1]).not.toHaveProperty("music");
  });
});
