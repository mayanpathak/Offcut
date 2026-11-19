// V6.3 (§12.5, D-513, D-546, P233): a short made from a fixed `Assembly`,
// with fake workers: the part copies, the covered ranges each file is read
// over, the short's exact length, the voice chain run here before steps 11
// to 14, and a chain failure or too few words stopping it there.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Assembly, ClipId, ClipInfo, Part, PartFile, SourceInfo, SourceSpan, Transcript } from "../gen/domain";
import * as clipStore from "../state/clip-store";
import type { PartPcm, PartRead } from "../workers/protocol";
import { coveredReads, JOIN_XFADE_MS, partPcmOf, prepareShort, regionsOf, restartShort } from "./prepare-short";
import { runPipeline } from "./run-pipeline";

const m = vi.hoisted(() => {
  const calls: string[] = [];
  const answers = new Map<string, (params: unknown) => Promise<unknown>>();
  const params = new Map<string, unknown[]>();
  const events: { name: string; props?: unknown }[] = [];
  const method =
    (name: string) =>
    (p?: unknown): Promise<unknown> => {
      calls.push(name);
      params.set(name, [...(params.get(name) ?? []), p]);
      const answer = answers.get(name);
      return answer === undefined ? Promise.resolve(undefined) : answer(p);
    };
  const pool = {
    media: {
      remuxRange: method("media.remuxRange"),
      partAudio: method("media.partAudio"),
      rebaseTranscript: method("media.rebaseTranscript"),
    },
    audio: {
      concatParts: method("audio.concatParts"),
      runChain: method("audio.runChain"),
      notify: (name: string) => calls.push(`audio.notify:${name}`),
    },
    render: {
      shortClipInfo: method("render.shortClipInfo"),
      planPartFiles: method("render.planPartFiles"),
      closeSession: method("render.closeSession"),
    },
    cancel: () => Promise.resolve("idle"),
    restartWorker: () => undefined,
    onCrash: () => undefined,
  };
  const processPrepared = vi.fn<(...args: unknown[]) => Promise<void>>(() => {
    calls.push("processPrepared");
    return Promise.resolve();
  });
  return { calls, answers, params, events, pool, processPrepared };
});

vi.mock("../workers/pool", async () => {
  const rpc = await vi.importActual<typeof import("../workers/rpc")>("../workers/rpc");
  return { pool: m.pool, WorkerCallError: rpc.WorkerCallError, whenFree: <T>(call: () => Promise<T>) => call() };
});
vi.mock("../analytics/client", () => ({
  track: (event: { name: string; props?: unknown }) => m.events.push(event),
}));
vi.mock("../persistence/opfs", () => ({
  remove: (path: string) => {
    m.calls.push(`opfs.remove:${path}`);
    return Promise.resolve();
  },
  paths: { clipDir: (id: string) => `clips/${id}` },
  OpfsError: class OpfsError extends Error {
    kind = "io";
  },
}));
vi.mock("./import-clip", () => ({ newClipId: () => "short-1" }));
// `run-pipeline.ts` is imported for its Retry of a short; it never reaches the model.
vi.mock("../models/model-manager", () => ({
  ensureReady: () => Promise.resolve(),
  cacheInfo: () => Promise.resolve({ modelId: "model", modelVersion: "1", bytes: 0 }),
  ModelFailure: class ModelFailure extends Error {},
}));
// V6.3 (P234): the short's record, and the master a restart reads.
vi.mock("../persistence/clips-repo", () => ({
  put: (record: unknown) => {
    m.calls.push("clipsRepo.put");
    m.params.set("clipsRepo.put", [record]);
    return Promise.resolve();
  },
  get: () => Promise.resolve(m.params.get("clipsRepo.put")?.[0]),
  hashPrefix: () => Promise.resolve("source-hash"),
  toBytes: (n: number) => n,
}));
vi.mock("../persistence/transcript-repo", () => ({
  get: (id: string) => {
    m.calls.push(`transcriptRepo.get:${id}`);
    return Promise.resolve({ transcript: words(40) });
  },
}));
vi.mock("./pipeline-steps", async () => {
  const actual = await vi.importActual<typeof import("./pipeline-steps")>("./pipeline-steps");
  return { ...actual, processPrepared: m.processPrepared };
});

const { WorkerCallError } = await vi.importActual<typeof import("../workers/rpc")>("../workers/rpc");

