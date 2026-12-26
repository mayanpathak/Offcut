// V6.4: the `shorts` store (v6.4implementation §11.2, D-582): one row per
// short of a source's list, under `[sourceId, shortId]`. The only reader and
// writer of the store, and the only caller of `openShortsDb`, so only a build
// that directs (its callers check `director`), or a device that already holds
// shorts, ever opens the database at structure version 4. A row whose
// `schemaVersion` is newer than this build is absent, and removed, as in every
// other repository (TS §23.3). A failed call is an `OpfsError` (D-103).

import type { ShortId } from "../gen/domain";
import { openShortsDb } from "./db";
import { OpfsError } from "./opfs";
import { DB_VERSION, SHORT_STORES, type ShortRow, type SourceId, type Versioned } from "./schema";

function storageError(error: unknown): OpfsError {
  if (error instanceof OpfsError) {
    return error;
  }
  const quota = error instanceof DOMException && error.name === "QuotaExceededError";
  return new OpfsError(quota ? "quota" : "io", error);
}

async function guarded<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    throw storageError(error);
  }
}

/** Every key of a source's shorts: `[id, 0]` to `[id, +∞)` (a `ShortId` is a whole number from 0). */
function sourceRange(id: SourceId): IDBKeyRange {
  return IDBKeyRange.bound([id, 0], [id, Number.MAX_SAFE_INTEGER]);
}

/** Keeps the row, replacing the one under the same source and short. */
export function put(row: ShortRow): Promise<void> {
  return guarded(async () => {
    const db = await openShortsDb();
    const stored: Versioned<ShortRow> = { schemaVersion: DB_VERSION, value: row };
    await db.put(SHORT_STORES.shorts, stored, [row.sourceId, row.shortId]);
  });
}

/**
 * V6.9 (v6.9implementation D-928): the rows of a later batch, written after
 * the highest row the source has: **the highest id is read and the rows are
 * written in one transaction**, so two tabs never write over each other's
 * rows. Each row's `shortId`, and its spec's `id`, become the next free ones
 * in the order given; the rows as written are returned. With no row: from 0.
 */
export function putAfterHighest(id: SourceId, rows: readonly ShortRow[]): Promise<ShortRow[]> {
  return guarded(async () => {
    const db = await openShortsDb();
    const tx = db.transaction(SHORT_STORES.shorts, "readwrite");
    const keys = await tx.store.getAllKeys(sourceRange(id));
    const highest = keys.reduce((most, key) => Math.max(most, key[1]), -1);
    const written = rows.map((row, index): ShortRow => {
      const shortId = highest + 1 + index;
      return { ...row, sourceId: id, shortId, spec: { ...row.spec, id: shortId } };
    });
    for (const row of written) {
      await tx.store.put({ schemaVersion: DB_VERSION, value: row }, [id, row.shortId]);
    }
    await tx.done;
    return written;
  });
}

/** The source's shorts in list order (by `shortId`); a row written by a newer build is absent, and removed. */
export function listBySource(id: SourceId): Promise<ShortRow[]> {
  return guarded(async () => {
    const db = await openShortsDb();
    const range = sourceRange(id);
    const [keys, values] = await Promise.all([db.getAllKeys(SHORT_STORES.shorts, range), db.getAll(SHORT_STORES.shorts, range)]);
    const rows: ShortRow[] = [];
    for (const [i, stored] of values.entries()) {
      const key = keys[i];
      if (stored.schemaVersion > DB_VERSION) {
        if (key !== undefined) {
          await db.delete(SHORT_STORES.shorts, key);
        }
        continue;
      }
      rows.push(stored.value);
    }
    return rows.sort((a, b) => a.shortId - b.shortId);
  });
}

/** What a row's card may change once the list is made: its state and the person's marks. */
export type ShortRowChange = Partial<Pick<ShortRow, "state" | "kept" | "deleted" | "posterPath" | "posterBrand" | "failure">>;

/** Merges `change` into the row; `undefined` (and nothing written) when there is no such row. */
export function updateState(id: SourceId, shortId: ShortId, change: ShortRowChange): Promise<ShortRow | undefined> {
  return guarded(async () => {
    const db = await openShortsDb();
    const stored = await db.get(SHORT_STORES.shorts, [id, shortId]);
    if (stored === undefined) {
      return undefined;
    }
    if (stored.schemaVersion > DB_VERSION) {
      await db.delete(SHORT_STORES.shorts, [id, shortId]);
      return undefined;
    }
    const next: ShortRow = { ...stored.value, ...change };
    await db.put(SHORT_STORES.shorts, { schemaVersion: DB_VERSION, value: next }, [id, shortId]);
    return next;
  });
}

/**
 * V6.5 (v6.5implementation D-641, D-644): marks the row's poster as drawn
 * before the short's path came. Read and written in one transaction, so it
 * never puts back a state another write has since replaced. `false`, and
 * nothing written, when there is no such row.
 */
export function markPosterStale(id: SourceId, shortId: ShortId): Promise<boolean> {
  return guarded(async () => {
    const db = await openShortsDb();
    const tx = db.transaction(SHORT_STORES.shorts, "readwrite");
    const stored = await tx.store.get([id, shortId]);
    if (stored === undefined || stored.schemaVersion > DB_VERSION) {
      await tx.done;
      return false;
    }
    await tx.store.put({ schemaVersion: stored.schemaVersion, value: { ...stored.value, posterStale: true } }, [id, shortId]);
    await tx.done;
    return true;
  });
}

/**
 * V6.5 (P286; D-644): the row's poster has been drawn again with its path:
 * the mark of `markPosterStale` is taken off and the poster's path kept, in
 * one transaction. `false`, and nothing written, when there is no such row.
 */
export function posterRedrawn(id: SourceId, shortId: ShortId, posterPath: string, posterBrand?: string): Promise<boolean> {
  return guarded(async () => {
    const db = await openShortsDb();
    const tx = db.transaction(SHORT_STORES.shorts, "readwrite");
    const stored = await tx.store.get([id, shortId]);
    if (stored === undefined || stored.schemaVersion > DB_VERSION) {
      await tx.done;
      return false;
    }
    // V6.10 (D-1128): and the brand it was drawn with, when there is one to name.
    const next: ShortRow = { ...stored.value, posterPath, ...(posterBrand !== undefined && { posterBrand }) };
    delete next.posterStale;
    await tx.store.put({ schemaVersion: stored.schemaVersion, value: next }, [id, shortId]);
    await tx.done;
    return true;
  });
}

/** Every row of the source, gone; another source's rows stay. */
export function removeBySource(id: SourceId): Promise<void> {
  return guarded(async () => {
    const db = await openShortsDb();
    await db.delete(SHORT_STORES.shorts, sourceRange(id));
  });
}

/** V6.4 (D-601, P259): one row gone ("Continue with the shorts already kept" drops the uncopied); the others stay. */
export function removeRow(id: SourceId, shortId: ShortId): Promise<void> {
  return guarded(async () => {
    const db = await openShortsDb();
    await db.delete(SHORT_STORES.shorts, [id, shortId]);
  });
}
