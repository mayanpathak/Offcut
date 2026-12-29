// V6.3 (D-516, P236): the bug P235 found. With the cuts path on and a
// remembered `Level` voice, step 13c previewed the program through
// `assembleVoice`, which refuses a map with cuts. Now `voice-program.ts`
// splices `lvl48` on the cut map with `assembleCuts`, and on the identity
// map (no cut applied) answers as V6.2 did. Fake workers and storage; the
// real pipeline, voice program and stores.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ClipInfo, Prosody, TimeMap, Transcript } from "../gen/domain";
import * as clipStore from "../state/clip-store";
import { useCloudStore } from "../state/cloud-store";
import { useModelStore } from "../state/model-store";
import { setCutsOff, usePlanStore } from "../state/plan-store";
import { runPipeline } from "./run-pipeline";

const m = vi.hoisted(() => {
  const calls: { name: string; p: unknown }[] = [];
  const answers = new Map<string, unknown>();
  const method = (name: string) => (p?: unknown) => {
    calls.push({ name, p });
    return Promise.resolve(answers.get(name));
  };
  const names = {
    media: ["extractAudio"],
    asr: ["load", "transcribe", "unload"],
    audio: ["runChain", "measureProsody", "assemble", "assembleVoice", "assembleCuts", "silenceProfile", "takeLevel"],
    render: ["openSession", "detect", "rulesPlan", "rulesPlanCuts", "validatePlan", "validateClip", "buildTimeMap", "heardTranscript", "setScene", "closeSession"],
  };
  const pool = Object.fromEntries(
    Object.entries(names).map(([worker, list]) => [worker, Object.fromEntries(list.map((n) => [n, method(`${worker}.${n}`)]))]),
  ) as Record<string, Record<string, unknown>>;
  (pool.audio ?? {}).notify = () => undefined;
  Object.assign(pool, { cancel: () => Promise.resolve("idle"), restartWorker: () => undefined });
  const flags = { cloud_transcribe: false, long_video: false, high_res: false, ai_plan: false, motion: true, cuts: true };
  return { calls, answers, pool, flags };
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
  // The stored levelled voice, marked 2.
  readLevel: () => Promise.resolve(new Float32Array(48).fill(2)),
  remove: () => Promise.resolve(),
  paths: { clipDir: (id: string) => `clips/${id}` },
  OpfsError: class OpfsError extends Error {
    kind = "io";
  },
}));
vi.mock("../persistence/edits-repo", () => ({ put: () => Promise.resolve() }));
vi.mock("../persistence/transcript-repo", () => ({ put: () => Promise.resolve() }));
vi.mock("../persistence/plans-repo", () => ({ get: () => Promise.resolve(undefined), put: () => Promise.resolve(), clear: () => Promise.resolve() }));
vi.mock("../persistence/prefs-repo", () => ({
  setAiPlanSwitch: () => Promise.resolve(),
  setEnhanceDefault: () => Promise.resolve(),
  // The remembered Enhance: the levelled voice.
  getEnhanceDefault: () => Promise.resolve({ voice: "level", motion: true }),
  getFillerDefault: () => Promise.resolve(false), // App (D-1257, D-1258): the filler switch left off, as when this was written.
}));
vi.mock("./transcribe-cloud", () => ({ transcribeInCloud: () => Promise.resolve({ fallback: "off" }) }));
vi.mock("./request-plan", () => ({ planFor: () => Promise.resolve({ source: "rules", why: "off" }), reasonNotToAsk: () => undefined }));

const CLIP = "clip-1" as unknown as NonNullable<clipStore.ClipState["clipId"]>;
const TRANSCRIPT = {
  words: [{ text: "so", start_ms: 1_500, end_ms: 1_800, confidence: 0.9 }],
  sentences: [{ words: { start: 0, end: 1 }, start_ms: 1_500, end_ms: 1_800 }],
  numbers: [],
  model_version: "test",
} as unknown as Transcript;
const CUT_MAP = { segments: [{ kind: "source", src: { start: 1_400, end: 20_000 } }] } as unknown as TimeMap;
const IDENTITY = { segments: [{ kind: "source", src: { start: 0, end: 20_000 } }] } as unknown as TimeMap;
const APPLIED = [{ key: "lead", kind: "lead", removed: { start: 0, end: 1_400 } }];

function script(applied: unknown[]): void {
  m.answers.clear();
  m.answers.set("media.extractAudio", { pcm16: new Float32Array(16), pcm48: new Float32Array(48) });
  m.answers.set("audio.runChain", { loudness: -14 });
  m.answers.set("asr.load", { backend: "webgpu" });
  m.answers.set("asr.transcribe", { ok: TRANSCRIPT });
  m.answers.set("audio.measureProsody", { prosody: { per_word: [] } as unknown as Prosody, out48: new Float32Array(48) });
  m.answers.set("audio.silenceProfile", { silence: new Float32Array([-60, -20]) });
  m.answers.set("audio.takeLevel", { lvl48: null });
  m.answers.set("render.detect", []);
  m.answers.set("render.rulesPlanCuts", { items: [], cuts: [{ kind: "lead", end: 1_400 }] });
  m.answers.set("render.validateClip", { kept: 0, dropped: [], extras: {}, cuts: [] });
  m.answers.set("render.heardTranscript", TRANSCRIPT);
  m.answers.set("render.buildTimeMap", { timeMap: applied.length > 0 ? CUT_MAP : IDENTITY, applied, unplaced: [] });
  m.answers.set("render.setScene", { chunks: [] });
  for (const name of ["audio.assemble", "audio.assembleVoice", "audio.assembleCuts"]) {
    m.answers.set(name, { prog48: new Float32Array(40), loudness: -14 });
  }
}

const called = (name: string) => m.calls.filter((c) => c.name === name).map((c) => c.p as Record<string, unknown>);

beforeEach(() => {
  m.calls.length = 0;
  setCutsOff(false);
  usePlanStore.setState({ switchOn: true });
  useModelStore.setState({ status: "ready" });
  useCloudStore.setState({ availability: "unavailable", choice: "device" });
  clipStore.useClipStore.setState(
    { ...clipStore.useClipStore.getInitialState(), status: "accepted", clipId: CLIP, clipInfo: { duration: 20_000 } as unknown as ClipInfo },
    true,
  );
});

describe("a clip that starts on Level, the cuts path on (P236)", () => {
  it("previews lvl48 spliced on the cut map by assembleCuts, and is ready", async () => {
    script(APPLIED);
    await runPipeline(CLIP);
    expect(clipStore.useClipStore.getState().status).toBe("ready");
    expect(called("audio.assembleVoice")).toEqual([]);
    const cuts = called("audio.assembleCuts");
    // The clean program for prog48.f32, then the levelled preview: both on the cut map.
    expect(cuts.map((p) => [p.voice, (p.voice48 as Float32Array)[0], p.timeMap])).toEqual([
      ["clean", 0, CUT_MAP],
      ["level", 2, CUT_MAP],
    ]);
  });

  it("with no cut applied, previews Level through assembleVoice on the identity, as V6.2", async () => {
    script([]);
    await runPipeline(CLIP);
    expect(clipStore.useClipStore.getState().status).toBe("ready");
    expect(called("audio.assembleCuts")).toEqual([]);
    expect(called("audio.assembleVoice").map((p) => [p.voice, p.timeMap])).toEqual([["level", IDENTITY]]);
  });
});
