// V6.5 (v6.5implementation D-641, D-643, §11; P278): the clip's vision pass
// beside steps 11 to 14 (`processPrepared`). In time, late, cancelled, with a
// worker that fails, and with `vision` off: in every case the job ends as the
// run without vision ends, with the same worker calls, events and records;
// only the scene's `frame` and the path's own file differ.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ClipId, ClipInfo, EditState, FrameKey, Transcript } from "../gen/domain";
import type { StoredFrame } from "../persistence/frame-store";
import * as clipStore from "../state/clip-store";
import { useExportStore } from "../state/export-store";
import { setCatalog2 } from "../state/plan-store";
import { useShortsStore } from "../state/shorts-store";
import type { FramedClip, ShortMedia } from "../workers/protocol";
import type { Run } from "./pipeline-steps";

type Deferred<T> = { promise: Promise<T>; resolve(value: T): void; reject(error: unknown): void };

function deferred<T>(): Deferred<T> {
  let resolve: (value: T) => void = () => undefined;
  let reject: (error: unknown) => void = () => undefined;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const m = vi.hoisted(() => ({
  flags: { ai_plan: false, motion: false, cuts: false, vision: true, finished_look: false },
  session: new Map<string, string>(),
  events: [] as string[],
  calls: [] as string[],
  scenes: [] as { frame?: unknown }[],
  puts: [] as string[],
  writes: [] as { clipId: string; frame: unknown }[],
  stored: new Map<string, unknown>(),
  writeFails: false,
  stale: [] as [string, number][],
  /** What `vision.warm` answers; a function may throw. */
  warm: (): unknown => ({ ready: true, fetched: false }),
  /** What `vision.frameClip` answers: one per call, in order. */
  passes: [] as (() => Promise<unknown>)[],
  /** The `frameClip` calls made, with their parameters. */
  framed: [] as unknown[],
  /** Called by `pool.cancel("vision")`: ends the pass in flight as cancelled. */
  cancelPass: undefined as (() => void) | undefined,
}));

vi.mock("../config/features", () => ({ FEATURES: m.flags }));
vi.mock("../analytics/client", () => ({ track: (event: { name: string }) => m.events.push(event.name) }));
vi.mock("../persistence/opfs", () => ({
  writeAudio: () => {
    m.puts.push("out48");
    return Promise.resolve();
  },
  writeLevel: () => Promise.resolve(),
  writeProgram: () => {
    m.puts.push("prog48");
    return Promise.resolve();
  },
  paths: { clipSource: (id: string) => `clips/${id}/source` },
  OpfsError: class OpfsError extends Error {},
}));
vi.mock("../persistence/transcript-repo", () => ({
  put: () => {
    m.puts.push("transcript");
    return Promise.resolve();
  },
}));
vi.mock("../persistence/edits-repo", () => ({
  put: () => {
    m.puts.push("edits");
    return Promise.resolve();
  },
}));
vi.mock("../persistence/frame-store", () => ({
  write: (clipId: string, frame: unknown) => {
    if (m.writeFails) {
      return Promise.resolve(false);
    }
    m.writes.push({ clipId, frame });
    m.stored.set(clipId, frame);
    return Promise.resolve(true);
  },
  read: (clipId: string) => {
    m.calls.push("frameStore.read");
    return Promise.resolve(m.stored.get(clipId));
  },
}));
vi.mock("../persistence/shorts-repo", () => ({
  markPosterStale: (id: string, shortId: number) => {
    m.stale.push([id, shortId]);
    return Promise.resolve(true);
  },
}));
vi.mock("../workers/pool", async () => {
  const rpc = await vi.importActual<typeof import("../workers/rpc")>("../workers/rpc");
  const call =
    (name: string, answer: (params: unknown) => unknown) =>
    (params: unknown): Promise<unknown> => {
      m.calls.push(name);
      return Promise.resolve(answer(params));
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
        setScene: call("render.setScene", (params) => {
          m.scenes.push(params as { frame?: unknown });
          return { chunks: [], kept: [] };
        }),
      },
      vision: {
        warm: () => {
          m.calls.push("vision.warm");
          return new Promise((resolve) => {
            resolve(m.warm());
          });
        },
        frameClip: (params: unknown) => {
          m.calls.push("vision.frameClip");
          m.framed.push(params);
          const next = m.passes.shift();
          return next === undefined ? Promise.reject(new Error("no pass was expected")) : next();
        },
        frameClipLook: (params: unknown) => {
          m.calls.push("vision.frameClipLook");
          m.framed.push(params);
          const next = m.passes.shift();
          return next === undefined ? Promise.reject(new Error("no pass was expected")) : next();
        },
      },
      cancel: (kind: string) => {
        m.calls.push(`cancel.${kind}`);
        m.cancelPass?.();
        return Promise.resolve("cancelled");
      },
    },
    whenFree: (job: () => Promise<unknown>) => job(),
    WorkerCallError: rpc.WorkerCallError,
  };
});

const { processPrepared, RunCancelled } = await import("./pipeline-steps");
const { finishBudget, finishStored, readsOf, startFraming, VISION_BUDGET_MS, VISION_FINISH_MAX_MS, VISION_FINISH_MS, VISION_OFF_KEY, visionOn, warmVision } = await import("./frame-clip");
const { WorkerCallError } = await vi.importActual<typeof import("../workers/rpc")>("../workers/rpc");

