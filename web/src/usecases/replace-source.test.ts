// @vitest-environment jsdom
// V6.4: a new long video replaces the old one's shorts only after the gate
// says so, and a cancelled source takes its shorts with it (v6.4implementation
// §11.3, D-581, F-11; D-415's "nothing of it is left"). The repositories, OPFS
// and the workers are fakes that log each call; `source-shorts.ts`,
// `import-source.ts`, `run-source-pipeline.ts`, `cancel-job.ts` and the stores
// are the real ones. Without a short, the source paths make today's calls,
// after one read of the clip records.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SourceInfo } from "../gen/domain";

const dev = vi.hoisted(() => ({
  calls: [] as string[],
  clips: new Map<string, { clipId: string; short?: { sourceKey: string } }>(),
  newest: undefined as { sourceId: string; createdAt: number } | undefined,
}));

function log(call: string): Promise<void> {
  dev.calls.push(call);
  return Promise.resolve();
}

vi.mock("../config/features", () => ({ FEATURES: { cloud_transcribe: true, long_video: true, high_res: false, opus_audio: false } }));
vi.mock("../analytics/client", () => ({ track: () => undefined }));
vi.mock("../state/cloud-store", () => ({ settledAvailability: () => Promise.resolve("available") }));
vi.mock("../platform/wake-lock", () => ({ holdAwake: () => ({ release: () => undefined }), showProgressInTitle: () => undefined }));
// The directing stage is P258's and has its own tests; these paths never reach it.
vi.mock("./direct-source", () => ({ directSource: () => Promise.resolve({ kind: "stopped" }) }));
vi.mock("./transcribe-source", () => ({ transcribeSourceWindows: () => Promise.resolve({ cancelled: true }), windowCount: () => 1 }));
vi.mock("../workers/pool", () => ({
  pool: {
    media: {
      routeFile: () => Promise.resolve({ long: { duration: 1_500_000 } }),
      extractSourcePcm16: () => Promise.resolve({ cancelled: true }),
    },
    render: { previewPause: () => log("render.previewPause"), closeSession: () => log("render.closeSession") },
    cancel: () => Promise.resolve(),
  },
  WorkerCallError: class extends Error {},
}));
vi.mock("../persistence/clips-repo", () => ({
  hashPrefix: () => Promise.resolve("hash"),
  all: () => {
    dev.calls.push("clips.all");
    return Promise.resolve([...dev.clips.values()]);
  },
  remove: (id: string) => log(`clips.remove ${id}`),
}));
for (const [path, name] of [
  ["../persistence/transcript-repo", "transcripts"],
  ["../persistence/edits-repo", "edits"],
  ["../persistence/plans-repo", "plans"],
] as const) {
  vi.doMock(path, () => ({ remove: (id: string) => log(`${name}.remove ${id}`) }));
}
vi.mock("../persistence/render-cache-repo", () => ({ clear: () => log("renderCache.clear") }));
vi.mock("../persistence/opfs", () => ({
  OpfsError: class extends Error {},
  paths: { clipsRoot: () => "clips", clipDir: (id: string) => `clips/${id}` },
  remove: (path: string) => log(`opfs.remove ${path}`),
  list: () => Promise.resolve([]),
  freeBytes: () => Promise.resolve(null),
}));
vi.mock("../persistence/sources-repo", () => ({
  newest: () => {
    dev.calls.push("sources.newest");
    return Promise.resolve(dev.newest);
  },
  removeAll: () => log("sources.removeAll"),
  put: () => log("sources.put"),
  update: () => Promise.resolve(undefined),
  removeSource: (id: string) => log(`sources.removeSource ${id}`),
}));
vi.mock("../persistence/shorts-repo", () => ({ removeBySource: (id: string) => log(`shorts.removeBySource ${id}`) }));

const { dropSource, startSource } = await import("./import-source");
const { cancelSource } = await import("./run-source-pipeline");
const { useSourceStore } = await import("../state/source-store");
const { useAuthStore } = await import("../state/auth-store");
const { useCapabilityStore } = await import("../state/capability-store");
const { useClipStore } = await import("../state/clip-store");

const file = new File([new Uint8Array(8)], "never-read.mp4");
/** 26 Nov 2026, at noon UTC: the same day in every time zone the test may run in. */
const MADE = Date.UTC(2026, 10, 26, 12);