const SHORT = "short-1" as unknown as NonNullable<clipStore.ClipState["clipId"]>;
const SOURCE_DURATION = 60_000;
const span = (start: number, end: number) => ({ start, end }) as unknown as SourceSpan;
const part = (start: number, end: number): Part => ({ src: span(start, end), role: "body" });
/** Three parts out of order; the two near 8-20 s share a part file. */
const PARTS = [part(40_000, 48_000), part(8_000, 16_000), part(16_010, 20_000)];
const ASSEMBLY = { source_duration: SOURCE_DURATION, parts: PARTS } as unknown as Assembly;
const DURATION = 8_000 + 8_000 + 3_990;
/** What `planPartFiles` answers: the spans widened by the copy handle, merged, ascending. */
const SPANS = [span(7_000, 21_000), span(39_000, 49_000)];
const fileOf = (s: SourceSpan, n: number): PartFile => ({
  covers: s,
  starts_at: s.start,
  path: `clips/short-1/parts/${String(n)}.mp4`,
});
const words = (n: number) => ({ words: Array.from({ length: n }, (_, i) => ({ text: `w${String(i)}` })), sentences: [] }) as unknown as Transcript;

/** Answers every worker call as a working short would. */
function script(o: { words?: number; chain?: () => Promise<unknown> } = {}) {
  m.answers.set("render.shortClipInfo", () => Promise.resolve({ duration: DURATION } as unknown as ClipInfo));
  m.answers.set("render.planPartFiles", () => Promise.resolve(SPANS));
  m.answers.set("media.remuxRange", (p) => {
    const { span: s, part: n } = p as { span: SourceSpan; part: number };
    return Promise.resolve({ file: fileOf(s, n), bytes: 1_000 });
  });
  // Each sample says where it is on the source: its index at 48 kHz.
  m.answers.set("media.partAudio", (p) => {
    const { reads } = p as { reads: PartRead[] };
    return Promise.resolve({
      pcm48: reads.map((r) => Float32Array.from({ length: (r.toMs - r.fromMs) * 48 }, (_, i) => r.fromMs * 48 + i)),
    });
  });
  m.answers.set("audio.concatParts", (p) => {
    const { parts } = p as { parts: PartPcm[] };
    const bodies = parts.map((x) => x.pcm48.subarray(x.head, x.head + x.body));
    const out = new Float32Array(bodies.reduce((n, b) => n + b.length, 0));
    let at = 0;
    for (const b of bodies) {
      out.set(b, at);
      at += b.length;
    }
    return Promise.resolve({ pcm48: out });
  });
  m.answers.set("media.rebaseTranscript", () => Promise.resolve(words(o.words ?? 12)));
  m.answers.set("audio.runChain", o.chain ?? (() => Promise.resolve({ loudness: -14 })));
}

/** The clip store back to idle, from wherever a case left it. */
function idle(): void {
  clipStore.useClipStore.setState(clipStore.useClipStore.getInitialState(), true);
}

const input = () => ({
  clipId: SHORT,
  sourceKey: "clip-0",
  sourceClip: "clip-0" as unknown as NonNullable<clipStore.ClipState["clipId"]>,
  source: new Blob([new Uint8Array(4)]),
  sourceInfo: { duration: SOURCE_DURATION } as unknown as SourceInfo,
  master: words(40),
  assembly: ASSEMBLY,
});