/** A clip id, as the store hands one out. */
const clipOf = (name: string): ClipId => ({ id: name } as unknown as { id: ClipId }).id;
const CLIP = clipOf("clip-1");
const INFO = { duration: 20_000 } as unknown as ClipInfo;
const TRANSCRIPT = { words: [], sentences: [], numbers: [], model_version: "m" } as unknown as Transcript;
const EDIT = { word_edits: {}, event_overrides: {}, style: "clean", crop_offset: 0 } as unknown as EditState;
const KEYS = [
  { at: 0, cx: 0.3, cut: true, layout: { kind: "single" }, zone: null },
  { at: 4_000, cx: 0.6, cut: false, layout: { kind: "single" }, zone: null },
] as unknown as FrameKey[];
const FRAMED: FramedClip = { keys: KEYS, outcome: "ok", ms: 1_200, samples: 20, found: [0, 1_000, 2_000] };

/** The clip store as it starts, before any clip. */
const NO_CLIP = clipStore.useClipStore.getState();

/** The clip store holding `clip` at `processing`, as step 10 leaves it. */
function processingClip(clip: ClipId = CLIP): void {
  // Whatever the case before left: no clip, as the store starts.
  clipStore.useClipStore.setState(NO_CLIP, true);
  clipStore.begin(clip, "user");
  clipStore.accepted(INFO);
  clipStore.restoreEdit(EDIT);
  clipStore.processing("audio_chain", false);
}

type Options = { background?: boolean; opened?: boolean; signal?: AbortSignal; short?: ShortMedia; clip?: ClipId };

async function runSteps(o: Options = {}): Promise<void> {
  const run: Run = { stage: "audio_chain", sessionOpened: false, audioStarted: true };
  const p = { transcript: TRANSCRIPT, clipInfo: INFO, edit: EDIT, startedAt: performance.now(), ...(o.short !== undefined && { short: o.short }) };
  const signal = o.signal ?? new AbortController().signal;
  const options = { ...(o.background !== undefined && { background: o.background }), ...(o.opened !== undefined && { opened: o.opened }) };
  await (Object.keys(options).length === 0 ? processPrepared(o.clip ?? CLIP, p, run, signal) : processPrepared(o.clip ?? CLIP, p, run, signal, options));
}

/** What a job leaves, but for the path: its worker calls, events, records and the clip's state. */
function left() {
  const { status, plan, frame, chunks, planKept, timeMap } = clipStore.useClipStore.getState();
  return {
    calls: m.calls.filter((name) => !name.startsWith("vision.") && !name.startsWith("frameStore.")),
    events: [...m.events],
    puts: [...m.puts],
    scenes: m.scenes.map((scene) => Object.fromEntries(Object.entries(scene).filter(([name]) => name !== "frame"))),
    clip: { status, plan, chunks, planKept, timeMap },
    frame,
  };
}

function clear(): void {
  m.events.length = 0;
  m.calls.length = 0;
  m.scenes.length = 0;
  m.puts.length = 0;
  m.writes.length = 0;
  m.stale.length = 0;
  m.framed.length = 0;
  m.passes.length = 0;
  m.stored.clear();
  m.session.clear();
  m.writeFails = false;
  m.cancelPass = undefined;
  m.warm = () => ({ ready: true, fetched: false });
}

/** The run with `vision` off: what every other run is compared with. */
async function withoutVision(o: Options = {}): Promise<ReturnType<typeof left>> {
  m.flags.vision = false;
  clear();
  processingClip(o.clip);
  await runSteps(o);
  const base = left();
  expect(base.frame).toBeUndefined();
  expect(m.calls.some((name) => name.startsWith("vision.") || name.startsWith("cancel.") || name.startsWith("frameStore."))).toBe(false);
  expect(m.writes).toEqual([]);
  expect(m.scenes.every((scene) => !("frame" in scene))).toBe(true);
  m.flags.vision = true;
  clear();
  processingClip(o.clip);
  return base;
}

/** A pass that answers when the test says. */
function heldPass(): Deferred<unknown> {
  const held = deferred<unknown>();
  m.passes.push(() => held.promise);
  m.cancelPass = () => {
    held.resolve({ cancelled: true });
  };
  return held;
}

const flush = async (): Promise<void> => {
  for (let i = 0; i < 20; i += 1) {
    await Promise.resolve();
  }
};

beforeEach(() => {
  vi.stubGlobal("sessionStorage", { getItem: (key: string) => m.session.get(key) ?? null, setItem: (key: string, value: string) => m.session.set(key, value) });
  m.flags.vision = true;
  clear();
  useExportStore.setState({ status: "idle" });
  useShortsStore.getState().setRows("source-1" as never, []);
  processingClip();
});

afterEach(async () => {
  // No pass is left in the line for the next case.
  m.cancelPass?.();
  await flush();
  vi.unstubAllGlobals();
});