function aSourceWithShorts(): void {
  dev.newest = { sourceId: "s-now", createdAt: MADE };
  dev.clips.set("short-a", { clipId: "short-a", short: { sourceKey: "s-now" } });
  dev.clips.set("short-b", { clipId: "short-b", short: { sourceKey: "s-now" } });
  dev.clips.set("clip-1", { clipId: "clip-1" });
}

/** The removals of one short's clip, in order. */
function removed(id: string): string[] {
  return [`opfs.remove clips/${id}`, `clips.remove ${id}`, `transcripts.remove ${id}`, `edits.remove ${id}`, `plans.remove ${id}`];
}

beforeEach(() => {
  dev.calls.length = 0;
  dev.clips.clear();
  dev.newest = undefined;
  useSourceStore.setState({ status: "idle" });
  useSourceStore.getState().clear();
  useCapabilityStore.setState({ status: "supported" });
  // Back to an empty idle clip, whatever the test before left (the machine has no reset from idle).
  useClipStore.setState((state) => {
    const next = { ...state, status: "idle" as const };
    delete next.clipId;
    delete next.short;
    delete next.failure;
    return next;
  }, true);
  useAuthStore.setState({ status: "signed_in" });
});

describe("a new long video while shorts exist (D-581, F-11)", () => {
  it("the gate says what Start replaces, and nothing is removed before Start", async () => {
    aSourceWithShorts();
    expect(await dropSource(file)).toBe("gated");
    expect(useSourceStore.getState().replaces).toEqual({ count: 2, since: MADE });
    expect(dev.calls).toEqual(["clips.all", "sources.newest"]);
  });

  it("with no short, the gate has no such line and only the clip records are read", async () => {
    await dropSource(file);
    expect(useSourceStore.getState().replaces).toBeNull();
    expect(dev.calls).toEqual(["clips.all"]);
  });

  it("Start removes the old source's shorts (the open one's session closed first), then the old source", async () => {
    aSourceWithShorts();
    useClipStore.setState({ status: "ready", clipId: "short-b" as never, short: true });
    await dropSource(file);
    dev.calls.length = 0;
    await startSource();
    expect(dev.calls.slice(0, 18)).toEqual([
      "clips.all",
      "sources.newest",
      "clips.all",
      "render.previewPause",
      "render.closeSession",
      ...removed("short-a"),
      ...removed("short-b"),
      "shorts.removeBySource s-now",
      "sources.removeAll",
      "sources.put",
    ]);
    expect(useClipStore.getState().status).toBe("idle");
    expect(useSourceStore.getState().replaces).toBeNull();
  });

  it("Start with no short makes today's calls after one read", async () => {
    await dropSource(file);
    dev.calls.length = 0;
    await startSource();
    expect(dev.calls.slice(0, 3)).toEqual(["clips.all", "sources.removeAll", "sources.put"]);
    expect(dev.calls).not.toContain("shorts.removeBySource s-now");
  });

  it("a clip on the page that is not one of the shorts is left as it is", async () => {
    aSourceWithShorts();
    useClipStore.setState({ status: "ready", clipId: "clip-1" as never });
    await dropSource(file);
    await startSource();
    expect(dev.calls).not.toContain("render.closeSession");
    expect(useClipStore.getState().status).toBe("ready");
  });
});

describe("a cancelled source takes its shorts with it (D-415, D-581)", () => {
  it("with shorts: each short's clip, the list's rows, then the source", async () => {
    aSourceWithShorts();
    useSourceStore.setState({ status: "paused", sourceId: "s-now" as never, info: { duration: 1_500_000 } as SourceInfo });
    await cancelSource();
    expect(dev.calls).toEqual(["clips.all", ...removed("short-a"), ...removed("short-b"), "shorts.removeBySource s-now", "sources.removeSource s-now"]);
    expect(useSourceStore.getState().status).toBe("cancelled");
  });

  it("without shorts: the source alone, as today, after one read; the shorts store is not opened", async () => {
    useSourceStore.setState({ status: "paused", sourceId: "s-now" as never });
    await cancelSource();
    expect(dev.calls).toEqual(["clips.all", "sources.removeSource s-now"]);
  });
});
