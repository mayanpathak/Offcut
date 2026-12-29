// @vitest-environment jsdom
// The frame a new background is made in (v6.11implementation D-1173, D-1178, D-1179, §6.9). The page's own code is the
// real one: the preview, the swap, the stores, the blockers. The render worker, the disk, the lock of tabs and the last
// change of the short are stand-ins.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ClipId, ClipInfo } from "../gen/domain";
import type { ClipStatus } from "../state/machines/clip-machine";
import type { ExportStatus } from "../state/machines/export-machine";

type Stood = {
  /** What was asked of the worker, the disk and the browser, in order. */
  asked: string[];
  taken: boolean;
  open: () => Promise<unknown>;
  scene: () => Promise<unknown>;
  close: () => Promise<unknown>;
  settled: () => Promise<void>;
};
const m = vi.hoisted<Stood>(() => ({ asked: [], taken: false, open: () => Promise.resolve(), scene: () => Promise.resolve(), close: () => Promise.resolve(), settled: () => Promise.resolve() }));

vi.mock("../config/features", async (original) => {
  const real = await original<typeof import("../config/features")>();
  return { ...real, FEATURES: { ...real.FEATURES, new_background: true, brand_kit: true } };
});
vi.mock("../analytics/client", () => ({ track: () => undefined }));
vi.mock("../persistence/clips-repo", () => ({ get: () => Promise.resolve(undefined) }));
vi.mock("../persistence/room-files", () => ({
  whileRoomHeld: (_: unknown, work: () => Promise<unknown>) => (m.taken ? Promise.resolve("taken") : work()),
  sweepHeld: () => Promise.resolve(void m.asked.push("sweep")),
  markRunning: () => Promise.resolve(void m.asked.push("mark")),
  unmarkRunning: () => Promise.resolve(void m.asked.push("unmark")),
}));
vi.mock("../platform/wake-lock", async (original) => ({
  ...(await original<typeof import("../platform/wake-lock")>()),
  holdAwake: () => {
    m.asked.push("awake");
    return { release: () => void m.asked.push("asleep") };
  },
}));
vi.mock("./review-update", () => ({ settled: () => m.settled() }));
vi.mock("./frame-clip", async (original) => ({
  ...(await original<typeof import("./frame-clip")>()),
  startFraming: () => {
    m.asked.push("the next short");
    throw new Error("enough");
  },
}));
vi.mock("./apply-brand", () => ({ brandSettled: () => Promise.resolve(void m.asked.push("brand")) }));
vi.mock("./opened-as", () => ({ openDrawn: (_: unknown, __: unknown, open: (as: object) => Promise<unknown>, isAgain: boolean) => open({ isAgain }) }));
vi.mock("../workers/pool", () => {
  class WorkerCallError extends Error {
    constructor(readonly failure: unknown) {
      super("worker call");
    }
  }
  const asks = (name: string, answer: () => Promise<unknown>) => (): Promise<unknown> => {
    m.asked.push(name);
    return answer();
  };
  return {
    WorkerCallError,
    whenFree: <T>(call: () => Promise<T>) => call(),
    whenReleased: <T>(call: () => Promise<T>) => call(),
    pool: {
      restartWorker: () => void m.asked.push("restart"),
      cancel: (kind: string) => Promise.resolve(void m.asked.push(`cancel ${kind}`)),
      render: {
        openSession: asks("open", () => m.open()),
        detect: () => Promise.resolve([]),
        setScene: async () => {
          await asks("scene", () => m.scene())();
          return { chunks: [], kept: [] };
        },
        closeSession: asks("close", () => m.close()),
        attachPreview: asks("attach", () => Promise.resolve()),
        notify: () => undefined,
        onCrash: () => undefined,
      },
    },
  };
});

const { useBackgroundStore, setBake } = await import("../state/background-store");
const { useClipStore } = await import("../state/clip-store");
const { usePreviewStore } = await import("../state/preview-store");
const { useCapabilityStore } = await import("../state/capability-store");
const { useExportStore } = await import("../state/export-store");
const { useBrollStore } = await import("../state/broll-store");
const { useShortsStore } = await import("../state/shorts-store");
const { useSourceStore } = await import("../state/source-store");
const { disablesExport, forBake, forExport, forImport, forSource } = await import("../state/blockers");
const { WorkerCallError } = await import("../workers/pool");
const { attach, reloadPreview } = await import("./control-preview");
const { endBake, heldWhile } = await import("./one-heavy-thing");
const { processPrepared } = await import("./pipeline-steps");

