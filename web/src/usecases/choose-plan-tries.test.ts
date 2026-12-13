// V6.6b (Entry 302): with `finished_look`, `startPlan` asks through the look's
// planner (a queued short says so), and `choosePlan` does not keep a rules
// plan the AI could not be reached for, so the short asks again later. With
// the flag off both are as before: `planFor`, and every asked plan kept.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ClipInfo, EditPlan, Prosody, Transcript } from "../gen/domain";
import { setPlanSwitch } from "../state/plan-store";
import { useShortsStore } from "../state/shorts-store";
import { choosePlan, type Planned, startPlan } from "./choose-plan";
import type { PlanChoice } from "./request-plan";
import type { LookPlanChoice } from "./request-plan-tries";

const m = vi.hoisted(() => ({
  flags: { ai_plan: true, finished_look: true },
  look: vi.fn(),
  plain: vi.fn(),
  put: vi.fn(),
}));

vi.mock("../config/features", () => ({ FEATURES: m.flags }));
vi.mock("../analytics/client", () => ({ track: () => undefined }));
vi.mock("./request-plan", () => ({ reasonNotToAsk: () => undefined, planFor: m.plain }));
vi.mock("./request-plan-tries", () => ({ planForLook: m.look }));
vi.mock("../persistence/plans-repo", () => ({ get: () => Promise.resolve(undefined), put: m.put }));

const transcript = { words: [], sentences: [], numbers: [], model_version: "test" } as unknown as Transcript;
const prosody = {} as unknown as Prosody;
const { duration } = { duration: 20_000 } as unknown as ClipInfo;
const RULES = { items: [{ id: "r" }] } as unknown as EditPlan;
const MODEL = { items: [{ id: "m" }] } as unknown as EditPlan;

function asked(choice: PlanChoice): Planned {
  return { choice, asked: true, latencyMs: 10, requestedAt: 1 };
}

const keeps = () => Promise.resolve({ kept: 1, dropped: [], extras: undefined } as never);
const dropsAll = () => Promise.resolve({ kept: 0, dropped: [], extras: undefined } as never);

beforeEach(() => {
  m.flags.finished_look = true;
  m.look.mockReset().mockResolvedValue({ source: "rules", why: "timeout" });
  m.plain.mockReset().mockResolvedValue({ source: "rules", why: "timeout" });
  m.put.mockReset().mockResolvedValue(undefined);
  setPlanSwitch(true);
  useShortsStore.getState().setQueue("idle");
});

describe("startPlan with the finished look", () => {
  it("asks through planForLook, never planFor", async () => {
    await startPlan("c1" as never, transcript, prosody, duration, new AbortController().signal, { cuts: true });
    expect(m.plain).not.toHaveBeenCalled();
    expect(m.look).toHaveBeenCalledTimes(1);
    expect(m.look.mock.calls[0]?.[0]).toMatchObject({ cuts: true, switchOn: true });
    expect(m.look.mock.calls[0]?.[0]).not.toHaveProperty("background");
  });

  it("a short the queue prepares (the queue running) says so", async () => {
    useShortsStore.getState().setQueue("running");
    await startPlan("c1" as never, transcript, prosody, duration, new AbortController().signal);
    expect(m.look.mock.calls[0]?.[0]).toMatchObject({ background: true });
  });

  it("with the flag off: planFor, with the request of before (no `background`)", async () => {
    m.flags.finished_look = false;
    useShortsStore.getState().setQueue("running");
    await startPlan("c1" as never, transcript, prosody, duration, new AbortController().signal);
    expect(m.look).not.toHaveBeenCalled();
    expect(m.plain).toHaveBeenCalledTimes(1);
    expect(m.plain.mock.calls[0]?.[0]).not.toHaveProperty("background");
  });
});

describe("choosePlan: what is kept", () => {
  it.each(["timeout", "unavailable"] as const)("a rules plan for %s is not kept with the finished look", async (why) => {
    const plan = await choosePlan(asked({ source: "rules", why }), RULES, "c1" as never, keeps, undefined, { background: true });
    expect(plan).toBe(RULES);
    expect(m.put).not.toHaveBeenCalled();
  });

  it.each(["quota", "catalog", "signed_out"] as const)("a rules plan for %s is kept, as before", async (why) => {
    await choosePlan(asked({ source: "rules", why }), RULES, "c1" as never, keeps, undefined, { background: true });
    expect(m.put).toHaveBeenCalledTimes(1);
    expect(m.put.mock.calls[0]?.[1]).toMatchObject({ source: "rules" });
  });

  it("a model's plan that keeps nothing is the rules plan, kept (invalid, not unreached)", async () => {
    await choosePlan(asked({ source: "model", plan: MODEL, plansRemaining: 3 }), RULES, "c1" as never, dropsAll, undefined, { background: true });
    expect(m.put).toHaveBeenCalledTimes(1);
  });

  it("a model's plan is kept", async () => {
    const plan = await choosePlan(asked({ source: "model", plan: MODEL, plansRemaining: 3 }), RULES, "c1" as never, keeps, undefined, { background: true });
    expect(plan).toBe(MODEL);
    expect(m.put.mock.calls[0]?.[1]).toMatchObject({ source: "model" });
  });

  it("a rules plan for a 404 (no plan route) is kept with the finished look, as before (Entry 311)", async () => {
    const lasting: LookPlanChoice = { source: "rules", why: "unavailable", lasting: true };
    await choosePlan(asked(lasting), RULES, "c1" as never, keeps, undefined, { background: true });
    expect(m.put).toHaveBeenCalledTimes(1);
    expect(m.put.mock.calls[0]?.[1]).toMatchObject({ source: "rules" });
  });

  it("with the flag off, a rules plan for timeout is kept, as before", async () => {
    m.flags.finished_look = false;
    await choosePlan(asked({ source: "rules", why: "timeout" }), RULES, "c1" as never, keeps, undefined, { background: true });
    expect(m.put).toHaveBeenCalledTimes(1);
  });
});
