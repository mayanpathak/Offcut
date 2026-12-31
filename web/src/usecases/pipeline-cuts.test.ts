// V6.3 (§12.7, D-544, D-545, F-8, F-10, F-11, P235): cuts in the pipeline,
// with fake workers. With `cuts` on, a clip is cut by its plan: the silence
// profile, the rules' cuts, V-7 on the clip's length, the map, the scene with
// what each cut removed, the splice, and the request asking for cuts. With
// the whole path turned off (`startWithoutCuts`, `startAsV5`) every call is
// V6.2's (the flag-off calls are `run-pipeline.test.ts`', unchanged). F-11:
// the model's plan is kept with the rules' cuts merged, so a run again builds
// the same map.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ClipInfo, EditPlan, Prosody, TimeMap, Transcript } from "../gen/domain";
import * as clipStore from "../state/clip-store";
import { useCloudStore } from "../state/cloud-store";
import { useModelStore } from "../state/model-store";
import { setCutsOff, usePlanStore } from "../state/plan-store";
import { useShortsStore } from "../state/shorts-store";
import { startAsV5, startWithoutCuts } from "./dev-faults";
import { regeneratePlan } from "./regenerate-plan";
import { runPipeline } from "./run-pipeline";

const m = vi.hoisted(() => {
  const calls: string[] = [];
  const params = new Map<string, unknown[]>();
  const answers = new Map<string, (p: unknown) => Promise<unknown>>();
  const method =
    (name: string) =>
    (p?: unknown): Promise<unknown> => {
      calls.push(name);
      params.set(name, [...(params.get(name) ?? []), p]);
      const answer = answers.get(name);
      return answer === undefined ? Promise.resolve(undefined) : answer(p);
    };
  const names = {
    media: ["extractAudio"],
    asr: ["load", "transcribe", "unload"],
    audio: ["runChain", "measureProsody", "assemble", "assembleCuts", "silenceProfile", "takeLevel"],
    render: [
      "openSession",
      "detect",
      "rulesPlan",
      "rulesPlanCuts",
      "validatePlan",
      "validateClip",
      "backfillRulesCuts",
      "buildTimeMap",
      // P236a: the heard transcript (answered with the recogniser's unless a case says).
      "heardTranscript",
      "setScene",
      "closeSession",
    ],
  };
  const pool = Object.fromEntries(
    Object.entries(names).map(([worker, list]) => [worker, Object.fromEntries(list.map((n) => [n, method(`${worker}.${n}`)]))]),
  ) as Record<string, Record<string, unknown>>;
  (pool.audio ?? {}).notify = (name: string) => calls.push(`audio.notify:${name}`);
  Object.assign(pool, { cancel: () => Promise.resolve("idle"), restartWorker: () => undefined });
  const flags = { cloud_transcribe: false, long_video: false, high_res: false, ai_plan: false, motion: false, cuts: true };
  const plan = {
    inputs: [] as Record<string, unknown>[],
    choice: { source: "rules", why: "off" } as unknown,
    stored: undefined as unknown,
    puts: [] as { plan: unknown; source: string }[],
  };
  return { calls, params, answers, pool, flags, plan };
});

