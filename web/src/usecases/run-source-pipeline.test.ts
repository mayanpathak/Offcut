// @vitest-environment jsdom
// The long job (v6.1implementation §9.5, §11.3): the stages in order, a resume
// from transcribing without the file, extracting without the file asks for it,
// the pauses, the wake lock taken and let go, the tab's title, and a cancel
// that removes the source. V6.4 (P258): the directing stage after it, only
// for a job started at the gate with `director` on (D-600), and every failure
// kind of the stage ends in a usable list (BP §8A.4's exit line).

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SourceInfo, Transcript } from "../gen/domain";
import type { SourceId, SourceRecord } from "../persistence/schema";

type Fake = {
  extract: unknown;
  transcribe: unknown;
  updates: Record<string, unknown>[];
  removed: string[];
  held: number;
  released: number;
  titles: string[];
  extractCalls: number;
  // V6.4 (P258): the directing stage's fakes.
  director: boolean;
  choice: unknown;
  check: (plan: { source: { kind: string } }) => unknown;
  silenceFails: boolean;
  eventsFail: boolean;
  directCalls: { switchOn: boolean }[];
  puts: { shortId: number; state: string }[];
};
const fake: Fake = vi.hoisted((): Fake => ({
  extract: undefined,
  transcribe: undefined,
  updates: [] as Record<string, unknown>[],
  removed: [] as string[],
  held: 0,
  released: 0,
  titles: [] as string[],
  extractCalls: 0,
  director: false,
  choice: undefined,
  check: () => ({ shorts: [], dropped: [] }),
  silenceFails: false,
  eventsFail: false,
  directCalls: [] as { switchOn: boolean }[],
  puts: [] as { shortId: number; state: string }[],
}));

vi.mock("../config/features", async (actual) => {
  const real = await actual<typeof import("../config/features")>();
  return {
    ...real,
    // Every other flag as the defaults; `director` as each case sets it.
    FEATURES: Object.defineProperty({ ...real.FEATURES }, "director", { get: () => fake.director }),
  };
});
vi.mock("./request-shorts", () => ({
  shortsFor: (ask: { switchOn: boolean }) => {
    fake.directCalls.push({ switchOn: ask.switchOn });
    return Promise.resolve(fake.choice);
  },
}));
vi.mock("./import-clip", () => ({ newClipId: () => `clip-${String(fake.puts.length)}` }));
vi.mock("../persistence/shorts-repo", () => ({
  removeBySource: () => Promise.resolve(),
  put: (row: { shortId: number; state: string }) => {
    fake.puts.push({ shortId: row.shortId, state: row.state });
    return Promise.resolve();
  },
}));

vi.mock("../workers/pool", () => ({
  pool: {
    media: {
      extractSourcePcm16: (_p: unknown, o?: { onProgress?: (p: { done: number }) => void }) => {
        fake.extractCalls += 1;
        o?.onProgress?.({ done: 30_000 });
        return Promise.resolve(fake.extract);
      },
      // V6.4 (P258): the whole source's profile.
      sourceSilence: () => (fake.silenceFails ? Promise.reject(new Error("no pcm16")) : Promise.resolve({ silence: new Float32Array(4) })),
    },
    // V6.4 (P258): the Director's stateless entries.
    render: {
      sourceEvents: () => (fake.eventsFail ? Promise.reject(new Error("detector")) : Promise.resolve([])),
      shortsRequestOf: () => Promise.resolve({}),
      shortsFromRules: () => Promise.resolve(RULES_PLAN),
      validateShorts: (p: { plan: { source: { kind: string } } }) => Promise.resolve(fake.check(p.plan)),
    },
    cancel: () => Promise.resolve("cancelled"),
  },
  WorkerCallError: class extends Error {},
}));
vi.mock("../persistence/sources-repo", () => ({
  update: (_id: string, change: Record<string, unknown>) => {
    fake.updates.push(change);
    return Promise.resolve({ ...RECORD, ...change });
  },
  removeSource: (id: string) => {
    fake.removed.push(id);
    return Promise.resolve();
  },
  // V6.4 (P258): the master after a reload, and the record Continue reads.
  getMaster: () => Promise.resolve(MASTER),
  get: () => Promise.resolve({ ...RECORD, stage: "transcribed", direct: true }),
}));
vi.mock("./transcribe-source", () => ({
  windowCount: () => 9,
  transcribeSourceWindows: (p: { onWindow: (d: number, t: number) => void }) => {
    p.onWindow(9, 9);
    return fake.transcribe instanceof Error ? Promise.reject(fake.transcribe) : Promise.resolve(fake.transcribe);
  },
}));
vi.mock("../platform/wake-lock", () => ({
  holdAwake: () => {
    fake.held += 1;
    return {
      release: () => {
        fake.released += 1;
      },
    };
  },
  showProgressInTitle: (percent: number | null, page: string) => {
    fake.titles.push(percent === null ? page : `${String(Math.round(percent))}%`);
  },
}));

