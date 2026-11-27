// V6.4: the list of shorts on the long page (v6.4implementation §11, D-582).
// The use-cases write here; the page reads. Nothing here is stored:
// `shorts-repo.ts` holds the rows that survive a reload, and this store is
// filled from it.

import { create } from "zustand";

import type { ClipId, ShortId, ShortSpec } from "../gen/domain";
import type { SourceId } from "../workers/protocol";

/**
 * A short of the list, as the page shows it: the fields of `schema.ts`' `ShortRow`
 * (the state layer does not import `persistence/`; a row read there is this type).
 */
export type ListedShort = {
  sourceId: SourceId;
  shortId: ShortId;
  spec: ShortSpec;
  clipId: ClipId;
  state: "queued" | "copied" | "preparing" | "ready" | "failed";
  kept: boolean;
  deleted: boolean;
  posterPath?: string;
  failure?: string;
};

/**
 * Where the queue that prepares the shorts stands (§11.1): not started,
 * working through the list, paused while a short is open (F-5), or done.
 */
export type ShortsQueueState = "idle" | "running" | "paused" | "done";

export type ShortsState = {
  /** The source the rows are of; `null` with no list. */
  sourceId: SourceId | null;
  /** The source's shorts in list order. */
  rows: ListedShort[];
  queue: ShortsQueueState;
  /** The short open as a clip, by its id in the list; `null` on the list itself. */
  open: ShortId | null;
  /** The list, as `shorts-repo.ts` gives it. */
  setRows(sourceId: SourceId, rows: readonly ListedShort[]): void;
  /** One row changed: replaced where its `shortId` is, added otherwise, the list kept in order. */
  putRow(row: ListedShort): void;
  setQueue(queue: ShortsQueueState): void;
  setOpen(open: ShortId | null): void;
  /** No list: a new source, a cancel, a replace. */
  clear(): void;
};

const EMPTY: Pick<ShortsState, "sourceId" | "queue" | "open"> = { sourceId: null, queue: "idle", open: null };

export const useShortsStore = create<ShortsState>()((set, get) => ({
  ...EMPTY,
  rows: [],
  setRows(sourceId, rows) {
    set({ sourceId, rows: [...rows].sort((a, b) => a.shortId - b.shortId) });
  },
  putRow(row) {
    const { sourceId, rows } = get();
    if (sourceId !== null && row.sourceId !== sourceId) {
      return;
    }
    const others = rows.filter((r) => r.shortId !== row.shortId);
    set({ sourceId: row.sourceId, rows: [...others, row].sort((a, b) => a.shortId - b.shortId) });
  },
  setQueue(queue) {
    set({ queue });
  },
  setOpen(open) {
    set({ open });
  },
  clear() {
    set({ ...EMPTY, rows: [] });
  },
}));