vi.mock("../workers/pool", async () => {
  const rpc = await vi.importActual<typeof import("../workers/rpc")>("../workers/rpc");
  return {
    pool: m.pool,
    WorkerCallError: rpc.WorkerCallError,
    whenFree: <T>(call: () => Promise<T>) => call(),
    whenReleased: <T>(call: () => Promise<T>) => call(),
  };
});
vi.mock("../config/features", () => ({ FEATURES: m.flags }));
vi.mock("../analytics/client", () => ({ track: () => undefined }));
vi.mock("../models/model-manager", () => ({
  ensureReady: () => Promise.resolve(),
  cacheInfo: () => Promise.resolve({ modelId: "model", modelVersion: "1", bytes: 0 }),
  ModelFailure: class ModelFailure extends Error {},
}));
vi.mock("../persistence/opfs", () => ({
  writeProgram: () => Promise.resolve(),
  writeAudio: () => Promise.resolve(),
  writeLevel: () => Promise.resolve(),
  remove: () => Promise.resolve(),
  paths: { clipDir: (id: string) => `clips/${id}` },
  OpfsError: class OpfsError extends Error {
    kind = "io";
  },
}));
vi.mock("../persistence/edits-repo", () => ({ put: () => Promise.resolve() }));
vi.mock("../persistence/transcript-repo", () => ({ put: () => Promise.resolve() }));
vi.mock("../persistence/prefs-repo", () => ({
  setAiPlanSwitch: () => Promise.resolve(),
  setEnhanceDefault: () => Promise.resolve(),
  getEnhanceDefault: () => Promise.resolve(undefined),
  getFillerDefault: () => Promise.resolve(false), // App (D-1257, D-1258): the filler switch left off, as when this was written.
}));
vi.mock("./transcribe-cloud", () => ({ transcribeInCloud: () => Promise.resolve({ fallback: "off" }) }));
vi.mock("./request-plan", () => ({
  planFor: (input: Record<string, unknown>) => {
    m.calls.push("plan.request");
    m.plan.inputs.push(input);
    return Promise.resolve(m.plan.choice);
  },
  reasonNotToAsk: () => undefined,
}));
vi.mock("../persistence/plans-repo", () => ({
  get: () => Promise.resolve(m.plan.stored),
  put: (_id: unknown, record: { plan: unknown; source: string }) => {
    m.plan.puts.push(record);
    return Promise.resolve();
  },
  clear: () => Promise.resolve(),
}));
vi.mock("./review-update", () => ({
  replacePlan: (plan: unknown) => {
    m.calls.push("review.replacePlan");
    m.params.set("review.replacePlan", [plan]);
    return Promise.resolve(true);
  },
  update: () => Promise.resolve(),
}));

const CLIP = "clip-1" as unknown as NonNullable<clipStore.ClipState["clipId"]>;
const INFO = { duration: 20_000 } as unknown as ClipInfo;
const TRANSCRIPT = {
  words: [
    { text: "so", start_ms: 1_500, end_ms: 1_800, confidence: 0.9 },
    { text: "two", start_ms: 1_800, end_ms: 2_200, confidence: 0.9 },
    { text: "apples", start_ms: 2_200, end_ms: 2_900, confidence: 0.9 },
  ],
  sentences: [{ words: { start: 0, end: 3 }, start_ms: 1_500, end_ms: 2_900 }],
  numbers: [],
  model_version: "test",
} as unknown as Transcript;
const PROSODY = { per_word: [] } as unknown as Prosody;
const SILENCE = new Float32Array([-60, -60, -20]);
/** The rules plan with its lead cut; and the plain one. */
const RULES_CUTS = { items: [], cuts: [{ kind: "lead", end: 1_400 }] } as unknown as EditPlan;
const RULES = { items: [] } as unknown as EditPlan;
const MODEL = { items: [{ kind: "keyword_pop" }], source: { kind: "model" } } as unknown as EditPlan;
const MERGED = { ...MODEL, cuts: [{ kind: "lead", end: 1_400 }] } as unknown as EditPlan;
const CUT_MAP = {
  segments: [{ kind: "source", src: { start: 1_400, end: 20_000 } }],
} as unknown as TimeMap;
const APPLIED = [{ key: "lead", kind: "lead", removed: { start: 0, end: 1_400 } }];

function answer(name: string, result: unknown): void {
  m.answers.set(name, () => Promise.resolve(result));
}

function script(o: { applied?: unknown[] } = {}): void {
  m.answers.clear();
  answer("media.extractAudio", { pcm16: new Float32Array(16), pcm48: new Float32Array(48) });
  answer("audio.runChain", { loudness: -14 });
  answer("asr.load", { backend: "webgpu" });
  answer("asr.transcribe", { ok: TRANSCRIPT });
  answer("audio.measureProsody", { prosody: PROSODY, out48: new Float32Array(48) });
  answer("audio.silenceProfile", { silence: SILENCE });
  answer("render.detect", []);
  answer("render.rulesPlan", RULES);
  answer("render.rulesPlanCuts", RULES_CUTS);
  answer("render.validatePlan", { kept: 1, dropped: [], extras: {} });
  answer("render.validateClip", { kept: 1, dropped: [], extras: {}, cuts: [] });
  answer("render.backfillRulesCuts", MERGED);
  const applied = o.applied ?? APPLIED;
  answer("render.heardTranscript", TRANSCRIPT);
  answer("render.buildTimeMap", { timeMap: applied.length > 0 ? CUT_MAP : { segments: [{ kind: "source", src: { start: 0, end: 20_000 } }] }, applied, unplaced: [] });
  answer("render.setScene", { chunks: [] });
  answer("audio.assemble", { prog48: new Float32Array(48), loudness: -14 });
  answer("audio.assembleCuts", { prog48: new Float32Array(40), loudness: -14 });
}