describe("with `vision` off", () => {
  it("startFraming answers a pass that is over, with nothing, and touches nothing", async () => {
    m.flags.vision = false;
    expect(visionOn()).toBe(false);
    const framing = startFraming(CLIP, { clipInfo: INFO }, new AbortController().signal);
    expect(framing.ready()).toBeUndefined();
    expect(await framing.whenDone).toBeUndefined();
    framing.sceneSet();
    framing.jobEnded(false);
    warmVision();
    await flush();
    expect(m.calls).toEqual([]);
    expect(m.writes).toEqual([]);
  });

  it("the development hook `visionOff` holds a vision build's pass back the same way", async () => {
    expect(visionOn()).toBe(true);
    m.session.set(VISION_OFF_KEY, "1");
    expect(visionOn()).toBe(false);
    await runSteps();
    warmVision();
    expect(m.calls.some((name) => name.startsWith("vision."))).toBe(false);
    expect(m.scenes.every((scene) => !("frame" in scene))).toBe(true);
    expect(clipStore.useClipStore.getState().status).toBe("ready");
  });
});

describe("a clip's pass beside steps 11 to 14", () => {
  it("in time: the scene is set with the path, the path is stored, and everything else is the run without vision", async () => {
    const base = await withoutVision();
    m.passes.push(() => Promise.resolve(FRAMED));
    await runSteps();
    const now = left();
    expect({ ...now, frame: undefined }).toEqual({ ...base, frame: undefined });
    // One scene, with the keys; the store holds what the scene was built with.
    expect(m.scenes).toHaveLength(1);
    expect(m.scenes[0]?.frame).toEqual(KEYS);
    expect(now.frame).toEqual(KEYS);
    expect(m.writes).toEqual([{ clipId: CLIP, frame: { keys: KEYS, outcome: "ok", found: [0, 1_000, 2_000] } }]);
    // The pass read the clip's one file, whole, inside the measured budget, after a warm-up.
    expect(m.calls.filter((name) => name.startsWith("vision."))).toEqual(["vision.warm", "vision.frameClip"]);
    expect(m.framed).toEqual([{ files: [{ path: "clips/clip-1/source", startsAt: 0, fromMs: 0, toMs: 20_000, at: 0 }], clipInfo: INFO, joins: [], budgetMs: VISION_BUDGET_MS }]);
    expect(VISION_BUDGET_MS).toBe(3_000);
    expect(m.calls).not.toContain("cancel.vision");
  });

  it("a pass that finds nothing to follow is stored as that, and the scene is the one of before", async () => {
    const base = await withoutVision();
    m.passes.push(() => Promise.resolve({ keys: [], outcome: "none", ms: 900, samples: 20, found: [] }));
    await runSteps();
    expect(left()).toEqual(base);
    expect(m.scenes[0]).not.toHaveProperty("frame");
    expect(m.writes).toEqual([{ clipId: CLIP, frame: { keys: [], outcome: "none", found: [] } }]);
  });

  it("late, the clip on screen and untouched: the job ends as without vision, then the path is stored and the scene set again with it", async () => {
    const base = await withoutVision();
    const held = heldPass();
    await runSteps();
    // The job is over, and it is the run without vision: nothing waited for the pass.
    expect(left()).toEqual(base);
    expect(m.scenes).toHaveLength(1);
    expect(m.writes).toEqual([]);

    held.resolve(FRAMED);
    await vi.waitFor(() => {
      expect(m.scenes).toHaveLength(2);
    });
    expect(m.scenes[1]?.frame).toEqual(KEYS);
    expect(m.scenes[1]).toMatchObject({ profile: "preview", edit: EDIT });
    expect(m.writes).toEqual([{ clipId: CLIP, frame: { keys: KEYS, outcome: "ok", found: [0, 1_000, 2_000], late: true } }]);
    await vi.waitFor(() => {
      expect(clipStore.useClipStore.getState().frame).toEqual(KEYS);
    });
    expect(clipStore.useClipStore.getState().status).toBe("ready");
    expect(m.calls).not.toContain("cancel.vision");
  });

  it.each<[string, () => void]>([
    [
      "the person has changed something",
      () => {
        clipStore.editStarted({ ...EDIT, crop_offset: 0.4 });
        clipStore.editDone();
      },
    ],
    [
      "an export runs",
      () => {
        useExportStore.setState({ status: "rendering" });
      },
    ],
    [
      "another clip is on screen",
      () => {
        clipStore.reset();
        clipStore.begin(clipOf("clip-2"), "user");
      },
    ],
  ])("late, but %s: the path is stored and the scene is left as it is", async (_why, change) => {
    const held = heldPass();
    await runSteps();
    change();
    held.resolve(FRAMED);
    await vi.waitFor(() => {
      expect(m.writes).toHaveLength(1);
    });
    await flush();
    expect(m.writes[0]?.frame).toMatchObject({ keys: KEYS, late: true });
    expect(m.scenes).toHaveLength(1);
    expect(clipStore.useClipStore.getState().frame).toBeUndefined();
  });

  it("late, and the device refuses the file: nothing is applied", async () => {
    const held = heldPass();
    await runSteps();
    m.writeFails = true;
    held.resolve(FRAMED);
    await flush();
    await flush();
    expect(m.scenes).toHaveLength(1);
    expect(clipStore.useClipStore.getState().frame).toBeUndefined();
  });

  it("cancelled: the job's signal stops the pass, nothing is stored, and the job ends as a cancelled job without vision", async () => {
    const cancelledRun = async (): Promise<unknown> => {
      const controller = new AbortController();
      const job = runSteps({ signal: controller.signal }).catch((error: unknown) => error);
      controller.abort();
      return job;
    };
    m.flags.vision = false;
    clear();
    processingClip();
    const baseError = await cancelledRun();
    const base = left();
    expect(baseError).toBeInstanceOf(RunCancelled);

    m.flags.vision = true;
    clear();
    processingClip();
    heldPass();
    const error = await cancelledRun();
    await flush();
    expect(error).toBeInstanceOf(RunCancelled);
    expect(left()).toEqual(base);
    expect(m.writes).toEqual([]);
    expect(m.scenes.every((scene) => !("frame" in scene))).toBe(true);
  });

  it("a pass in flight is cancelled in its worker when the job's signal aborts", async () => {
    const controller = new AbortController();
    heldPass();
    const framing = startFraming(CLIP, { clipInfo: INFO }, controller.signal);
    await vi.waitFor(() => {
      expect(m.calls).toContain("vision.frameClip");
    });
    controller.abort();
    expect(await framing.whenDone).toBeUndefined();
    expect(m.calls).toContain("cancel.vision");
    expect(framing.ready()).toBeUndefined();
    expect(m.writes).toEqual([]);
  });

  it.each<[string, () => void]>([
    [
      "the model is refused",
      () => {
        m.warm = () => ({ ready: false, fetched: false });
      },
    ],
    [
      "the warm-up fails",
      () => {
        m.warm = () => {
          throw new WorkerCallError({ code: "E_INTERNAL", stage: "preview", retryable: false, detail: "NoWorker" });
        };
      },
    ],
    [
      "the pass fails",
      () => {
        m.passes.push(() => Promise.reject(new WorkerCallError({ code: "E_INTERNAL", stage: "preview", retryable: false, detail: "FrameSource" })));
      },
    ],
    [
      "the worker is busy with another job",
      () => {
        m.passes.push(() => Promise.reject(new WorkerCallError({ code: "E_INTERNAL", stage: "preview", retryable: false, detail: "Busy" })));
      },
    ],
  ])("when %s the job is the run without vision and nothing is stored", async (_why, fail) => {
    const base = await withoutVision();
    fail();
    await runSteps();
    await flush();
    expect(left()).toEqual(base);
    expect(m.writes).toEqual([]);
    expect(m.scenes).toHaveLength(1);
    expect(m.scenes[0]).not.toHaveProperty("frame");
  });

  it("a job that fails stops its pass", async () => {
    const held = heldPass();
    const framing = startFraming(CLIP, { clipInfo: INFO }, new AbortController().signal);
    await vi.waitFor(() => {
      expect(m.calls).toContain("vision.frameClip");
    });
    framing.sceneSet();
    framing.jobEnded(false);
    expect(m.calls).toContain("cancel.vision");
    expect(await framing.whenDone).toBeUndefined();
    void held;
    expect(m.writes).toEqual([]);
  });
});

