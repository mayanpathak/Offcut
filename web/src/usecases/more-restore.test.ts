// @vitest-environment jsdom
// V6.9 P445 (plan §6.4 "Later batches", its sixth point; D-938): the restore's one line behind `shorts_control`.
// After a reload of a ready list, a later batch's shorts that were copied and not yet prepared start the queue
// again; a list whose shorts are all ready, or whose new rows are still queued (they ask for the file), starts
// nothing; with the flag off the line is never reached. The real `continue-source.ts` and `run-source-pipeline.ts`.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SourceInfo, Transcript } from "../gen/domain";
import type { ShortRow, SourceId, SourceRecord } from "../persistence/schema";

const world = vi.hoisted((): { control: boolean; newest: unknown; rows: unknown[]; passes: number } => ({ control: true, newest: undefined, rows: [], passes: 0 }));
const MASTER = { words: [], sentences: [] } as unknown as Transcript;

vi.mock("../config/features", async (actual) => {
  const real = await actual<typeof import("../config/features")>();
  return { ...real, FEATURES: Object.defineProperties({ ...real.FEATURES, long_video: true, cuts: true, director: true }, { shorts_control: { get: () => world.control } }) };
});
vi.mock("../workers/pool", () => ({ pool: { cancel: () => Promise.resolve() }, WorkerCallError: class extends Error {} }));
vi.mock("../persistence/sources-repo", () => ({
  getMaster: () => Promise.resolve(MASTER),
  newest: () => Promise.resolve(world.newest),
}));
vi.mock("../persistence/shorts-repo", () => ({ listBySource: () => Promise.resolve(world.rows) }));
vi.mock("../persistence/source-shorts", () => ({ removeShortsOf: () => Promise.resolve() }));
vi.mock("./prepare-shorts", () => ({
  allowShorts: () => undefined,
  shortsRunning: () => false,
  whileResting: () => Promise.resolve(),
  prepareShorts: () => {
    world.passes += 1;
    return Promise.resolve("done");
  },
}));
vi.mock("./frame-shorts", () => ({ finishFraming: () => Promise.resolve() }));
vi.mock("../platform/wake-lock", () => ({
  holdAwake: () => ({ release: () => undefined }),
  showProgressInTitle: () => undefined,
}));
vi.mock("../analytics/client", () => ({ track: () => undefined }));

const { restoreSource } = await import("./continue-source");
const { useSourceStore } = await import("../state/source-store");
const { useShortsStore } = await import("../state/shorts-store");

const RECORD: SourceRecord = {
  sourceId: "s1" as SourceId,
  createdAt: 1,
  lastOpenedAt: 1,
  sourceInfo: { duration: 720_000 } as SourceInfo,
  sourceBytes: 8 as SourceRecord["sourceBytes"],
  sourceHashPrefix: "h",
  stage: "shorts_ready",
  pcm16Seconds: 720,
  levelP95: -21,
  windowsDone: 9,
  windowsTotal: 9,
  direct: true,
};
const row = (shortId: number, state: ShortRow["state"], ask?: string): ShortRow =>
  ({ sourceId: "s1", shortId, spec: {}, clipId: `c${String(shortId)}`, state, kept: false, deleted: false, ...(ask === undefined ? {} : { ask }) }) as unknown as ShortRow;

async function reload(rows: ShortRow[]): Promise<void> {
  world.rows = rows;
  world.newest = RECORD;
  await restoreSource();
  // The line starts the queue without waiting for it.
  await Promise.resolve();
  await Promise.resolve();
}

beforeEach(() => {
  localStorage.clear();
  world.control = true;
  world.passes = 0;
  useSourceStore.setState({ status: "idle", sourceId: null });
  useShortsStore.getState().clear();
});

describe("a reload of a ready list with a later batch in it (P445)", () => {
  it.each(["copied", "preparing"] as const)("a row left %s starts the queue again", async (state) => {
    await reload([row(0, "ready"), row(1, "ready"), row(2, state, "batch")]);
    expect(useSourceStore.getState().status).toBe("shorts_ready");
    expect(useShortsStore.getState().rows).toHaveLength(3);
    expect(world.passes).toBe(1);
  });

  it("a list whose shorts are all ready starts nothing", async () => {
    await reload([row(0, "ready"), row(1, "ready")]);
    expect(world.passes).toBe(0);
  });

  it("rows still queued start nothing here: they ask for the file", async () => {
    await reload([row(0, "ready"), row(1, "queued", "batch")]);
    expect(useSourceStore.getState().status).toBe("shorts_ready");
    expect(world.passes).toBe(0);
  });

  it("with the control off the line is not reached", async () => {
    world.control = false;
    await reload([row(0, "ready"), row(1, "copied", "batch")]);
    expect(useSourceStore.getState().status).toBe("shorts_ready");
    expect(world.passes).toBe(0);
  });
});

// V6.10 (P557, D-1108): the restore leaves what the block above the list reads: the wish, the list and the mark.
describe("a reload while more shorts were being chosen (P557)", () => {
  it("the list is there with the wish as it was, the mark is found, and nothing is asked or prepared", async () => {
    const wish = await import("../state/wish-store");
    const { cutAsk } = await import("./cut-ask");
    wish.makeWish("s1", false);
    wish.editWish("s1", { topic: "pricing", count: 2 });
    const id = wish.askIdFor("s1", "hash");
    wish.useWishStore.setState({ sourceId: null, saved: null });
    sessionStorage.setItem("offcut.asking", JSON.stringify({ sourceId: "s1", at: 1 }));
    await reload([row(0, "ready"), row(1, "ready")]);
    expect(useSourceStore.getState().status).toBe("shorts_ready");
    expect(wish.savedWish("s1")).toMatchObject({ askId: id, asked: false, draft: { topic: "pricing", count: 2 } });
    expect(world.passes).toBe(0);
    expect(cutAsk("s1")).toBe(true);
  });
});