const clip = () => clipStore.useClipStore.getState();
const first = (name: string) => (m.params.get(name) ?? [])[0] as Record<string, unknown> | undefined;

beforeEach(() => {
  m.calls.length = 0;
  m.params.clear();
  m.plan.inputs.length = 0;
  m.plan.puts.length = 0;
  m.plan.stored = undefined;
  m.plan.choice = { source: "rules", why: "off" };
  Object.assign(m.flags, { cuts: true, ai_plan: false });
  setCutsOff(false);
  usePlanStore.setState({ switchOn: true });
  useModelStore.setState({ status: "ready" });
  useCloudStore.setState({ availability: "unavailable", choice: "device" });
  script();
  clipStore.useClipStore.setState({ ...clipStore.useClipStore.getInitialState(), status: "accepted", clipId: CLIP, clipInfo: INFO }, true);
});

afterEach(() => {
  setCutsOff(false);
});

describe("cuts in the pipeline, the flag on (§12.7)", () => {
  it("a clip is cut by its plan: silence, the rules' cuts, the map, the scene with its cuts, the splice", async () => {
    await runPipeline(CLIP);
    expect(clip().status).toBe("ready");
    expect(m.calls).toContain("audio.silenceProfile");
    expect(m.calls).toContain("render.rulesPlanCuts");
    expect(m.calls).not.toContain("render.rulesPlan");
    expect(first("render.rulesPlanCuts")).toMatchObject({ duration: 20_000 });
    expect(first("render.buildTimeMap")).toMatchObject({ plan: RULES_CUTS, duration: 20_000, silence: SILENCE, restores: [], fillers: false });
    expect(first("render.setScene")).toMatchObject({ timeMap: CUT_MAP, appliedCuts: APPLIED });
    expect(m.calls).toContain("audio.assembleCuts");
    expect(m.calls).not.toContain("audio.assemble");
    expect(first("audio.assembleCuts")).toMatchObject({ voice: "clean", timeMap: CUT_MAP });
    expect(clip()).toMatchObject({ timeMap: CUT_MAP, cuts: { silence: SILENCE, applied: APPLIED } });
  });

  it("P236a: the heard transcript runs the plan, the cuts and the scene; prosody is measured on the recogniser's", async () => {
    const heard: Transcript = { ...TRANSCRIPT, model_version: "heard" };
    answer("render.heardTranscript", heard);
    await runPipeline(CLIP);
    expect(first("render.heardTranscript")).toEqual({ transcript: TRANSCRIPT, duration: 20_000, silence: SILENCE });
    expect(first("audio.measureProsody")).toEqual({ words: TRANSCRIPT.words, sentences: TRANSCRIPT.sentences });
    for (const call of ["render.detect", "render.rulesPlanCuts", "render.buildTimeMap", "render.setScene"]) {
      expect(first(call), call).toMatchObject({ transcript: heard });
    }
    expect(clip().transcript).toBe(heard);
  });

  it("a plan whose cuts place nothing: the identity map, spliced by assemble as V6.2", async () => {
    script({ applied: [] });
    await runPipeline(CLIP);
    expect(m.calls).toContain("audio.assemble");
    expect(m.calls).not.toContain("audio.assembleCuts");
    expect(first("render.setScene")).toMatchObject({ appliedCuts: [] });
  });

  it("with ai_plan: the request asks for cuts; V-7 on the clip's length; the model's plan kept with the rules' cuts merged (F-11)", async () => {
    Object.assign(m.flags, { ai_plan: true });
    m.plan.choice = { source: "model", plan: MODEL, plansRemaining: null };
    await runPipeline(CLIP);
    expect(m.plan.inputs[0]).toMatchObject({ cuts: true });
    expect(first("render.backfillRulesCuts")).toEqual({ model: MODEL, rules: RULES_CUTS });
    expect(first("render.validateClip")).toMatchObject({ plan: MERGED, duration: 20_000 });
    expect(m.calls).not.toContain("render.validatePlan");
    expect(m.plan.puts).toEqual([expect.objectContaining({ plan: MERGED, source: "model" })]);
    expect(clip().plan).toEqual(MERGED);
    expect(first("render.buildTimeMap")).toMatchObject({ plan: MERGED });
  });

  it("a run again from the stored plan builds the same map: no request, no second backfill", async () => {
    Object.assign(m.flags, { ai_plan: true });
    m.plan.choice = { source: "model", plan: MODEL, plansRemaining: null };
    await runPipeline(CLIP);
    const firstMap = first("render.buildTimeMap");
    m.calls.length = 0;
    m.params.clear();
    m.plan.stored = m.plan.puts[0];
    clipStore.useClipStore.setState({ ...clipStore.useClipStore.getInitialState(), status: "accepted", clipId: CLIP, clipInfo: INFO }, true);
    await runPipeline(CLIP);
    expect(m.calls).not.toContain("plan.request");
    expect(m.calls).not.toContain("render.backfillRulesCuts");
    expect(first("render.buildTimeMap")).toEqual(firstMap);
    expect(clip().timeMap).toEqual(CUT_MAP);
  });
});