describe("a short", () => {
  const part = (start: number, end: number) => ({ src: { start, end }, role: "body" });
  const SHORT = {
    assembly: { source_duration: 600_000, parts: [part(120_000, 126_000), part(30_000, 34_000), part(127_000, 130_000)] },
    partFiles: [
      { covers: { start: 28_000, end: 36_000 }, starts_at: 28_000, path: "clips/s/parts/0.mp4" },
      { covers: { start: 118_000, end: 132_000 }, starts_at: 118_000, path: "clips/s/parts/1.mp4" },
    ],
  } as unknown as ShortMedia;

  it("is read part by part, in play order, each from the file that holds it, with the joins between", () => {
    expect(readsOf(CLIP, { clipInfo: INFO, short: SHORT })).toEqual({
      files: [
        { path: "clips/s/parts/1.mp4", startsAt: 118_000, fromMs: 120_000, toMs: 126_000, at: 0 },
        { path: "clips/s/parts/0.mp4", startsAt: 28_000, fromMs: 30_000, toMs: 34_000, at: 6_000 },
        { path: "clips/s/parts/1.mp4", startsAt: 118_000, fromMs: 127_000, toMs: 130_000, at: 10_000 },
      ],
      joins: [6_000, 10_000],
    });
    // A part no file holds: nothing to read, and no pass.
    const torn = { assembly: SHORT.assembly, partFiles: SHORT.partFiles.slice(0, 1) };
    expect(readsOf(CLIP, { clipInfo: INFO, short: torn })).toEqual({ files: [], joins: [] });
  });

  it("prepared in the background: in time it is framed like a clip", async () => {
    const base = await withoutVision({ background: true, short: SHORT });
    m.passes.push(() => Promise.resolve(FRAMED));
    await runSteps({ background: true, short: SHORT });
    const now = left();
    expect({ ...now, frame: undefined }).toEqual({ ...base, frame: undefined });
    expect(m.scenes[0]?.frame).toEqual(KEYS);
    expect(m.writes).toEqual([{ clipId: CLIP, frame: { keys: KEYS, outcome: "ok", found: [0, 1_000, 2_000] } }]);
    expect(m.framed[0]).toMatchObject({ joins: [6_000, 10_000] });
    expect(m.stale).toEqual([]);
  });

  it("prepared in the background, the pass still running when its job ends: it finishes inside its budget, and its path is stored as late with the row's poster marked", async () => {
    useShortsStore.getState().setRows("source-1" as never, [
      { sourceId: "source-1", shortId: 2, spec: {}, clipId: CLIP, state: "preparing", kept: false, deleted: false },
    ] as never);
    const base = await withoutVision({ background: true, short: SHORT });
    const held = heldPass();
    await runSteps({ background: true, short: SHORT });
    await flush();
    // The job is over, as without vision; its pass was not stopped.
    expect(left()).toEqual(base);
    expect(m.calls).not.toContain("cancel.vision");
    expect(m.writes).toEqual([]);
    held.resolve(FRAMED);
    await vi.waitFor(() => {
      expect(m.stale).toEqual([["source-1", 2]]);
    });
    expect(m.writes).toEqual([{ clipId: CLIP, frame: { keys: KEYS, outcome: "ok", found: [0, 1_000, 2_000], late: true } }]);
    // The short's scene is never set again: the path is its at its next open.
    expect(m.scenes).toHaveLength(1);
  });

  it("prepared in the background, the path after its scene: stored as late, its row's poster marked, and the scene never set again", async () => {
    useShortsStore.getState().setRows("source-1" as never, [
      { sourceId: "source-1", shortId: 4, spec: {}, clipId: CLIP, state: "preparing", kept: false, deleted: false },
    ] as never);
    const held = heldPass();
    const framing = startFraming(CLIP, { clipInfo: INFO, short: SHORT, mode: "background" }, new AbortController().signal);
    await vi.waitFor(() => {
      expect(m.calls).toContain("vision.frameClip");
    });
    // The scene is set with nothing; the path comes before the job ends.
    expect(framing.ready()).toBeUndefined();
    framing.sceneSet();
    held.resolve(FRAMED);
    expect(await framing.whenDone).toEqual(KEYS);
    framing.jobEnded(true);
    expect(m.writes).toEqual([{ clipId: CLIP, frame: { keys: KEYS, outcome: "ok", found: [0, 1_000, 2_000], late: true } }]);
    expect(m.stale).toEqual([["source-1", 4]]);
    expect(m.calls).not.toContain("render.setScene");
    expect(m.calls).not.toContain("cancel.vision");
  });

  it("opened from the list: its stored path is read and given to the scene; no pass runs and nothing is written", async () => {
    const base = await withoutVision({ opened: true, short: SHORT });
    m.stored.set(CLIP, { keys: KEYS, outcome: "ok", found: [] } satisfies StoredFrame);
    await runSteps({ opened: true, short: SHORT });
    const now = left();
    expect({ ...now, frame: undefined }).toEqual({ ...base, frame: undefined });
    expect(m.scenes[0]?.frame).toEqual(KEYS);
    expect(now.frame).toEqual(KEYS);
    expect(m.calls.filter((name) => name.startsWith("vision."))).toEqual([]);
    expect(m.writes).toEqual([]);

    // With no file, or one with no key: the scene of before.
    for (const stored of [undefined, { keys: [], outcome: "none", found: [] }]) {
      clear();
      if (stored !== undefined) {
        m.stored.set(CLIP, stored);
      }
      processingClip();
      await runSteps({ opened: true, short: SHORT });
      expect(left()).toEqual(base);
    }
  });
});

