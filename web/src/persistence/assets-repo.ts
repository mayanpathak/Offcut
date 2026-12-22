// V6.8: the person's own clips and pictures (v6.8implementation D-859, DC-50):
// one row per item in the `assets` store, and its file `assets/<id>/source`.
// The only reader and writer of the store, and the only caller of
// `openAssetsDb`, so only a build with `layers` (its callers check the flag)
// ever opens the database at structure version 6. **A row never holds the
// file's name** (PS §17). A row whose `schemaVersion` is newer than this build
// is absent, and removed, as in every other repository (TS §23.3). A failed
// call is an `OpfsError` (D-103).
//
// The row is written last, so a folder without one is what a closed page or a
// removal left behind. `cleanUp` takes those away, but never a folder whose id
// is held (`whileHeld`): another tab may be taking that clip in.

import type { ClipId } from "../gen/domain";
import { openAssetsDb, openDb } from "./db";
import * as opfs from "./opfs";
import { ASSET_STORES, type AssetRow, DB_VERSION, STORES, type Versioned } from "./schema";

/** A folder whose file is still open is tried again this often, this far apart: Chrome lets a closed page's worker live on for about 2 s. */
const REMOVE_TRIES = 10;
const REMOVE_WAIT_MS = 500;

/** The longest label (D-860). */
export const LABEL_CHARS = 40;

function storageError(error: unknown): opfs.OpfsError {
  if (error instanceof opfs.OpfsError) {
    return error;
  }
  const quota = error instanceof DOMException && error.name === "QuotaExceededError";
  return new opfs.OpfsError(quota ? "quota" : "io", error);
}

async function guarded<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    throw storageError(error);
  }
}

/** A label as it is kept: one line, without spaces around it, of at most `LABEL_CHARS` characters as a person counts them. */
function labelOf(text: string): string {
  return [...text.replace(/\s+/gu, " ").trim()].slice(0, LABEL_CHARS).join("").trim();
}

/** Only the row's own fields are written, whatever else the object holds. */
function rowOf(row: AssetRow): AssetRow {
  const { id, picture, width, height, rotation, duration, bytes, label, thumb, addedAt, origin } = row;
  return { id, picture, width, height, rotation, duration, bytes, label: labelOf(label), thumb, addedAt, ...(origin !== undefined && { origin }) };
}

/** Keeps the item's row, replacing the one under the same id. Its file is there already. */
export function put(row: AssetRow): Promise<void> {
  return guarded(async () => {
    const db = await openAssetsDb();
    const stored: Versioned<AssetRow> = { schemaVersion: DB_VERSION, value: rowOf(row) };
    await db.put(ASSET_STORES.assets, stored, row.id);
  });
}

/** The item under `id`; `undefined` when there is none, or it was written by a newer build (then removed). */
export function get(id: string): Promise<AssetRow | undefined> {
  return guarded(async () => {
    const db = await openAssetsDb();
    const stored = await db.get(ASSET_STORES.assets, id);
    if (stored === undefined) {
      return undefined;
    }
    if (stored.schemaVersion > DB_VERSION) {
      await db.delete(ASSET_STORES.assets, id);
      return undefined;
    }
    return stored.value;
  });
}

/** Every item, oldest first; a row written by a newer build is absent, and removed. */
export function list(): Promise<AssetRow[]> {
  return guarded(async () => {
    const db = await openAssetsDb();
    const [keys, values] = await Promise.all([db.getAllKeys(ASSET_STORES.assets), db.getAll(ASSET_STORES.assets)]);
    const rows: AssetRow[] = [];
    for (const [i, stored] of values.entries()) {
      const key = keys[i];
      if (stored.schemaVersion > DB_VERSION) {
        if (key !== undefined) {
          await db.delete(ASSET_STORES.assets, key);
        }
        continue;
      }
      rows.push(stored.value);
    }
    return rows.sort((a, b) => a.addedAt - b.addedAt || a.id.localeCompare(b.id));
  });
}

