// V6.6b (Entry 303): with the finished look, "Regenerate plan" asks through
// `planForLook` and hands back a 429's wait; and a ready clip with no plan
// kept for it asks for its AI plan once more (`tryLatePlan`): an unedited clip
// takes it at once, an edited one is offered it, a kept plan asks nothing,
// once a visit, never while the shorts export, and a clip left stops it. With
// a fake request, a fake render worker and the real update queue.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CATALOG_VERSION, type ClipInfo, type EditPlan, type EditState, type Prosody, type TimeMap, type Transcript } from "../gen/domain";
import * as clipStore from "../state/clip-store";
import * as history from "../state/history";
import { useLatePlanStore } from "../state/late-plan-store";
import { usePlanStore } from "../state/plan-store";
import { usePreviewStore } from "../state/preview-store";
import { useShortsStore } from "../state/shorts-store";
import { regeneratePlan, resetLatePlan, stopLatePlan, takeOfferedPlan, tryLatePlan } from "./regenerate-plan";

type Fakes = {
  flags: { ai_plan: boolean; finished_look: boolean; cuts: boolean };
  calls: string[];
  choice: unknown;
  signals: AbortSignal[];
  stored: unknown;
  check: unknown;
  puts: unknown[];
  hold: Promise<void> | undefined;
};
const m = vi.hoisted(
  (): Fakes => ({
    flags: { ai_plan: true, finished_look: true, cuts: false },
    calls: [],
    choice: undefined,
    signals: [],
    stored: undefined,
    check: undefined,
    puts: [],
    hold: undefined,
  }),
);

