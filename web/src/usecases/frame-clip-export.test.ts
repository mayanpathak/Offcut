// V6.6b (QT6; the founder, 2026-12-11): `readWholeForExport`, the clip's full read before its export under the
// finished look: which clips are read, what is stored and what the export then reads; and what never happens: a
// call without the look, a second read, an export stopped by a worker that fails.
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ClipId, ClipInfo, FrameKey } from "../gen/domain";
import * as clipStore from "../state/clip-store";
import { setCatalog2 } from "../state/plan-store";
import type { FramedClip } from "../workers/protocol";

const m = vi.hoisted(() => ({
  flags: { vision: true, finished_look: true },
  calls: [] as string[],
  framed: [] as unknown[],
  passes: [] as (() => Promise<unknown>)[],
  stored: new Map<string, unknown>(),
  writes: [] as { clipId: string; frame: unknown }[],
  writeFails: false,
  records: new Map<string, unknown>(),
  cancelPass: undefined as (() => void) | undefined,
  scenes: [] as { frame?: unknown; profile?: unknown }[],
  sceneAnswer: "set",
}));

vi.mock("../config/env", () => ({ DEV_HOOKS: false }));
vi.mock("../config/features", () => ({ FEATURES: m.flags }));
vi.mock("../persistence/opfs", () => ({ paths: { clipSource: (id: string) => `clips/${id}/source` } }));
vi.mock("../persistence/shorts-repo", () => ({ markPosterStale: () => Promise.resolve(true) }));
vi.mock("../persistence/clips-repo", () => ({
  get: (clipId: string) => {
    m.calls.push("clipsRepo.get");
    return Promise.resolve(m.records.get(clipId));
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
vi.mock("../workers/pool", () => {
  const ask = (name: string) => (params: unknown) => {
    m.calls.push(name);
    m.framed.push(params);
    const next = m.passes.shift();
    return next === undefined ? Promise.reject(new Error("no pass was expected")) : next();
  };
  return {
    pool: {
      render: {
        setScene: (params: { frame?: unknown; profile?: unknown }) => {
          m.scenes.push(params);
          return m.sceneAnswer === "fails" ? Promise.reject(new Error("the scene cannot be set")) : Promise.resolve(m.sceneAnswer === "cancelled" ? { cancelled: true } : {});
        },
      },
      vision: {
        warm: () => {
          m.calls.push("vision.warm");
          return Promise.resolve({ ready: true });
        },
        frameClip: ask("vision.frameClip"),
        frameClipLook: ask("vision.frameClipLook"),
      },
      cancel: (kind: string) => {
        m.calls.push(`cancel.${kind}`);
        m.cancelPass?.();
        return Promise.resolve("cancelled");
      },
    },
    whenFree: (job: () => Promise<unknown>) => job(),
  };
});

const { finishBudget, holdReadForExport, readWholeForExport, startFraming } = await import("./frame-clip");
const { useExportStore } = await import("../state/export-store");

const clipOf = (name: string): ClipId => ({ id: name } as unknown as { id: ClipId }).id;
const CLIP = clipOf("clip-1");
const INFO = { duration: 60_000 } as unknown as ClipInfo;
const ROUGH = [{ at: 0, cx: 0.3, cut: true, layout: { kind: "single" }, zone: null }] as unknown as FrameKey[];
const WHOLE = [
  { at: 0, cx: 0.3, cut: true, layout: { kind: "single" }, zone: null },
  { at: 7_000, cx: 0.6, cut: true, layout: { kind: "single" }, zone: null },
] as unknown as FrameKey[];
const READ: FramedClip = { keys: WHOLE, outcome: "ok", ms: 9_000, samples: 300, found: [0, 200] };
const PARTIAL = { keys: ROUGH, outcome: "partial", found: [0] };
const NO_CLIP = clipStore.useClipStore.getState();
const live = (): AbortSignal => new AbortController().signal;
const frame = (): unknown => clipStore.useClipStore.getState().frame;
const vision = (): string[] => m.calls.filter((name) => name.startsWith("vision.") || name.startsWith("cancel."));

beforeEach(() => {
  m.flags.vision = true;
  m.flags.finished_look = true;
  m.calls.length = 0;
  m.framed.length = 0;
  m.passes.length = 0;
  m.writes.length = 0;
  m.stored.clear();
  m.records.clear();
  m.writeFails = false;
  m.cancelPass = undefined;
  clipStore.useClipStore.setState(NO_CLIP, true);
  clipStore.begin(CLIP, "user");
  clipStore.accepted(INFO);
  clipStore.setFrame(ROUGH);
  // What a ready clip holds: the scene is set from it.
  clipStore.useClipStore.setState({ transcript: { words: [] } as never, plan: { items: [] } as never, timeMap: { segments: [] } });
  m.scenes.length = 0;
  m.sceneAnswer = "set";
  m.records.set(CLIP, { clipInfo: INFO });
  useExportStore.setState({ status: "idle" });
  holdReadForExport(clipOf("nobody"));
});

/** A pass that ends when the test says, or when its worker is cancelled. */
function heldPass(): { resolve: (value: unknown) => void } {
  let resolve: (value: unknown) => void = () => undefined;
  const promise = new Promise<unknown>((r) => {
    resolve = r;
  });
  m.passes.push(() => promise);
  m.cancelPass = () => {
    resolve({ cancelled: true });
  };
  return { resolve };
}

/** The short as opened from the list, ready on screen, its stored path partial: its finishing pass starts. */
async function openedAndReading(): Promise<{ resolve: (value: unknown) => void }> {
  m.stored.set(CLIP, PARTIAL);
  clipStore.useClipStore.setState({ status: "ready" });
  const whole = heldPass();
  void startFraming(CLIP, { clipInfo: INFO, mode: "opened" }, live());
  await vi.waitFor(() => {
    expect(m.framed).toHaveLength(1);
  });
  return whole;
}

describe("V6.6b (QT6) readWholeForExport", () => {
  it("a clip whose path its budget left partial is read whole, stored as finished, and the export's frame is the whole one", async () => {
    m.stored.set(CLIP, PARTIAL);
    m.passes.push(() => Promise.resolve(READ));
    await readWholeForExport(CLIP, live());
    expect(vision()).toEqual(["vision.warm", "vision.frameClipLook"]);
    expect(m.framed).toEqual([{ files: [{ path: "clips/clip-1/source", startsAt: 0, fromMs: 0, toMs: 60_000, at: 0 }], clipInfo: INFO, joins: [], budgetMs: finishBudget(INFO) }]);
    expect(m.writes).toEqual([{ clipId: CLIP, frame: { keys: WHOLE, outcome: "ok", found: [0, 200], late: true, finished: true } }]);
    // The export draws the worker's scene: it is set with the whole path, and the store (the export's key) holds the same.
    expect(m.scenes.map((scene) => [scene.profile, scene.frame])).toEqual([["preview", WHOLE]]);
    expect(frame()).toEqual(WHOLE);
    // A second export reads nothing again, and sets no scene.
    m.calls.length = 0;
    await readWholeForExport(CLIP, live());
    expect(vision()).toEqual([]);
    expect(m.writes).toHaveLength(1);
    expect(m.scenes).toHaveLength(1);
    expect(frame()).toEqual(WHOLE);
  });

  it("a short is read through its parts, as the list's own finishing pass reads it", async () => {
    const short = { assembly: { parts: [{ src: { start: 5_000, end: 9_000 } }, { src: { start: 20_000, end: 26_000 } }] }, partFiles: [{ path: "p0", starts_at: 4_000, covers: { start: 4_000, end: 30_000 } }], sourceKey: "s" };
    m.records.set(CLIP, { clipInfo: INFO, short });
    m.stored.set(CLIP, PARTIAL);
    m.passes.push(() => Promise.resolve(READ));
    await readWholeForExport(CLIP, live());
    expect(m.framed).toEqual([
      {
        files: [
          { path: "p0", startsAt: 4_000, fromMs: 5_000, toMs: 9_000, at: 0 },
          { path: "p0", startsAt: 4_000, fromMs: 20_000, toMs: 26_000, at: 4_000 },
        ],
        clipInfo: INFO,
        joins: [4_000],
        budgetMs: finishBudget(INFO),
      },
    ]);
  });

  it("a path read whole already is not read again; one the person's change kept out of the scene is the export's", async () => {
    m.stored.set(CLIP, { keys: WHOLE, outcome: "ok", found: [0], late: true, finished: true });
    await readWholeForExport(CLIP, live());
    expect(vision()).toEqual([]);
    expect(m.writes).toEqual([]);
    expect(m.scenes.map((scene) => scene.frame)).toEqual([WHOLE]);
    expect(frame()).toEqual(WHOLE);
    // In the scene already: neither the scene nor the store is touched.
    const before = clipStore.useClipStore.getState();
    await readWholeForExport(CLIP, live());
    expect(clipStore.useClipStore.getState()).toBe(before);
    expect(m.scenes).toHaveLength(1);
  });

  it("a scene that cannot be set leaves the store's frame: the export's key and its scene agree", async () => {
    m.stored.set(CLIP, { keys: WHOLE, outcome: "ok", found: [0], late: true, finished: true });
    m.sceneAnswer = "fails";
    await expect(readWholeForExport(CLIP, live())).resolves.toBeUndefined();
    expect(frame()).toEqual(ROUGH);
    m.sceneAnswer = "cancelled";
    await readWholeForExport(CLIP, live());
    expect(frame()).toEqual(ROUGH);
    expect(m.scenes).toHaveLength(2);
    // A clip that is not ready to be drawn (no transcript yet) is not set at all.
    const bare = { ...clipStore.useClipStore.getState() };
    delete (bare as { transcript?: unknown }).transcript;
    clipStore.useClipStore.setState(bare, true);
    m.sceneAnswer = "set";
    await readWholeForExport(CLIP, live());
    expect(m.scenes).toHaveLength(2);
    expect(frame()).toEqual(ROUGH);
  });

  it("a crop the person moved by hand is exported as they saw it: nothing is read and nothing is set", async () => {
    m.stored.set(CLIP, PARTIAL);
    const edit = clipStore.useClipStore.getState().edit;
    clipStore.useClipStore.setState({ edit: { ...edit, crop_offset: 0.2 } });
    await readWholeForExport(CLIP, live());
    expect(m.calls).toEqual([]);
    expect(m.scenes).toEqual([]);
    expect(frame()).toEqual(ROUGH);
  });

  it("a clip with no stored path, or a path with no key, is exported as it is", async () => {
    await readWholeForExport(CLIP, live());
    expect(vision()).toEqual([]);
    expect(frame()).toEqual(ROUGH);
    m.stored.set(CLIP, { keys: [], outcome: "ok", found: [] });
    await readWholeForExport(CLIP, live());
    expect(vision()).toEqual([]);
    expect(frame()).toEqual(ROUGH);
  });

  it("a full read that finds nothing to follow leaves the first pass's path, and the clip is not read again", async () => {
    m.stored.set(CLIP, PARTIAL);
    m.passes.push(() => Promise.resolve({ keys: [], outcome: "none", ms: 5, samples: 0, found: [] }));
    await readWholeForExport(CLIP, live());
    expect(m.writes).toEqual([{ clipId: CLIP, frame: { ...PARTIAL, finished: true } }]);
    expect(frame()).toEqual(ROUGH);
  });

  it("a worker that fails, a model that is not there, a record that is gone, a file that cannot be written: the export goes on with the path it has", async () => {
    m.stored.set(CLIP, PARTIAL);
    m.passes.push(() => Promise.reject(new Error("the worker failed")));
    await expect(readWholeForExport(CLIP, live())).resolves.toBeUndefined();
    expect(m.writes).toEqual([]);
    expect(frame()).toEqual(ROUGH);

    m.records.clear();
    m.calls.length = 0;
    await expect(readWholeForExport(CLIP, live())).resolves.toBeUndefined();
    expect(vision()).toEqual([]);
    expect(frame()).toEqual(ROUGH);

    m.records.set(CLIP, { clipInfo: INFO });
    m.writeFails = true;
    m.passes.push(() => Promise.resolve(READ));
    await expect(readWholeForExport(CLIP, live())).resolves.toBeUndefined();
    expect(frame()).toEqual(ROUGH);
  });

  it("a cancelled export stops the read in its worker, and nothing is stored or set", async () => {
    m.stored.set(CLIP, PARTIAL);
    const abort = new AbortController();
    let end: (value: unknown) => void = () => undefined;
    m.passes.push(() => new Promise((resolve) => (end = resolve)));
    m.cancelPass = () => end({ cancelled: true });
    const reading = readWholeForExport(CLIP, abort.signal);
    await vi.waitFor(() => expect(vision()).toContain("vision.frameClipLook"));
    abort.abort();
    await reading;
    expect(vision()).toEqual(["vision.warm", "vision.frameClipLook", "cancel.vision"]);
    expect(m.writes).toEqual([]);
    expect(frame()).toEqual(ROUGH);
  });

  it("another clip on screen keeps its own frame: the read is stored for the clip it was made of", async () => {
    const other = clipOf("clip-2");
    m.records.set(other, { clipInfo: INFO });
    m.stored.set(other, PARTIAL);
    m.passes.push(() => Promise.resolve(READ));
    await readWholeForExport(other, live());
    expect(m.writes.map((write) => write.clipId)).toEqual([other]);
    expect(m.scenes).toEqual([]);
    expect(frame()).toEqual(ROUGH);
  });

  it("without the finished look, or with vision off, nothing is read and nothing is asked", async () => {
    m.stored.set(CLIP, PARTIAL);
    m.flags.finished_look = false;
    await readWholeForExport(CLIP, live());
    m.flags.finished_look = true;
    m.flags.vision = false;
    await readWholeForExport(CLIP, live());
    expect(m.calls).toEqual([]);
    expect(frame()).toEqual(ROUGH);
  });

  it("a clip the identity proof's hook started as a build without the flag is exported as that build exports it: nothing is read", async () => {
    m.stored.set(CLIP, PARTIAL);
    setCatalog2(true);
    try {
      await readWholeForExport(CLIP, live());
    } finally {
      setCatalog2(false);
    }
    expect(m.calls).toEqual([]);
    expect(frame()).toEqual(ROUGH);
  });

  it("a read of the clip that is already running is kept and waited for: nothing is read twice", async () => {
    const whole = await openedAndReading();
    // The export begins: the clip is held, then the export is in the store.
    holdReadForExport(CLIP);
    useExportStore.setState({ status: "gating" });
    let over = false;
    const waiting = readWholeForExport(CLIP, live()).then(() => {
      over = true;
    });
    for (let i = 0; i < 50; i += 1) {
      await Promise.resolve();
    }
    expect(m.calls).not.toContain("cancel.vision");
    expect(over).toBe(false);
    whole.resolve(READ);
    await waiting;
    expect(m.framed).toHaveLength(1);
    expect(m.writes.map((w) => w.frame)).toEqual([{ keys: WHOLE, outcome: "ok", found: [0, 200], late: true, finished: true }]);
    // The path came during an export: the scene did not take it by itself (D-641), the export's frame does.
    expect(frame()).toEqual(WHOLE);
  });

  it("without the hold an export halts that read, as before the look, and the clip is then read for the export", async () => {
    await openedAndReading();
    useExportStore.setState({ status: "gating" });
    await vi.waitFor(() => {
      expect(m.calls).toContain("cancel.vision");
    });
    m.passes.push(() => Promise.resolve(READ));
    m.cancelPass = undefined;
    await readWholeForExport(CLIP, live());
    expect(m.framed).toHaveLength(2);
    expect(frame()).toEqual(WHOLE);
  });

  it("a cancelled export does not wait for the read it kept", async () => {
    const whole = await openedAndReading();
    holdReadForExport(CLIP);
    useExportStore.setState({ status: "gating" });
    const control = new AbortController();
    const waiting = readWholeForExport(CLIP, control.signal);
    control.abort();
    await waiting;
    expect(m.framed).toHaveLength(1);
    expect(frame()).toEqual(ROUGH);
    whole.resolve(READ);
  });

  it("without the look no clip is held", async () => {
    m.flags.finished_look = false;
    await openedAndReading();
    holdReadForExport(CLIP);
    useExportStore.setState({ status: "gating" });
    await vi.waitFor(() => {
      expect(m.calls).toContain("cancel.vision");
    });
  });

  it("nor is the clip the identity proof's hook started: its export halts the read, as a build without the flag does", async () => {
    setCatalog2(true);
    try {
      await openedAndReading();
      holdReadForExport(CLIP);
      useExportStore.setState({ status: "gating" });
      await vi.waitFor(() => {
        expect(m.calls).toContain("cancel.vision");
      });
    } finally {
      setCatalog2(false);
    }
  });
});
