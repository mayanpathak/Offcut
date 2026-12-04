// @vitest-environment jsdom
// The long job (v6.1implementation §9.5, §11.3): the stages in order, a resume
// from transcribing without the file, extracting without the file asks for it,
// the pauses, the wake lock taken and let go, the tab's title, and a cancel
// that removes the source. V6.4 (P258): the directing stage after it, only
// for a job started at the gate with `director` on (D-600), and every failure
// kind of the stage ends in a usable list (BP §8A.4's exit line). (P259) The
// copying stage: the disk check, the file asked for, the same file, D-601.
// (P260) The preparing stage, with the queue faked (`prepare-shorts.test.ts`).

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
  // V6.4 (P259): the copying stage's fakes.
  remuxCalls: number;
  remuxFails: boolean;
  rowUpdates: { shortId: number; state?: string }[];
  removedRows: number[];
  // V6.4 (P260): the queue's fake.
  queue: "done" | "paused" | "stopped";
  queueCalls: number;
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
  remuxCalls: 0,
  remuxFails: false,
  rowUpdates: [] as { shortId: number; state?: string }[],
  removedRows: [] as number[],
  queue: "done",
  queueCalls: 0,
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
  // P266 (D-591): the line above "Make shorts from it".
  gateAllowance: (hash: string, duration: number) => {
    sent.allowanceAsked.push({ hash, duration });
    return Promise.resolve({ kind: "counted" });
  },
}));
vi.mock("./import-clip", () => ({ newClipId: () => `clip-${String(fake.puts.length)}` }));
vi.mock("../persistence/shorts-repo", () => ({
  removeBySource: () => Promise.resolve(),
  put: (row: { shortId: number; state: string }) => {
    fake.puts.push({ shortId: row.shortId, state: row.state });
    return Promise.resolve();
  },
  // V6.4 (P259): the rows the copying stage marks, and D-601's drop.
  updateState: (_id: string, shortId: number, change: { state?: string }) => {
    fake.rowUpdates.push({ shortId, ...change });
    return Promise.resolve(undefined);
  },
  removeRow: (_id: string, shortId: number) => {
    fake.removedRows.push(shortId);
    return Promise.resolve();
  },
  // V6.4 (P260): the rows a reload reads.
  listBySource: () => Promise.resolve([]),
}));
// V6.4 (P260): the queue, faked: how its pass ends (its own cases are prepare-shorts.test.ts').
vi.mock("./prepare-shorts", () => ({
  prepareShorts: () => {
    fake.queueCalls += 1;
    return Promise.resolve(fake.queue);
  },
  allowShorts: () => undefined,
  retryShort: () => Promise.resolve(true),
  shortsRunning: () => false,
}));
// V6.4 (P259): each short's record, written once its parts are copied.
vi.mock("../persistence/clips-repo", () => ({
  put: () => Promise.resolve(),
  hashPrefix: (f: Blob) => Promise.resolve(f.size === 8 ? "h" : "other"),
  toBytes: (n: number) => n,
  all: () => Promise.resolve([]),
  remove: () => Promise.resolve(),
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
      // V6.4 (P259): a part copied from the file in hand, or a file that can no longer be read.
      remuxRange: (p: { clipId: string; span: unknown }) => {
        fake.remuxCalls += 1;
        return Promise.resolve(fake.remuxFails ? { failed: "E_SOURCE_READ", detail: "Read" } : { file: { path: `clips/${p.clipId}/parts/0.mp4`, covers: p.span }, bytes: 4 });
      },
    },
    // V6.4 (P258): the Director's stateless entries.
    render: {
      sourceEvents: () => (fake.eventsFail ? Promise.reject(new Error("detector")) : Promise.resolve([])),
      shortsRequestOf: () => Promise.resolve({}),
      shortsFromRules: () => Promise.resolve(RULES_PLAN),
      validateShorts: (p: { plan: { source: { kind: string } } }) => Promise.resolve(fake.check(p.plan)),
      // V6.4 (P259): the copying stage's two stateless entries.
      planPartFiles: () => Promise.resolve([{ start: 0, end: 10_000 }]),
      shortClipInfo: () => Promise.resolve({ duration: 10_000 }),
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
  // V6.4 (P260): the newest source a reload reads (none unless a case says).
  newest: () => Promise.resolve(undefined),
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

// V6.4 (P266, D-592): what the Director's stages send.
const sent = vi.hoisted(() => ({ events: [] as { name: string; props?: Record<string, unknown> }[], allowanceAsked: [] as { hash: string; duration: number }[] }));
vi.mock("../analytics/client", () => ({ track: (event: { name: string; props?: Record<string, unknown> }) => sent.events.push(event) }));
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
    expect(useSourceStore.getState().status).toBe("shorts_ready");
    expect(fake.puts).toEqual([
      { shortId: 0, state: "queued" },
      { shortId: 1, state: "queued" },
    ]);
    expect(fake.updates).toContainEqual({ stage: "directed" });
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
    expect(useSourceStore.getState().status).toBe("shorts_ready");
    expect(fake.updates).toContainEqual({ direct: true });
  });

  it("a reload in directing resumes without the file, from the stored master", async () => {
    useSourceStore.setState({ status: "directing", transcript: null });
    await runSourcePipeline({ ...GATE, stage: "transcribed" }, undefined);
    expect(fake.extractCalls).toBe(0);
    expect(useSourceStore.getState().transcript).toBe(MASTER);
    expect(useSourceStore.getState().status).toBe("shorts_ready");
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
    expect(useSourceStore.getState().status).toBe("shorts_ready");
    expect(fake.puts.length).toBeGreaterThanOrEqual(1);
  });

  it("the Director's plan refused by the check: the rules' list instead", async () => {
    fake.check = (plan) => (plan.source.kind === "model" ? { refused: "Format" } : kept("rules"));
    await runSourcePipeline(GATE, file);
    expect(useSourceStore.getState().status).toBe("shorts_ready");
    expect(fake.puts).toHaveLength(2);
  });

  it("the detector's events failing: a list all the same (energy alone)", async () => {
    fake.eventsFail = true;
    await runSourcePipeline(GATE, file);
    expect(useSourceStore.getState().status).toBe("shorts_ready");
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
    expect(useSourceStore.getState().status).toBe("shorts_ready");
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

describe("run-source-pipeline, the copying stage (P259)", () => {
  const GATE = { ...RECORD, direct: true as const };

  beforeEach(async () => {
    fake.extract = { done: true, levelP95: -21 };
    fake.transcribe = { done: true, transcript: MASTER };
    fake.updates.length = 0;
    fake.director = true;
    fake.choice = { outcome: "model", plan: MODEL_PLAN, longVideosRemaining: 0 };
    fake.check = (plan) => kept(plan.source.kind);
    fake.puts.length = 0;
    fake.remuxCalls = 0;
    fake.remuxFails = false;
    fake.rowUpdates.length = 0;
    fake.removedRows.length = 0;
    useSourceStore.setState({ status: "extracting_audio", sourceId: "s1" as SourceId, paused: null, failure: null, transcript: null, differentFile: false });
    const { useCapabilityStore } = await import("../state/capability-store");
    useCapabilityStore.setState({ status: "supported" });
  });

  /** The free room the browser reports (`navigator.storage.estimate`); `undefined`: not known. */
  function freeRoom(bytes: number | undefined): void {
    Object.defineProperty(navigator, "storage", {
      configurable: true,
      value: bytes === undefined ? undefined : { estimate: () => Promise.resolve({ quota: bytes, usage: 0 }) },
    });
  }

  it("with the file in hand, every short's parts are copied, each row 'copied', the stage parts_copied, on to preparing", async () => {
    freeRoom(undefined);
    await runSourcePipeline(GATE, file);
    expect(fake.remuxCalls).toBe(2);
    expect(fake.rowUpdates).toEqual([
      { shortId: 0, state: "copied" },
      { shortId: 1, state: "copied" },
    ]);
    expect(fake.updates).toContainEqual({ stage: "parts_copied" });
    expect(useSourceStore.getState().status).toBe("shorts_ready");
  });

  it("D-593: too little room fails with B_STORAGE_LOW and the amount; Continue checks again and copies", async () => {
    freeRoom(1_000);
    await runSourcePipeline(GATE, file);
    expect(useSourceStore.getState().status).toBe("failed");
    expect(useSourceStore.getState().failure?.code).toBe("B_STORAGE_LOW");
    expect(Number(useSourceStore.getState().failure?.detail)).toBeGreaterThan(1_000);
    expect(fake.remuxCalls).toBe(0);
    freeRoom(undefined);
    const { continueSource } = await import("./continue-source");
    const { useShortsStore } = await import("../state/shorts-store");
    // The row Continue reads says where the job stood: its list made, not yet copied.
    const sources = await import("../persistence/sources-repo");
    vi.spyOn(sources, "get").mockResolvedValueOnce({ ...GATE, stage: "directed" });
    expect(useShortsStore.getState().rows).toHaveLength(2);
    await continueSource();
    expect(fake.remuxCalls).toBe(2);
    expect(useSourceStore.getState().status).toBe("shorts_ready");
  });

  it("a file that can no longer be read asks for it; the same file copies on (copy_again), another is refused", async () => {
    freeRoom(undefined);
    fake.remuxFails = true;
    await runSourcePipeline(GATE, file);
    expect(useSourceStore.getState().status).toBe("awaiting_file");
    expect(fake.rowUpdates).toEqual([]);
    const { dropSameFile } = await import("./continue-source");
    const sources = await import("../persistence/sources-repo");
    vi.spyOn(sources, "get").mockResolvedValue({ ...GATE, stage: "directed" });
    expect(await dropSameFile(new File([new Uint8Array(5)], "other.mp4"))).toBe("different");
    expect(useSourceStore.getState().differentFile).toBe(true);
    expect(useSourceStore.getState().status).toBe("awaiting_file");
    fake.remuxFails = false;
    const extracted = fake.extractCalls;
    expect(await dropSameFile(file)).toBe("continued");
    // The sound is not read again: the same file goes on copying.
    expect(fake.extractCalls).toBe(extracted);
    expect(useSourceStore.getState().status).toBe("shorts_ready");
    expect(fake.rowUpdates.map((u) => u.state)).toEqual(["copied", "copied"]);
    vi.mocked(sources.get).mockRestore();
  });

  it("after a reload (no file in hand) the file is asked for, and no part is copied", async () => {
    freeRoom(undefined);
    // A cancel lets go of the file this page held.
    useSourceStore.setState({ status: "copying_parts" });
    await cancelSource();
    useSourceStore.setState({ status: "copying_parts", sourceId: "s1" as SourceId, failure: null });
    await runSourcePipeline({ ...GATE, stage: "directed" }, undefined);
    expect(useSourceStore.getState().status).toBe("awaiting_file");
    expect(fake.remuxCalls).toBe(0);
  });

  it("D-601: 'Continue with the shorts already kept' drops the uncopied rows and goes on; not offered with none copied", async () => {
    const { useShortsStore } = await import("../state/shorts-store");
    const { continueWithKept } = await import("./continue-source");
    const sources = await import("../persistence/sources-repo");
    vi.spyOn(sources, "get").mockResolvedValue({ ...GATE, stage: "directed" });
    const row = (shortId: number, state: "queued" | "copied") =>
      ({ sourceId: "s1", shortId, clipId: `clip-${String(shortId)}`, state, kept: false, deleted: false, spec: { assembly: {} } }) as unknown as Parameters<
        ReturnType<typeof useShortsStore.getState>["putRow"]
      >[0];
    useShortsStore.getState().setRows("s1" as SourceId, [row(0, "queued"), row(1, "queued")]);
    useSourceStore.setState({ status: "awaiting_file" });
    expect(await continueWithKept()).toBe("ignored");
    expect(useSourceStore.getState().status).toBe("awaiting_file");
    useShortsStore.getState().setRows("s1" as SourceId, [row(0, "copied"), row(1, "queued"), row(2, "copied")]);
    expect(await continueWithKept()).toBe("continued");
    expect(fake.removedRows).toEqual([1]);
    expect(useShortsStore.getState().rows.map((r) => r.shortId)).toEqual([0, 2]);
    expect(fake.updates).toContainEqual({ stage: "parts_copied" });
    expect(useSourceStore.getState().status).toBe("shorts_ready");
    vi.mocked(sources.get).mockRestore();
  });
});

describe("run-source-pipeline, the preparing stage (P260)", () => {
  const GATE = { ...RECORD, direct: true as const };

  beforeEach(async () => {
    fake.extract = { done: true, levelP95: -21 };
    fake.transcribe = { done: true, transcript: MASTER };
    fake.updates.length = 0;
    fake.director = true;
    fake.choice = { outcome: "model", plan: MODEL_PLAN, longVideosRemaining: 0 };
    fake.check = (plan) => kept(plan.source.kind);
    fake.puts.length = 0;
    fake.remuxFails = false;
    fake.queue = "done";
    fake.queueCalls = 0;
    fake.held = 0;
    fake.released = 0;
    useSourceStore.setState({ status: "extracting_audio", sourceId: "s1" as SourceId, paused: null, failure: null, transcript: null, differentFile: false });
    const { useCapabilityStore } = await import("../state/capability-store");
    useCapabilityStore.setState({ status: "supported" });
  });

  it("after copying, the queue prepares the shorts; with none left the stage shorts_ready, the screen let go of", async () => {
    await runSourcePipeline(GATE, file);
    expect(fake.queueCalls).toBe(1);
    expect(fake.updates.at(-1)).toEqual({ stage: "shorts_ready" });
    expect(useSourceStore.getState().status).toBe("shorts_ready");
    expect(fake.released).toBeGreaterThanOrEqual(1);
  });

  it("F-5 A: a queue paused (a short open) leaves the source preparing and lets go of the screen; resumeShorts goes on", async () => {
    fake.queue = "paused";
    await runSourcePipeline(GATE, file);
    expect(useSourceStore.getState().status).toBe("preparing_shorts");
    expect(fake.updates).not.toContainEqual({ stage: "shorts_ready" });
    const held = fake.held;
    expect(fake.released).toBeGreaterThanOrEqual(1);
    fake.queue = "done";
    const { resumeShorts } = await import("./run-source-pipeline");
    await resumeShorts();
    expect(fake.queueCalls).toBe(2);
    expect(fake.held).toBe(held + 1);
    expect(useSourceStore.getState().status).toBe("shorts_ready");
  });

  it("a reload in parts_copied prepares at once, without the file (restoreDirected sends restore_preparing, then runs the job)", async () => {
    useSourceStore.setState({ status: "preparing_shorts" });
    const extracted = fake.extractCalls;
    const copied = fake.remuxCalls;
    await runSourcePipeline({ ...GATE, stage: "parts_copied" }, undefined);
    expect(fake.queueCalls).toBe(1);
    expect(fake.extractCalls).toBe(extracted);
    expect(fake.remuxCalls).toBe(copied);
    expect(useSourceStore.getState().status).toBe("shorts_ready");
  });

  it("a finished list shown again after a reload goes on with what its shorts are owed of framing (upgradeShorts, V6.5 P287)", async () => {
    const framing = await import("./frame-existing");
    const finish = vi.spyOn(framing, "finishFraming").mockResolvedValue(undefined);
    const { upgradeShorts } = await import("./run-source-pipeline");
    const prepared = fake.queueCalls;
    upgradeShorts(GATE.sourceId);
    expect(finish).toHaveBeenCalledTimes(1);
    expect(finish.mock.calls[0]?.[0]).toBe(GATE.sourceId);
    expect(finish.mock.calls[0]?.[1]).toBeInstanceOf(AbortSignal);
    expect(finish.mock.calls[0]?.[1].aborted).toBe(false);
    // Nothing is prepared again: the list is finished.
    expect(fake.queueCalls).toBe(prepared);
    finish.mockRestore();
  });

  it("Try again once the list is ready prepares again, the source staying shorts_ready", async () => {
    await runSourcePipeline(GATE, file);
    const { retryShortAt } = await import("./run-source-pipeline");
    await retryShortAt(0);
    expect(fake.queueCalls).toBe(2);
    expect(useSourceStore.getState().status).toBe("shorts_ready");
  });

  it("a cancel while preparing removes the source, and nothing of the list is kept", async () => {
    fake.queue = "paused";
    await runSourcePipeline(GATE, file);
    fake.removed.length = 0;
    await cancelSource();
    expect(useSourceStore.getState().status).toBe("cancelled");
    expect(fake.removed).toEqual(["s1"]);
  });
});

describe("run-source-pipeline, the Director's stage timings (P266, D-592, TS §53.5)", () => {
  const GATE = { ...RECORD, direct: true as const };
  const timings = () => sent.events.filter((e) => e.name === "source_stage_timing").map((e) => [e.props?.stage, e.props?.resumed, typeof e.props?.ms_bucket]);

  beforeEach(async () => {
    fake.extract = { done: true, levelP95: -21 };
    fake.transcribe = { done: true, transcript: MASTER };
    fake.updates.length = 0;
    fake.director = true;
    fake.choice = { outcome: "model", plan: MODEL_PLAN, longVideosRemaining: 0 };
    fake.check = (plan) => kept(plan.source.kind);
    fake.puts.length = 0;
    fake.remuxCalls = 0;
    fake.remuxFails = false;
    fake.rowUpdates.length = 0;
    fake.removedRows.length = 0;
    sent.events.length = 0;
    Object.defineProperty(navigator, "storage", { configurable: true, value: undefined });
    useSourceStore.setState({ status: "extracting_audio", sourceId: "s1" as SourceId, paused: null, failure: null, transcript: null, differentFile: false });
    const { useCapabilityStore } = await import("../state/capability-store");
    useCapabilityStore.setState({ status: "supported" });
  });

  it("a job from the gate: directing, then copying, each once, not resumed; and the Director's result", async () => {
    await runSourcePipeline(GATE, file);
    expect(timings()).toEqual([
      ["directing", false, "string"],
      ["copying_parts", false, "string"],
    ]);
    expect(sent.events.map((e) => e.name)).toContain("director_result");
  });

  it("a reload in directing: the directing timing says resumed", async () => {
    useSourceStore.setState({ status: "directing", transcript: null });
    await runSourcePipeline({ ...GATE, stage: "transcribed" }, undefined);
    expect(timings()[0]).toEqual(["directing", true, "string"]);
  });

  it("without the flag: no Director event at all, as V6.1", async () => {
    fake.director = false;
    await runSourcePipeline(GATE, file);
    expect(sent.events.filter((e) => e.name === "source_stage_timing" || e.name === "director_result")).toEqual([]);
  });
});

describe("the line above 'Make shorts from it' (P266, D-591, D-600; B7 Q3)", () => {
  beforeEach(async () => {
    fake.director = true;
    sent.allowanceAsked.length = 0;
    const { useCapabilityStore } = await import("../state/capability-store");
    useCapabilityStore.setState({ status: "supported" });
    useSourceStore.setState({ status: "transcribed", sourceId: "s1" as SourceId, transcript: MASTER, allowance: null });
  });

  it("read once for the transcribed source, with its hash and length, and shown; the click clears it", async () => {
    const { readMakeShortsAllowance, makeShortsFrom } = await import("./continue-source");
    await readMakeShortsAllowance();
    await readMakeShortsAllowance();
    expect(sent.allowanceAsked).toEqual([{ hash: RECORD.sourceHashPrefix, duration: RECORD.sourceInfo.duration }]);
    expect(useSourceStore.getState().allowance).toEqual({ kind: "counted" });
    await makeShortsFrom();
    expect(useSourceStore.getState().allowance).toBeNull();
  });

  it("without director, or not transcribed: no read", async () => {
    const { readMakeShortsAllowance } = await import("./continue-source");
    fake.director = false;
    await readMakeShortsAllowance();
    fake.director = true;
    useSourceStore.setState({ status: "directing" });
    await readMakeShortsAllowance();
    expect(sent.allowanceAsked).toEqual([]);
  });
});

describe("DC-24: the development hook directorOff (P267)", () => {
  const GATE = { ...RECORD, direct: true as const };

  beforeEach(() => {
    const kept = new Map<string, string>();
    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => kept.set(key, value),
    });
    fake.extract = { done: true, levelP95: -21 };
    fake.transcribe = { done: true, transcript: MASTER };
    fake.updates.length = 0;
    fake.director = true;
    fake.directCalls.length = 0;
    fake.puts.length = 0;
    useSourceStore.setState({ status: "extracting_audio", sourceId: "s1" as SourceId, paused: null, failure: null, transcript: null });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("a gate job of a director build ends at transcribed as V6.1's, and never directs, once the hook was called", async () => {
    const { directorOff } = await import("./dev-faults");
    const { directs } = await import("./run-source-pipeline");
    expect(directs(GATE)).toBe(true);
    await directorOff();
    expect(directs(GATE)).toBe(false);
    await runSourcePipeline(GATE, file);
    expect(useSourceStore.getState().status).toBe("transcribed");
    expect(fake.directCalls).toEqual([]);
    expect(fake.puts).toEqual([]);
  });

  it("the mark is the tab's session's, not the page's memory: a key written before a reload holds after it", async () => {
    const { DIRECTOR_OFF_KEY } = await import("../state/plan-store");
    const { directs } = await import("./run-source-pipeline");
    // What a reload keeps: the session's storage, with nothing of the page's memory.
    sessionStorage.setItem(DIRECTOR_OFF_KEY, "1");
    expect(directs(GATE)).toBe(false);
  });

  it("storage that cannot be read is no hook: the job directs as it would", async () => {
    vi.stubGlobal("sessionStorage", {
      getItem: () => {
        throw new DOMException("denied", "SecurityError");
      },
    });
    const { directs } = await import("./run-source-pipeline");
    expect(directs(GATE)).toBe(true);
  });
});
