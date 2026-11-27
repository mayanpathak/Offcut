// V6.4 (D-583, D-598, P260): `prepareCopied`, a short whose parts are copied
// made ready from its record and part files, with fake workers: the master
// from the sources store for a long source's short (no source clip), nothing
// copied and the source not read, and a background run that sends no clip
// event (`stage_timing`, `clip_rejected`, `client_error`) and hands
// `background` to steps 11 to 14. Without the option, today's events.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ClipInfo, PartFile, Transcript } from "../gen/domain";
import * as clipStore from "../state/clip-store";
import type { PartRead } from "../workers/protocol";

const m = vi.hoisted(() => {
  const calls: string[] = [];
  const events: { name: string }[] = [];
  const answers = new Map<string, () => Promise<unknown>>();
  const processPrepared = vi.fn<(...args: unknown[]) => Promise<void>>(() => {
    calls.push("processPrepared");
    clipStore.ready({ transcript: {}, prosody: {}, events: [], timeMap: {}, prog48: new Float32Array(1) } as never);
    return Promise.resolve();
  });
  const record = {
    clipId: "short-1",
    clipInfo: { duration: 10_000 },
    short: {
      sourceKey: "s1",
      sourceInfo: { duration: 600_000 },
      assembly: { source_duration: 600_000, parts: [{ src: { start: 10_000, end: 20_000 }, role: "body" }] },
      partFiles: [{ covers: { start: 9_000, end: 21_000 }, starts_at: 9_000, path: "clips/short-1/parts/0.mp4" }],
    },
  } as Record<string, unknown>;
  return { calls, events, answers, processPrepared, record };
});

vi.mock("../workers/pool", async () => {
  const rpc = await vi.importActual<typeof import("../workers/rpc")>("../workers/rpc");
  return {
    pool: {
      media: {
        partAudio: (p: unknown) => methodOf("media.partAudio")(p),
        rebaseTranscript: (p: unknown) => methodOf("media.rebaseTranscript")(p),
        remuxRange: (p: unknown) => methodOf("media.remuxRange")(p),
      },
      audio: {
        concatParts: (p: unknown) => methodOf("audio.concatParts")(p),
        runChain: (p: unknown) => methodOf("audio.runChain")(p),
        notify: (name: string) => m.calls.push(`audio.notify:${name}`),
      },
      render: { closeSession: (p: unknown) => methodOf("render.closeSession")(p) },
      cancel: () => Promise.resolve("idle"),
    },
    WorkerCallError: rpc.WorkerCallError,
    whenFree: <T>(call: () => Promise<T>) => call(),
  };
});
/** The fake worker method by name (the hoisted table above). */
function methodOf(name: string): (p?: unknown) => Promise<unknown> {
  return (p?: unknown) => {
    m.calls.push(name);
    const answer = m.answers.get(name);
    if (answer !== undefined) {
      return answer();
    }
    if (name === "media.partAudio") {
      const { reads } = p as { reads: PartRead[] };
      return Promise.resolve({ pcm48: reads.map((r) => new Float32Array((r.toMs - r.fromMs) * 48)) });
    }
    if (name === "audio.concatParts") {
      return Promise.resolve({ pcm48: new Float32Array(10_000 * 48) });
    }
    return Promise.resolve(undefined);
  };
}
vi.mock("../analytics/client", () => ({ track: (event: { name: string }) => m.events.push(event) }));
vi.mock("../persistence/clips-repo", () => ({ get: () => Promise.resolve(m.record) }));
vi.mock("../persistence/sources-repo", () => ({
  newest: () => Promise.resolve({ sourceId: "s1" }),
  getMaster: (id: string) => {
    m.calls.push(`sources.getMaster:${id}`);
    return Promise.resolve({ words: [] });
  },
}));
vi.mock("../persistence/transcript-repo", () => ({
  get: (id: string) => {
    m.calls.push(`transcriptRepo.get:${id}`);
    return Promise.resolve(undefined);
  },
}));
vi.mock("../persistence/opfs", () => ({
  remove: () => Promise.resolve(),
  paths: { clipDir: (id: string) => `clips/${id}` },
  OpfsError: class OpfsError extends Error {},
}));
vi.mock("./import-clip", () => ({ newClipId: () => "short-2" }));
vi.mock("../models/model-manager", () => ({
  ensureReady: () => Promise.resolve(),
  cacheInfo: () => Promise.resolve({ modelId: "model", modelVersion: "1", bytes: 0 }),
  ModelFailure: class ModelFailure extends Error {},
}));
vi.mock("./pipeline-steps", async () => {
  const actual = await vi.importActual<typeof import("./pipeline-steps")>("./pipeline-steps");
  return { ...actual, processPrepared: m.processPrepared };
});

