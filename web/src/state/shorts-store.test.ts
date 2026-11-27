// V6.4: the list on the page (v6.4implementation §11, D-582): rows kept in
// list order, one row replaced in place, another source's row refused, and a
// clear that leaves nothing.

import { beforeEach, describe, expect, it } from "vitest";

import type { SourceId } from "../workers/protocol";
import { type ListedShort, useShortsStore } from "./shorts-store";

const S1 = "source-1" as SourceId;
const S2 = "source-2" as SourceId;

function row(sourceId: SourceId, shortId: number, change: Partial<ListedShort> = {}): ListedShort {
  const { clipId } = { clipId: `clip-${shortId}` } as unknown as ListedShort;
  return { sourceId, shortId, spec: {} as ListedShort["spec"], clipId, state: "queued", kept: false, deleted: false, ...change };
}

describe("shorts-store", () => {
  beforeEach(() => {
    useShortsStore.getState().clear();
  });

  it("starts empty and holds the rows in list order", () => {
    expect(useShortsStore.getState()).toMatchObject({ sourceId: null, rows: [], queue: "idle", open: null });
    useShortsStore.getState().setRows(S1, [row(S1, 2), row(S1, 0), row(S1, 1)]);
    expect(useShortsStore.getState().rows.map((r) => r.shortId)).toEqual([0, 1, 2]);
    expect(useShortsStore.getState().sourceId).toBe(S1);
  });

  it("replaces one row where its short is, adds a new one in order, and refuses another source's", () => {
    const store = useShortsStore.getState();
    store.setRows(S1, [row(S1, 0), row(S1, 2)]);
    store.putRow(row(S1, 2, { state: "ready" }));
    store.putRow(row(S1, 1));
    store.putRow(row(S2, 0, { state: "failed" }));
    expect(useShortsStore.getState().rows.map((r) => [r.shortId, r.state])).toEqual([
      [0, "queued"],
      [1, "queued"],
      [2, "ready"],
    ]);
  });

  it("keeps the queue's state and the open short, and clears to nothing", () => {
    const store = useShortsStore.getState();
    store.setRows(S1, [row(S1, 0)]);
    store.setQueue("paused");
    store.setOpen(0);
    expect(useShortsStore.getState()).toMatchObject({ queue: "paused", open: 0 });
    useShortsStore.getState().clear();
    expect(useShortsStore.getState()).toMatchObject({ sourceId: null, rows: [], queue: "idle", open: null });
  });
});