describe("the finishing pass (a source with few keyframes)", () => {
  const PARTIAL: FramedClip = { keys: KEYS.slice(0, 1), outcome: "partial", ms: 2_990, samples: 28, found: [0, 5_000] };
  const budgets = (): unknown[] => m.framed.map((p) => (p as { budgetMs: number }).budgetMs);

  it("a clip whose budget ended early is read again once it is ready, and the fuller path replaces the first in the file and the scene", async () => {
    m.passes.push(() => Promise.resolve(PARTIAL));
    const whole = heldPass();
    await runSteps();
    // In time: the first pass's path is the scene's.
    expect(m.scenes).toHaveLength(1);
    expect(m.scenes[0]?.frame).toEqual(PARTIAL.keys);
    await vi.waitFor(() => {
      expect(m.framed).toHaveLength(2);
    });
    expect(budgets()).toEqual([VISION_BUDGET_MS, VISION_FINISH_MS]);
    expect(VISION_FINISH_MS).toBeGreaterThan(VISION_BUDGET_MS);
    whole.resolve(FRAMED);
    await vi.waitFor(() => {
      expect(m.scenes).toHaveLength(2);
    });
    expect(m.scenes[1]?.frame).toEqual(KEYS);
    expect(m.writes.map((w) => w.frame)).toEqual([
      { keys: PARTIAL.keys, outcome: "partial", found: [0, 5_000] },
      // P280a: the file says that the clip has been read again.
      { keys: KEYS, outcome: "ok", found: [0, 1_000, 2_000], late: true, finished: true },
    ]);
    await vi.waitFor(() => {
      expect(clipStore.useClipStore.getState().frame).toEqual(KEYS);
    });
    // One finishing pass, never a third.
    await flush();
    expect(m.framed).toHaveLength(2);
  });

  it.each<[string, () => void]>([
    [
      "an export starts",
      () => {
        useExportStore.setState({ status: "gating" });
      },
    ],
    [
      "the clip leaves the screen",
      () => {
        clipStore.reset();
      },
    ],
    [
      "another pass is asked for",
      () => {
        m.passes.push(() => Promise.resolve(FRAMED));
        void startFraming(clipOf("clip-2"), { clipInfo: INFO }, new AbortController().signal);
      },
    ],
  ])("it is stopped in its worker when %s, and the first pass's path stays", async (_why, interrupt) => {
    m.passes.push(() => Promise.resolve(PARTIAL));
    heldPass();
    await runSteps();
    await vi.waitFor(() => {
      expect(m.framed).toHaveLength(2);
    });
    interrupt();
    await vi.waitFor(() => {
      expect(m.calls).toContain("cancel.vision");
    });
    await flush();
    await flush();
    expect(m.scenes).toHaveLength(1);
    expect(m.writes.filter((w) => w.clipId === CLIP).map((w) => w.frame)).toEqual([{ keys: PARTIAL.keys, outcome: "partial", found: [0, 5_000] }]);
  });

  it("it does not start during an export, and a change by the person stops it: the scene keeps the path it had", async () => {
    m.passes.push(() => Promise.resolve(PARTIAL));
    useExportStore.setState({ status: "rendering" });
    await runSteps();
    await flush();
    await flush();
    expect(m.framed).toHaveLength(1);

    clear();
    useExportStore.setState({ status: "idle" });
    processingClip();
    m.passes.push(() => Promise.resolve(PARTIAL));
    const whole = heldPass();
    await runSteps();
    await vi.waitFor(() => {
      expect(m.framed).toHaveLength(2);
    });
    // The person changes something: a finer path would not be applied any more (D-641), so the pass ends.
    clipStore.editStarted({ ...EDIT, crop_offset: -0.3 });
    clipStore.editDone();
    await vi.waitFor(() => {
      expect(m.calls).toContain("cancel.vision");
    });
    void whole;
    await flush();
    await flush();
    expect(m.writes).toHaveLength(1);
    expect(m.scenes).toHaveLength(1);
    expect(clipStore.useClipStore.getState().frame).toEqual(PARTIAL.keys);
  });

  it("a short prepared in the background is not read again by its own pass (P280a: the list reads it, once it is ready)", async () => {
    m.passes.push(() => Promise.resolve(PARTIAL));
    await runSteps({ background: true });
    await flush();
    await flush();
    expect(m.framed).toHaveLength(1);
    expect(m.writes).toHaveLength(1);
  });

  it("P280a: an opened short whose stored path is partial is read again once it is ready; one that was read again is not", async () => {
    m.stored.set(CLIP, { keys: PARTIAL.keys, outcome: "partial", found: [0, 5_000] } satisfies StoredFrame);
    const whole = heldPass();
    await runSteps({ opened: true });
    // Opened with the path it has, at once.
    expect(m.scenes).toHaveLength(1);
    expect(m.scenes[0]?.frame).toEqual(PARTIAL.keys);
    await vi.waitFor(() => {
      expect(m.framed).toHaveLength(1);
    });
    expect(budgets()).toEqual([VISION_FINISH_MS]);
    whole.resolve(FRAMED);
    await vi.waitFor(() => {
      expect(m.scenes).toHaveLength(2);
    });
    expect(m.scenes[1]?.frame).toEqual(KEYS);
    expect(m.writes.map((w) => w.frame)).toEqual([{ keys: KEYS, outcome: "ok", found: [0, 1_000, 2_000], late: true, finished: true }]);
    await vi.waitFor(() => {
      expect(clipStore.useClipStore.getState().frame).toEqual(KEYS);
    });

    clear();
    processingClip();
    m.stored.set(CLIP, { keys: PARTIAL.keys, outcome: "partial", found: [0, 5_000], late: true, finished: true } satisfies StoredFrame);
    await runSteps({ opened: true });
    await flush();
    await flush();
    expect(m.scenes[0]?.frame).toEqual(PARTIAL.keys);
    expect(m.framed).toEqual([]);
    expect(m.writes).toEqual([]);
  });

  it("P280a: an opened short's path is read at once, though a pass of another clip is still in the line", async () => {
    const other = heldPass();
    void startFraming(clipOf("clip-2"), { clipInfo: INFO, mode: "background" }, new AbortController().signal);
    await vi.waitFor(() => {
      expect(m.framed).toHaveLength(1);
    });
    m.stored.set(CLIP, { keys: KEYS, outcome: "ok", found: [] } satisfies StoredFrame);
    await runSteps({ opened: true });
    // The scene has the stored path, while the other clip's pass has not ended.
    expect(m.scenes[0]?.frame).toEqual(KEYS);
    other.resolve(FRAMED);
  });

  it("P280a: a finishing pass that finds nothing to follow keeps the first pass's path, and the clip is not read a third time", async () => {
    m.passes.push(() => Promise.resolve(PARTIAL));
    m.passes.push(() => Promise.resolve({ keys: [], outcome: "none", ms: 40, samples: 0, found: [] }));
    await runSteps();
    await vi.waitFor(() => {
      expect(m.writes).toHaveLength(2);
    });
    expect(m.writes[1]?.frame).toEqual({ keys: PARTIAL.keys, outcome: "partial", found: [0, 5_000], finished: true });
    expect(m.scenes).toHaveLength(1);
    expect(clipStore.useClipStore.getState().frame).toEqual(PARTIAL.keys);
  });
});

