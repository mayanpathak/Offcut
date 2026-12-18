// V6.7 QT4 (D-751, D-758): with `music` on, the record of a plan asked for
// again (Regenerate, the late plan, "Use the AI plan") is kept before the
// plan is swapped in, so the swap's readers find the new music answer; what
// was there is put back when the swap does not happen; an answer without
// music keeps the music answer the record had; and the preview's mix is
// asked for again after the swap. With a fake request, a fake render worker,
// a record store in memory and the real update queue.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CATALOG_VERSION, type ClipInfo, type EditPlan, type EditState, type MusicAnswer, type Prosody, type TimeMap, type Transcript } from "../gen/domain";
import * as clipStore from "../state/clip-store";
import * as history from "../state/history";
import { useLatePlanStore } from "../state/late-plan-store";
import { usePlanStore } from "../state/plan-store";
import { usePreviewStore } from "../state/preview-store";
import { useShortsStore } from "../state/shorts-store";
import { regeneratePlan, resetLatePlan, takeOfferedPlan, tryLatePlan } from "./regenerate-plan";

type Fakes = {
  flags: { ai_plan: boolean; finished_look: boolean; cuts: boolean; music: boolean };
  calls: string[];
  choice: unknown;
  check: unknown;
  records: Map<unknown, unknown>;
  unread: boolean;
  scene: (() => Promise<unknown>) | undefined;
  /** The record the store held when the scene was set: what the swap's readers find. */
  atSwap: unknown;
};
const m = vi.hoisted(
  (): Fakes => ({
    flags: { ai_plan: true, finished_look: true, cuts: false, music: true },
    calls: [],
    choice: undefined,
    check: undefined,
    records: new Map(),
    unread: false,
    scene: undefined,
    atSwap: undefined,
  }),
);

vi.mock("../config/features", () => ({ FEATURES: m.flags }));
vi.mock("../analytics/client", () => ({ track: () => undefined }));
vi.mock("./request-plan", () => ({
  reasonNotToAsk: () => undefined,
  planFor: () => Promise.resolve(m.choice),
}));
vi.mock("./request-plan-tries", () => ({ planForLook: () => Promise.resolve(m.choice) }));
vi.mock("../persistence/plans-repo", () => ({
  get: (clipId: unknown) => (m.unread ? Promise.reject(new Error("storage")) : Promise.resolve(m.records.get(clipId))),
  put: (clipId: unknown, record: unknown) => {
    m.calls.push("plansRepo.put");
    m.records.set(clipId, record);
    return Promise.resolve();
  },
  remove: (clipId: unknown) => {
    m.calls.push("plansRepo.remove");
    m.records.delete(clipId);
    return Promise.resolve();
  },
}));
vi.mock("../persistence/edits-repo", () => ({ put: () => Promise.resolve() }));
vi.mock("../persistence/clips-repo", () => ({ get: () => Promise.resolve(undefined) }));
vi.mock("./control-preview", () => ({ pause: () => Promise.resolve(), play: () => Promise.resolve() }));
vi.mock("./control-preview-sound", () => ({
  swapStereo: () => Promise.resolve(),
  swapStereoOnNewCues: () => Promise.resolve(),
  swapStereoOnNewPlan: () => {
    m.calls.push("mix asked");
    return Promise.resolve();
  },
}));
vi.mock("../workers/pool", async () => {
  const rpc = await vi.importActual<typeof import("../workers/rpc")>("../workers/rpc");
  return {
    WorkerCallError: rpc.WorkerCallError,
    whenFree: <T>(call: () => Promise<T>) => call(),
    pool: {
      render: {
        validatePlan: () => Promise.resolve(m.check),
        setScene: () => {
          m.calls.push("render.setScene");
          m.atSwap = m.records.get(CLIP);
          return m.scene === undefined ? Promise.resolve({ dropped: [], chunks: [] }) : m.scene();
        },
      },
    },
  };
});

const CLIP = "clip-1" as unknown as NonNullable<clipStore.ClipState["clipId"]>;
const INFO = { duration: 20_000 } as unknown as ClipInfo;
const TRANSCRIPT = { words: [{ text: "two" }, { text: "apples" }], sentences: [], numbers: [], model_version: "t" } as unknown as Transcript;
const PROSODY = { per_word: [] } as unknown as Prosody;
const IDENTITY = { segments: [] } as unknown as TimeMap;
const RULES = { source: { kind: "rules" }, items: [{ id: "1" }] } as unknown as EditPlan;
const EARLIER = { source: { kind: "model", provider: "deepseek", model: "f" }, catalog: 4, items: [{ id: "3" }] } as unknown as EditPlan;
const MODEL = { source: { kind: "model", provider: "deepseek", model: "f" }, catalog: 4, items: [{ id: "7" }, { id: "8" }] } as unknown as EditPlan;
const EXTRAS = { hook: "A hook", post_caption: null, hashtags: [] };
const CALM = { energy: "calm", tracks: ["calm-lofi"] } as unknown as MusicAnswer;
const UPBEAT = { energy: "upbeat", tracks: ["upbeat-funk"] } as unknown as MusicAnswer;
/** The record of an AI plan kept for the clip before, with its music answer. */
const BEFORE = { plan: EARLIER, source: "model", requestedAt: 1, catalog: CATALOG_VERSION, music: CALM };

