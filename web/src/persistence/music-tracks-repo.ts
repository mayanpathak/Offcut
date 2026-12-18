// V6.7: the `musicTracks` store (v6.7implementation D-762): one row per own
// music file, under its id (16 hex digits of its kept PCM's SHA-256). The
// only reader and writer of the store, and the only caller of `openMusicDb`,
// so only a build with `music` (its callers check the flag) ever opens the
// database at structure version 5. A row holds the id, the length, the body
// loudness and the date added, **never the file's name** (PS §17). A row whose
// `schemaVersion` is newer than this build is absent, and removed, as in every
// other repository (TS §23.3). A failed call is an `OpfsError` (D-103).

import { openMusicDb } from "./db";
import { OpfsError } from "./opfs";
import { DB_VERSION, MUSIC_STORES, type MusicTrackRow, type Versioned } from "./schema";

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

/** Only the row's four fields are written, whatever else the object holds. */
function rowOf(track: MusicTrackRow): MusicTrackRow {
  return { id: track.id, durationMs: track.durationMs, bodyLufs: track.bodyLufs, addedAt: track.addedAt };
}

/** Keeps the track's row, replacing the one under the same id. */
export function put(track: MusicTrackRow): Promise<void> {
  return guarded(async () => {
    const db = await openMusicDb();
    const stored: Versioned<MusicTrackRow> = { schemaVersion: DB_VERSION, value: rowOf(track) };
    await db.put(MUSIC_STORES.musicTracks, stored, track.id);
  });
}

/** The track under `id`; `undefined` when there is none, or it was written by a newer build (then removed). */
export function get(id: string): Promise<MusicTrackRow | undefined> {
  return guarded(async () => {
    const db = await openMusicDb();
    const stored = await db.get(MUSIC_STORES.musicTracks, id);
    if (stored === undefined) {
      return undefined;
    }
    if (stored.schemaVersion > DB_VERSION) {
      await db.delete(MUSIC_STORES.musicTracks, id);
      return undefined;
    }
    return stored.value;
  });
}

/** Every track, oldest first (the list's "Your track 1", "Your track 2" …); a row written by a newer build is absent, and removed. */
export function list(): Promise<MusicTrackRow[]> {
  return guarded(async () => {
    const db = await openMusicDb();
    const [keys, values] = await Promise.all([db.getAllKeys(MUSIC_STORES.musicTracks), db.getAll(MUSIC_STORES.musicTracks)]);
    const rows: MusicTrackRow[] = [];
    for (const [i, stored] of values.entries()) {
      const key = keys[i];
      if (stored.schemaVersion > DB_VERSION) {
        if (key !== undefined) {
          await db.delete(MUSIC_STORES.musicTracks, key);
        }
        continue;
      }
      rows.push(stored.value);
    }
    return rows.sort((a, b) => a.addedAt - b.addedAt || a.id.localeCompare(b.id));
  });
}

/** Removes every track's row (clearing this computer's data, P353). */
export function clear(): Promise<void> {
  return guarded(async () => {
    const db = await openMusicDb();
    await db.clear(MUSIC_STORES.musicTracks);
  });
}
