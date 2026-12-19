// After a reload (docs/link P375): the three answers of `supplyStoredFile`, and what `cleanStale` leaves.

import { beforeEach, describe, expect, it, vi } from "vitest";

const world = vi.hoisted(() => ({
  meta: undefined as { hashPrefix: string } | undefined,
  video: undefined as File | undefined,
  newest: undefined as { sourceHashPrefix: string } | undefined,
  newestFails: false,
  blocked: [] as string[],
  taken: false,
  drop: "continued",
  calls: [] as string[],
}));
vi.mock("../persistence/link-opfs", () => ({
  readMeta: () => Promise.resolve(world.meta),
  videoFile: () => Promise.resolve(world.video),
  empty: () => Promise.resolve(void world.calls.push("empty")),
  withFolder: (work: () => Promise<unknown>) => (world.taken ? Promise.resolve("taken") : work()),
}));
vi.mock("../persistence/sources-repo", () => ({
  newest: () => (world.newestFails ? Promise.reject(new Error("no database")) : Promise.resolve(world.newest)),
  get: () => Promise.resolve(world.newest),
}));
vi.mock("../state/blockers", () => ({ forSource: () => world.blocked.shift() ?? null }));
vi.mock("./continue-source", () => ({
  dropSameFile: (file: File) => {
    world.calls.push(`drop ${String(file.size)}`);
    return Promise.resolve(world.drop);
  },
}));
const { cleanStale, supplyStoredFile } = await import("./resume-link");
const { useSourceStore } = await import("../state/source-store");
type Status = ReturnType<typeof useSourceStore.getState>["status"];
const at = (status: Status): void => useSourceStore.setState({ status, sourceId: "source-1" as never });

const video = new File(["video"], "video.mp4");

beforeEach(() => {
  Object.assign(world, { meta: { hashPrefix: "h" }, video, newest: { sourceHashPrefix: "h" }, newestFails: false, blocked: [], taken: false, drop: "continued", calls: [] });
  at("awaiting_file");
});

describe("supplyStoredFile (D-801)", () => {
  it("continues the source with the stored file, once", async () => {
    expect(await Promise.all([supplyStoredFile(), supplyStoredFile()])).toEqual(["continued", "continued"]);
    expect(world.calls).toEqual(["drop 5"]);
  });

  it("says when the browser no longer has it, or has another size of it", async () => {
    world.video = undefined;
    expect(await supplyStoredFile()).toBe("gone");
    expect(world.calls).toEqual([]);
    world.video = video;
    world.drop = "different";
    expect(await supplyStoredFile()).toBe("gone");
  });

  it("leaves a source that did not come from a link to today's ask", async () => {
    world.meta = undefined;
    expect(await supplyStoredFile()).toBe("not_a_link");
    world.meta = { hashPrefix: "another" };
    expect(await supplyStoredFile()).toBe("not_a_link");
    world.meta = { hashPrefix: "h" };
    at("idle");
    expect(await supplyStoredFile()).toBe("not_a_link");
    expect(world.calls).toEqual([]);
  });

  it("waits for the workers", async () => {
    vi.useFakeTimers();
    world.blocked = ["B_PIPELINE_BUSY", "B_PIPELINE_BUSY"];
    const answer = supplyStoredFile();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(world.calls).toEqual([]);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await answer).toBe("continued");
    vi.useRealTimers();
  });
});

describe("cleanStale (D-798)", () => {
  beforeEach(() => at("idle"));

  it("keeps the newest source's video and empties any other", async () => {
    await cleanStale();
    expect(world.calls).toEqual([]);
    world.newest = { sourceHashPrefix: "another" };
    await cleanStale();
    expect(world.calls).toEqual(["empty"]);
  });

  it("empties it without a source, and what a closed tab left half written", async () => {
    world.newest = undefined;
    await cleanStale();
    world.newest = { sourceHashPrefix: "h" };
    world.meta = undefined;
    await cleanStale();
    expect(world.calls).toEqual(["empty", "empty"]);
  });

  it("touches nothing while it may be in use, or when the sources cannot be read", async () => {
    world.newest = undefined;
    for (const status of ["probing", "gated"] as const) {
      at(status);
      await cleanStale();
    }
    at("idle");
    world.blocked = ["B_PIPELINE_BUSY"];
    await cleanStale();
    world.taken = true;
    await cleanStale();
    world.taken = false;
    world.newestFails = true;
    await cleanStale();
    expect(world.calls).toEqual([]);
  });
});
