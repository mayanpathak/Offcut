// V6.4: the `shorts` store at structure version 4 (v6.4implementation §11.2,
// D-582). The real `db.ts` and `shorts-repo.ts` over an in-memory `openDB`
// that keeps IndexedDB's version rules, as `plans-repo.test.ts` has them: a
// lower version than the stored one is a `VersionError`; no version opens the
// stored one (1 when there is none); a higher one runs `upgrade(db, old, new)`
// once and first asks every open connection to close (`blocking`); a closed
// connection refuses every call; creating a store twice is refused. Keys are
// compared as JSON, and a key range `[id, a]..[id, b]` is read as IndexedDB
// orders arrays (same id, the number between a and b).

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ShortSpec } from "../gen/domain";
import type { ClipRecord, PlanRecord, ShortRow, SourceId } from "./schema";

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
  repo: typeof import("./shorts-repo");
  plans: typeof import("./plans-repo");
};

/** A fresh page: `db.ts`' cached connections start empty. */
async function page(): Promise<Modules> {
  vi.resetModules();
  return { db: await import("./db"), repo: await import("./shorts-repo"), plans: await import("./plans-repo") };
}

function clipId(id: string): ClipRecord["clipId"] {
  return ({ clipId: id } as unknown as ClipRecord).clipId;
}

const S1 = "source-1" as SourceId;
const S2 = "source-2" as SourceId;
const SPEC = { id: 0, title: "A title", style: "clean", why: "Why", assembly: { kind: "whole" }, ranges: [], source: { kind: "rules" } } as unknown as ShortSpec;

function row(sourceId: SourceId, shortId: number, change: Partial<ShortRow> = {}): ShortRow {
  return { sourceId, shortId, spec: { ...SPEC, id: shortId }, clipId: clipId(`clip-${sourceId}-${shortId}`), state: "queued", kept: false, deleted: false, ...change };
}

/** Every row of every store, as plain data. */
function everything(): Record<string, Record<string, unknown>> {
  return Object.fromEntries([...disk.stores].map(([name, rows]) => [name, Object.fromEntries([...rows].map(([k, r]) => [k, r.value]))]));
}

/** A V6.1 person's browser: a clip's records and `meta`, written through the clip path at version 1. */
async function aClipAtVersion1(m: Modules): Promise<void> {
  const db = await m.db.openDb();
  const v = (value: unknown) => ({ schemaVersion: 1, value });
  await db.put("clips", v({ clipId: "clip-1", createdAt: 1 }) as never, clipId("clip-1"));
  await db.put("transcripts", v({ transcript: { words: [] }, prosody: { per_word: [] } }) as never, clipId("clip-1"));
  await m.db.metaSet("anonId", "anon-123");
}

/** A long source's records, written through the long path at version 2. */
async function aSourceAtVersion2(m: Modules): Promise<void> {
  const db = await m.db.openSourcesDb();
  const v = (value: unknown) => ({ schemaVersion: 1, value });
  await db.put("sources", v({ sourceId: S1, stage: "transcribed" }) as never, S1);
  await db.put("masterTranscripts", v({ transcript: { words: [] } }) as never, S1);
}

const PLAN: PlanRecord = { plan: { format: 1, items: [] } as unknown as PlanRecord["plan"], source: "rules", requestedAt: 5, catalog: 2 };

beforeEach(() => {
  disk.version = 0;
  disk.stores.clear();
  disk.asked.length = 0;
  disk.open.length = 0;
  disk.failPut = undefined;
});

describe("the upgrade to structure version 4 (D-582)", () => {
  it("1 → 4 keeps every record, makes the stores of 2, 3 and 4, and the clip path still reads", async () => {
    const m = await page();
    await aClipAtVersion1(m);
    expect(disk.version).toBe(1);
    const before = everything();

    await m.repo.put(row(S1, 0));

    expect(disk.version).toBe(4);
    const after = everything();
    for (const [store, rows] of Object.entries(before)) {
      expect(after[store]).toEqual(rows);
    }
    expect(Object.keys(after).sort()).toEqual(
      [...Object.keys(before), "sources", "sourceTranscripts", "masterTranscripts", "plans", "shorts"].sort(),
    );
    expect(await m.repo.listBySource(S1)).toEqual([row(S1, 0)]);
    expect(await m.db.metaGet("anonId")).toBe("anon-123");
  });

  it("2 → 4 keeps the clip path's and the long path's records", async () => {
    const m = await page();
    await aClipAtVersion1(m);
    await aSourceAtVersion2(m);
    expect(disk.version).toBe(2);
    const before = everything();

    await m.repo.put(row(S1, 0));

    expect(disk.version).toBe(4);
    const after = everything();
    for (const [store, rows] of Object.entries(before)) {
      expect(after[store]).toEqual(rows);
    }
    expect(Object.keys(after).sort()).toEqual([...Object.keys(before), "plans", "shorts"].sort());
    expect((await (await m.db.openSourcesDb()).get("sources", S1))?.value).toEqual({ sourceId: S1, stage: "transcribed" });
  });

  it("3 → 4 keeps every record, the plans' too", async () => {
    const m = await page();
    await aClipAtVersion1(m);
    await aSourceAtVersion2(m);
    await m.plans.put(clipId("clip-1"), PLAN);
    expect(disk.version).toBe(3);
    const before = everything();

    await m.repo.put(row(S1, 0));

    expect(disk.version).toBe(4);
    const after = everything();
    for (const [store, rows] of Object.entries(before)) {
      expect(after[store]).toEqual(rows);
    }
    expect(Object.keys(after).sort()).toEqual([...Object.keys(before), "shorts"].sort());
    // Every older opener reads what it wrote, on the version-4 database.
    expect(await m.plans.get(clipId("clip-1"))).toEqual(PLAN);
    expect(await m.db.metaGet("anonId")).toBe("anon-123");
  });

  it("the clip path opens 1, the long path 2 and the plan path 3: none makes the shorts store", async () => {
    const m = await page();
    await aClipAtVersion1(m);
    await aSourceAtVersion2(m);
    await m.plans.put(clipId("clip-1"), PLAN);
    expect(disk.asked).toEqual([1, 2, 3]);
    expect(disk.version).toBe(3);
    expect(disk.stores.has("shorts")).toBe(false);
  });

  it("on a database at 4, a new page's clip, long and plan paths are refused and open it as it is (VersionError)", async () => {
    const first = await page();
    await first.repo.put(row(S1, 0));
    disk.asked.length = 0;

    const next = await page();
    await next.db.metaSet("anonId", "anon-456");
    expect(await next.db.metaGet("anonId")).toBe("anon-456");
    await next.db.openSourcesDb();
    await next.plans.put(clipId("clip-2"), PLAN);
    expect(disk.asked).toEqual([1, undefined, 2, undefined, 3, undefined]);
    expect(disk.version).toBe(4);
    expect(await next.repo.listBySource(S1)).toEqual([row(S1, 0)]);
  });

  it("a database a later build took to 5 is opened as it is, and the rows still read", async () => {
    const m = await page();
    await m.repo.put(row(S1, 0));
    disk.version = 5;
    const next = await page();
    disk.asked.length = 0;
    expect(await next.repo.listBySource(S1)).toEqual([row(S1, 0)]);
    expect(disk.asked).toEqual([4, undefined]);
    expect(disk.version).toBe(5);
  });
});

