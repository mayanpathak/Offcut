// V6.8: the `assets` store at structure version 6 (v6.8implementation D-859,
// DC-50; P395). The real `db.ts` and `assets-repo.ts` over the same in-memory
// `openDB` as `music-tracks-repo.test.ts` (IndexedDB's version rules: a lower
// version than the stored one is a `VersionError`; no version opens the stored
// one; a higher one runs `upgrade` once after asking every open connection to
// close), with folders and Web Locks in memory. A build without the flag,
// which opens only versions 1 to 5, never makes the store. A row never holds a
// file's name. The clean-up spares a folder that is held.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AssetRow, ClipRecord, MusicTrackRow, PlanRecord } from "./schema";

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

/** The folders of `assets/`, and those that cannot be removed now; what was removed, in order. */
const files = vi.hoisted(() => ({ folders: new Set<string>(), open: new Set<string>(), removed: [] as string[] }));

vi.mock("./opfs", async (original) => {
  const real = await original<typeof import("./opfs")>();
  return {
    ...real,
    list: (dir: string) => Promise.resolve(dir === "assets" ? [...files.folders] : []),
    remove: (path: string) => {
      const id = path.replace(/^assets\//u, "");
      if (files.open.has(id)) {
        return Promise.reject(new real.OpfsError("io", new DOMException("in use", "NoModificationAllowedError")));
      }
      files.removed.push(path);
      files.folders.delete(id);
      return Promise.resolve();
    },
  };
});

/** Web Locks in memory, shared by every page of the browser. */
const held = new Map<string, Promise<unknown>>();
async function request(name: string, a: unknown, b?: unknown): Promise<unknown> {
  const work = (b ?? a) as (lock: object | null) => Promise<unknown>;
  if (held.has(name)) {
    if ((a as { ifAvailable?: boolean }).ifAvailable === true) {
      return work(null);
    }
    await held.get(name);
  }
  const run = work({ name });
  held.set(name, run.catch(() => undefined));
  try {
    return await run;
  } finally {
    held.delete(name);
  }
}
vi.stubGlobal("navigator", { locks: { request } });

type Modules = {
  db: typeof import("./db");
  repo: typeof import("./assets-repo");
  music: typeof import("./music-tracks-repo");
  plans: typeof import("./plans-repo");
};

/** A fresh page: `db.ts`' cached connections start empty. */
async function page(): Promise<Modules> {
  vi.resetModules();
  return {
    db: await import("./db"),
    repo: await import("./assets-repo"),
    music: await import("./music-tracks-repo"),
    plans: await import("./plans-repo"),
  };
}

const A = "0123456789abcdef";
const B = "fedcba9876543210";
const C = "00000000000000cc";
const clipId = (id: string): ClipRecord["clipId"] => ({ clipId: id }) as unknown as ClipRecord["clipId"];
const PLAN: PlanRecord = { plan: { format: 1, items: [] } as unknown as PlanRecord["plan"], source: "rules", requestedAt: 5, catalog: 2 };
const TRACK: MusicTrackRow = { id: A, durationMs: 151_400, bodyLufs: -14.2, addedAt: 1_000 };
const ROW = { id: A, picture: false, width: 1920, height: 1080, rotation: "r0", duration: 8_000, bytes: 5_000_000, label: "my office", thumb: new Blob(["jpeg"], { type: "image/jpeg" }), addedAt: 1_000 } as unknown as AssetRow;

/** Every row of every store, as plain data. */
function everything(): Record<string, Record<string, unknown>> {
  return Object.fromEntries([...disk.stores].map(([name, rows]) => [name, Object.fromEntries([...rows].map(([k, r]) => [k, r.value]))]));
}

/** A person's browser before V6.8: a clip at version 1, a source at 2, a plan at 3, their own music at 5. */
async function aBrowserAtVersion5(m: Modules): Promise<void> {
  const db = await m.db.openDb();
  await db.put("clips", { schemaVersion: 1, value: { clipId: "clip-1", createdAt: 1 } } as never, clipId("clip-1"));
  await m.db.metaSet("anonId", "anon-123");
  const sources = await m.db.openSourcesDb();
  await sources.put("sources", { schemaVersion: 1, value: { sourceId: "s", stage: "transcribed" } } as never, "s" as never);
  await m.plans.put(clipId("clip-1"), PLAN);
  await m.music.put(TRACK);
}

beforeEach(() => {
  disk.version = 0;
  disk.stores.clear();
  disk.asked.length = 0;
  disk.open.length = 0;
  disk.failPut = undefined;
  files.folders.clear();
  files.open.clear();
  files.removed.length = 0;
  held.clear();
});

describe("the upgrade to structure version 6 (DC-50)", () => {
  it("1 → 6 keeps every record and makes the stores of 2 to 6", async () => {
    const m = await page();
    await (await m.db.openDb()).put("clips", { schemaVersion: 1, value: { clipId: "clip-1" } } as never, clipId("clip-1"));
    const before = everything();
    await m.repo.put(ROW);
    expect(disk.version).toBe(6);
    const after = everything();
    for (const [store, rows] of Object.entries(before)) {
      expect(after[store]).toEqual(rows);
    }
    expect(Object.keys(after).sort()).toEqual(
      [...Object.keys(before), "sources", "sourceTranscripts", "masterTranscripts", "plans", "shorts", "musicTracks", "assets"].sort(),
    );
  });

  it("5 → 6 keeps every record, with the older connections open, and every older opener reads what it wrote", async () => {
    const m = await page();
    await aBrowserAtVersion5(m);
    expect(disk.version).toBe(5);
    const before = everything();
    await m.repo.put(ROW);
    expect(disk.version).toBe(6);
    const after = everything();
    for (const [store, rows] of Object.entries(before)) {
      expect(after[store]).toEqual(rows);
    }
    expect(Object.keys(after).sort()).toEqual([...Object.keys(before), "assets"].sort());
    expect(await m.plans.get(clipId("clip-1"))).toEqual(PLAN);
    expect(await m.music.list()).toEqual([TRACK]);
    expect(await m.db.metaGet("anonId")).toBe("anon-123");
  });

  it("a build without layers opens 1 to 5 only: the store of 6 is never made", async () => {
    const m = await page();
    await aBrowserAtVersion5(m);
    expect(disk.asked).toEqual([1, 2, 3, 5]);
    expect(disk.version).toBe(5);
    expect(disk.stores.has("assets")).toBe(false);
  });

  it("after a roll-back (the flag off again) today's paths open the database at 6 as it is, and the rows are still there", async () => {
    const first = await page();
    await first.repo.put(ROW);
    disk.asked.length = 0;
    const next = await page();
    await next.db.metaSet("anonId", "anon-456");
    await next.plans.put(clipId("clip-2"), PLAN);
    await next.music.put(TRACK);
    expect(disk.asked).toEqual([1, undefined, 3, undefined, 5, undefined]);
    expect(disk.version).toBe(6);
    expect((await next.repo.list()).map((r) => r.id)).toEqual([A]);
  });

  it("a database a later build took to 7 is opened as it is, and the rows still read", async () => {
    const m = await page();
    await m.repo.put(ROW);
    disk.version = 7;
    const next = await page();
    disk.asked.length = 0;
    expect((await next.repo.get(A))?.label).toBe("my office");
    expect(disk.asked).toEqual([6, undefined]);
  });
});

describe("assets-repo (D-859, D-860)", () => {
  it("keeps the item's own fields, never a name, lists the oldest first, and counts", async () => {
    const { repo } = await page();
    await repo.put({ ...ROW, name: "IMG_1234.mov", fileName: "IMG_1234.mov" } as AssetRow);
    await repo.put({ ...ROW, id: B, addedAt: 500, bytes: 7 });
    expect(JSON.stringify(everything())).not.toContain("IMG_1234");
    const kept = await repo.get(A);
    expect(Object.keys(kept ?? {}).sort()).toEqual(["addedAt", "bytes", "duration", "height", "id", "label", "picture", "rotation", "thumb", "width"]);
    expect(await kept?.thumb.text()).toBe("jpeg");
    // P403 (D-864): where a stock clip is from, kept through another name too. A row without it reads as before.
    await repo.put({ ...ROW, id: C, origin: "pixabay" });
    await repo.rename(C, "city");
    expect(await repo.get(C)).toMatchObject({ label: "city", origin: "pixabay" });
    await repo.remove(C);
    expect((await repo.list()).map((r) => r.id)).toEqual([B, A]);
    expect(await repo.totals()).toEqual({ count: 2, bytes: 5_000_007 });
    expect(await repo.get(C)).toBeUndefined();
  });

  it("a label is one line of at most 40 characters, in any language; an item that is gone is not made again", async () => {
    const { repo } = await page();
    await repo.put(ROW);
    await repo.rename(A, "  the   new\noffice ");
    expect((await repo.get(A))?.label).toBe("the new office");
    await repo.rename(A, "😀".repeat(41));
    expect((await repo.get(A))?.label).toBe("😀".repeat(40));
    await repo.rename(B, "nobody");
    expect(await repo.list()).toHaveLength(1);
  });

  it("removes the row first and the file after it; a file that is still open does not fail the removal", async () => {
    const { repo } = await page();
    files.folders.add(A).add(B);
    await repo.put(ROW);
    await repo.put({ ...ROW, id: B });
    await repo.remove(A);
    expect(files.removed).toEqual([`assets/${A}`]);
    files.open.add(B);
    await repo.remove(B);
    expect(await repo.list()).toEqual([]);
    expect([...files.folders]).toEqual([B]);
  });

  it("with the account every row goes at once (D-862)", async () => {
    const { repo } = await page();
    await repo.put(ROW);
    await repo.put({ ...ROW, id: B });
    await repo.clear();
    expect(await repo.totals()).toEqual({ count: 0, bytes: 0 });
  });

  it("a row written by a newer build is absent, and removed (TS §23.3)", async () => {
    const { repo } = await page();
    const rows = () => disk.stores.get("assets");
    for (const read of [() => repo.list(), () => repo.get(A)]) {
      await repo.put(ROW);
      rows()?.set(JSON.stringify(A), { key: A, value: { schemaVersion: 2, value: ROW } });
      expect((await read()) ?? []).toEqual([]);
      expect(rows()?.size).toBe(0);
    }
  });

  it("a failed write is an OpfsError, quota or io (D-103)", async () => {
    const { repo } = await page();
    const { OpfsError } = await import("./opfs");
    disk.failPut = new DOMException("full", "QuotaExceededError");
    await expect(repo.put(ROW)).rejects.toSatisfy((e) => e instanceof OpfsError && e.kind === "quota");
    disk.failPut = new DOMException("broken", "UnknownError");
    await expect(repo.put(ROW)).rejects.toSatisfy((e) => e instanceof OpfsError && e.kind === "io");
  });
});

describe("the clean-up (D-859)", () => {
  it("removes a folder without a row, once per visit, and leaves the others and what is not an item's", async () => {
    const { repo } = await page();
    await repo.put(ROW);
    files.folders.add(A).add(B).add("something else");
    await repo.cleanUp();
    expect(files.removed).toEqual([`assets/${B}`]);
    files.folders.add(C);
    await repo.cleanUp();
    expect(files.removed).toHaveLength(1);
    const next = await page();
    await next.repo.cleanUp();
    expect(files.removed).toEqual([`assets/${B}`, `assets/${C}`]);
  });

  it("spares a folder that another tab holds, and one whose row was written while it looked", async () => {
    const other = await page();
    const mine = await page();
    files.folders.add(B);
    let end = (): void => undefined;
    const takingIn = other.repo.whileHeld(B, async () => {
      await new Promise<void>((resolve) => (end = resolve));
      await other.repo.put({ ...ROW, id: B });
    });
    await mine.repo.cleanUp();
    expect(files.removed).toEqual([]);
    end();
    await takingIn;
    const next = await page();
    await next.repo.cleanUp();
    expect(files.removed).toEqual([]);
    expect((await next.repo.list()).map((r) => r.id)).toEqual([B]);
  });

  it("a folder that cannot be removed stops neither it nor the next, and a database that cannot be read removes nothing", async () => {
    const { repo } = await page();
    files.folders.add(B).add(C);
    files.open.add(B);
    await repo.cleanUp();
    expect(files.removed).toEqual([`assets/${C}`]);
    expect([...files.folders]).toEqual([B]);
    disk.stores.delete("assets");
    const next = await page();
    await next.repo.cleanUp();
    expect([...files.folders]).toEqual([B]);
  });

  it("a file that a page closed a moment ago still writes is tried again, for a few seconds", async () => {
    const { repo } = await page();
    vi.useFakeTimers();
    files.folders.add(B);
    files.open.add(B);
    await repo.cleanUp();
    await vi.advanceTimersByTimeAsync(2_000);
    expect([...files.folders]).toEqual([B]);
    files.open.clear();
    await vi.advanceTimersByTimeAsync(500);
    expect([...files.folders]).toEqual([]);
    // One that stays open is given up, and fails nobody.
    files.folders.add(C);
    files.open.add(C);
    const given = repo.removeFolder(C);
    await vi.advanceTimersByTimeAsync(10_000);
    await expect(given).resolves.toBeUndefined();
    expect([...files.folders]).toEqual([C]);
    expect(vi.getTimerCount()).toBe(0);
    vi.useRealTimers();
  });
});

describe("the shorts that show an item (D-861)", () => {
  const edit = (...assets: string[]) => ({ editState: { broll: assets.map((id) => ({ id: "1", asset: { id } })) } });

  it("are read from the stored edits, and only their kept exports go", async () => {
    const { db, repo } = await page();
    const open = await db.openDb();
    const stored = (value: unknown) => ({ schemaVersion: 1, value }) as never;
    const id = (name: string) => name as never;
    await open.put("edits", stored(edit(A, B, A)), id("one"));
    await open.put("edits", stored(edit(B)), id("two"));
    await open.put("edits", stored({ editState: {} }), id("old"));
    await expect(repo.usedBy(A)).resolves.toEqual(["one"]);
    await expect(repo.usedBy(B)).resolves.toEqual(["one", "two"]);
    await expect(repo.usedBy(C)).resolves.toEqual([]);

    await open.put("renderCache", stored({ clipId: "one", opfsPath: "exports/1.mp4" }), "k1");
    await open.put("renderCache", stored({ clipId: "two", opfsPath: "exports/2.mp4" }), "k2");
    await repo.forgetExports([]);
    await repo.forgetExports([id("one")]);
    await expect(open.getAllKeys("renderCache")).resolves.toEqual(["k2"]);
    expect(files.removed).toEqual(["exports/1.mp4"]);
  });
});

describe("only assets-repo.ts opens version 6 (DC-50)", () => {
  /** Every source file under `src/`, as text: tests and generated files left out. */
  const SOURCES = import.meta.glob<string>(["/src/**/*.{ts,tsx}", "!/src/**/*.test.{ts,tsx}", "!/src/gen/**"], {
    query: "?raw",
    import: "default",
    eager: true,
  });
  const naming = (word: string) =>
    Object.entries(SOURCES)
      .filter(([, text]) => text.includes(word))
      .map(([file]) => file.replace(/^\/src\//u, ""))
      .sort();

  it("openAssetsDb is named only in db.ts and the repository, and version 6 only in schema.ts and db.ts", () => {
    expect(Object.keys(SOURCES).length).toBeGreaterThan(100);
    expect(naming("openAssetsDb")).toEqual(["persistence/assets-repo.ts", "persistence/db.ts"]);
    expect(naming("ASSETS_STRUCTURE_VERSION")).toEqual(["persistence/db.ts", "persistence/schema.ts"]);
  });
});
