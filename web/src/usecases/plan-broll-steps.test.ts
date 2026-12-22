// V6.8 (P405, plan §6.6, D-868): the pipeline takes the AI's B-rolls and
// suggestions right after `choosePlan`, only when the model's plan is the one
// used. The same edit goes to the clip store (when it holds the clip), to
// `setScene` (which never draws a suggestion, D-880) and to the record. A new short; a short in the background; a
// short prepared again that already holds AI rows; the rules' plan used; a
// stored plan. `choosePlan` is the real one.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Broll, BrollIdea, ClipInfo, EditState, Transcript } from "../gen/domain";
import type { PlanRecord } from "../persistence/schema";
import * as clipStore from "../state/clip-store";
import { setPlanSwitch } from "../state/plan-store";
import type { Run } from "./pipeline-steps";

const REF = { id: "00000000000000c1", picture: false, width: 1920, height: 1080, rotation: 0, duration: 5_000, start: 0 };
const row = (id: string, more: Partial<Broll> = {}): Broll => ({ id, at: { kind: "words", start: 0, end: 1 }, asset: REF, fit: "cover", by: "ai", ...more }) as Broll;
const NEW_ROW = row("new-ai");
const NEW_IDEA = { at: { kind: "words", start: 2, end: 3 }, search: "espresso" } as unknown as BrollIdea;

const m = vi.hoisted(() => ({
  kept: 1,
  stored: undefined as PlanRecord | undefined,
  scenes: [] as EditState[],
  puts: [] as EditState[],
  choice: {},
}));

vi.mock("../config/features", async (actual) => {
  const real = await actual<typeof import("../config/features")>();
  return { ...real, FEATURES: { ...real.FEATURES, ai_plan: true, motion: false, cuts: false, finished_look: false, layers: true } };
});
// P408 (TE-62): the release ships with the AI's part off; these tests are of the machinery, with it on.
vi.mock("./broll-ask", () => ({ ASK_BROLL: true }));
vi.mock("../analytics/client", () => ({ track: () => undefined }));
vi.mock("./request-plan", () => ({
  reasonNotToAsk: () => undefined,
  planFor: () => Promise.resolve(m.choice),
}));
vi.mock("../persistence/plans-repo", () => ({ get: () => Promise.resolve(m.stored), put: () => Promise.resolve() }));
vi.mock("../persistence/opfs", () => ({
  writeAudio: () => Promise.resolve(),
  writeLevel: () => Promise.resolve(),
  writeProgram: () => Promise.resolve(),
  OpfsError: class OpfsError extends Error {},
}));
vi.mock("../persistence/transcript-repo", () => ({ put: () => Promise.resolve() }));
vi.mock("../persistence/edits-repo", () => ({
  put: (_clipId: string, record: { editState: EditState }) => {
    m.puts.push(record.editState);
    return Promise.resolve();
  },
}));
vi.mock("../workers/pool", async () => {
  const rpc = await vi.importActual<typeof import("../workers/rpc")>("../workers/rpc");
  return {
    pool: {
      audio: {
        measureProsody: () => Promise.resolve({ prosody: {}, out48: new Float32Array(48) }),
        assemble: () => Promise.resolve({ prog48: new Float32Array(48) }),
        notify: () => undefined,
      },
      render: {
        openSession: () => Promise.resolve({}),
        detect: () => Promise.resolve([]),
        rulesPlan: () => Promise.resolve({ items: [] }),
        validatePlan: () => Promise.resolve({ kept: m.kept, dropped: [] }),
        setScene: (request: { edit: EditState }) => {
          m.scenes.push(request.edit);
          return Promise.resolve({ chunks: [], kept: [] });
        },
      },
    },
    whenFree: () => Promise.resolve(),
    WorkerCallError: rpc.WorkerCallError,
  };
});

const { processPrepared } = await import("./pipeline-steps");

const CLIP = ({ clipId: "clip-1" } as unknown as { clipId: NonNullable<clipStore.ClipState["clipId"]> }).clipId;
const OTHER = ({ clipId: "clip-2" } as unknown as { clipId: NonNullable<clipStore.ClipState["clipId"]> }).clipId;
const INFO = { duration: 30_000 } as unknown as ClipInfo;
const TRANSCRIPT = { words: [], sentences: [], numbers: [], model_version: "m" } as unknown as Transcript;
const EDIT = { word_edits: {}, event_overrides: {} } as unknown as EditState;
const MODEL = { source: "model", plan: { format: 1, items: [{ id: "1" }] }, plansRemaining: 3 };