/** Gives the item another label. An item that is gone stays gone. */
export async function rename(id: string, label: string): Promise<void> {
  const row = await get(id);
  if (row !== undefined) {
    await put({ ...row, label });
  }
}

/**
 * Removes the item: its row first, then its file. A file that is still open in
 * a preview cannot be removed now (D-861); `cleanUp` takes it on the next visit.
 */
export async function remove(id: string): Promise<void> {
  await guarded(async () => {
    const db = await openAssetsDb();
    await db.delete(ASSET_STORES.assets, id);
  });
  await opfs.remove(opfs.paths.assetDir(id)).catch(() => undefined);
}

/** Removes an item's folder, whose file may still be open for a moment. It never fails: what stays is the next visit's `cleanUp`'s. */
export async function removeFolder(id: string): Promise<void> {
  for (let i = 0; i < REMOVE_TRIES; i += 1) {
    try {
      await opfs.remove(opfs.paths.assetDir(id));
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, REMOVE_WAIT_MS));
    }
  }
}

/** The clips whose stored edit shows the item (D-861), read once over them all. */
export function usedBy(id: string): Promise<ClipId[]> {
  return guarded(async () => {
    const db = await openDb();
    const [keys, values] = await Promise.all([db.getAllKeys(STORES.edits), db.getAll(STORES.edits)]);
    return keys.filter((_, i) => values[i]?.value.editState.broll?.some((broll) => broll.asset.id === id) === true);
  });
}

/** The kept exports of these clips, gone: they still show an item that was deleted. A file that stays is taken by the next export. */
export async function forgetExports(clipIds: readonly ClipId[]): Promise<void> {
  if (clipIds.length === 0) {
    return;
  }
  await guarded(async () => {
    const db = await openDb();
    const [keys, values] = await Promise.all([db.getAllKeys(STORES.renderCache), db.getAll(STORES.renderCache)]);
    for (const [i, key] of keys.entries()) {
      const kept = values[i]?.value;
      if (kept !== undefined && clipIds.includes(kept.clipId)) {
        await db.delete(STORES.renderCache, key);
        await opfs.remove(kept.opfsPath).catch(() => undefined);
      }
    }
  });
}

/** Every row, gone; the files are the caller's (D-862: the account was deleted). */
export function clear(): Promise<void> {
  return guarded(async () => {
    const db = await openAssetsDb();
    await db.clear(ASSET_STORES.assets);
  });
}

/** How many items there are, and the length of their files together, for the box's limits (D-856). */
export async function totals(): Promise<{ count: number; bytes: number }> {
  const rows = await list();
  return { count: rows.length, bytes: rows.reduce((sum, row) => sum + row.bytes, 0) };
}

const lockOf = (id: string): string => `offcut-asset-${id}`;

/** Runs `work` while the item's id is held by this tab: no clean-up, in any tab, touches its folder until `work` has ended. */
export function whileHeld<T>(id: string, work: () => Promise<T>): Promise<T> {
  return navigator.locks.request(lockOf(id), work);
}

let cleaned: Promise<void> | undefined;

/**
 * Removes every folder of the box that has no row, once per visit and before
 * the first clip is taken in (D-859). One whose id is held is left alone. It
 * never fails, and it waits for no file that is still open: that folder is
 * tried again behind it.
 */
export function cleanUp(): Promise<void> {
  cleaned ??= removeOrphans().catch(() => undefined);
  return cleaned;
}

async function removeOrphans(): Promise<void> {
  for (const id of await opfs.list(opfs.paths.assetsRoot())) {
    if (!/^[0-9a-f]{16}$/u.test(id)) {
      continue;
    }
    await navigator.locks.request(lockOf(id), { ifAvailable: true }, async (lock) => {
      // Asked with the id held: a clip whose taking in ended a moment ago has its row by now.
      if (lock !== null && (await get(id)) === undefined) {
        await opfs.remove(opfs.paths.assetDir(id)).catch(() => {
          void removeFolder(id);
        });
      }
    });
  }
}
