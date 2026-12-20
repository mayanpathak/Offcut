// Opening the browser database, and the `meta` store.

import { type IDBPDatabase, openDB } from "idb";

import {
  // V6.8 (D-859): structure version 6, the person's own clips.
  ASSET_STORES,
  ASSETS_STRUCTURE_VERSION,
  DB_NAME,
  DB_STRUCTURE_VERSION,
  DB_VERSION,
  // V6.7 (D-762): structure version 5, your own music.
  MUSIC_STORES,
  MUSIC_STRUCTURE_VERSION,
  type OffcutAssetsDb,
  type OffcutMusicDb,
  type OffcutDb,
  type OffcutPlansDb,
  type OffcutShortsDb,
  type OffcutSourcesDb,
  PLAN_STORES,
  PLANS_STRUCTURE_VERSION,
  SHORT_STORES,
  SHORTS_STRUCTURE_VERSION,
  SOURCE_STORES,
  STORES,
  type Versioned,
} from "./schema";

type Upgrade = (db: IDBPDatabase<OffcutSourcesDb>) => void;

/**
 * The upgrade to version `n` is entry `n - 1`. Opening the database runs, in
 * order, every upgrade the stored database has not had yet.
 */
const UPGRADES: readonly Upgrade[] = [
  // 1: all eight stores (D-6). Keys are given on every write.
  (db) => {
    for (const store of Object.values(STORES)) {
      db.createObjectStore(store);
    }
  },
  // 2 (V6.1, D-414): the three source stores, made only when the long path first opens them.
  (db) => {
    for (const store of Object.values(SOURCE_STORES)) {
      db.createObjectStore(store);
    }
  },
  // 3 (V6.2, D-469): the `plans` store, made only when `plans-repo.ts` first opens it.
  // Opened from 1, upgrade 2 runs first, so the source stores exist, empty.
  (db) => {
    (db as unknown as IDBPDatabase<OffcutPlansDb>).createObjectStore(PLAN_STORES.plans);
  },
  // 4 (V6.4, D-582): the `shorts` store, made only when `shorts-repo.ts` first opens it.
  // Opened from 1, 2 or 3, the upgrades before it run first, so their stores exist.
  (db) => {
    (db as unknown as IDBPDatabase<OffcutShortsDb>).createObjectStore(SHORT_STORES.shorts);
  },
  // 5 (V6.7, D-762): the `musicTracks` store, made only when `music-tracks-repo.ts` first opens it.
  // Opened from 1 to 4, the upgrades before it run first, so their stores exist.
  (db) => {
    (db as unknown as IDBPDatabase<OffcutMusicDb>).createObjectStore(MUSIC_STORES.musicTracks);
  },
  // 6 (V6.8, D-859): the `assets` store, made only when `assets-repo.ts` first opens it.
  // Opened from 1 to 5, the upgrades before it run first, so their stores exist.
  (db) => {
    (db as unknown as IDBPDatabase<OffcutAssetsDb>).createObjectStore(ASSET_STORES.assets);
  },
];

/** The upgrades from `oldVersion` up to the version being opened, and no further. */
function runUpgrades(db: IDBPDatabase<OffcutSourcesDb>, oldVersion: number, newVersion: number | null): void {
  for (const upgrade of UPGRADES.slice(oldVersion, newVersion ?? DB_VERSION)) {
    upgrade(db);
  }
}

function isVersionError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "VersionError";
}

let opened: Promise<IDBPDatabase<OffcutDb>> | undefined;

/** The database, opened once. A failed attempt is forgotten, so a later call tries again. */
export function openDb(): Promise<IDBPDatabase<OffcutDb>> {
  opened ??= open().catch((error: unknown) => {
    opened = undefined;
    throw error;
  });
  return opened;
}

async function open(): Promise<IDBPDatabase<OffcutDb>> {
  try {
    return await openAt(DB_VERSION);
  } catch (error) {
    // V6.1 (D-414, §12.4): the database is newer than this path asks for (the long
    // path upgraded it, or a later build did). Open it as it is; this path uses only
    // the stores it knows, which every later version keeps.
    if (isVersionError(error)) {
      return openAt(undefined);
    }
    throw error;
  }
}

