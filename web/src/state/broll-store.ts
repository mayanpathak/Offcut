// V6.8 (v6.8implementation §4, D-856 to D-862; P396): the box of the person's
// own clips and pictures, as the page shows it. `usecases/import-asset.ts`
// writes here what is taken in, what waits and what was refused; the stored
// rows are `persistence/assets-repo.ts`'. Nothing here holds a file's name.

import { create } from "zustand";

import type { AssetRef, Broll, BrollAt, OutSpan, WordIdx } from "../gen/domain";

/** One item of the box: its stored row. */
export type BoxItem = Omit<AssetRef, "start"> & { bytes: number; label: string; thumb: Blob; addedAt: number; origin?: "pixabay" };

/** Why a file was not taken in. `copy/broll.ts` has the words for each. */
export type AssetRefusal =
  | "too_long"
  | "too_large"
  | "too_large_picture"
  | "too_many_pixels"
  | "hdr"
  | "unreadable"
  | "unreadable_picture"
  | "unknown_kind"
  | "no_room"
  | "box_full"
  | "box_heavy"
  | "failed";

/**
 * What the picker is open for (P398): the words, as they are shown, and where they stand; `changes`: the row whose clip is chosen again;
 * `search` (P407): the AI's suggestion, searched on the Stock tab as the picker opens; `clicked` (QT2): the word it was opened on.
 */
export type BrollSpot = { at: BrollAt; words: string; span: OutSpan | undefined; changes?: Broll; search?: string; clicked?: WordIdx };

type BrollState = {
  /** Oldest first. */
  items: readonly BoxItem[];
  /** How many files are being taken in, or wait for their turn. */
  waiting: number;
  /** Why the last file that was refused was refused; `null` once another is added. */
  refused: AssetRefusal | null;
  /** Whether the browser promised not to remove the items; `null` until it was asked. */
  lasting: boolean | null;
  /** The picker's; `null` while it is closed. */
  picking: BrollSpot | null;
  /** P399 (D-882): how many shorts of the batch under way could not show every B-roll. */
  fell: number;
  /** One more of them; `0` starts again. */
  fellBack: (shorts: 0 | 1) => void;
  pick: (spot: BrollSpot | null) => void;
  started: () => void;
  ended: (result: { item: BoxItem } | { refused: AssetRefusal } | null) => void;
  asked: (lasting: boolean) => void;
  /** P397: the stored items, read again. */
  show: (items: readonly BoxItem[]) => void;
  named: (id: string, label: string) => void;
  gone: (id: string) => void;
};

export const useBrollStore = create<BrollState>((set) => ({
  items: [],
  waiting: 0,
  refused: null,
  lasting: null,
  picking: null,
  fell: 0,
  fellBack: (shorts) => {
    set((s) => ({ fell: shorts === 0 ? 0 : s.fell + 1 }));
  },
  pick: (picking) => {
    set({ picking });
  },
  started: () => {
    set((s) => ({ waiting: s.waiting + 1, refused: null }));
  },
  ended: (result) => {
    set((s) => ({
      waiting: Math.max(0, s.waiting - 1),
      ...(result !== null && "item" in result && { items: [...s.items, result.item] }),
      ...(result !== null && "refused" in result && { refused: result.refused }),
    }));
  },
  asked: (lasting) => {
    set({ lasting });
  },
  show: (items) => {
    set({ items });
  },
  named: (id, label) => {
    set((s) => ({ items: s.items.map((item) => (item.id === id ? { ...item, label } : item)) }));
  },
  gone: (id) => {
    set((s) => ({ items: s.items.filter((item) => item.id !== id) }));
  },
}));
