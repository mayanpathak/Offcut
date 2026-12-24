// V6.9 P447 (plan D-932, §14.1's row for the pick): the marker record of a hand-picked short, against today's
// own code, unedited: `startPlan` and `choosePlan` (the preparation), `storedPlanOnly` (an opened short),
// `tryLatePlan` (the late plan) and `regeneratePlan` ("Improve with AI"). With the marker nothing is asked;
// "Improve with AI" asks once and the record is then the model's; with `ai_plan` off no record is written and
// nothing asks anyway; a pick made then asks once when it is first opened after the plan is turned on (accepted).
// A fake request, a fake render worker, the plan store as a map.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CATALOG_VERSION, type ClipInfo, type EditPlan, type Prosody, type TimeMap, type Transcript } from "../gen/domain";
import type { PlanRecord } from "../persistence/schema";
import * as clipStore from "../state/clip-store";
import * as history from "../state/history";
import { usePlanStore } from "../state/plan-store";
import { usePreviewStore } from "../state/preview-store";
import { useShortsStore } from "../state/shorts-store";
import { choosePlan, startPlan, storedPlanOnly } from "./choose-plan";
import { regeneratePlan, resetLatePlan, tryLatePlan } from "./regenerate-plan";
import { markRulesPlan, stillRulesPlan, unmarkRulesPlan } from "./rules-plan";

type Fakes = {
  flags: { ai_plan: boolean; finished_look: boolean; cuts: boolean };
  /** Every request that would leave the device. */
  asked: string[];
  choice: unknown;
  store: Map<unknown, PlanRecord>;
  storeCalls: string[];
  check: unknown;
  putFails: boolean;
};
const m = vi.hoisted(
  (): Fakes => ({
    flags: { ai_plan: true, finished_look: true, cuts: false },
    asked: [],
    choice: undefined,
    store: new Map(),
    storeCalls: [],
    check: undefined,
    putFails: false,
  }),
);

vi.mock("../config/features", () => ({ FEATURES: m.flags }));
vi.mock("../analytics/client", () => ({ track: () => undefined }));
// As the real ones: with the plan off, or the person's switch off, nothing leaves and the answer is the rules'.
const off = (switchOn: boolean): boolean => !m.flags.ai_plan || !switchOn;
function request(name: string) {
  return (input: { switchOn: boolean }) => {
    if (off(input.switchOn)) {
      return Promise.resolve({ source: "rules", why: "off" });
    }
    m.asked.push(name);
    return Promise.resolve(m.choice);
  };
}
vi.mock("./request-plan", () => ({
  reasonNotToAsk: (switchOn: boolean) => (off(switchOn) ? "off" : undefined),
  planFor: request("planFor"),
}));
vi.mock("./request-plan-tries", () => ({ planForLook: request("planForLook") }));
vi.mock("../persistence/plans-repo", () => ({
  get: (clipId: unknown) => {
    m.storeCalls.push("get");
    return Promise.resolve(m.store.get(clipId));
  },
  put: (clipId: unknown, record: PlanRecord) => {
    m.storeCalls.push("put");
    if (m.putFails) return Promise.reject(new Error("no room"));
    m.store.set(clipId, record);
    return Promise.resolve();
  },
  remove: (clipId: unknown) => {
    m.storeCalls.push("remove");
    m.store.delete(clipId);
    return Promise.resolve();
  },
}));
vi.mock("../persistence/edits-repo", () => ({ put: () => Promise.resolve() }));
vi.mock("./control-preview", () => ({ pause: () => Promise.resolve(), play: () => Promise.resolve() }));
vi.mock("../workers/pool", async () => {
  const rpc = await vi.importActual<typeof import("../workers/rpc")>("../workers/rpc");
  return {
    WorkerCallError: rpc.WorkerCallError,
    whenFree: <T>(call: () => Promise<T>) => call(),
    pool: { render: { validatePlan: () => Promise.resolve(m.check), setScene: () => Promise.resolve({ dropped: [], chunks: [] }) } },
  };
});

const CLIP = "clip-picked" as unknown as NonNullable<clipStore.ClipState["clipId"]>;
const INFO = { duration: 20_000 } as unknown as ClipInfo;
const TRANSCRIPT = { words: [{ text: "two" }, { text: "apples" }], sentences: [], numbers: [], model_version: "t" } as unknown as Transcript;
const PROSODY = { per_word: [] } as unknown as Prosody;
const IDENTITY = { segments: [] } as unknown as TimeMap;
/** The fresh rules plan the preparation makes for the short. */
const RULES = { source: { kind: "rules" }, items: [{ id: "1" }] } as unknown as EditPlan;
const MODEL = { source: { kind: "model", provider: "deepseek", model: "f" }, catalog: 4, items: [{ id: "7" }, { id: "8" }] } as unknown as EditPlan;
const never = new AbortController().signal;

/** The short prepared: the plan the scene is built from, as the pipeline asks for it. */
async function prepared(): Promise<EditPlan> {
  const planned = await startPlan(CLIP, TRANSCRIPT, PROSODY, INFO.duration, never);
  return choosePlan(planned, RULES, CLIP, () => Promise.resolve({ kept: 2, dropped: [], extras: { hook: null, post_caption: null, hashtags: [] } }), undefined, { background: true });
}

/** The short open in the editor, ready, on the rules plan. */
function opened(): void {
  clipStore.useClipStore.setState(
    {
      ...clipStore.useClipStore.getInitialState(),
      status: "ready",
      clipId: CLIP,
      clipInfo: INFO,
      transcript: TRANSCRIPT,
      prosody: PROSODY,
      plan: RULES,
      timeMap: IDENTITY,
      prog48: new Float32Array(48),
    },
    true,
  );
}