function openAt(version: number | undefined): Promise<IDBPDatabase<OffcutDb>> {
  return openDB<OffcutDb>(DB_NAME, version, {
    upgrade(db, oldVersion, newVersion) {
      runUpgrades(db as unknown as IDBPDatabase<OffcutSourcesDb>, oldVersion, newVersion);
    },
    // A newer build in another tab wants to upgrade: let it.
    blocking(_currentVersion, _blockedVersion, event) {
      (event.target as IDBDatabase).close();
      opened = undefined;
    },
    terminated() {
      opened = undefined;
    },
  });
}

let openedSources: Promise<IDBPDatabase<OffcutSourcesDb>> | undefined;

/**
 * V6.1 (D-414): the database at structure version 2, with the source stores,
 * upgraded on first use. Only `sources-repo.ts` calls this, so a build with
 * `long_video` off never upgrades anyone's database. A connection the clip
 * path holds at version 1 closes itself when asked (`blocking`).
 */
export function openSourcesDb(): Promise<IDBPDatabase<OffcutSourcesDb>> {
  openedSources ??= openSources().catch((error: unknown) => {
    openedSources = undefined;
    throw error;
  });
  return openedSources;
}

async function openSources(): Promise<IDBPDatabase<OffcutSourcesDb>> {
  const at = (version: number | undefined) =>
    openDB<OffcutSourcesDb>(DB_NAME, version, {
      upgrade(db, oldVersion, newVersion) {
        runUpgrades(db, oldVersion, newVersion);
      },
      blocking(_currentVersion, _blockedVersion, event) {
        (event.target as IDBDatabase).close();
        openedSources = undefined;
      },
      terminated() {
        openedSources = undefined;
      },
    });
  try {
    return await at(DB_STRUCTURE_VERSION);
  } catch (error) {
    if (isVersionError(error)) {
      return at(undefined);
    }
    throw error;
  }
}

let openedPlans: Promise<IDBPDatabase<OffcutPlansDb>> | undefined;

/**
 * V6.2 (D-469): the database at structure version 3, with the `plans` store,
 * upgraded on first use, as `openSourcesDb` opens version 2. Only
 * `plans-repo.ts` calls this, and only with `ai_plan` on, so a build with the
 * flag off never upgrades anyone's database. A connection the clip path or the
 * long path holds closes itself when asked (`blocking`); a database newer than
 * 3 is opened as it is (`VersionError`), as V6.1's two openers do.
 */
export function openPlansDb(): Promise<IDBPDatabase<OffcutPlansDb>> {
  openedPlans ??= openPlans().catch((error: unknown) => {
    openedPlans = undefined;
    throw error;
  });
  return openedPlans;
}

async function openPlans(): Promise<IDBPDatabase<OffcutPlansDb>> {
  const at = (version: number | undefined) =>
    openDB<OffcutPlansDb>(DB_NAME, version, {
      upgrade(db, oldVersion, newVersion) {
        runUpgrades(db as unknown as IDBPDatabase<OffcutSourcesDb>, oldVersion, newVersion);
      },
      blocking(_currentVersion, _blockedVersion, event) {
        (event.target as IDBDatabase).close();
        openedPlans = undefined;
      },
      terminated() {
        openedPlans = undefined;
      },
    });
  try {
    return await at(PLANS_STRUCTURE_VERSION);
  } catch (error) {
    if (isVersionError(error)) {
      return at(undefined);
    }
    throw error;
  }
}

let openedShorts: Promise<IDBPDatabase<OffcutShortsDb>> | undefined;

/**
 * V6.4 (D-582): the database at structure version 4, with the `shorts` store,
 * upgraded on first use, as the plan path opens version 3. Only
 * `shorts-repo.ts` calls this, and only where shorts exist or `director` is on,
 * so a build with the flag off never upgrades anyone's database. A connection
 * another path holds closes itself when asked (`blocking`); a database newer
 * than 4 is opened as it is (`VersionError`), as the three openers above do.
 */
export function openShortsDb(): Promise<IDBPDatabase<OffcutShortsDb>> {
  openedShorts ??= openShorts().catch((error: unknown) => {
    openedShorts = undefined;
    throw error;
  });
  return openedShorts;
}

