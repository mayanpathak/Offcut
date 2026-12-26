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
  /** V6.5 (P286): when the poster's file was drawn again on this page (its path is the same): the card reads it again. Never stored. */
  posterDrawn?: number;
  /** V6.10 (D-1128): the brand the poster was drawn with; absent: none. */
  posterBrand?: string;
  /** V6.9 (D-934): the later batch that made the row, by its id; a row of the first list has none. */
  ask?: string;
  /** V6.9 (D-932, D-934): picked by hand in the transcript. */
  picked?: boolean;
};

/**
 * Where the queue that prepares the shorts stands (§11.1): not started,
 * working through the list, paused while a short is open (F-5), or done.
 */
export type ShortsQueueState = "idle" | "running" | "paused" | "done";

/**
 * V6.4 (D-589, D-590, P265): "Export kept shorts", while it runs and after:
 * the one Free confirm, the folder being chosen, a short exporting, the pause
 * for "Download short n of m" (AQ-6), and the summary.
 */
export type ExportBatch = {
  phase: "confirm" | "choosing" | "running" | "waiting" | "done";
  /** The shorts the batch exports, in list order (on Free, as many as are left). */
  shortIds: ShortId[];
  /** Kept shorts not exported: Free had no export left for them (D-589). */
  skipped: number;
  /** Free: the exports left this month before the batch; absent on Creator. */
  left?: number;
  /** The folder chosen, by name; absent: a click per short. */
  folder?: string;
  /** The short exporting or waiting, from 1. */
  at: number;
  done: number;
  failed: ShortId[];
  /** V6.6b (QT22, known issue 3): the batch is "Faster: 720p" (Creator, with the finished look); absent: 1080p, as before. */
  faster?: true;
};

export type ShortsState = {
  /** The source the rows are of; `null` with no list. */
  sourceId: SourceId | null;
  /** The source's shorts in list order. */
  rows: ListedShort[];
  queue: ShortsQueueState;
  /** The short open as a clip, by its id in the list; `null` on the list itself. */
  open: ShortId | null;
  /** V6.4 (P265): the export of the kept shorts; `null` when none. */
  exporting: ExportBatch | null;
  /** V6.9 (D-938): a later batch asks or copies, so Open, the export and "Start over" are held back. Absent: none runs. */
  later?: boolean;
  setLater(later: boolean): void;
  /** V6.9 (P454, D-957): a short is being opened and still waits for the queue to let go of the one in hand, so no later batch starts. Absent: none is. */
  opening?: boolean;
  setOpening(opening: boolean): void;
  /** The list, as `shorts-repo.ts` gives it. */
  setRows(sourceId: SourceId, rows: readonly ListedShort[]): void;
  /** One row changed: replaced where its `shortId` is, added otherwise, the list kept in order. */
  putRow(row: ListedShort): void;
  setQueue(queue: ShortsQueueState): void;
  setOpen(open: ShortId | null): void;
  setExporting(exporting: ExportBatch | null): void;
  /** No list: a new source, a cancel, a replace. */
  clear(): void;
};

const EMPTY: Pick<ShortsState, "sourceId" | "queue" | "open" | "exporting"> = { sourceId: null, queue: "idle", open: null, exporting: null };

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
  setExporting(exporting) {
    set({ exporting });
  },
  setLater(later) {
    set({ later });
  },
  setOpening(opening) {
    set({ opening });
  },
  clear() {
    set({ ...EMPTY, rows: [] });
  },
}));