describe("shorts-repo (D-582)", () => {
  it("keeps rows per source, lists them in list order, and removes one source's rows only", async () => {
    const { repo } = await page();
    await repo.put(row(S1, 2));
    await repo.put(row(S1, 0));
    await repo.put(row(S2, 0));
    await repo.put(row(S1, 1));
    await repo.put(row(S1, 0, { kept: true }));
    expect((await repo.listBySource(S1)).map((r) => [r.shortId, r.kept])).toEqual([
      [0, true],
      [1, false],
      [2, false],
    ]);
    expect(await repo.listBySource(S2)).toEqual([row(S2, 0)]);
    await repo.removeBySource(S1);
    expect(await repo.listBySource(S1)).toEqual([]);
    expect(await repo.listBySource(S2)).toEqual([row(S2, 0)]);
  });

  it("updates a row's state and marks, and nothing when there is no such row", async () => {
    const { repo } = await page();
    await repo.put(row(S1, 0));
    expect(await repo.updateState(S1, 0, { state: "ready", posterPath: "clips/x/poster.jpg" })).toEqual(
      row(S1, 0, { state: "ready", posterPath: "clips/x/poster.jpg" }),
    );
    expect(await repo.updateState(S1, 0, { state: "failed", failure: "E_INTERNAL", deleted: true })).toEqual(
      row(S1, 0, { state: "failed", posterPath: "clips/x/poster.jpg", failure: "E_INTERNAL", deleted: true }),
    );
    expect(await repo.updateState(S1, 7, { state: "ready" })).toBeUndefined();
    expect(await repo.listBySource(S1)).toHaveLength(1);
  });

  it("treats a row written by a newer build as absent, and removes it (TS §23.3)", async () => {
    const { repo } = await page();
    await repo.put(row(S1, 0));
    await repo.put(row(S1, 1));
    const shorts = disk.stores.get("shorts");
    shorts?.set(JSON.stringify([S1, 1]), { key: [S1, 1], value: { schemaVersion: 2, value: row(S1, 1) } });
    expect(await repo.listBySource(S1)).toEqual([row(S1, 0)]);
    expect(shorts?.size).toBe(1);
    shorts?.set(JSON.stringify([S1, 0]), { key: [S1, 0], value: { schemaVersion: 2, value: row(S1, 0) } });
    expect(await repo.updateState(S1, 0, { kept: true })).toBeUndefined();
    expect(shorts?.size).toBe(0);
  });

  it("a failed write is an OpfsError, quota or io (D-103)", async () => {
    const { repo } = await page();
    const { OpfsError } = await import("./opfs");
    disk.failPut = new DOMException("full", "QuotaExceededError");
    await expect(repo.put(row(S1, 0))).rejects.toSatisfy((e) => e instanceof OpfsError && e.kind === "quota");
    disk.failPut = new DOMException("broken", "UnknownError");
    await expect(repo.put(row(S1, 0))).rejects.toSatisfy((e) => e instanceof OpfsError && e.kind === "io");
  });
});

describe("only shorts-repo.ts opens version 4 (D-582)", () => {
  /** Every source file under `src/`, as text: tests and generated files left out. */
  const SOURCES = import.meta.glob<string>(["/src/**/*.{ts,tsx}", "!/src/**/*.test.{ts,tsx}", "!/src/gen/**"], {
    query: "?raw",
    import: "default",
    eager: true,
  });

  it("openShortsDb is named only in db.ts and shorts-repo.ts, and version 4 only in schema.ts and db.ts", () => {
    const naming = (word: string) =>
      Object.entries(SOURCES)
        .filter(([, text]) => text.includes(word))
        .map(([file]) => file.replace(/^\/src\//, ""))
        .sort();
    expect(Object.keys(SOURCES).length).toBeGreaterThan(100);
    expect(naming("openShortsDb")).toEqual(["persistence/db.ts", "persistence/shorts-repo.ts"]);
    expect(naming("SHORTS_STRUCTURE_VERSION")).toEqual(["persistence/db.ts", "persistence/schema.ts"]);
  });
});