const clipOf = (name: string): ClipId => ({ id: name } as unknown as { id: ClipId }).id;
const CLIP = clipOf("a");
const status = () => usePreviewStore.getState().status;
const settle = async (): Promise<void> => {
  for (let i = 0; i < 15; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
};
/** A promise and what ends it. */
function gate<T = void>() {
  let end: (value: T) => void = () => undefined;
  let fail: (why: unknown) => void = () => undefined;
  const wait = new Promise<T>((resolve, reject) => {
    end = resolve;
    fail = reject;
  });
  return { wait, end: (value: T) => end(value), fail: (why: unknown) => fail(why) };
}
const ready = (clipId = CLIP) => ({ status: "ready", clipId, clipInfo: { duration: 1000 } as unknown as ClipInfo, transcript: {}, prosody: {}, plan: { items: [] }, timeMap: {}, failure: undefined }) as unknown as ReturnType<typeof useClipStore.getState>;
const asksOnClosing = (): boolean => !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));

beforeEach(() => {
  Object.assign(m, { asked: [], taken: false, open: () => Promise.resolve(), scene: () => Promise.resolve(), close: () => Promise.resolve(), settled: () => Promise.resolve() });
  vi.stubGlobal("AudioBuffer", class { getChannelData = () => new Float32Array(1); });
  Object.defineProperty(navigator, "storage", { configurable: true, value: { persist: () => Promise.resolve(void m.asked.push("persist")) } });
  document.title = "Offcut";
  useCapabilityStore.setState({ status: "supported" });
  useClipStore.setState(ready());
  usePreviewStore.setState({ status: "paused" });
  useExportStore.setState({ status: "idle" });
  setBake(null);
});
afterEach(() => {
  // Whatever happened: nothing stays held.
  expect(useBackgroundStore.getState().bake).toBeNull();
  expect(status()).not.toBe("locked");
  expect(document.title).toBe("Offcut");
  expect(asksOnClosing()).toBe(false);
  vi.unstubAllGlobals();
});

describe("a new background is made", () => {
  it("in this order: the last changes, the face pass stopped, the lock, the short closed; the work; the short open again", async () => {
    const seen: string[] = [];
    const work = gate<string>();
    const run = heldWhile(CLIP, () => {
      seen.push(status());
      return work.wait;
    });
    expect([forExport(), forImport()]).toEqual(["B_PIPELINE_NOT_READY", "B_PIPELINE_BUSY"]);
    await settle();
    expect(seen).toEqual(["locked"]);
    expect(m.asked).toEqual(["brand", "cancel vision", "close", "awake", "persist", "sweep", "mark"]);
    expect(asksOnClosing()).toBe(true);
    const { bake } = useBackgroundStore.getState();
    setBake(bake === null ? null : { ...bake, done: 2, total: 5 });
    expect(document.title).toBe("40% - Offcut");
    m.asked = [];
    const { canvas } = usePreviewStore.getState();
    work.end("made");
    await expect(run).resolves.toEqual({ done: "made", opened: "open" });
    expect(m.asked).toEqual(["asleep", "unmark", "restart", "open", "scene"]);
    expect(usePreviewStore.getState().canvas).toBe(canvas + 1);
  });

  it("the lock holds through the work and the opening after it, whatever lets go of the preview; a player that appears waits", async () => {
    const [work, scene] = [gate(), gate<unknown>()];
    m.scene = () => scene.wait;
    const seen: string[] = [];
    const stop = usePreviewStore.subscribe((now, before) => {
      if (now.status !== before.status) {
        seen.push(now.status);
      }
    });
    const run = heldWhile(CLIP, () => work.wait);
    await settle();
    const canvas = { transferControlToOffscreen: () => ({}) } as unknown as HTMLCanvasElement;
    const appears = attach(canvas, new Float32Array(1));
    await reloadPreview();
    await settle();
    expect(status()).toBe("locked");
    expect(m.asked).not.toContain("attach");
    expect(m.asked).not.toContain("restart");
    work.end();
    await settle();
    // The short is being opened: still locked, still nothing else may begin.
    expect(m.asked.at(-1)).toBe("scene");
    expect(status()).toBe("locked");
    expect(forExport()).toBe("B_PIPELINE_NOT_READY");
    scene.end(undefined);
    await expect(run).resolves.toEqual({ done: undefined, opened: "open" });
    await appears;
    stop();
    expect(m.asked.at(-1)).toBe("attach");
    expect(status()).toBe("stopped");
    // Each time something let go, the lock was there again at once.
    expect(seen.slice(0, seen.lastIndexOf("locked"))).toEqual(seen.slice(0, seen.lastIndexOf("locked")).map((_, n) => (n % 2 === 0 ? "locked" : "detached")));
  });

  it("a change that was on its way is waited for: before the lock, after it, and before the short is opened again", async () => {
    let waits = 0;
    m.settled = () => {
      waits += 1;
      m.asked.push(`settled ${status()}`);
      return Promise.resolve();
    };
    await heldWhile(CLIP, () => Promise.resolve());
    const at = (what: string) => m.asked.indexOf(what);
    expect(waits).toBe(5);
    // Once more when the face pass is stopped: what came into the line since is drawn, not dropped (P595).
    expect(m.asked.indexOf("settled paused", at("cancel vision"))).toBeGreaterThan(at("cancel vision"));
    expect(m.asked.indexOf("settled locked")).toBeLessThan(at("close"));
    expect(m.asked.lastIndexOf("settled locked")).toBeGreaterThan(at("unmark"));
    expect(m.asked.lastIndexOf("settled locked")).toBeLessThan(at("restart"));
  });
});