describe("P280a: a ready short of the list, read again where nobody waits (finishStored)", () => {
  const part = (start: number, end: number) => ({ src: { start, end }, role: "body" });
  const SHORT = {
    assembly: { source_duration: 600_000, parts: [part(120_000, 126_000), part(30_000, 34_000)] },
    partFiles: [
      { covers: { start: 28_000, end: 36_000 }, starts_at: 28_000, path: "clips/s/parts/0.mp4" },
      { covers: { start: 118_000, end: 132_000 }, starts_at: 118_000, path: "clips/s/parts/1.mp4" },
    ],
  } as unknown as ShortMedia;
  const MEDIA = { clipInfo: INFO, short: SHORT, mode: "background" as const };
  const WHOLE = { keys: KEYS, outcome: "ok", found: [0, 1_000, 2_000], late: true, finished: true };
  let idle = true;
  const rule = (): boolean => idle;

  beforeEach(() => {
    idle = true;
    // The list is on screen and no clip is in the editor.
    clipStore.useClipStore.setState(NO_CLIP, true);
    useShortsStore.getState().setRows("source-1" as never, [
      { sourceId: "source-1", shortId: 3, spec: {}, clipId: CLIP, state: "ready", kept: false, deleted: false },
    ] as never);
  });

  it("reads the short's parts with the unhurried budget, stores the path as late and finished, and marks its poster", async () => {
    m.passes.push(() => Promise.resolve(FRAMED));
    expect(await finishStored(CLIP, MEDIA, new AbortController().signal, rule)).toBe("finished");
    expect(m.framed).toHaveLength(1);
    expect(m.framed[0]).toMatchObject({ budgetMs: VISION_FINISH_MS, joins: [6_000] });
    expect(m.writes).toEqual([{ clipId: CLIP, frame: WHOLE }]);
    expect(m.stale).toEqual([["source-1", 3]]);
    // Nobody's scene is touched: the path is the short's at its next open.
    expect(m.calls).not.toContain("render.setScene");
    expect(m.calls).not.toContain("cancel.vision");
  });

  it("a longer clip is given longer: half its length, between the least and the most", async () => {
    const lasting = (duration: number): ClipInfo => ({ duration }) as unknown as ClipInfo;
    expect(finishBudget(lasting(20_000))).toBe(VISION_FINISH_MS);
    expect(finishBudget(lasting(40_000))).toBe(VISION_FINISH_MS);
    expect(finishBudget(lasting(90_000))).toBe(45_000);
    expect(finishBudget(lasting(600_000))).toBe(VISION_FINISH_MAX_MS);
    m.passes.push(() => Promise.resolve(FRAMED));
    await finishStored(CLIP, { ...MEDIA, clipInfo: lasting(90_000) }, new AbortController().signal, rule);
    expect(m.framed[0]).toMatchObject({ budgetMs: 45_000 });
  });

  it("a short with nothing to follow is stored as read again, and no poster is marked", async () => {
    m.passes.push(() => Promise.resolve({ keys: [], outcome: "ok", ms: 900, samples: 40, found: [] }));
    expect(await finishStored(CLIP, MEDIA, new AbortController().signal, rule)).toBe("finished");
    expect(m.writes).toEqual([{ clipId: CLIP, frame: { keys: [], outcome: "ok", found: [], late: true, finished: true } }]);
    expect(m.stale).toEqual([]);
  });

  it("does not start while somebody is at work, during an export, or after the signal", async () => {
    idle = false;
    expect(await finishStored(CLIP, MEDIA, new AbortController().signal, rule)).toBe("halted");
    idle = true;
    useExportStore.setState({ status: "rendering" });
    expect(await finishStored(CLIP, MEDIA, new AbortController().signal, rule)).toBe("halted");
    useExportStore.setState({ status: "idle" });
    const gone = new AbortController();
    gone.abort();
    expect(await finishStored(CLIP, MEDIA, gone.signal, rule)).toBe("halted");
    expect(m.calls.filter((name) => name.startsWith("vision.") || name.startsWith("frameStore."))).toEqual([]);
    expect(m.writes).toEqual([]);
  });

  it("a pass asked for before its turn in the line comes first: it does not start", async () => {
    const first = heldPass();
    void startFraming(clipOf("clip-2"), { clipInfo: INFO, mode: "background" }, new AbortController().signal);
    const waiting = finishStored(CLIP, MEDIA, new AbortController().signal, rule);
    m.passes.push(() => Promise.resolve(FRAMED));
    void startFraming(clipOf("clip-3"), { clipInfo: INFO, mode: "background" }, new AbortController().signal);
    first.resolve(FRAMED);
    expect(await waiting).toBe("halted");
    expect(m.writes.map((w) => w.clipId)).not.toContain(CLIP);
  });

  const controller = { now: new AbortController() };
  it.each<[string, () => void]>([
    [
      "a short is opened",
      () => {
        idle = false;
        clipStore.begin(clipOf("clip-2"), "user");
      },
    ],
    [
      "the list changes under it",
      () => {
        idle = false;
        useShortsStore.getState().setOpen(3);
      },
    ],
    [
      "a pass is asked for",
      () => {
        m.passes.push(() => Promise.resolve(FRAMED));
        void startFraming(clipOf("clip-2"), { clipInfo: INFO, mode: "background" }, new AbortController().signal);
      },
    ],
    [
      "an export starts",
      () => {
        useExportStore.setState({ status: "gating" });
      },
    ],
    [
      "the job's signal aborts",
      () => {
        controller.now.abort();
      },
    ],
  ])("is stopped in its worker when %s, and the short is as it was", async (_why, interrupt) => {
    controller.now = new AbortController();
    heldPass();
    const reading = finishStored(CLIP, MEDIA, controller.now.signal, rule);
    await vi.waitFor(() => {
      expect(m.framed).toHaveLength(1);
    });
    interrupt();
    await vi.waitFor(() => {
      expect(m.calls).toContain("cancel.vision");
    });
    expect(await reading).toBe("halted");
    expect(m.writes.filter((w) => w.clipId === CLIP)).toEqual([]);
    expect(m.stale).toEqual([]);
    useShortsStore.getState().setOpen(null);
  });

  it("a detector that is not there, a worker that fails, or a device that refuses the file leaves the short as it was", async () => {
    m.warm = () => ({ ready: false, fetched: false });
    expect(await finishStored(CLIP, MEDIA, new AbortController().signal, rule)).toBe("left");
    m.warm = () => ({ ready: true, fetched: false });
    m.passes.push(() => Promise.reject(new Error("the worker is gone")));
    expect(await finishStored(CLIP, MEDIA, new AbortController().signal, rule)).toBe("left");
    m.passes.push(() => Promise.resolve(FRAMED));
    m.writeFails = true;
    expect(await finishStored(CLIP, MEDIA, new AbortController().signal, rule)).toBe("left");
    expect(m.writes).toEqual([]);
    expect(m.stale).toEqual([]);
  });

  it("with `vision` off it answers at once and touches nothing", async () => {
    m.flags.vision = false;
    expect(await finishStored(CLIP, MEDIA, new AbortController().signal, rule)).toBe("left");
    expect(m.calls).toEqual([]);
    expect(m.writes).toEqual([]);
  });
});