async function openShorts(): Promise<IDBPDatabase<OffcutShortsDb>> {
  const at = (version: number | undefined) =>
    openDB<OffcutShortsDb>(DB_NAME, version, {
      upgrade(db, oldVersion, newVersion) {
        runUpgrades(db as unknown as IDBPDatabase<OffcutSourcesDb>, oldVersion, newVersion);
      },
      blocking(_currentVersion, _blockedVersion, event) {
        (event.target as IDBDatabase).close();
        openedShorts = undefined;
      },
      terminated() {
        openedShorts = undefined;
      },
    });
  try {
    return await at(SHORTS_STRUCTURE_VERSION);
  } catch (error) {
    if (isVersionError(error)) {
      return at(undefined);
    }
    throw error;
  }
}

let openedMusic: Promise<IDBPDatabase<OffcutMusicDb>> | undefined;

/**
 * V6.7 (D-762): the database at structure version 5, with the `musicTracks`
 * store, upgraded on first use, as the shorts open version 4. Only
 * `music-tracks-repo.ts` calls this, and only on a build with `music`, so a
 * build without the flag never upgrades anyone's database. A connection
 * another path holds closes itself when asked (`blocking`); a database newer
 * than 5 is opened as it is (`VersionError`), as the four openers above do.
 */
export function openMusicDb(): Promise<IDBPDatabase<OffcutMusicDb>> {
  openedMusic ??= openMusic().catch((error: unknown) => {
    openedMusic = undefined;
    throw error;
  });
  return openedMusic;
}

async function openMusic(): Promise<IDBPDatabase<OffcutMusicDb>> {
  const at = (version: number | undefined) =>
    openDB<OffcutMusicDb>(DB_NAME, version, {
      upgrade(db, oldVersion, newVersion) {
        runUpgrades(db as unknown as IDBPDatabase<OffcutSourcesDb>, oldVersion, newVersion);
      },
      blocking(_currentVersion, _blockedVersion, event) {
        (event.target as IDBDatabase).close();
        openedMusic = undefined;
      },
      terminated() {
        openedMusic = undefined;
      },
    });
  try {
    return await at(MUSIC_STRUCTURE_VERSION);
  } catch (error) {
    if (isVersionError(error)) {
      return at(undefined);
    }
    throw error;
  }
}

let openedAssets: Promise<IDBPDatabase<OffcutAssetsDb>> | undefined;

/**
 * V6.8 (D-859, DC-50): the database at structure version 6, with the `assets`
 * store, upgraded on first use, as your own music opens version 5. Only
 * `assets-repo.ts` calls this, and only on a build with `layers`, so a build
 * without the flag never upgrades anyone's database. A connection another path
 * holds closes itself when asked (`blocking`); a database newer than 6 is
 * opened as it is (`VersionError`), as the five openers above do.
 */
export function openAssetsDb(): Promise<IDBPDatabase<OffcutAssetsDb>> {
  openedAssets ??= openAssets().catch((error: unknown) => {
    openedAssets = undefined;
    throw error;
  });
  return openedAssets;
}

async function openAssets(): Promise<IDBPDatabase<OffcutAssetsDb>> {
  const at = (version: number | undefined) =>
    openDB<OffcutAssetsDb>(DB_NAME, version, {
      upgrade(db, oldVersion, newVersion) {
        runUpgrades(db as unknown as IDBPDatabase<OffcutSourcesDb>, oldVersion, newVersion);
      },
      blocking(_currentVersion, _blockedVersion, event) {
        (event.target as IDBDatabase).close();
        openedAssets = undefined;
      },
      terminated() {
        openedAssets = undefined;
      },
    });
  try {
    return await at(ASSETS_STRUCTURE_VERSION);
  } catch (error) {
    if (isVersionError(error)) {
      return at(undefined);
    }
    throw error;
  }
}

/** The value stored under `key`, or `undefined` if there is none. */
export async function metaGet<T>(key: string): Promise<T | undefined> {
  const db = await openDb();
  const stored = await db.get(STORES.meta, key);
  if (stored === undefined) {
    return undefined;
  }
  if (stored.schemaVersion > DB_VERSION) {
    // Written by a newer build: absent to this one, and removed (TS §23.3).
    await db.delete(STORES.meta, key);
    return undefined;
  }
  return stored.value as T;
}

export async function metaSet<T>(key: string, value: T): Promise<void> {
  const db = await openDb();
  const stored: Versioned<T> = { schemaVersion: DB_VERSION, value };
  await db.put(STORES.meta, stored, key);
}

/** V6.2 (D-486): removes what is stored under `key`; nothing stored is not an error. */
export async function metaDelete(key: string): Promise<void> {
  const db = await openDb();
  await db.delete(STORES.meta, key);
}