const RECORD: SourceRecord = {
  sourceId: "s1" as SourceId,
  createdAt: 1,
  lastOpenedAt: 1,
  sourceInfo: { duration: 720_000 } as SourceInfo,
  sourceBytes: 8 as SourceRecord["sourceBytes"],
  sourceHashPrefix: "h",
  stage: "extracting_audio",
  pcm16Seconds: 0,
  levelP95: null,
  windowsDone: 0,
  windowsTotal: 0,
};

const { runSourcePipeline, cancelSource } = await import("./run-source-pipeline");
const { useSourceStore } = await import("../state/source-store");
const TRANSCRIPT = { words: [] } as unknown as Transcript;
const file = new File([new Uint8Array(8)], "x.mp4");

describe("run-source-pipeline", () => {
  beforeEach(() => {
    fake.extract = { done: true, levelP95: -21 };
    fake.transcribe = { done: true, transcript: TRANSCRIPT };
    fake.updates.length = 0;
    fake.removed.length = 0;
    fake.titles.length = 0;
    fake.held = 0;
    fake.released = 0;
    fake.extractCalls = 0;
    document.title = "Offcut";
    useSourceStore.setState({ status: "extracting_audio", sourceId: "s1" as SourceId, paused: null, failure: null });
  });

  it("writes the sound, then transcribes, then ends transcribed, holding the screen awake meanwhile", async () => {
    await runSourcePipeline(RECORD, file);
    const state = useSourceStore.getState();
    expect(state.status).toBe("transcribed");
    expect(state.transcript).toBe(TRANSCRIPT);
    // The checkpoint of 30 s, then the stage, then the end.
    expect(fake.updates).toContainEqual({ pcm16Seconds: 30 });
    expect(fake.updates).toContainEqual(expect.objectContaining({ stage: "transcribing", levelP95: -21, windowsTotal: 9 }));
    expect(fake.updates).toContainEqual({ stage: "transcribed" });
    expect(fake.held).toBe(1);
    expect(fake.released).toBeGreaterThanOrEqual(1);
    expect(fake.titles[0]).toMatch(/%$/);
    expect(fake.titles.at(-1)).toBe("Offcut");
  });

  it("continues a reloaded source from transcribing without its file", async () => {
    useSourceStore.setState({ status: "transcribing" });
    await runSourcePipeline({ ...RECORD, stage: "transcribing", levelP95: -21 }, undefined);
    expect(fake.extractCalls).toBe(0);
    expect(useSourceStore.getState().status).toBe("transcribed");
  });

  it("asks for the file when extraction has none, and fails with the worker's code", async () => {
    // A cancel lets go of the file an earlier run held.
    useSourceStore.setState({ status: "paused" });
    await cancelSource();
    useSourceStore.setState({ status: "extracting_audio" });
    await runSourcePipeline(RECORD, undefined);
    expect(useSourceStore.getState().status).toBe("failed");
    expect(useSourceStore.getState().failure?.code).toBe("E_SOURCE_READ");
    useSourceStore.setState({ status: "extracting_audio", failure: null });
    fake.extract = { failed: "E_SOURCE_AUDIO", detail: "EncodingError" };
    await runSourcePipeline(RECORD, file);
    expect(useSourceStore.getState().failure).toEqual({ code: "E_SOURCE_AUDIO", detail: "EncodingError" });
  });

  it("pauses with the reason and lets go of the screen", async () => {
    fake.transcribe = { paused: "busy" };
    await runSourcePipeline(RECORD, file);
    const state = useSourceStore.getState();
    expect(state.status).toBe("paused");
    expect(state.paused).toEqual({ reason: "busy", from: "transcribing" });
    expect(fake.released).toBeGreaterThanOrEqual(1);
    expect(fake.titles.at(-1)).toBe("Offcut");
  });

  it("a window step that throws pauses as offline when the browser is offline, and fails otherwise", async () => {
    // A worker whose script cannot be fetched offline (P180's walk).
    fake.transcribe = new Error("worker did not start");
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    await runSourcePipeline(RECORD, file);
    expect(useSourceStore.getState().status).toBe("paused");
    expect(useSourceStore.getState().paused).toEqual({ reason: "offline", from: "transcribing" });

    online.mockReturnValue(true);
    useSourceStore.setState({ status: "extracting_audio", paused: null, failure: null });
    await runSourcePipeline(RECORD, file);
    expect(useSourceStore.getState().status).toBe("failed");
    expect(useSourceStore.getState().failure?.code).toBe("E_INTERNAL");
    online.mockRestore();
  });

  it("cancel removes the source", async () => {
    useSourceStore.setState({ status: "paused" });
    await cancelSource();
    expect(useSourceStore.getState().status).toBe("cancelled");
    expect(fake.removed).toEqual(["s1"]);
  });
});