describe("the line and the warm-up", () => {
  it("one pass at a time: a second clip's pass starts when the first has ended", async () => {
    const first = heldPass();
    const a = startFraming(CLIP, { clipInfo: INFO }, new AbortController().signal);
    const b = startFraming(clipOf("clip-2"), { clipInfo: INFO }, new AbortController().signal);
    await vi.waitFor(() => {
      expect(m.calls).toContain("vision.frameClip");
    });
    await flush();
    expect(m.framed).toHaveLength(1);
    m.passes.push(() => Promise.resolve({ ...FRAMED, keys: KEYS.slice(0, 1) }));
    first.resolve(FRAMED);
    expect(await a.whenDone).toEqual(KEYS);
    expect(await b.whenDone).toEqual(KEYS.slice(0, 1));
    expect(m.framed).toHaveLength(2);
    expect(m.writes.map((w) => w.clipId)).toEqual([CLIP, "clip-2"]);
  });

  it("warmVision makes one call, and its failure is nobody's", async () => {
    warmVision();
    await flush();
    expect(m.calls).toEqual(["vision.warm"]);
    m.warm = () => {
      throw new Error("no worker");
    };
    warmVision();
    await flush();
    expect(m.calls).toEqual(["vision.warm", "vision.warm"]);
  });
});