vi.mock("../config/features", () => ({ FEATURES: m.flags }));
vi.mock("../analytics/client", () => ({ track: () => undefined }));
vi.mock("./request-plan", () => ({
  reasonNotToAsk: () => undefined,
  planFor: () => {
    m.calls.push("planFor");
    return Promise.resolve(m.choice);
  },
}));
vi.mock("./request-plan-tries", () => ({
  planForLook: async (input: { signal: AbortSignal }) => {
    m.calls.push("planForLook");
    m.signals.push(input.signal);
    await m.hold;
    return m.choice;
  },
}));
vi.mock("../persistence/plans-repo", () => ({
  get: () => Promise.resolve(m.stored),
  put: (_clipId: unknown, record: unknown) => {
    m.calls.push("plansRepo.put");
    m.puts.push(record);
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
    pool: {
      render: {
        validatePlan: () => {
          m.calls.push("render.validatePlan");
          return Promise.resolve(m.check);
        },
        setScene: () => {
          m.calls.push("render.setScene");
          return Promise.resolve({ dropped: [], chunks: [] });
        },
      },
    },
  };
});

const CLIP = "clip-1" as unknown as NonNullable<clipStore.ClipState["clipId"]>;
const OTHER = "clip-2" as unknown as NonNullable<clipStore.ClipState["clipId"]>;
const INFO = { duration: 20_000 } as unknown as ClipInfo;
const TRANSCRIPT = { words: [{ text: "two" }, { text: "apples" }], sentences: [], numbers: [], model_version: "t" } as unknown as Transcript;
const PROSODY = { per_word: [] } as unknown as Prosody;
const IDENTITY = { segments: [] } as unknown as TimeMap;
const RULES = { source: { kind: "rules" }, items: [{ id: "1" }] } as unknown as EditPlan;
const MODEL = { source: { kind: "model", provider: "deepseek", model: "f" }, catalog: 4, items: [{ id: "7" }, { id: "8" }] } as unknown as EditPlan;
const EXTRAS = { hook: "A hook", post_caption: null, hashtags: [] };

/** A ready clip on the rules plan; `edited` with one word changed. */
function ready(o: { edited?: boolean; clipId?: typeof CLIP } = {}): void {
  const initial = clipStore.useClipStore.getInitialState().edit;
  const edit = (o.edited === true ? { ...initial, word_edits: { 1: "pears" } } : initial) as EditState;
  clipStore.useClipStore.setState(
    {
      ...clipStore.useClipStore.getInitialState(),
      status: "ready",
      clipId: o.clipId ?? CLIP,
      clipInfo: INFO,
      transcript: TRANSCRIPT,
      prosody: PROSODY,
      plan: RULES,
      timeMap: IDENTITY,
      prog48: new Float32Array(48),
      edit,
    },
    true,
  );
}

const clip = () => clipStore.useClipStore.getState();
const late = () => useLatePlanStore.getState();

beforeEach(() => {
  m.flags.ai_plan = true;
  m.flags.finished_look = true;
  m.calls.length = 0;
  m.signals.length = 0;
  m.puts.length = 0;
  m.stored = undefined;
  m.hold = undefined;
  m.choice = { source: "model", plan: MODEL, plansRemaining: 12 };
  m.check = { kept: 2, dropped: [], extras: EXTRAS };
  usePlanStore.setState({ switchOn: true });
  useShortsStore.getState().setExporting(null);
  usePreviewStore.setState({ status: "paused" });
  history.clear();
  resetLatePlan();
});

afterEach(() => {
  clipStore.useClipStore.setState(clipStore.useClipStore.getInitialState(), true);
});

describe("regeneratePlan with the finished look", () => {
  it("asks through planForLook, never planFor", async () => {
    ready();
    expect(await regeneratePlan()).toEqual({ ok: true });
    expect(m.calls[0]).toBe("planForLook");
    expect(m.calls).not.toContain("planFor");
  });

  it("a 429's wait comes back for the toast", async () => {
    ready();
    m.choice = { source: "rules", why: "unavailable", retryAfterSecs: 30 };
    expect(await regeneratePlan()).toEqual({ ok: false, why: "unavailable", retryAfterSecs: 30 });
  });

  it("a timeout comes back as it did", async () => {
    ready();
    m.choice = { source: "rules", why: "timeout" };
    expect(await regeneratePlan()).toEqual({ ok: false, why: "timeout" });
  });

  it("a success clears the late plan's line", async () => {
    ready();
    m.choice = { source: "rules", why: "unavailable" };
    await tryLatePlan();
    expect(late().status).toBe("failed");
    m.choice = { source: "model", plan: MODEL, plansRemaining: 12 };
    expect(await regeneratePlan()).toEqual({ ok: true });
    expect(late().status).toBeNull();
  });

  it("with the flag off: planFor, as before", async () => {
    m.flags.finished_look = false;
    ready();
    expect(await regeneratePlan()).toEqual({ ok: true });
    expect(m.calls[0]).toBe("planFor");
  });
});

describe("tryLatePlan (N1-Q2: swap if unedited)", () => {
  it("an unedited clip with no plan kept takes the AI plan at once, keeps it, and says so", async () => {
    ready();
    await tryLatePlan();
    expect(m.calls).toEqual(["planForLook", "render.validatePlan", "render.setScene", "plansRepo.put"]);
    expect(clip()).toMatchObject({ status: "ready", plan: MODEL, planExtras: EXTRAS });
    expect(m.puts).toEqual([expect.objectContaining({ plan: MODEL, source: "model", catalog: CATALOG_VERSION })]);
    expect(late()).toMatchObject({ clipId: CLIP, status: "ready" });
  });

  it("an edited clip is offered it, and nothing changes until 'Use the AI plan'", async () => {
    ready({ edited: true });
    await tryLatePlan();
    expect(clip().plan).toBe(RULES);
    expect(m.puts).toEqual([]);
    expect(late()).toMatchObject({ status: "offered", offered: { plan: MODEL, extras: EXTRAS } });
    expect(await takeOfferedPlan()).toBe(true);
    expect(clip().plan).toBe(MODEL);
    expect(clip().edit.word_edits).toEqual({ 1: "pears" });
    expect(late().status).toBe("ready");
    expect(m.puts).toHaveLength(1);
  });

  it("a clip that cannot take it now (an export running) is offered it instead", async () => {
    ready();
    usePreviewStore.setState({ status: "locked" });
    await tryLatePlan();
    expect(clip().plan).toBe(RULES);
    expect(late().status).toBe("offered");
  });

  it("a plan kept for the clip: nothing is asked", async () => {
    ready();
    m.stored = { plan: RULES, source: "rules", requestedAt: 1, catalog: CATALOG_VERSION };
    await tryLatePlan();
    expect(m.calls).toEqual([]);
    expect(late().status).toBeNull();
  });

  it("once a visit; 'Try again' asks again", async () => {
    ready();
    m.choice = { source: "rules", why: "timeout" };
    await tryLatePlan();
    await tryLatePlan();
    expect(m.calls).toEqual(["planForLook"]);
    expect(late()).toMatchObject({ status: "failed" });
    expect(late().quota).toBeUndefined();
    m.choice = { source: "model", plan: MODEL, plansRemaining: 1 };
    await tryLatePlan({ again: true });
    expect(late().status).toBe("ready");
  });

  it("this month's plans used: failed, with the quota said", async () => {
    ready();
    m.choice = { source: "rules", why: "quota" };
    await tryLatePlan();
    expect(late()).toMatchObject({ status: "failed", quota: true });
  });

  it("an answer the check drops whole: failed, the clip as it was", async () => {
    ready();
    m.check = { kept: 0, dropped: [], extras: EXTRAS };
    await tryLatePlan();
    expect(late().status).toBe("failed");
    expect(clip().plan).toBe(RULES);
  });

  it("never while the shorts are exported one after another, nor with the flag off, nor for a clip not ready", async () => {
    ready();
    useShortsStore.getState().setExporting({} as never);
    await tryLatePlan();
    useShortsStore.getState().setExporting(null);
    m.flags.finished_look = false;
    await tryLatePlan();
    m.flags.finished_look = true;
    clipStore.useClipStore.setState({ status: "processing" });
    await tryLatePlan();
    expect(m.calls).toEqual([]);
  });

  it("a clip left while its request is out: the request is stopped, nothing changes, its next opening asks again", async () => {
    ready();
    let answer: () => void = () => undefined;
    m.hold = new Promise((resolve) => {
      answer = resolve;
    });
    const asking = tryLatePlan();
    await vi.waitFor(() => {
      expect(m.signals).toHaveLength(1);
    });
    expect(late().status).toBe("trying");
    stopLatePlan();
    expect(m.signals[0]?.aborted).toBe(true);
    ready({ clipId: OTHER });
    answer();
    await asking;
    expect(clip().plan).toBe(RULES);
    expect(late().status).toBeNull();
    m.hold = undefined;
    ready();
    await tryLatePlan();
    expect(m.calls.filter((c) => c === "planForLook")).toHaveLength(2);
  });
});