describe("the whole cuts path off (F-10 A, DC-22)", () => {
  for (const [name, start] of [
    ["startWithoutCuts", startWithoutCuts],
    ["startAsV5", startAsV5],
  ] as const) {
    it(`${name}: every call as V6.2, no cuts field in the request, the identity map`, async () => {
      Object.assign(m.flags, { ai_plan: true });
      await start();
      await runPipeline(CLIP);
      expect(clip().status).toBe("ready");
      for (const call of ["audio.silenceProfile", "render.rulesPlanCuts", "render.validateClip", "render.backfillRulesCuts", "render.buildTimeMap", "audio.assembleCuts", "render.heardTranscript"]) {
        expect(m.calls, call).not.toContain(call);
      }
      expect(m.calls).toContain("render.rulesPlan");
      expect(m.calls).toContain("audio.assemble");
      expect(first("render.setScene")).not.toHaveProperty("appliedCuts");
      expect(first("render.setScene")).toMatchObject({ timeMap: { segments: [{ kind: "source", src: { start: 0, end: 20_000 } }] } });
      for (const input of m.plan.inputs) {
        expect(input).not.toHaveProperty("cuts");
      }
      expect(clip().cuts).toBeUndefined();
    });
  }

  it("startAsV5 also turns the AI plan switch off; startWithoutCuts leaves it", async () => {
    await startWithoutCuts();
    expect(usePlanStore.getState().switchOn).toBe(true);
    await startAsV5();
    expect(usePlanStore.getState().switchOn).toBe(false);
  });
});

describe("Regenerate plan with the cuts path on (F-8, F-11)", () => {
  it("asks for cuts, merges the rules' cuts, checks with V-7, and keeps the merged plan", async () => {
    Object.assign(m.flags, { ai_plan: true });
    clipStore.useClipStore.setState(
      { ...clipStore.useClipStore.getInitialState(), status: "ready", clipId: CLIP, clipInfo: INFO, transcript: TRANSCRIPT, prosody: PROSODY, events: [] },
      true,
    );
    m.plan.choice = { source: "model", plan: MODEL, plansRemaining: null };
    expect(await regeneratePlan()).toEqual({ ok: true });
    expect(m.plan.inputs[0]).toMatchObject({ cuts: true });
    expect(first("render.rulesPlanCuts")).toMatchObject({ duration: 20_000 });
    expect(first("render.validateClip")).toMatchObject({ plan: MERGED, duration: 20_000 });
    expect(m.params.get("review.replacePlan")).toEqual([MERGED]);
    expect(m.plan.puts).toEqual([expect.objectContaining({ plan: MERGED, source: "model" })]);
  });

  it("with the path off, as V6.2: no cuts field, validatePlan, the model's plan as it came", async () => {
    Object.assign(m.flags, { ai_plan: true });
    await startWithoutCuts();
    clipStore.useClipStore.setState(
      { ...clipStore.useClipStore.getInitialState(), status: "ready", clipId: CLIP, clipInfo: INFO, transcript: TRANSCRIPT, prosody: PROSODY, events: [] },
      true,
    );
    m.plan.choice = { source: "model", plan: MODEL, plansRemaining: null };
    expect(await regeneratePlan()).toEqual({ ok: true });
    expect(m.plan.inputs[0]).not.toHaveProperty("cuts");
    expect(m.calls).toContain("render.validatePlan");
    expect(m.calls).not.toContain("render.backfillRulesCuts");
    expect(m.plan.puts).toEqual([expect.objectContaining({ plan: MODEL })]);
  });
});

