// @vitest-environment jsdom
// V6.9 P438 (D-923; plan §6.4 "The wait"): the one rule in its two places, with `shorts_control` on: the job's own
// step after the transcript, and the restore after a reload. Neither reads the record: every record here carries
// the mark `direct`, and what decides is the wish. No entry means wait, in both places.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SourceInfo, Transcript } from "../gen/domain";
import type { SourceId, SourceRecord } from "../persistence/schema";

const world = vi.hoisted((): { directed: number; newest: unknown; removed: string[] } => ({ directed: 0, newest: undefined, removed: [] }));
const MASTER = { words: [], sentences: [] } as unknown as Transcript;

vi.mock("../config/features", async (actual) => {
  const real = await actual<typeof import("../config/features")>();
  return { ...real, FEATURES: { ...real.FEATURES, long_video: true, cuts: true, director: true, shorts_control: true } };
});
vi.mock("../workers/pool", () => ({ pool: { cancel: () => Promise.resolve() }, WorkerCallError: class extends Error {} }));
vi.mock("../persistence/sources-repo", () => ({
  update: (_id: string, change: Record<string, unknown>) => Promise.resolve(change),
  getMaster: () => Promise.resolve(MASTER),
  newest: () => Promise.resolve(world.newest),
  removeSource: (id: string) => {
    world.removed.push(id);
    return Promise.resolve();
  },
}));
vi.mock("../persistence/shorts-repo", () => ({ listBySource: () => Promise.resolve([]) }));
vi.mock("../persistence/source-shorts", () => ({ removeShortsOf: () => Promise.resolve() }));
vi.mock("./transcribe-source", () => ({
  windowCount: () => 9,
  transcribeSourceWindows: () => Promise.resolve({ transcript: MASTER }),
}));
vi.mock("./direct-source", () => ({
  directSource: () => {
    world.directed += 1;
    return Promise.resolve({ kind: "stopped" });
  },
}));
vi.mock("../platform/wake-lock", () => ({
  holdAwake: () => ({ release: () => undefined }),
  showProgressInTitle: () => undefined,
}));
vi.mock("../analytics/client", () => ({ track: () => undefined }));

const { cancelSource, runSourcePipeline } = await import("./run-source-pipeline");
const { restoreSource } = await import("./continue-source");
const { useSourceStore } = await import("../state/source-store");
const wish = await import("../state/wish-store");

/** A job started at the gate of a director build: it carries the mark, as every new source does. */
const RECORD: SourceRecord = {
  sourceId: "s1" as SourceId,
  createdAt: 1,
  lastOpenedAt: 1,
  sourceInfo: { duration: 720_000 } as SourceInfo,
  sourceBytes: 8 as SourceRecord["sourceBytes"],
  sourceHashPrefix: "h",
  stage: "transcribing",
  pcm16Seconds: 720,
  levelP95: -21,
  windowsDone: 0,
  windowsTotal: 9,
  direct: true,
};

const reload = (): void => wish.useWishStore.setState({ sourceId: null, saved: null, waiting: null });

beforeEach(() => {
  localStorage.clear();
  reload();
  world.directed = 0;
  world.newest = undefined;
  world.removed.length = 0;
  useSourceStore.setState({ status: "idle" });
  useSourceStore.getState().clear();
});