const { prepareCopied } = await import("./prepare-short");
const { WorkerCallError } = await vi.importActual<typeof import("../workers/rpc")>("../workers/rpc");

const SHORT = ({ clipId: "short-1" } as unknown as { clipId: NonNullable<clipStore.ClipState["clipId"]> }).clipId;
const words = (n: number) => ({ words: Array.from({ length: n }, (_, i) => ({ text: `w${String(i)}` })), sentences: [] }) as unknown as Transcript;

function idle(): void {
  clipStore.useClipStore.setState(clipStore.useClipStore.getInitialState(), true);
}

beforeEach(() => {
  m.calls.length = 0;
  m.events.length = 0;
  m.answers.clear();
  m.answers.set("media.rebaseTranscript", () => Promise.resolve(words(12)));
  m.answers.set("audio.runChain", () => Promise.resolve({ loudness: -14 }));
  m.processPrepared.mockClear();
  idle();
  clipStore.begin(SHORT, "user");
});

afterEach(() => {
  idle();
});

describe("prepareCopied (D-583)", () => {
  it("a long source's short: the master from the sources store, nothing copied, the source not read", async () => {
    expect(await prepareCopied(SHORT, { background: true })).toEqual({ kind: "ready" });
    expect(m.calls).toContain("sources.getMaster:s1");
    expect(m.calls.some((c) => c.startsWith("transcriptRepo.get"))).toBe(false);
    expect(m.calls).not.toContain("media.remuxRange");
    expect(m.calls.indexOf("media.partAudio")).toBeLessThan(m.calls.indexOf("processPrepared"));
    expect(clipStore.useClipStore.getState().short).toBe(true);
  });

  it("D-598: in the background, no clip event, and steps 11 to 14 are told so", async () => {
    await prepareCopied(SHORT, { background: true });
    expect(m.events).toEqual([]);
    const args = m.processPrepared.mock.calls[0] ?? [];
    expect(args[4]).toEqual({ background: true });
    const prepared = args[1] as { clipInfo: ClipInfo; short: { partFiles: PartFile[] } };
    expect(prepared.clipInfo.duration).toBe(10_000);
    expect(prepared.short.partFiles.map((f) => f.covers.start)).toEqual([9_000]);
  });

  it("without the option, today's events (the chain's stage_timing) and four arguments", async () => {
    await prepareCopied(SHORT);
    expect(m.events.map((e) => e.name)).toEqual(["stage_timing"]);
    expect(m.processPrepared.mock.calls[0]).toHaveLength(4);
  });

  it("a failure is the short's, with its code, and no client_error in the background", async () => {
    m.answers.set("audio.runChain", () => Promise.reject(new WorkerCallError({ code: "E_DSP", stage: "audio_chain", retryable: true })));
    expect(await prepareCopied(SHORT, { background: true })).toEqual({ kind: "failed", code: "E_DSP" });
    expect(m.events).toEqual([]);
    expect(m.calls).toContain("audio.notify:release");
  });

  it("too few words: rejected, and no clip_rejected in the background", async () => {
    m.answers.set("media.rebaseTranscript", () => Promise.resolve(words(1)));
    expect(await prepareCopied(SHORT, { background: true })).toEqual({ kind: "rejected" });
    expect(m.events).toEqual([]);
  });

  it("refuses a clip that is not the one in work", async () => {
    idle();
    await expect(prepareCopied(SHORT)).rejects.toThrow("not the clip in work");
  });
});