/** A ready clip on `plan`; `edited` with one word changed. */
function ready(o: { plan?: EditPlan; edited?: boolean } = {}): void {
  const initial = clipStore.useClipStore.getInitialState().edit;
  clipStore.useClipStore.setState(
    {
      ...clipStore.useClipStore.getInitialState(),
      status: "ready",
      clipId: CLIP,
      clipInfo: INFO,
      transcript: TRANSCRIPT,
      prosody: PROSODY,
      plan: o.plan ?? RULES,
      timeMap: IDENTITY,
      prog48: new Float32Array(48),
      edit: (o.edited === true ? { ...initial, word_edits: { 1: "pears" } } : initial) as EditState,
    },
    true,
  );
}

const clip = () => clipStore.useClipStore.getState();
const kept = () => m.records.get(CLIP);

beforeEach(() => {
  m.flags.music = true;
  m.calls.length = 0;
  m.records.clear();
  m.unread = false;
  m.scene = undefined;
  m.atSwap = undefined;
  m.choice = { source: "model", plan: MODEL, plansRemaining: 12, music: UPBEAT };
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

describe("regeneratePlan with music (QT4)", () => {
  it("the record, with the answer's music, is kept before the swap, once; the mix is asked for after it", async () => {
    ready({ plan: EARLIER });
    m.records.set(CLIP, BEFORE);
    expect(await regeneratePlan()).toEqual({ ok: true });
    expect(m.calls).toEqual(["plansRepo.put", "render.setScene", "mix asked"]);
    expect(m.atSwap).toMatchObject({ plan: MODEL, music: UPBEAT });
    expect(kept()).toMatchObject({ plan: MODEL, source: "model", catalog: CATALOG_VERSION, music: UPBEAT });
    expect(clip().plan).toBe(MODEL);
  });

  it("an answer without music keeps the music answer the record had", async () => {
    ready({ plan: EARLIER });
    m.records.set(CLIP, BEFORE);
    m.choice = { source: "model", plan: MODEL, plansRemaining: 12 };
    expect(await regeneratePlan()).toEqual({ ok: true });
    expect(m.atSwap).toMatchObject({ plan: MODEL, music: CALM });
    expect(kept()).toMatchObject({ plan: MODEL, music: CALM });
  });

  it("an answer without music and no record before: a record without music, as before", async () => {
    ready();
    m.choice = { source: "model", plan: MODEL, plansRemaining: 12 };
    expect(await regeneratePlan()).toEqual({ ok: true });
    expect(kept()).toMatchObject({ plan: MODEL });
    expect(kept()).not.toHaveProperty("music");
  });

  it("a clip that cannot take the plan now: the record before is put back, no mix is asked for", async () => {
    ready({ plan: EARLIER });
    m.records.set(CLIP, BEFORE);
    usePreviewStore.setState({ status: "locked" });
    expect(await regeneratePlan()).toEqual({ ok: false, why: "busy" });
    expect(kept()).toBe(BEFORE);
    expect(clip().plan).toBe(EARLIER);
    expect(m.calls).toEqual(["plansRepo.put", "plansRepo.put"]);
  });

  it("a scene that cannot be built: the plan before stays, and with no record before none is left", async () => {
    ready();
    const { WorkerCallError } = await import("../workers/pool");
    m.scene = () => Promise.reject(new WorkerCallError({ code: "E_INTERNAL", stage: "preview", retryable: false }));
    expect(await regeneratePlan()).toEqual({ ok: false, why: "busy" });
    expect(kept()).toBeUndefined();
    expect(clip().plan).toBe(RULES);
    expect(m.calls).toEqual(["plansRepo.put", "render.setScene", "plansRepo.remove"]);
  });

  it("a record that cannot be read: the record is written after the swap, as before", async () => {
    ready();
    m.unread = true;
    expect(await regeneratePlan()).toEqual({ ok: true });
    expect(m.calls).toEqual(["render.setScene", "mix asked", "plansRepo.put"]);
    expect(kept()).toMatchObject({ plan: MODEL, music: UPBEAT });
  });

  it("without the flag: the record is written after the swap and nothing is read, as before", async () => {
    m.flags.music = false;
    m.unread = true;
    ready();
    expect(await regeneratePlan()).toEqual({ ok: true });
    expect(m.calls).toEqual(["render.setScene", "mix asked", "plansRepo.put"]);
  });
});

describe("the late plan with music (QT4)", () => {
  it("an unedited clip takes it: its record, with the music answer, is there before the swap", async () => {
    ready();
    await tryLatePlan();
    expect(m.calls).toEqual(["plansRepo.put", "render.setScene", "mix asked"]);
    expect(m.atSwap).toMatchObject({ plan: MODEL, music: UPBEAT });
    expect(kept()).toMatchObject({ plan: MODEL, source: "model", music: UPBEAT });
    expect(useLatePlanStore.getState().status).toBe("ready");
  });

  it("a clip that cannot take it now is offered it, and no record is left; 'Use the AI plan' keeps it then", async () => {
    ready();
    usePreviewStore.setState({ status: "locked" });
    await tryLatePlan();
    expect(useLatePlanStore.getState().status).toBe("offered");
    expect(kept()).toBeUndefined();
    expect(clip().plan).toBe(RULES);

    usePreviewStore.setState({ status: "paused" });
    m.calls.length = 0;
    expect(await takeOfferedPlan()).toBe(true);
    expect(m.calls).toEqual(["plansRepo.put", "render.setScene", "mix asked"]);
    expect(kept()).toMatchObject({ plan: MODEL, music: UPBEAT });
  });

  it("an edited clip is offered it: nothing is kept until it is taken", async () => {
    ready({ edited: true });
    await tryLatePlan();
    expect(useLatePlanStore.getState().status).toBe("offered");
    expect(m.calls).toEqual([]);
    expect(kept()).toBeUndefined();
  });
});