// V6.7 part T (P358, F8a): `buildTimeMap`'s `openAtSpeech`, only for a short with the look
// (`open-at-speech.test.ts` holds the rule and the map built again after an edit). The pipeline's
// steps 11 to 14 (`processPrepared`), where the map is built, for a clip and for a short.
describe("a short with the look opens on its first word (P358)", () => {
  afterEach(() => {
    Object.assign(m.flags, { finished_look: false });
  });

  /**
   * The map's two calls (the map, and the one with nothing restored) for a clip, or a short, on a
   * build with the flag or without (`look`); the edit has the look's defaults when `edited`, as every
   * new clip's has on a build with the flag, and none as V6.5.1's records have (P362b).
   */
  async function builtFor(short: boolean, look: boolean, edited = look): Promise<unknown[]> {
    const { processPrepared } = await import("./pipeline-steps");
    type Short = NonNullable<Parameters<typeof processPrepared>[1]["short"]>;
    const media = { assembly: { source_duration: 60_000, parts: [] }, partFiles: [] } as unknown as Short;
    m.params.clear();
    Object.assign(m.flags, { finished_look: look });
    clipStore.useClipStore.setState({ ...clipStore.useClipStore.getInitialState(), status: "accepted", clipId: CLIP, clipInfo: INFO }, true);
    const edit = { ...clip().edit, cut_restores: ["lead"], ...(edited && { look: { progress_bar: false, reveal: true, glass: false } }) };
    const run: Parameters<typeof processPrepared>[2] = { stage: "audio_chain", sessionOpened: false, audioStarted: false };
    const p = { transcript: TRANSCRIPT, clipInfo: INFO, edit, startedAt: 0, ...(short && { short: media }) };
    await processPrepared(CLIP, p, run, new AbortController().signal);
    return m.params.get("render.buildTimeMap") ?? [];
  }

  it("a clip's map is asked as before, with the look or without", async () => {
    for (const look of [true, false]) {
      const built = await builtFor(false, look);
      expect(built).toHaveLength(2);
      for (const call of built) {
        expect(call).not.toHaveProperty("openAtSpeech");
      }
    }
  });

  it("a short's map is asked to open on its first word, with the look only", async () => {
    for (const look of [true, false]) {
      const built = await builtFor(true, look);
      expect(built).toHaveLength(2);
      for (const call of built) {
        if (look) {
          expect(call).toMatchObject({ openAtSpeech: true });
        } else {
          expect(call).not.toHaveProperty("openAtSpeech");
        }
      }
    }
  });

  it("a short's rules plan takes its title as the hook only when its edit has the look (P359, P362b)", async () => {
    const title = "The first thing I learned";
    answer("render.rulesPlanCuts", { ...RULES_CUTS, source: { kind: "rules" }, extras: { hook: null, post_caption: null, hashtags: [] } });
    useShortsStore.setState({ rows: [{ clipId: CLIP, shortId: 1, spec: { title } }] } as never);
    try {
      for (const edited of [true, false]) {
        await builtFor(true, true, edited);
        const plan = clipStore.useClipStore.getState().plan as { extras?: { hook: string | null } } | undefined;
        expect(plan?.extras?.hook, edited ? "a short with the look" : "a short of V6.5.1's records").toBe(edited ? title : null);
      }
    } finally {
      answer("render.rulesPlanCuts", RULES_CUTS);
      useShortsStore.setState(useShortsStore.getInitialState(), true);
    }
  });

  it("a short whose edit has no look (V6.5.1's own records) is asked as before, with the flag on (P362b)", async () => {
    const built = await builtFor(true, true, false);
    expect(built).toHaveLength(2);
    for (const call of built) {
      expect(call).not.toHaveProperty("openAtSpeech");
    }
  });
});