describe("the job's own step, after the transcript", () => {
  const transcribes = async (): Promise<string> => {
    useSourceStore.setState({ status: "transcribing", sourceId: RECORD.sourceId, paused: null, failure: null });
    await runSourcePipeline(RECORD, undefined);
    return useSourceStore.getState().status;
  };

  it("an untouched card starts by itself (AB-3)", async () => {
    wish.makeWish("s1", false);
    expect(await transcribes()).toBe("directing");
    expect(world.directed).toBe(1);
  });

  it("no entry: waits", async () => {
    expect(await transcribes()).toBe("transcribed");
    expect(world.directed).toBe(0);
  });

  it("the entry of another source is no entry: waits", async () => {
    wish.makeWish("another", false);
    expect(await transcribes()).toBe("transcribed");
    expect(world.directed).toBe(0);
  });

  it("a touched card waits", async () => {
    wish.makeWish("s1", false);
    wish.touchWish("s1");
    expect(await transcribes()).toBe("transcribed");
    expect(world.directed).toBe(0);
  });

  it("'Make shorts' pressed while it transcribes only saves, and the job goes on when the transcript is ready", async () => {
    wish.makeWish("s1", false);
    wish.editWish("s1", { way: "tell", topic: "the launch week" });
    wish.askWish("s1");
    expect(world.directed).toBe(0);
    expect(await transcribes()).toBe("directing");
    expect(world.directed).toBe(1);
  });

  it("reads the wish in memory, not the device: a device that could not save still starts by itself", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("off", "SecurityError");
    });
    wish.makeWish("s1", false);
    expect(localStorage.length).toBe(0);
    expect(await transcribes()).toBe("directing");
    vi.restoreAllMocks();
  });
});

describe("the restore after a reload", () => {
  const comesBack = async (stage: SourceRecord["stage"] = "transcribed"): Promise<string> => {
    world.newest = { ...RECORD, stage };
    reload();
    await restoreSource();
    return useSourceStore.getState().status;
  };

  it("an untouched card goes on by itself", async () => {
    wish.makeWish("s1", false);
    expect(await comesBack()).toBe("directing");
    expect(world.directed).toBe(1);
  });

  it("no entry: waits, on the transcript screen", async () => {
    expect(await comesBack()).toBe("transcribed");
    expect(world.directed).toBe(0);
  });

  it("a reload while waiting comes back waiting", async () => {
    wish.makeWish("s1", false);
    wish.editWish("s1", { way: "tell", count: 3 });
    expect(await comesBack()).toBe("transcribed");
    expect(world.directed).toBe(0);
    expect(wish.savedWish("s1")?.draft).toMatchObject({ way: "tell", count: 3, touched: true });
  });

  it("Start over, then a return: waits", async () => {
    wish.makeWish("s1", false);
    wish.startOverWish("s1");
    expect(await comesBack()).toBe("transcribed");
    expect(world.directed).toBe(0);
  });

  it("a device that could not save: waits after the reload", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("off", "SecurityError");
    });
    wish.makeWish("s1", false);
    vi.restoreAllMocks();
    expect(await comesBack()).toBe("transcribed");
    expect(world.directed).toBe(0);
  });

  it("'Make shorts' was pressed before the reload: goes on", async () => {
    wish.makeWish("s1", false);
    wish.editWish("s1", { way: "tell", topic: "hiring" });
    wish.askWish("s1");
    expect(await comesBack()).toBe("directing");
    expect(world.directed).toBe(1);
  });

  it("a reload while the video still transcribes has the draft too", async () => {
    wish.makeWish("s1", false);
    wish.editWish("s1", { way: "tell", count: 5 });
    expect(await comesBack("transcribing")).toBe("idle");
    expect(useSourceStore.getState().resumable).toEqual({ sourceId: "s1", stage: "transcribing" });
    expect(wish.savedWish("s1")?.draft).toMatchObject({ way: "tell", count: 5 });
  });

  it("a source past the transcript is restored as today, whatever the wish says", async () => {
    wish.makeWish("s1", false);
    wish.touchWish("s1");
    expect(await comesBack("shorts_ready")).toBe("shorts_ready");
  });
});

describe("a source that is deleted", () => {
  it("takes its wish with it", async () => {
    wish.makeWish("s1", false);
    useSourceStore.setState({ status: "transcribing", sourceId: RECORD.sourceId });
    await cancelSource();
    expect(world.removed).toEqual(["s1"]);
    expect(localStorage.getItem(`${wish.WISH_KEY}s1`)).toBeNull();
    expect(wish.savedWish("s1")).toBeNull();
  });
});