describe("V6.6b (QT2): the path asked for under the finished look", () => {
  it("a build with `finished_look` asks the look's entry, with the same request", async () => {
    m.flags.finished_look = true;
    try {
      m.passes.push(() => Promise.resolve(FRAMED));
      await runSteps();
      expect(m.calls.filter((name) => name.startsWith("vision."))).toEqual(["vision.warm", "vision.frameClipLook"]);
      expect(m.framed).toEqual([{ files: [{ path: "clips/clip-1/source", startsAt: 0, fromMs: 0, toMs: 20_000, at: 0 }], clipInfo: INFO, joins: [], budgetMs: VISION_BUDGET_MS }]);
    } finally {
      m.flags.finished_look = false;
    }
    // Without the look the entry asked is `frameClip`: the case "in time" above reads the calls and the whole request.
  });

  it("QT6: a clip the identity proof's hook starts as a build without the flag is read as that build reads it", async () => {
    m.flags.finished_look = true;
    setCatalog2(true);
    try {
      m.passes.push(() => Promise.resolve(FRAMED));
      await runSteps();
      expect(m.calls.filter((name) => name.startsWith("vision."))).toEqual(["vision.warm", "vision.frameClip"]);
    } finally {
      setCatalog2(false);
      m.flags.finished_look = false;
    }
  });
});
