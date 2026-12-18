// V6.7 (P355, F1, D-765): an export of a short with no stored framing path, under the finished look: the short is
// recorded unread (`unreadAsPartial`), then `readWholeForExport` (V6.6b, unchanged) reads it whole and the export
// draws the whole path. And what is left as it was: no look, the identity hook's clip, no vision, a clip that is
// not a short, a short with a stored path, a crop moved by hand, a store that fails.
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ClipId, ClipInfo, FrameKey } from "../gen/domain";
import * as clipStore from "../state/clip-store";
import { setCatalog2 } from "../state/plan-store";
import type { FramedClip } from "../workers/protocol";

const m = vi.hoisted(() => ({
  readFails: false,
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
    if (m.readFails) {
      return Promise.reject(new Error("the store cannot be read"));
    }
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

const { finishBudget, readWholeForExport } = await import("./frame-clip");
const { unread, unreadAsPartial } = await import("./frame-unread");

const clipOf = (name: string): ClipId => ({ id: name } as unknown as { id: ClipId }).id;
const CLIP = clipOf("short-1");
const INFO = { duration: 60_000 } as unknown as ClipInfo;
const SHORT = { assembly: { parts: [{ src: { start: 5_000, end: 9_000 } }, { src: { start: 20_000, end: 26_000 } }] }, partFiles: [{ path: "p0", starts_at: 4_000, covers: { start: 4_000, end: 30_000 } }], sourceKey: "s" };
const WHOLE = [
  { at: 0, cx: 0.3, cut: true, layout: { kind: "single" }, zone: null },
  { at: 4_000, cx: 0.6, cut: true, layout: { kind: "single" }, zone: null },
] as unknown as FrameKey[];
const READ: FramedClip = { keys: WHOLE, outcome: "ok", ms: 9_000, samples: 300, found: [0, 200] };
const STORED = { keys: WHOLE, outcome: "ok", found: [0, 200] };
const NO_CLIP = clipStore.useClipStore.getState();
const live = (): AbortSignal => new AbortController().signal;
const frame = (): unknown => clipStore.useClipStore.getState().frame;

beforeEach(() => {
  m.flags.vision = true;
  m.flags.finished_look = true;
  m.readFails = false;
  m.calls.length = 0;
  m.framed.length = 0;
  m.passes.length = 0;
  m.writes.length = 0;
  m.stored.clear();
  m.records.clear();
  m.writeFails = false;
  m.scenes.length = 0;
  m.sceneAnswer = "set";
  setCatalog2(false);
  // The short as "Export all" opens it from a list just ready: on screen, ready, no path yet (letterboxed).
  clipStore.useClipStore.setState(NO_CLIP, true);
  clipStore.begin(CLIP, "user");
  clipStore.accepted(INFO);
  clipStore.useClipStore.setState({ status: "ready", transcript: { words: [] } as never, plan: { items: [] } as never, timeMap: { segments: [] } });
  m.records.set(CLIP, { clipInfo: INFO, short: SHORT });
});

describe("V6.7 (P355) a short with no stored path before its export", () => {
  it("is recorded unread: a partial path with no key, not finished", async () => {
    expect(unread()).toEqual({ keys: [], outcome: "partial", found: [] });
    expect(await unreadAsPartial(CLIP)).toBe(true);
    expect(m.writes).toEqual([{ clipId: CLIP, frame: { keys: [], outcome: "partial", found: [] } }]);
  });

  it("is then read whole through its parts, and the export draws the whole path", async () => {
    expect(frame()).toBeUndefined();
    await unreadAsPartial(CLIP);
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
    expect(m.writes.at(-1)).toEqual({ clipId: CLIP, frame: { keys: WHOLE, outcome: "ok", found: [0, 200], late: true, finished: true } });
    expect(m.scenes.map((scene) => [scene.profile, scene.frame])).toEqual([["preview", WHOLE]]);
    expect(frame()).toEqual(WHOLE);
    // The next export of it reads nothing again.
    m.calls.length = 0;
    expect(await unreadAsPartial(CLIP)).toBe(false);
    await readWholeForExport(CLIP, live());
    expect(m.calls.filter((name) => name.startsWith("vision."))).toEqual([]);
  });

  it("a read that finds no face leaves it as it was, finished, with nothing drawn differently", async () => {
    await unreadAsPartial(CLIP);
    m.passes.push(() => Promise.resolve({ keys: [], outcome: "none", ms: 9_000, samples: 300, found: [] }));
    await readWholeForExport(CLIP, live());
    expect(m.writes.at(-1)).toEqual({ clipId: CLIP, frame: { keys: [], outcome: "partial", found: [], finished: true } });
    expect(m.scenes).toEqual([]);
    expect(frame()).toBeUndefined();
  });

  it("a short with a stored path keeps it: nothing is written", async () => {
    m.stored.set(CLIP, STORED);
    expect(await unreadAsPartial(CLIP)).toBe(false);
    expect(m.writes).toEqual([]);
  });

  it("without the finished look, for the identity hook's clip, or without vision, nothing is asked", async () => {
    m.flags.finished_look = false;
    expect(await unreadAsPartial(CLIP)).toBe(false);
    expect(await unreadAsPartial(CLIP, { finished_look: true })).toBe(true);
    m.writes.length = 0;
    m.calls.length = 0;
    m.stored.clear();
    setCatalog2(true);
    expect(await unreadAsPartial(CLIP, { finished_look: true })).toBe(false);
    setCatalog2(false);
    m.flags.vision = false;
    expect(await unreadAsPartial(CLIP, { finished_look: true })).toBe(false);
    expect(m.writes).toEqual([]);
    expect(m.calls).not.toContain("frameStore.read");
  });

  it("a clip that is not a short, and a short whose crop was moved by hand, are left as they are", async () => {
    m.records.set(CLIP, { clipInfo: INFO });
    expect(await unreadAsPartial(CLIP)).toBe(false);
    m.records.set(CLIP, { clipInfo: INFO, short: SHORT });
    clipStore.useClipStore.setState({ edit: { ...clipStore.useClipStore.getState().edit, crop_offset: 0.2 } });
    expect(await unreadAsPartial(CLIP)).toBe(false);
    expect(m.writes).toEqual([]);
  });

  it("never throws: a store that cannot be read or written leaves the export as it was", async () => {
    m.readFails = true;
    await expect(unreadAsPartial(CLIP)).resolves.toBe(false);
    m.readFails = false;
    m.writeFails = true;
    await expect(unreadAsPartial(CLIP)).resolves.toBe(false);
    expect(m.writes).toEqual([]);
  });
});
