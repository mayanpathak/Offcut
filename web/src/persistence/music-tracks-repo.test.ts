// V6.7: the `musicTracks` store at structure version 5 (v6.7implementation
// D-762; P352). The real `db.ts` and `music-tracks-repo.ts` over the same
// in-memory `openDB` as `shorts-repo.test.ts` (IndexedDB's version rules: a
// lower version than the stored one is a `VersionError`; no version opens the
// stored one; a higher one runs `upgrade` once after asking every open
// connection to close). M9's line 3: a build without the flag, which opens
// only versions 1 to 4, never makes the store; only this repository opens 5,
// and only `import-music.ts` and `own-music.ts` (both behind `music`) call it. A row holds four
// fields, never a file's name.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ShortSpec } from "../gen/domain";
import type { ClipRecord, MusicTrackRow, PlanRecord, ShortRow, SourceId } from "./schema";

type Range = { lower: [string, number]; upper: [string, number] };
type Row = Map<string, { key: unknown; value: unknown }>;
type Handlers = {
  upgrade?: (db: unknown, oldVersion: number, newVersion: number | null) => void;
  blocking?: (current: number, blocked: number | null, event: { target: { close(): void } }) => void;
};

const disk = vi.hoisted(() => ({
  version: 0,
  stores: new Map<string, Map<string, { key: unknown; value: unknown }>>(),
  /** Each `openDB` call's requested version, in order (`undefined`: the stored one). */
  asked: [] as (number | undefined)[],
  open: [] as { closed: boolean; handlers: Handlers }[],
  failPut: undefined as DOMException | undefined,
}));

function isRange(q: unknown): q is Range {
  return typeof q === "object" && q !== null && "lower" in q && "upper" in q;
}

function inRange(key: unknown, range: Range): boolean {
  if (!Array.isArray(key)) {
    return false;
  }
  const [id, n] = key as [string, number];
  return id === range.lower[0] && n >= range.lower[1] && n <= range.upper[1];
}

function matches(row: { key: unknown }, q: unknown): boolean {
  return isRange(q) ? inRange(row.key, q) : JSON.stringify(row.key) === JSON.stringify(q);
}

vi.mock("idb", () => ({
  openDB: (_name: string, version: number | undefined, handlers: Handlers = {}) => {
    disk.asked.push(version);
    if (version !== undefined && version < disk.version) {
      return Promise.reject(new DOMException("lower than the stored version", "VersionError"));
    }
    const target = version ?? Math.max(disk.version, 1);
    const connection = { closed: false, handlers };
    const store = (name: string): Row => {
      if (connection.closed) {
        throw new DOMException("the connection is closed", "InvalidStateError");
      }
      const found = disk.stores.get(name);
      if (found === undefined) {
        throw new DOMException(`no store ${name}`, "NotFoundError");
      }
      return found;
    };
    const select = (name: string, q?: unknown) => [...store(name).values()].filter((r) => q === undefined || matches(r, q));
    const db = {
      createObjectStore: (name: string) => {
        if (disk.stores.has(name)) {
          throw new DOMException(`${name} exists`, "ConstraintError");
        }
        disk.stores.set(name, new Map());
      },
      get: (name: string, key: unknown) => Promise.resolve(store(name).get(JSON.stringify(key))?.value),
      put: (name: string, value: unknown, key: unknown) => {
        const rows = store(name);
        if (disk.failPut !== undefined) {
          return Promise.reject(disk.failPut);
        }
        rows.set(JSON.stringify(key), { key: structuredClone(key), value: structuredClone(value) });
        return Promise.resolve();
      },
      delete: (name: string, q: unknown) => {
        const rows = store(name);
        for (const [k, row] of rows) {
          if (matches(row, q)) {
            rows.delete(k);
          }
        }
        return Promise.resolve();
      },
      clear: (name: string) => {
        store(name).clear();
        return Promise.resolve();
      },
      getAll: (name: string, q?: unknown) => Promise.resolve(select(name, q).map((r) => r.value)),
      getAllKeys: (name: string, q?: unknown) => Promise.resolve(select(name, q).map((r) => r.key)),
    };
    if (target > disk.version) {
      for (const other of disk.open.filter((c) => !c.closed)) {
        other.handlers.blocking?.(disk.version, target, { target: { close: () => (other.closed = true) } });
        if (!other.closed) {
          return Promise.reject(new Error("blocked: an open connection did not close"));
        }
      }
      const old = disk.version;
      disk.version = target;
      handlers.upgrade?.(db, old, target);
    }
    disk.open.push(connection);
    return Promise.resolve(db);
  },
}));

