// V6.8 (P406, D-877, D-883): "Regenerate plan" and the late plan with the AI's
// B-rolls and suggestions, with a fake request, a fake render worker, a fake
// record and the real update queue. The new edit is made from the clip's edit
// of that moment, saved before the scene shows it, and the person's B-rolls
// stay; a save that fails changes nothing; a scene that fails after the save
// puts everything back; no undo brings an old AI B-roll back.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FEATURES } from "../config/features";
import { CATALOG_VERSION, type Broll, type BrollIdea, type ClipInfo, type EditPlan, type EditState, type Prosody, type TimeMap, type Transcript } from "../gen/domain";
import * as clipStore from "../state/clip-store";
import * as history from "../state/history";
import { useLatePlanStore } from "../state/late-plan-store";
import { usePlanStore } from "../state/plan-store";
import { usePreviewStore } from "../state/preview-store";
import { regeneratePlan, resetLatePlan, takeOfferedPlan, tryLatePlan } from "./regenerate-plan";

type Fakes = {
  calls: string[];
  choice: unknown;
  answer: Promise<void> | undefined;
  scene: (() => Promise<unknown>) | undefined;
  scenes: { plan: unknown; edit: EditState }[];
  saved: EditState[];
  saveFails: boolean;
  onSave: (() => void) | undefined;
};
const m = vi.hoisted(
  (): Fakes => ({ calls: [], choice: undefined, answer: undefined, scene: undefined, scenes: [], saved: [], saveFails: false, onSave: undefined }),
);

vi.mock("../config/features", () => ({
  FEATURES: { cloud_transcribe: true, ai_plan: true, motion: false, cuts: false, finished_look: true, music: false, layers: true, stock_broll: false },
}));
vi.mock("../analytics/client", () => ({ track: () => undefined }));
vi.mock("./request-plan", () => ({ planFor: () => Promise.reject(new Error("not used")), reasonNotToAsk: () => undefined }));
vi.mock("./request-plan-tries", () => ({
  planForLook: async () => {
    m.calls.push("plan.request");
    await m.answer;
    return m.choice;
  },
}));
vi.mock("../persistence/plans-repo", () => ({ get: () => Promise.resolve(undefined), put: () => Promise.resolve(), remove: () => Promise.resolve() }));
vi.mock("../persistence/edits-repo", () => ({
  put: (_clipId: unknown, record: { editState: EditState }) => {
    m.calls.push("editsRepo.put");
    if (m.saveFails) {
      return Promise.reject(new Error("quota"));
    }
    m.saved.push(record.editState);
    m.onSave?.();
    return Promise.resolve();
  },
}));
vi.mock("./control-preview", () => ({ pause: () => Promise.resolve(), play: () => Promise.resolve(), scrub: () => Promise.resolve(), swapAudio: () => undefined }));
vi.mock("./control-preview-sound", () => ({ swapStereo: () => Promise.resolve(), swapStereoOnNewCues: () => Promise.resolve(), swapStereoOnNewPlan: () => Promise.resolve() }));
vi.mock("../workers/pool", async () => {
  const rpc = await vi.importActual<typeof import("../workers/rpc")>("../workers/rpc");
  return {
    WorkerCallError: rpc.WorkerCallError,
    whenFree: <T>(call: () => Promise<T>) => call(),
    pool: {
      render: {
        validatePlan: () => Promise.resolve({ kept: 2, dropped: [] }),
        setScene: (params: { plan: unknown; edit: EditState }) => {
          m.calls.push("render.setScene");
          m.scenes.push(params);
          return m.scene === undefined ? Promise.resolve({ dropped: [], chunks: [] }) : m.scene();
        },
      },
    },
  };
});

const { WorkerCallError } = await vi.importActual<typeof import("../workers/rpc")>("../workers/rpc");

const CLIP = "clip-1" as unknown as NonNullable<clipStore.ClipState["clipId"]>;
const INFO = { duration: 30_000 } as unknown as ClipInfo;
const TRANSCRIPT = { words: [{ text: "coffee" }, { text: "first" }], sentences: [], numbers: [], model_version: "t" } as unknown as Transcript;
const PROSODY = { per_word: [] } as unknown as Prosody;
const IDENTITY = { segments: [] } as unknown as TimeMap;
const RULES = { source: { kind: "rules" }, items: [{ id: "1" }] } as unknown as EditPlan;
const MODEL = { source: { kind: "model", provider: "deepseek", model: "f" }, catalog: CATALOG_VERSION, items: [{ id: "7" }] } as unknown as EditPlan;

const REF = { id: "00000000000000c1", picture: false, width: 1920, height: 1080, rotation: 0, duration: 5_000, start: 0 };
const row = (id: string, by: "ai" | "person"): Broll => ({ id, at: { kind: "words", start: 0, end: 1 }, asset: REF, fit: "cover", by }) as unknown as Broll;
const idea = (search: string): BrollIdea => ({ at: { kind: "words", start: 1, end: 2 }, search }) as unknown as BrollIdea;
const NEW = { rows: [row("new-ai", "ai")], ideas: [idea("espresso")] };