function holding(clipId: typeof CLIP, edit: EditState): void {
  if (clipStore.useClipStore.getState().status !== "idle") {
    clipStore.reset();
  }
  clipStore.begin(clipId, "user");
  clipStore.accepted(INFO);
  clipStore.restoreEdit(edit);
  clipStore.processing("audio_chain", false);
}

async function runSteps(edit: EditState, o: { background?: boolean } = {}): Promise<void> {
  const run: Run = { stage: "audio_chain", sessionOpened: false, audioStarted: true };
  await processPrepared(CLIP, { transcript: TRANSCRIPT, clipInfo: INFO, edit, startedAt: performance.now() }, run, new AbortController().signal, o);
}

beforeEach(() => {
  m.kept = 1;
  m.stored = undefined;
  m.scenes = [];
  m.puts = [];
  m.choice = { ...MODEL, broll: { rows: [NEW_ROW], ideas: [NEW_IDEA] } };
  setPlanSwitch(true);
});

describe("the AI's B-rolls in the pipeline (§6.6)", () => {
  it("a new short: the same edit to the clip store, to setScene and to the record", async () => {
    holding(CLIP, EDIT);
    await runSteps(EDIT);
    const shown = clipStore.useClipStore.getState().edit;
    expect(m.scenes[0]?.broll).toEqual([NEW_ROW]);
    // A suggestion is never drawn (D-880): the scene has none, the record and the store keep it.
    expect(m.scenes[0]?.broll_ideas).toBeUndefined();
    expect(m.puts[0]?.broll).toEqual([NEW_ROW]);
    expect(m.puts[0]?.broll_ideas).toEqual([NEW_IDEA]);
    expect(shown.broll).toEqual([NEW_ROW]);
    expect(shown.broll_ideas).toEqual([NEW_IDEA]);
  });

  it("a short in the background: the scene and the record take them; the shown clip's edit does not", async () => {
    holding(OTHER, EDIT);
    await runSteps(EDIT, { background: true });
    expect(m.scenes[0]?.broll).toEqual([NEW_ROW]);
    expect(m.puts[0]?.broll).toEqual([NEW_ROW]);
    expect(clipStore.useClipStore.getState().edit.broll).toBeUndefined();
  });

  it("a short prepared again with AI rows: they and the old suggestion are replaced; the person's stay", async () => {
    const mine = row("mine", { by: "person" });
    const before = { ...EDIT, broll: [row("old-ai"), mine], broll_ideas: [{ ...NEW_IDEA, search: "old" }] } as EditState;
    holding(CLIP, before);
    await runSteps(before);
    expect(m.scenes[0]?.broll?.map((b) => b.id)).toEqual(["mine", "new-ai"]);
    expect(m.puts[0]?.broll_ideas).toEqual([NEW_IDEA]);
    expect(m.puts[0]?.broll?.map((b) => b.id)).toEqual(["mine", "new-ai"]);
    expect(clipStore.useClipStore.getState().edit.broll?.map((b) => b.id)).toEqual(["mine", "new-ai"]);
  });

  it("the rules' plan used (the model's kept nothing): the edit as it was, everywhere", async () => {
    m.kept = 0;
    const before = { ...EDIT, broll: [row("old-ai")] } as EditState;
    holding(CLIP, before);
    await runSteps(before);
    expect(m.scenes[0]?.broll?.map((b) => b.id)).toEqual(["old-ai"]);
    expect(m.puts[0]).toEqual(before);
    expect(clipStore.useClipStore.getState().edit).toEqual(before);
  });

  it("a stored plan: nothing asked, nothing replaced", async () => {
    m.stored = { plan: MODEL.plan, source: "model", requestedAt: 1, catalog: 2 } as unknown as PlanRecord;
    const before = { ...EDIT, broll: [row("old-ai")] } as EditState;
    holding(CLIP, before);
    await runSteps(before);
    expect(m.scenes[0]?.broll?.map((b) => b.id)).toEqual(["old-ai"]);
    expect(m.puts[0]).toEqual(before);
  });

  it("a model's plan without B-roll (not asked, or refused): the edit as it was", async () => {
    m.choice = MODEL;
    holding(CLIP, EDIT);
    await runSteps(EDIT);
    expect(m.puts[0]).toEqual(EDIT);
    expect(JSON.stringify(m.scenes[0])).toBe(JSON.stringify(EDIT));
  });
});