// --- V6.4 (P258): the directing stage ------------------------------------------

const MASTER = { words: [], sentences: [], numbers: [], model_version: "m" } as unknown as Transcript;
const RULES_PLAN = { format: 1, source: { kind: "rules" }, shorts: [] };
const MODEL_PLAN = { format: 1, source: { kind: "model", provider: "deepseek", model: "m" }, shorts: [] };
/** Two validated shorts, as `validateShorts` keeps them. */
function kept(kind: string): unknown {
  const spec = (id: number) => ({ id, title: "T", style: "clean", why: "W", assembly: {}, ranges: [], source: { kind } });
  return { shorts: [spec(0), spec(1)], dropped: [] };
}

describe("run-source-pipeline, the directing stage (P258)", () => {
  beforeEach(() => {
    fake.extract = { done: true, levelP95: -21 };
    fake.transcribe = { done: true, transcript: MASTER };
    fake.updates.length = 0;
    fake.director = true;
    fake.choice = { outcome: "model", plan: MODEL_PLAN, longVideosRemaining: 0 };
    fake.check = (plan) => kept(plan.source.kind);
    fake.silenceFails = false;
    fake.eventsFail = false;
    fake.directCalls.length = 0;
    fake.puts.length = 0;
    fake.extractCalls = 0;
    useSourceStore.setState({ status: "extracting_audio", sourceId: "s1" as SourceId, paused: null, failure: null, transcript: null });
  });

  /** Continue and the button ask the blockers first: a supported browser, no clip at work. */
  async function supported(): Promise<void> {
    const { useCapabilityStore } = await import("../state/capability-store");
    useCapabilityStore.setState({ status: "supported" });
  }

  /** A job started at the gate of a director build (D-600, B5 Q3). */
  const GATE = { ...RECORD, direct: true as const };

  it("D-600: without the flag, a job started at the gate ends at transcribed exactly as today", async () => {
    fake.director = false;
    await runSourcePipeline(GATE, file);
    expect(useSourceStore.getState().status).toBe("transcribed");
    expect(fake.directCalls).toEqual([]);
    expect(fake.puts).toEqual([]);
    expect(fake.updates.at(-1)).toEqual({ stage: "transcribed" });
  });

  it("D-600: with the flag, a job started at the gate directs: the rows kept 'queued', the stage directed, on to copying", async () => {
    await runSourcePipeline(GATE, file);
    expect(useSourceStore.getState().status).toBe("copying_parts");
    expect(fake.puts).toEqual([
      { shortId: 0, state: "queued" },
      { shortId: 1, state: "queued" },
    ]);
    expect(fake.updates.at(-1)).toEqual({ stage: "directed" });
  });

  it("D-600: with the flag, a job a V6.1-era build started (no mark) ends at transcribed and never directs by itself", async () => {
    useSourceStore.setState({ status: "transcribing" });
    await runSourcePipeline({ ...RECORD, stage: "transcribing", levelP95: -21 }, undefined);
    expect(useSourceStore.getState().status).toBe("transcribed");
    expect(fake.directCalls).toEqual([]);
  });

  it("D-600: 'Make shorts from it' directs a transcribed source, without the file", async () => {
    await supported();
    const { makeShortsFrom } = await import("./continue-source");
    useSourceStore.setState({ status: "transcribed", transcript: MASTER });
    await makeShortsFrom();
    expect(fake.extractCalls).toBe(0);
    expect(useSourceStore.getState().status).toBe("copying_parts");
    expect(fake.updates).toContainEqual({ direct: true });
  });

  it("a reload in directing resumes without the file, from the stored master", async () => {
    useSourceStore.setState({ status: "directing", transcript: null });
    await runSourcePipeline({ ...GATE, stage: "transcribed" }, undefined);
    expect(fake.extractCalls).toBe(0);
    expect(useSourceStore.getState().transcript).toBe(MASTER);
    expect(useSourceStore.getState().status).toBe("copying_parts");
  });

  // BP §8A.4's exit line: every failure kind of the stage ends in a usable list.
  it.each([
    ["the Director unavailable", { outcome: "rules", why: "unavailable", plan: RULES_PLAN }],
    ["the AI switch off", { outcome: "rules", why: "off", plan: RULES_PLAN }],
    ["the month's long video used", { outcome: "rules", why: "quota", plan: RULES_PLAN }],
    ["the Director too slow", { outcome: "rules", why: "timeout", plan: RULES_PLAN }],
    ["offline", { outcome: "rules", why: "offline", plan: RULES_PLAN }],
    ["signed out", { outcome: "rules", why: "signed_out", plan: RULES_PLAN }],
    ["the body too large", { outcome: "rules", why: "too_large", plan: RULES_PLAN }],
    ["the Director's answer invalid", { outcome: "rules", why: "invalid", plan: RULES_PLAN }],
  ])("%s: the rules' list, kept", async (_kind, choice) => {
    fake.choice = choice;
    await runSourcePipeline(GATE, file);
    expect(useSourceStore.getState().status).toBe("copying_parts");
    expect(fake.puts.length).toBeGreaterThanOrEqual(1);
  });

  it("the Director's plan refused by the check: the rules' list instead", async () => {
    fake.check = (plan) => (plan.source.kind === "model" ? { refused: "Format" } : kept("rules"));
    await runSourcePipeline(GATE, file);
    expect(useSourceStore.getState().status).toBe("copying_parts");
    expect(fake.puts).toHaveLength(2);
  });

  it("the detector's events failing: a list all the same (energy alone)", async () => {
    fake.eventsFail = true;
    await runSourcePipeline(GATE, file);
    expect(useSourceStore.getState().status).toBe("copying_parts");
    expect(fake.puts).toHaveLength(2);
  });

  it("the AI switch's state is read from the plan store, as /plan reads it (D-595)", async () => {
    const { usePlanStore } = await import("../state/plan-store");
    usePlanStore.setState({ switchOn: false });
    fake.choice = { outcome: "rules", why: "off", plan: RULES_PLAN };
    await runSourcePipeline(GATE, file);
    expect(fake.directCalls).toEqual([{ switchOn: false }]);
    usePlanStore.setState({ switchOn: true });
  });

  it("no short could be made: the list is empty and shown so (shorts.empty), the stage shorts_ready", async () => {
    fake.check = () => ({ shorts: [], dropped: [{ index: 0, reason: "TooShort" }] });
    await runSourcePipeline(GATE, file);
    expect(useSourceStore.getState().status).toBe("shorts_ready");
    expect(fake.puts).toEqual([]);
    expect(fake.updates.at(-1)).toEqual({ stage: "shorts_ready" });
  });

  it("the source's profile unreadable: failed with Continue, which directs again without the file and ends in a list", async () => {
    fake.silenceFails = true;
    await runSourcePipeline(GATE, file);
    expect(useSourceStore.getState().status).toBe("failed");
    expect(useSourceStore.getState().failure?.code).toBe("E_STORAGE_IO");
    fake.silenceFails = false;
    await supported();
    const { continueSource } = await import("./continue-source");
    const before = fake.extractCalls;
    await continueSource();
    expect(fake.extractCalls).toBe(before);
    expect(useSourceStore.getState().status).toBe("copying_parts");
    expect(fake.puts).toHaveLength(2);
  });

  it("a cancel while directing removes the source, and nothing of the list is kept", async () => {
    const { useShortsStore } = await import("../state/shorts-store");
    await runSourcePipeline(GATE, file);
    expect(useShortsStore.getState().rows).toHaveLength(2);
    useSourceStore.setState({ status: "directing" });
    fake.removed.length = 0;
    await cancelSource();
    expect(useSourceStore.getState().status).toBe("cancelled");
    expect(fake.removed).toEqual(["s1"]);
    expect(useShortsStore.getState().rows).toEqual([]);
  });
});