beforeEach(() => {
  m.flags.ai_plan = true;
  m.flags.finished_look = true;
  m.asked.length = 0;
  m.store.clear();
  m.storeCalls.length = 0;
  m.putFails = false;
  m.choice = { source: "model", plan: MODEL, plansRemaining: 12 };
  m.check = { kept: 2, dropped: [], extras: { hook: "A hook", post_caption: null, hashtags: [] } };
  usePlanStore.setState({ switchOn: true });
  useShortsStore.getState().setExporting(null);
  usePreviewStore.setState({ status: "paused" });
  history.clear();
  resetLatePlan();
});

afterEach(() => {
  clipStore.useClipStore.setState(clipStore.useClipStore.getInitialState(), true);
});

describe("the marker record (D-932)", () => {
  it("is a plan record of the rules with an empty plan", async () => {
    await markRulesPlan(CLIP);
    const record = m.store.get(CLIP);
    expect(record?.source).toBe("rules");
    expect(record?.catalog).toBe(CATALOG_VERSION);
    expect(record?.plan.source).toEqual({ kind: "rules" });
    expect(record?.plan.items).toEqual([]);
    expect(record?.plan.cuts).toEqual([]);
    expect(await stillRulesPlan(CLIP)).toBe(true);
  });

  it("a clip with no record, with the model's, or with a rules plan that holds something is not the marker", async () => {
    expect(await stillRulesPlan(CLIP)).toBe(false);
    m.store.set(CLIP, { plan: MODEL, source: "model", requestedAt: 1, catalog: CATALOG_VERSION });
    expect(await stillRulesPlan(CLIP)).toBe(false);
    m.store.set(CLIP, { plan: RULES, source: "rules", requestedAt: 1, catalog: CATALOG_VERSION });
    expect(await stillRulesPlan(CLIP)).toBe(false);
  });

  it("a store that cannot keep it rejects, so the pick is taken back", async () => {
    m.putFails = true;
    await expect(markRulesPlan(CLIP)).rejects.toThrow("no room");
  });

  it("a cancel removes the marker, and leaves a record that is no longer the marker", async () => {
    await markRulesPlan(CLIP);
    await unmarkRulesPlan(CLIP);
    expect(m.store.has(CLIP)).toBe(false);
    m.store.set(CLIP, { plan: MODEL, source: "model", requestedAt: 1, catalog: CATALOG_VERSION });
    await unmarkRulesPlan(CLIP);
    expect(m.store.has(CLIP)).toBe(true);
  });
});

describe("with the marker nothing is asked", () => {
  it("prepared with the AI plan on: the fresh rules plan, and no request", async () => {
    await markRulesPlan(CLIP);
    expect(await prepared()).toBe(RULES);
    expect(m.asked).toEqual([]);
    // The marker is still the marker: the preparation wrote nothing over it.
    expect(await stillRulesPlan(CLIP)).toBe(true);
  });

  it("opened: the stored record is found, the late plan does not ask", async () => {
    await markRulesPlan(CLIP);
    const planned = await storedPlanOnly(CLIP);
    expect("stored" in planned && planned.stored.source).toBe("rules");
    opened();
    await tryLatePlan();
    expect(m.asked).toEqual([]);
    expect(await stillRulesPlan(CLIP)).toBe(true);
  });

  it("without the marker the same short would have asked by itself (why the marker exists)", async () => {
    opened();
    await tryLatePlan();
    expect(m.asked).toEqual(["planForLook"]);
  });
});

describe("with the AI plan off", () => {
  it("no record is written and the plan store is not opened", async () => {
    m.flags.ai_plan = false;
    await markRulesPlan(CLIP);
    expect(await stillRulesPlan(CLIP)).toBe(false);
    await unmarkRulesPlan(CLIP);
    expect(m.storeCalls).toEqual([]);
    expect(m.store.size).toBe(0);
  });

  it("prepared with it off: nothing asks anyway", async () => {
    m.flags.ai_plan = false;
    await markRulesPlan(CLIP);
    usePlanStore.setState({ switchOn: false });
    expect(await prepared()).toBe(RULES);
    opened();
    await tryLatePlan();
    expect(m.asked).toEqual([]);
  });

  it("a pick made then asks once when it is first opened after the plan is turned on (accepted, D-932)", async () => {
    m.flags.ai_plan = false;
    await markRulesPlan(CLIP);
    m.flags.ai_plan = true;
    opened();
    await tryLatePlan();
    await tryLatePlan();
    expect(m.asked).toEqual(["planForLook"]);
  });
});

describe("'Improve with AI' is today's regeneratePlan", () => {
  it("asks once, and the record is then the model's: the label is today's again", async () => {
    await markRulesPlan(CLIP);
    opened();
    expect(await regeneratePlan()).toEqual({ ok: true });
    expect(m.asked).toEqual(["planForLook"]);
    expect(m.store.get(CLIP)?.source).toBe("model");
    expect(await stillRulesPlan(CLIP)).toBe(false);
    // Opened again: the model's plan is kept, nothing asks.
    resetLatePlan();
    await tryLatePlan();
    expect(m.asked).toEqual(["planForLook"]);
  });

  it("an AI that does not answer leaves the marker, so the button still says 'Improve with AI'", async () => {
    await markRulesPlan(CLIP);
    opened();
    m.choice = { source: "rules", why: "unavailable" };
    expect(await regeneratePlan()).toMatchObject({ ok: false, why: "unavailable" });
    expect(await stillRulesPlan(CLIP)).toBe(true);
  });
});