vi.stubGlobal("IDBKeyRange", { bound: (lower: unknown, upper: unknown) => ({ lower, upper }) });

type Modules = {
  db: typeof import("./db");
  repo: typeof import("./music-tracks-repo");
  shorts: typeof import("./shorts-repo");
  plans: typeof import("./plans-repo");
};

/** A fresh page: `db.ts`' cached connections start empty. */
async function page(): Promise<Modules> {
  vi.resetModules();
  return {
    db: await import("./db"),
    repo: await import("./music-tracks-repo"),
    shorts: await import("./shorts-repo"),
    plans: await import("./plans-repo"),
  };
}

const clipId = (id: string): ClipRecord["clipId"] => ({ clipId: id }) as unknown as ClipRecord["clipId"];
const S1 = "source-1" as SourceId;
const SPEC = { id: 0, title: "A title", style: "clean", why: "Why", assembly: { kind: "whole" }, ranges: [], source: { kind: "rules" } } as unknown as ShortSpec;
const SHORT: ShortRow = { sourceId: S1, shortId: 0, spec: SPEC, clipId: clipId("clip-s"), state: "queued", kept: false, deleted: false };
const PLAN: PlanRecord = { plan: { format: 1, items: [] } as unknown as PlanRecord["plan"], source: "rules", requestedAt: 5, catalog: 2 };
const TRACK: MusicTrackRow = { id: "0123456789abcdef", durationMs: 151_400, bodyLufs: -14.2, addedAt: 1_000 };

/** Every row of every store, as plain data. */
function everything(): Record<string, Record<string, unknown>> {
  return Object.fromEntries([...disk.stores].map(([name, rows]) => [name, Object.fromEntries([...rows].map(([k, r]) => [k, r.value]))]));
}

/** A person's browser before V6.7: a clip at version 1, a source at 2, a plan at 3, a short at 4. */
async function aBrowserAtVersion4(m: Modules): Promise<void> {
  const db = await m.db.openDb();
  await db.put("clips", { schemaVersion: 1, value: { clipId: "clip-1", createdAt: 1 } } as never, clipId("clip-1"));
  await m.db.metaSet("anonId", "anon-123");
  const sources = await m.db.openSourcesDb();
  await sources.put("sources", { schemaVersion: 1, value: { sourceId: S1, stage: "transcribed" } } as never, S1);
  await m.plans.put(clipId("clip-1"), PLAN);
  await m.shorts.put(SHORT);
}

beforeEach(() => {
  disk.version = 0;
  disk.stores.clear();
  disk.asked.length = 0;
  disk.open.length = 0;
  disk.failPut = undefined;
});

describe("the upgrade to structure version 5 (D-762)", () => {
  it("1 → 5 keeps every record and makes the stores of 2 to 5", async () => {
    const m = await page();
    await (await m.db.openDb()).put("clips", { schemaVersion: 1, value: { clipId: "clip-1" } } as never, clipId("clip-1"));
    const before = everything();
    await m.repo.put(TRACK);
    expect(disk.version).toBe(5);
    const after = everything();
    for (const [store, rows] of Object.entries(before)) {
      expect(after[store]).toEqual(rows);
    }
    expect(Object.keys(after).sort()).toEqual(
      [...Object.keys(before), "sources", "sourceTranscripts", "masterTranscripts", "plans", "shorts", "musicTracks"].sort(),
    );
    expect(await m.repo.get(TRACK.id)).toEqual(TRACK);
  });

  it("4 → 5 keeps every record, and every older opener reads what it wrote", async () => {
    const m = await page();
    await aBrowserAtVersion4(m);
    expect(disk.version).toBe(4);
    const before = everything();
    await m.repo.put(TRACK);
    expect(disk.version).toBe(5);
    const after = everything();
    for (const [store, rows] of Object.entries(before)) {
      expect(after[store]).toEqual(rows);
    }
    expect(Object.keys(after).sort()).toEqual([...Object.keys(before), "musicTracks"].sort());
    expect(await m.plans.get(clipId("clip-1"))).toEqual(PLAN);
    expect(await m.shorts.listBySource(S1)).toEqual([SHORT]);
    expect(await m.db.metaGet("anonId")).toBe("anon-123");
  });

  it("a build without music opens 1 to 4 only: the store of 5 is never made (M9)", async () => {
    const m = await page();
    await aBrowserAtVersion4(m);
    expect(disk.asked).toEqual([1, 2, 3, 4]);
    expect(disk.version).toBe(4);
    expect(disk.stores.has("musicTracks")).toBe(false);
  });

  it("on a database at 5, a new page's older paths are refused and open it as it is (VersionError)", async () => {
    const first = await page();
    await first.repo.put(TRACK);
    disk.asked.length = 0;
    const next = await page();
    await next.db.metaSet("anonId", "anon-456");
    await next.plans.put(clipId("clip-2"), PLAN);
    await next.shorts.put(SHORT);
    expect(disk.asked).toEqual([1, undefined, 3, undefined, 4, undefined]);
    expect(disk.version).toBe(5);
    expect(await next.repo.list()).toEqual([TRACK]);
  });

  it("a database a later build took to 6 is opened as it is, and the rows still read", async () => {
    const m = await page();
    await m.repo.put(TRACK);
    disk.version = 6;
    const next = await page();
    disk.asked.length = 0;
    expect(await next.repo.get(TRACK.id)).toEqual(TRACK);
    expect(disk.asked).toEqual([5, undefined]);
  });
});