/** A ready clip on `plan`, with a person's B-roll, an AI B-roll and an AI suggestion. */
function ready(plan: EditPlan = RULES, more: Partial<EditState> = {}): EditState {
  const edit = {
    ...clipStore.useClipStore.getInitialState().edit,
    broll: [row("mine", "person"), row("old-ai", "ai")],
    broll_ideas: [idea("old")],
    ...more,
  } as EditState;
  clipStore.useClipStore.setState(
    { ...clipStore.useClipStore.getInitialState(), status: "ready", clipId: CLIP, clipInfo: INFO, transcript: TRANSCRIPT, prosody: PROSODY, plan, timeMap: IDENTITY, prog48: new Float32Array(48), edit },
    true,
  );
  return edit;
}

const shown = (): EditState => clipStore.useClipStore.getState().edit;
const ids = (edit: EditState | undefined): string[] | undefined => edit?.broll?.map((b) => b.id);

beforeEach(() => {
  m.calls.length = 0;
  m.scenes.length = 0;
  m.saved.length = 0;
  m.saveFails = false;
  m.onSave = undefined;
  m.scene = undefined;
  m.answer = undefined;
  m.choice = { source: "model", plan: MODEL, plansRemaining: 12, broll: NEW };
  usePlanStore.setState({ switchOn: true });
  history.clear();
  resetLatePlan();
});

afterEach(() => {
  usePreviewStore.setState(usePreviewStore.getInitialState(), true);
  clipStore.useClipStore.setState(clipStore.useClipStore.getInitialState(), true);
});

describe("Regenerate plan with the AI's B-rolls (D-877)", () => {
  it("swaps the AI's B-rolls and suggestion and keeps the person's; saved before the scene", async () => {
    ready();
    expect(await regeneratePlan()).toEqual({ ok: true });
    expect(ids(shown())).toEqual(["mine", "new-ai"]);
    expect(shown().broll_ideas).toEqual([idea("espresso")]);
    expect(clipStore.useClipStore.getState().plan).toBe(MODEL);
    expect(m.calls.indexOf("editsRepo.put")).toBeLessThan(m.calls.indexOf("render.setScene"));
    expect(ids(m.scenes[0]?.edit)).toEqual(["mine", "new-ai"]);
  });

  it("the same after a reload: the record holds the edit the screen shows", async () => {
    ready();
    await regeneratePlan();
    expect(JSON.stringify(m.saved.at(-1))).toBe(JSON.stringify(shown()));
  });

  it("an answer with none replaces the AI's with none; the person's stay", async () => {
    ready();
    m.choice = { source: "model", plan: MODEL, plansRemaining: 12, broll: { rows: [], ideas: [] } };
    await regeneratePlan();
    expect(ids(shown())).toEqual(["mine"]);
    expect(shown().broll_ideas).toBeUndefined();
  });

  it("a save that fails: nothing changes on screen, nothing is drawn, the plan before stays", async () => {
    const before = ready();
    m.saveFails = true;
    expect(await regeneratePlan()).toEqual({ ok: false, why: "busy" });
    expect(shown()).toBe(before);
    expect(m.calls).not.toContain("render.setScene");
    expect(clipStore.useClipStore.getState()).toMatchObject({ status: "ready", plan: RULES });
  });

  it("a scene that fails after the save: the old edit back in the store and the record, the old scene set again", async () => {
    const before = ready();
    let first = true;
    m.scene = () => {
      if (first) {
        first = false;
        return Promise.reject(new WorkerCallError({ code: "E_INTERNAL", stage: "preview", retryable: false }));
      }
      return Promise.resolve({ dropped: [], chunks: [] });
    };
    expect(await regeneratePlan()).toEqual({ ok: false, why: "busy" });
    expect(shown()).toEqual(before);
    expect(m.saved.at(-1)).toEqual(before);
    expect(m.scenes.at(-1)?.plan).toBe(RULES);
    expect(m.scenes.at(-1)?.edit.broll).toEqual(before.broll);
    expect(clipStore.useClipStore.getState()).toMatchObject({ status: "ready", plan: RULES });
    expect(clipStore.useClipStore.getState().failure).toBeUndefined();
  });

  // P415 (the audit's M2): an export starts while the AI's B-rolls are saved.
  it("the clip cannot take the plan after the save: the old edit back in the store and the record, no scene", async () => {
    const before = ready();
    m.onSave = () => {
      m.onSave = undefined;
      usePreviewStore.setState({ status: "locked" });
    };
    expect(await regeneratePlan()).toEqual({ ok: false, why: "busy" });
    expect(shown()).toEqual(before);
    expect(m.saved.at(-1)).toEqual(before);
    expect(m.calls).not.toContain("render.setScene");
    expect(clipStore.useClipStore.getState()).toMatchObject({ status: "ready", plan: RULES });
  });

  it("an edit made while the answer was out is kept: the new edit is made from the clip's edit of that moment", async () => {
    ready();
    let answer = (): void => undefined;
    m.answer = new Promise<void>((resolve) => {
      answer = resolve;
    });
    const asked = regeneratePlan();
    await vi.waitFor(() => {
      expect(m.calls).toContain("plan.request");
    });
    clipStore.useClipStore.setState({ edit: { ...shown(), broll: [...(shown().broll ?? []), row("mine-too", "person")] } });
    answer();
    expect(await asked).toEqual({ ok: true });
    expect(ids(shown())).toEqual(["mine", "mine-too", "new-ai"]);
  });

  it("an undo afterwards brings no old AI B-roll back, and a redo neither", async () => {
    ready();
    history.push({ ...shown() });
    history.push({ ...shown(), broll: [row("older-ai", "ai")] });
    await regeneratePlan();
    const undone = history.undo(shown());
    expect(ids(undone)).toEqual(["new-ai"]);
    const again = history.undo(undone ?? shown());
    expect(ids(again)).toEqual(["mine", "new-ai"]);
    expect(again?.broll_ideas).toEqual([idea("espresso")]);
    const redone = history.redo(again ?? shown());
    expect(ids(redone)).toEqual(["new-ai"]);
  });

  it("a plan without B-roll (not asked, or refused): the B-rolls as they were", async () => {
    const before = ready();
    m.choice = { source: "model", plan: MODEL, plansRemaining: 12 };
    expect(await regeneratePlan()).toEqual({ ok: true });
    expect(shown()).toEqual(before);
    expect(m.calls).not.toContain("editsRepo.put");
  });
});