describe("prepareShort (§12.5)", () => {
  beforeEach(() => {
    m.calls.length = 0;
    m.answers.clear();
    m.params.clear();
    m.events.length = 0;
    m.processPrepared.mockClear();
    idle();
    clipStore.begin(SHORT, "user");
  });

  afterEach(() => {
    idle();
  });

  it("copies one part file per span, with no handle beyond the planned one, into the short's own files", async () => {
    script();
    await prepareShort(input());
    const copies = m.params.get("media.remuxRange") as { span: SourceSpan; handle: number; clipId: ClipId; part: number }[];
    expect(copies).toEqual([
      expect.objectContaining({ span: SPANS[0], handle: 0, clipId: SHORT, part: 0 }),
      expect.objectContaining({ span: SPANS[1], handle: 0, clipId: SHORT, part: 1 }),
    ]);
  });

  it("reads each file over the covered ranges: two parts of one file in one read, half a join fade either side", async () => {
    script();
    await prepareShort(input());
    const [asked] = m.params.get("media.partAudio") as { reads: PartRead[] }[];
    const half = JOIN_XFADE_MS / 2;
    // File 1 holds the first part in play order; file 0 the two that touch, merged.
    expect(asked?.reads).toEqual([
      { path: "clips/short-1/parts/1.mp4", startsAt: 39_000, fromMs: 40_000 - half, toMs: 48_000 + half },
      { path: "clips/short-1/parts/0.mp4", startsAt: 7_000, fromMs: 8_000 - half, toMs: 20_000 + half },
    ]);
  });

  it("joins the bodies in play order with their heads and tails, exactly as long as the short", async () => {
    script();
    await prepareShort(input());
    const [joined] = m.params.get("audio.concatParts") as { parts: PartPcm[]; xfade: number }[];
    expect(joined?.xfade).toBe(JOIN_XFADE_MS);
    const shape = joined?.parts.map((p) => ({ head: p.head, body: p.body, tail: p.tail, first: p.pcm48[p.head] }));
    expect(shape).toEqual([
      { head: 720, body: 8_000 * 48, tail: 720, first: 40_000 * 48 },
      { head: 720, body: 8_000 * 48, tail: 720, first: 8_000 * 48 },
      { head: 720, body: 3_990 * 48, tail: 720, first: 16_010 * 48 },
    ]);
    const [chain] = m.params.get("audio.runChain") as { pcm48: Float32Array }[];
    expect(chain?.pcm48.length).toBe(DURATION * 48);
  });

  it("runs the voice chain on the short before steps 11 to 14, which get the rebased words and the part files", async () => {
    script();
    await prepareShort(input());
    expect(m.calls.indexOf("audio.runChain")).toBeLessThan(m.calls.indexOf("processPrepared"));
    expect(m.calls.indexOf("media.rebaseTranscript")).toBeLessThan(m.calls.indexOf("processPrepared"));
    const [clipId, prepared] = m.processPrepared.mock.calls[0] ?? [];
    expect(clipId).toBe(SHORT);
    expect(prepared).toMatchObject({
      transcript: words(12),
      clipInfo: { duration: DURATION },
      short: { assembly: ASSEMBLY, partFiles: [fileOf(SPANS[0] ?? span(0, 0), 0), fileOf(SPANS[1] ?? span(0, 0), 1)] },
    });
    expect(clipStore.useClipStore.getState().status).toBe("processing");
  });

  it("a chain that fails stops the short before steps 11 to 14, and the failure is the clip's", async () => {
    script({
      chain: () => Promise.reject(new WorkerCallError({ code: "E_DSP", stage: "audio_chain", retryable: false })),
    });
    await prepareShort(input());
    expect(m.processPrepared).not.toHaveBeenCalled();
    const state = clipStore.useClipStore.getState();
    expect(state.status).toBe("failed");
    expect(state.failure?.code).toBe("E_DSP");
    expect(m.calls).toContain("audio.notify:release");
  });

  it("too few words on the rebased transcript: rejected once the chain settled, and the short's files go", async () => {
    script({ words: 2 });
    await prepareShort(input());
    expect(m.processPrepared).not.toHaveBeenCalled();
    expect(clipStore.useClipStore.getState().status).toBe("rejected");
    expect(m.calls).toContain("opfs.remove:clips/short-1");
    expect(m.events).toContainEqual({ name: "clip_rejected", props: { reject_reason: "REJECT_NO_SPEECH" } });
  });

  it("a source that cannot be read fails the short before any sound is decoded", async () => {
    script();
    m.answers.set("media.remuxRange", () => Promise.resolve({ failed: "E_SOURCE_READ", detail: "Read" }));
    await prepareShort(input());
    expect(m.calls).not.toContain("media.partAudio");
    expect(clipStore.useClipStore.getState().failure?.code).toBe("E_STORAGE_IO");
  });
});