describe("another room put on the short", () => {
  it("leaves no mark of a run: a page closed in the middle says nothing of an unfinished background (P595)", async () => {
    await heldWhile(CLIP, () => Promise.resolve(), "swap");
    expect(m.asked).toContain("sweep");
    expect(m.asked).not.toContain("mark");
  });
});

describe("it does not begin", () => {
  it.each<[string, () => void]>([
    ["an export runs", () => useExportStore.setState({ status: "rendering" })],
    ["another clip is on the page", () => useClipStore.setState(ready(clipOf("b")))],
    ["the clip shows a failure", () => useClipStore.setState({ failure: { code: "E_GPU_LOST", stage: "preview", retryable: true } })],
    ["another tab holds the room", () => void (m.taken = true)],
    ["one runs already", () => setBake({ clipId: CLIP, stage: "cut", done: 0, total: 0, end: () => undefined })],
  ])("%s", async (_, happens) => {
    happens();
    const work = vi.fn(() => Promise.resolve());
    await expect(heldWhile(CLIP, work)).resolves.toBe("busy");
    expect(work).not.toHaveBeenCalled();
    expect(m.asked).not.toContain("close");
    expect(status()).toBe("paused");
    setBake(null);
  });

  it("a change that is being drawn at the press is waited for, then the work begins", async () => {
    useClipStore.setState({ status: "updating" });
    m.settled = () => {
      useClipStore.setState({ status: "ready" });
      return Promise.resolve();
    };
    const work = vi.fn(() => Promise.resolve("made"));
    await expect(heldWhile(CLIP, work)).resolves.toEqual({ done: "made", opened: "open" });
    expect(work).toHaveBeenCalledOnce();
  });

  it("the last change failed: the lock goes, and the short stays as it is", async () => {
    let n = 0;
    m.settled = () => {
      n += 1;
      if (n === 3) {
        useClipStore.setState({ failure: { code: "E_INTERNAL", stage: "preview", retryable: true } });
      }
      return Promise.resolve();
    };
    await expect(heldWhile(CLIP, () => Promise.resolve())).resolves.toBe("busy");
    expect(m.asked).not.toContain("close");
  });

  it("the short cannot be closed: no work, and the short is opened again", async () => {
    m.close = () => Promise.reject(new WorkerCallError({ code: "E_INTERNAL", stage: "preview", retryable: false, detail: "Busy" }));
    const work = vi.fn(() => Promise.resolve());
    await expect(heldWhile(CLIP, work)).resolves.toBe("busy");
    expect(work).not.toHaveBeenCalled();
    expect(m.asked.filter((what) => what === "close")).toHaveLength(3);
    expect(m.asked.slice(-2)).toEqual(["open", "scene"]);
  });
});