describe("music-tracks-repo (D-762)", () => {
  it("keeps four fields per track, never a name, lists the oldest first, and clears", async () => {
    const { repo } = await page();
    const named = { ...TRACK, name: "my song.mp3", fileName: "my song.mp3" } as MusicTrackRow;
    await repo.put(named);
    await repo.put({ ...TRACK, id: "fedcba9876543210", addedAt: 500 });
    expect(JSON.stringify(everything())).not.toContain("my song");
    expect(Object.keys((await repo.get(TRACK.id)) ?? {}).sort()).toEqual(["addedAt", "bodyLufs", "durationMs", "id"]);
    expect((await repo.list()).map((track) => track.id)).toEqual(["fedcba9876543210", TRACK.id]);
    expect(await repo.get("0000000000000000")).toBeUndefined();
    await repo.clear();
    expect(await repo.list()).toEqual([]);
  });

  it("treats a row written by a newer build as absent, and removes it (TS §23.3)", async () => {
    const { repo } = await page();
    await repo.put(TRACK);
    const rows = disk.stores.get("musicTracks");
    rows?.set(JSON.stringify(TRACK.id), { key: TRACK.id, value: { schemaVersion: 2, value: TRACK } });
    expect(await repo.list()).toEqual([]);
    expect(rows?.size).toBe(0);
    await repo.put(TRACK);
    rows?.set(JSON.stringify(TRACK.id), { key: TRACK.id, value: { schemaVersion: 2, value: TRACK } });
    expect(await repo.get(TRACK.id)).toBeUndefined();
    expect(rows?.size).toBe(0);
  });

  it("a failed write is an OpfsError, quota or io (D-103)", async () => {
    const { repo } = await page();
    const { OpfsError } = await import("./opfs");
    disk.failPut = new DOMException("full", "QuotaExceededError");
    await expect(repo.put(TRACK)).rejects.toSatisfy((e) => e instanceof OpfsError && e.kind === "quota");
    disk.failPut = new DOMException("broken", "UnknownError");
    await expect(repo.put(TRACK)).rejects.toSatisfy((e) => e instanceof OpfsError && e.kind === "io");
  });
});

describe("only music-tracks-repo.ts opens version 5 (D-762)", () => {
  /** Every source file under `src/`, as text: tests and generated files left out. */
  const SOURCES = import.meta.glob<string>(["/src/**/*.{ts,tsx}", "!/src/**/*.test.{ts,tsx}", "!/src/gen/**"], {
    query: "?raw",
    import: "default",
    eager: true,
  });
  const naming = (word: string) =>
    Object.entries(SOURCES)
      .filter(([, text]) => text.includes(word))
      .map(([file]) => file.replace(/^\/src\//, ""))
      .sort();

  it("openMusicDb is named only in db.ts and the repository, version 5 only in schema.ts and db.ts, and the repository only behind music", () => {
    expect(Object.keys(SOURCES).length).toBeGreaterThan(100);
    expect(naming("openMusicDb")).toEqual(["persistence/db.ts", "persistence/music-tracks-repo.ts"]);
    expect(naming("MUSIC_STRUCTURE_VERSION")).toEqual(["persistence/db.ts", "persistence/schema.ts"]);
    // Its callers are the import and your tracks (P353), which do nothing without the flag (import-music.test.ts, own-music.test.ts).
    expect(naming(`music-tracks-repo"`)).toEqual(["usecases/import-music.ts", "usecases/own-music.ts"]);
  });
});