describe("the covered ranges (D-513)", () => {
  const files = [fileOf(span(0, 12_000), 0), fileOf(span(50_000, 60_000), 1)];

  it("a part at the source's start or end is read to the edge, not past it", () => {
    const assembly = { source_duration: 60_000, parts: [part(0, 5_000), part(55_000, 60_000)] } as unknown as Assembly;
    expect(regionsOf(assembly, files).map((r) => [r.fromMs, r.toMs])).toEqual([
      [0, 5_015],
      [54_985, 60_000],
    ]);
  });

  it("regions of one file that overlap or touch are one read; apart, two", () => {
    const assembly = {
      source_duration: 60_000,
      parts: [part(1_000, 2_000), part(2_030, 3_000), part(6_000, 7_000)],
    } as unknown as Assembly;
    const reads = coveredReads(regionsOf(assembly, files));
    expect(reads.map((r) => [r.fromMs, r.toMs])).toEqual([
      [985, 3_015],
      [5_985, 7_015],
    ]);
  });

  it("each part is cut from its read at its own place", () => {
    const assembly = { source_duration: 60_000, parts: [part(2_030, 3_000), part(1_000, 2_000)] } as unknown as Assembly;
    const regions = regionsOf(assembly, files);
    const reads = coveredReads(regions);
    const pcm = reads.map((r) => Float32Array.from({ length: (r.toMs - r.fromMs) * 48 }, (_, i) => r.fromMs * 48 + i));
    const parts = partPcmOf(regions, reads, pcm);
    expect(parts.map((p) => [p.pcm48[0], p.pcm48[p.head]])).toEqual([
      [2_015 * 48, 2_030 * 48],
      [985 * 48, 1_000 * 48],
    ]);
  });

  it("a part no file covers is the app's own fault", () => {
    const assembly = { source_duration: 60_000, parts: [part(20_000, 21_000)] } as unknown as Assembly;
    expect(() => regionsOf(assembly, files)).toThrow();
  });
});

describe("the short's record and its restart (§12.6, P234)", () => {
  beforeEach(() => {
    m.calls.length = 0;
    m.answers.clear();
    m.params.clear();
    m.events.length = 0;
    m.processPrepared.mockClear();
    idle();
    clipStore.begin(SHORT, "user");
  });

  afterEach(() => {
    idle();
  });

  it("the record holds the short: its source's prefix, its parts, its files; read back, it is the same", async () => {
    script();
    await prepareShort(input());
    const [record] = m.params.get("clipsRepo.put") as Record<string, unknown>[];
    expect(record).toMatchObject({
      clipId: SHORT,
      clipInfo: { duration: DURATION },
      sourceBytes: 2_000,
      sourceHashPrefix: "source-hash",
      short: {
        sourceKey: "clip-0",
        sourceClip: "clip-0",
        sourceInfo: { duration: SOURCE_DURATION },
        assembly: ASSEMBLY,
        partFiles: [fileOf(SPANS[0] ?? span(0, 0), 0), fileOf(SPANS[1] ?? span(0, 0), 1)],
      },
    });
    // As IndexedDB stores it: a structured clone, nothing lost.
    expect(structuredClone(record)).toEqual(record);
    // Written before any sound is decoded: a run that fails after it can start again.
    expect(m.calls.indexOf("clipsRepo.put")).toBeLessThan(m.calls.indexOf("media.partAudio"));
    expect(clipStore.useClipStore.getState().short).toBe(true);
  });

  it("a failed short starts again from its record and files: nothing copied, the source's transcript rebased again", async () => {
    script({ chain: () => Promise.reject(new WorkerCallError({ code: "E_DSP", stage: "audio_chain", retryable: true })) });
    await prepareShort(input());
    expect(clipStore.useClipStore.getState().status).toBe("failed");
    m.calls.length = 0;
    script();
    await restartShort(SHORT);
    expect(m.calls).not.toContain("media.remuxRange");
    expect(m.calls).not.toContain("render.shortClipInfo");
    expect(m.calls).toContain("transcriptRepo.get:clip-0");
    const [, prepared] = m.processPrepared.mock.calls[0] ?? [];
    expect(prepared).toMatchObject({ short: { assembly: ASSEMBLY, partFiles: [fileOf(SPANS[0] ?? span(0, 0), 0), fileOf(SPANS[1] ?? span(0, 0), 1)] } });
    expect(clipStore.useClipStore.getState().short).toBe(true);
  });

  it("Retry of a short (runPipeline) goes to its restart, never to a source file of its own", async () => {
    script({ chain: () => Promise.reject(new WorkerCallError({ code: "E_DSP", stage: "audio_chain", retryable: true })) });
    await prepareShort(input());
    m.calls.length = 0;
    script();
    await runPipeline(SHORT);
    expect(m.calls).not.toContain("media.extractAudio");
    expect(m.calls).toContain("media.partAudio");
    expect(m.processPrepared).toHaveBeenCalledTimes(1);
  });
});