describe("every ending gives back what was taken", () => {
  it("ended by the person: the work hears it, what it answers is handed on, the short is open again", async () => {
    const run = heldWhile(CLIP, (signal) => new Promise<string>((resolve) => signal.addEventListener("abort", () => resolve("cancelled by itself"))));
    await settle();
    endBake();
    await expect(run).resolves.toEqual({ done: "cancelled by itself", opened: "open" });
    expect(m.asked).toContain("unmark");
  });

  it("ended before the work began, or with a work that throws", async () => {
    const early = heldWhile(CLIP, () => Promise.resolve());
    endBake();
    await expect(early).resolves.toBe("cancelled");
    const run = heldWhile(CLIP, (signal) => new Promise((_, reject) => signal.addEventListener("abort", () => reject(new Error("stopped")))));
    await settle();
    endBake();
    await expect(run).resolves.toBe("cancelled");
  });

  it("the work's own fault is thrown, after the short is open again", async () => {
    await expect(heldWhile(CLIP, () => Promise.reject(new Error("a fault")))).rejects.toThrow("a fault");
    expect(m.asked.slice(-2)).toEqual(["open", "scene"]);
  });

  it.each([
    ["the graphics chip is gone", "GpuLost", "failed"],
    ["another tab has its files", "NoModificationAllowedError", "held"],
  ])("the short cannot be opened again, %s: today's failure is shown, nothing stays locked, Reload preview works", async (_, detail, opened) => {
    m.open = () => Promise.reject(new WorkerCallError({ code: "E_STORAGE_IO", stage: "preview", retryable: true, detail }));
    await expect(heldWhile(CLIP, () => Promise.resolve("made"))).resolves.toEqual({ done: "made", opened });
    expect(useClipStore.getState().failure).toMatchObject({ detail });
    expect(status()).toBe("detached");
    m.open = () => Promise.resolve();
    await reloadPreview();
    expect(useClipStore.getState().failure).toBeUndefined();
  });

  it("left for another short while it runs: the worker is let alone, and the other one's opening is not touched", async () => {
    const work = gate();
    const run = heldWhile(CLIP, () => work.wait);
    await settle();
    m.asked = [];
    useClipStore.setState({ ...ready(clipOf("b")), status: "processing" });
    work.end();
    await expect(run).resolves.toEqual({ done: undefined, opened: "another" });
    expect(m.asked).not.toContain("restart");
    expect(m.asked).not.toContain("open");
  });

  it("left while it is opened again: it stops there, and closes what it had opened", async () => {
    const opening = gate<unknown>();
    m.open = () => opening.wait;
    const run = heldWhile(CLIP, () => Promise.resolve());
    await settle();
    expect(m.asked.at(-1)).toBe("open");
    // Not even its failure is the new short's.
    useClipStore.setState({ ...ready(clipOf("b")), status: "processing" });
    opening.fail(new WorkerCallError({ code: "E_INTERNAL", stage: "preview", retryable: false }));
    await expect(run).resolves.toEqual({ done: undefined, opened: "another" });
    expect(m.asked).not.toContain("scene");
    expect(m.asked.at(-1)).toBe("close");
    expect(useClipStore.getState().failure).toBeUndefined();
  });
});

describe("the next short that is opened", () => {
  const next = () => processPrepared(clipOf("b"), {} as never, {} as never, new AbortController().signal);

  it("waits until the one that was left is over: both need the same worker (B3-7)", async () => {
    setBake({ clipId: CLIP, stage: "cut", done: 0, total: 0, end: () => undefined });
    const opened = expect(next()).rejects.toThrow("enough");
    await settle();
    expect(m.asked).toEqual([]);
    setBake(null);
    await opened;
    expect(m.asked).toEqual(["the next short"]);
  });

  it("begins at once when none runs", () => {
    void next().catch(() => undefined);
    expect(m.asked).toEqual(["the next short"]);
  });
});

describe("one heavy thing at a time, both ways (D-1179)", () => {
  const CLIPS: readonly ClipStatus[] = ["idle", "importing", "accepted", "processing", "ready", "updating", "rejected", "failed"];
  const EXPORTS: readonly ExportStatus[] = ["idle", "gating", "rendering", "muxing", "saving", "done", "cancelled", "failed"];
  beforeEach(() => {
    useSourceStore.setState({ status: "idle" });
    useShortsStore.setState({ exporting: null });
    useBrollStore.setState({ waiting: 0 });
  });

  it("while it is made no export, no video and no long source starts", () => {
    expect(forExport()).not.toBe("B_PIPELINE_NOT_READY");
    expect([forImport(), forSource()]).toEqual([null, null]);
    setBake({ clipId: CLIP, stage: "cut", done: 0, total: 0, end: () => undefined });
    expect([forExport(), forImport(), forSource()]).toEqual(["B_PIPELINE_NOT_READY", "B_PIPELINE_BUSY", "B_PIPELINE_BUSY"]);
    expect(disablesExport("B_PIPELINE_NOT_READY")).toBe(true);
    setBake(null);
  });

  it("waits for an export, and for a clip that is worked on; not for a change that is being drawn", () => {
    expect(EXPORTS.filter((state) => (useExportStore.setState({ status: state }), forBake() === "export"))).toEqual(["gating", "rendering", "muxing", "saving"]);
    useExportStore.setState({ status: "idle" });
    expect(CLIPS.filter((state) => (useClipStore.setState({ status: state }), forBake() === "video"))).toEqual(["importing", "processing"]);
  });

  it("waits for a batch, for a long source in work and for a clip that is added, not for one that only stands there", () => {
    const batch = (phase: "confirm" | "choosing" | "running" | "waiting" | "done") => {
      useShortsStore.setState({ exporting: { phase, shortIds: [], skipped: 0, at: 1, done: 0, failed: [] } });
      return forBake();
    };
    expect((["confirm", "choosing", "running", "waiting", "done"] as const).map(batch)).toEqual([null, "exports", "exports", "exports", null]);
    useSourceStore.setState({ status: "transcribing" });
    expect(forBake()).toBe("video");
    useSourceStore.setState({ status: "transcribed" });
    expect(forBake()).toBeNull();
    useBrollStore.setState({ waiting: 1 });
    expect(forBake()).toBe("clip");
    useBrollStore.setState({ waiting: 0 });
  });
});
