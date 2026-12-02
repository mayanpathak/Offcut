// V6.4 (D-598, P260; D-585, P262): the run options of steps 11 to 14
// (`processPrepared`). Without an option a clip's run sends exactly today's
// events and notice (`plan_result`, `stage_timing`, `pipeline_done`, the
// plan's fallback notice); a background run (a short the queue prepares)
// sends none of them and still ends ready, its plan kept.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ClipInfo, EditState, Transcript } from "../gen/domain";
import * as clipStore from "../state/clip-store";
import { setPlanSwitch } from "../state/plan-store";
import type { Run } from "./pipeline-steps";

const m = vi.hoisted(() => ({
  events: [] as { name: string }[],
  calls: [] as string[],
  planPuts: 0,
}));

vi.mock("../config/features", async (actual) => {
  const real = await actual<typeof import("../config/features")>();
  // The AI plan asked for, on V6.2's path (no cuts, no levelled voice).
  return { ...real, FEATURES: { ...real.FEATURES, ai_plan: true, motion: false, cuts: false } };
});
vi.mock("../analytics/client", () => ({ track: (event: { name: string }) => m.events.push(event) }));
vi.mock("./request-plan", () => ({
  reasonNotToAsk: () => undefined,
  // The Director of clips unavailable: the rules plan, with its fallback notice.
  planFor: () => Promise.resolve({ source: "rules", why: "unavailable" }),
}));
vi.mock("../persistence/plans-repo", () => ({
  get: () => Promise.resolve(undefined),
  put: () => {
    m.planPuts += 1;
    return Promise.resolve();
  },
}));
vi.mock("../persistence/opfs", () => ({
  writeAudio: () => Promise.resolve(),
  writeLevel: () => Promise.resolve(),
  writeProgram: () => Promise.resolve(),
  OpfsError: class OpfsError extends Error {},
}));
vi.mock("../persistence/transcript-repo", () => ({ put: () => Promise.resolve() }));
vi.mock("../persistence/edits-repo", () => ({ put: () => Promise.resolve() }));
vi.mock("../workers/pool", async () => {
  const rpc = await vi.importActual<typeof import("../workers/rpc")>("../workers/rpc");
  const call =
    (name: string, answer: () => unknown) =>
    (): Promise<unknown> => {
      m.calls.push(name);
      return Promise.resolve(answer());
    };
  return {
    pool: {
      audio: {
        measureProsody: call("audio.measureProsody", () => ({ prosody: {}, out48: new Float32Array(48) })),
        assemble: call("audio.assemble", () => ({ prog48: new Float32Array(48) })),
        notify: () => undefined,
      },
      render: {
        openSession: call("render.openSession", () => ({})),
        detect: call("render.detect", () => []),
        rulesPlan: call("render.rulesPlan", () => ({ items: [] })),
        validatePlan: call("render.validatePlan", () => ({ kept: 0 })),
        setScene: call("render.setScene", () => ({ chunks: [], kept: [] })),
      },
    },
    WorkerCallError: rpc.WorkerCallError,
  };
});

const { processPrepared } = await import("./pipeline-steps");

const CLIP = ({ clipId: "clip-1" } as unknown as { clipId: NonNullable<clipStore.ClipState["clipId"]> }).clipId;
const INFO = { duration: 1_000 } as unknown as ClipInfo;
const TRANSCRIPT = { words: [], sentences: [], numbers: [], model_version: "m" } as unknown as Transcript;
const EDIT = { word_edits: [] } as unknown as EditState;

/** The clip store holding the clip at `processing`, as step 10 leaves it. */
function processingClip(): void {
  if (clipStore.useClipStore.getState().status !== "idle") {
    clipStore.reset();
  }
  clipStore.begin(CLIP, "user");
  clipStore.accepted(INFO);
  clipStore.processing("audio_chain", false);
}

async function runSteps(o?: { background?: boolean; opened?: boolean }): Promise<void> {
  const run: Run = { stage: "audio_chain", sessionOpened: false, audioStarted: true };
  const p = { transcript: TRANSCRIPT, clipInfo: INFO, edit: EDIT, startedAt: performance.now() };
  await (o === undefined ? processPrepared(CLIP, p, run, new AbortController().signal) : processPrepared(CLIP, p, run, new AbortController().signal, o));
}

beforeEach(() => {
  m.events.length = 0;
  m.calls.length = 0;
  m.planPuts = 0;
  setPlanSwitch(true);
  processingClip();
});

describe("processPrepared's run options", () => {
  it("a clip's run (no option) sends exactly today's events and shows the plan's fallback notice", async () => {
    await runSteps();
    expect(m.events.map((e) => e.name)).toEqual(["plan_result", "stage_timing", "pipeline_done"]);
    expect(clipStore.useClipStore.getState().planFallback).toBe("unavailable");
    expect(clipStore.useClipStore.getState().status).toBe("ready");
  });

  it("`background: false` is today's run too", async () => {
    await runSteps({ background: false });
    expect(m.events.map((e) => e.name)).toEqual(["plan_result", "stage_timing", "pipeline_done"]);
  });

  it("D-598: a background run sends no clip event and no notice, and still ends ready with its plan kept", async () => {
    await runSteps({ background: true });
    expect(m.events).toEqual([]);
    expect(clipStore.useClipStore.getState().planFallback).toBeUndefined();
    expect(clipStore.useClipStore.getState().status).toBe("ready");
    // The plan asked for is kept for the short, so opening it asks for nothing (D-469).
    expect(m.planPuts).toBe(1);
    // The same worker calls as a clip's run.
    const background = [...m.calls];
    m.calls.length = 0;
    processingClip();
    await runSteps();
    expect(background).toEqual(m.calls);
  });

  it("D-585 (P262): an opened short sends no clip event and no notice, and keeps no plan (it asked for none)", async () => {
    await runSteps({ opened: true });
    expect(m.events).toEqual([]);
    expect(clipStore.useClipStore.getState().planFallback).toBeUndefined();
    expect(m.planPuts).toBe(0);
    expect(clipStore.useClipStore.getState().status).toBe("ready");
  });
});
