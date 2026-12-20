// The reload fix (v6.8implementation §1A row 3, X-7): "Reload preview" opens
// a short as a short, from its record's parts, and gives the scene the cuts
// its map was built with; a clip with no cuts is opened with the calls of
// before. The pool is a double that answers and keeps what it was asked.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  openSession: vi.fn<(p: unknown) => Promise<unknown>>(() => Promise.resolve(undefined)),
  detect: vi.fn<(p: unknown) => Promise<unknown>>(() => Promise.resolve([])),
  setScene: vi.fn<(p: unknown) => Promise<unknown>>(() => Promise.resolve({ chunks: [], kept: [] })),
  restartWorker: vi.fn(),
  record: vi.fn<(clipId: string) => Promise<unknown>>(() => Promise.resolve(undefined)),
}));

vi.mock("../analytics/client", () => ({ track: () => undefined }));
vi.mock("../persistence/clips-repo", () => ({ get: m.record }));
vi.mock("../workers/pool", () => {
  class WorkerCallError extends Error {
    readonly failure: unknown;
    constructor(failure: unknown) {
      super("worker call");
      this.failure = failure;
    }
  }
  return {
    WorkerCallError,
    whenFree: <T>(call: () => Promise<T>) => call(),
    whenReleased: <T>(call: () => Promise<T>) => call(),
    pool: {
      restartWorker: m.restartWorker,
      render: { openSession: m.openSession, detect: m.detect, setScene: m.setScene, notify: () => undefined, onCrash: () => undefined },
    },
  };
});

const clipStore = await import("../state/clip-store");
const previewStore = await import("../state/preview-store");
const { reloadPreview } = await import("./control-preview");

const CLIP = "clip-1";
const INFO = { duration: 14_000 };
const ASSEMBLY = { source_duration: 60_000, parts: [{ src: { start: 40_000, end: 48_000 } }, { src: { start: 8_000, end: 14_000 } }] };
const PART_FILES = [
  { path: "clips/clip-1/parts/0.mp4", starts_at: 40_000, covers: { start: 40_000, end: 48_000 } },
  { path: "clips/clip-1/parts/1.mp4", starts_at: 8_000, covers: { start: 8_000, end: 14_000 } },
];
const CUT = { key: { kind: "gap", at: 3 }, kind: "gap", removed: { start: 2_000, end: 3_000 } };
const FAILURE = { code: "E_GPU_LOST", stage: "preview", retryable: true };

/** The store holds a ready clip whose preview stopped, with `more` on top. */
function holds(more: object): void {
  const clip = {
    status: "ready",
    clipId: CLIP,
    clipInfo: INFO,
    transcript: { words: [] },
    prosody: {},
    plan: { items: [] },
    timeMap: { segments: [] },
    failure: FAILURE,
    ...more,
  };
  clipStore.useClipStore.setState(clip as unknown as Partial<ReturnType<typeof clipStore.useClipStore.getState>>);
}

const first = { ...clipStore.useClipStore.getState() };

beforeEach(() => {
  clipStore.useClipStore.setState(first, true);
  m.record.mockResolvedValue({ clipInfo: INFO, short: { assembly: ASSEMBLY, partFiles: PART_FILES, sourceKey: "kept out" } });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("Reload preview", () => {
  it("opens a short from its record's parts, and gives the scene the cuts it applied", async () => {
    holds({ short: true, cuts: { silence: new Float32Array(0), applied: [CUT], assembly: ASSEMBLY } });
    const canvas = previewStore.usePreviewStore.getState().canvas;

    await reloadPreview();

    expect(m.restartWorker).toHaveBeenCalledWith("render");
    expect(m.openSession.mock.calls).toEqual([[{ clipId: CLIP, clipInfo: INFO, short: { assembly: ASSEMBLY, partFiles: PART_FILES } }]]);
    expect(m.setScene).toHaveBeenCalledTimes(1);
    expect(m.setScene.mock.calls[0]?.[0]).toMatchObject({ appliedCuts: [CUT], profile: "preview" });
    expect(clipStore.useClipStore.getState().failure).toBeUndefined();
    expect(previewStore.usePreviewStore.getState().canvas).not.toBe(canvas);
  });

  it("opens a clip with the calls of before: its own file, no cuts named, no record read", async () => {
    holds({});

    await reloadPreview();

    expect(m.record).not.toHaveBeenCalled();
    expect(m.openSession.mock.calls).toEqual([[{ clipId: CLIP, clipInfo: INFO }]]);
    expect(Object.keys(m.setScene.mock.calls[0]?.[0] as object).sort()).toEqual(["edit", "plan", "profile", "timeMap", "transcript"]);
    expect(clipStore.useClipStore.getState().failure).toBeUndefined();
  });

  it("a clip whose map was cut names its cuts, as every other scene of it does", async () => {
    holds({ cuts: { silence: new Float32Array(0), applied: [CUT] } });

    await reloadPreview();

    expect(m.record).not.toHaveBeenCalled();
    expect(m.openSession.mock.calls).toEqual([[{ clipId: CLIP, clipInfo: INFO }]]);
    expect(m.setScene.mock.calls[0]?.[0]).toMatchObject({ appliedCuts: [CUT] });
  });

  it("a short whose record is gone shows the failure, and opens nothing as a clip", async () => {
    m.record.mockResolvedValue(undefined);
    holds({ short: true });

    await reloadPreview();

    expect(m.openSession).not.toHaveBeenCalled();
    expect(clipStore.useClipStore.getState().failure).toMatchObject({ code: "E_STORAGE_IO", detail: "NoShortRecord" });
  });
});