// V6.10 (P555, D-1109): the switches are carried after the swap, from the clip's edit of that moment.
describe("Regenerate plan with the AI's B-rolls and brand_kit (D-1109)", () => {
  const flags = FEATURES as unknown as Record<string, boolean>;
  const title = { kind: "hook_title", anchors: { start: 0, end: 1 } };
  const OFF = { ...RULES, items: [{ id: "1", ...title }] } as unknown as EditPlan;
  const NEXT = { ...MODEL, items: [{ id: "7", ...title }] } as unknown as EditPlan;

  beforeEach(() => {
    flags["brand_kit"] = true;
    m.choice = { source: "model", plan: NEXT, plansRemaining: 12, broll: NEW };
  });
  afterEach(() => {
    flags["brand_kit"] = false;
  });

  it("the title switched off stays off beside the new B-rolls, in the scene and in the record", async () => {
    ready(OFF, { event_overrides: { "1": false } } as unknown as Partial<EditState>);
    expect(await regeneratePlan()).toEqual({ ok: true });
    for (const edit of [shown(), m.scenes.at(-1)?.edit, m.saved.at(-1)]) {
      expect(edit?.event_overrides).toEqual({ "7": false });
      expect(ids(edit)).toEqual(["mine", "new-ai"]);
    }
  });

  it("a scene that fails: the edit from before the swap is what the clip and the record hold", async () => {
    const before = ready(OFF, { event_overrides: { "1": false } } as unknown as Partial<EditState>);
    m.scene = () => Promise.reject(new WorkerCallError({ code: "E_INTERNAL", stage: "preview", retryable: false }));
    expect(await regeneratePlan()).toEqual({ ok: false, why: "busy" });
    expect(shown()).toEqual(before);
    expect(m.saved.at(-1)).toEqual(before);
  });
});

describe("the late plan with the AI's B-rolls (D-877, D-883)", () => {
  it("at once on an unedited clip: a suggestion of the AI is not an edit", async () => {
    ready(RULES, { broll: [row("old-ai", "ai")] });
    await tryLatePlan();
    expect(useLatePlanStore.getState().status).toBe("ready");
    expect(ids(shown())).toEqual(["new-ai"]);
    expect(shown().broll_ideas).toEqual([idea("espresso")]);
  });

  it("by its button when the person placed a B-roll: what waits carries the B-rolls", async () => {
    ready();
    await tryLatePlan();
    const waiting = useLatePlanStore.getState();
    expect(waiting.status).toBe("offered");
    expect(waiting.offered?.broll).toEqual(NEW);
    expect(ids(shown())).toEqual(["mine", "old-ai"]);
    expect(await takeOfferedPlan()).toBe(true);
    expect(ids(shown())).toEqual(["mine", "new-ai"]);
    expect(m.calls.indexOf("editsRepo.put")).toBeLessThan(m.calls.lastIndexOf("render.setScene"));
  });
});
