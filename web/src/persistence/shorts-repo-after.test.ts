// V6.9 P444 (v6.9implementation D-928): `putAfterHighest`, the write of a later batch's rows. The highest id of
// the source is read and the rows are written in one transaction, so a second tab cannot write over them; the
// ids follow the highest row the database holds, whether the page knew it or not.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ShortSpec } from "../gen/domain";
import { DB_VERSION, type ShortRow, type SourceId } from "./schema";

type Range = { lower: [string, number]; upper: [string, number] };
const disk = vi.hoisted(() => ({
  rows: new Map<string, { schemaVersion: number; value: unknown }>(),
  /** Every transaction opened, with what was done in it. */
  transactions: [] as { store: string; mode: string; ops: string[]; done: boolean }[],
}));

vi.stubGlobal("IDBKeyRange", { bound: (lower: [string, number], upper: [string, number]): Range => ({ lower, upper }) });
vi.mock("./db", () => ({
  openShortsDb: () =>
    Promise.resolve({
      transaction: (store: string, mode: string) => {
        const tx = { store, mode, ops: [] as string[], done: false };
        disk.transactions.push(tx);
        return {
          store: {
            getAllKeys: (range: Range) => {
              tx.ops.push("getAllKeys");
              const keys = [...disk.rows.keys()].map((key) => JSON.parse(key) as [string, number]);
              return Promise.resolve(keys.filter((key) => key[0] === range.lower[0] && key[1] >= range.lower[1] && key[1] <= range.upper[1]));
            },
            put: (value: { schemaVersion: number; value: unknown }, key: unknown) => {
              tx.ops.push("put");
              disk.rows.set(JSON.stringify(key), value);
              return Promise.resolve();
            },
          },
          get done() {
            tx.done = true;
            return Promise.resolve();
          },
        };
      },
    }),
}));

const { putAfterHighest } = await import("./shorts-repo");

const SOURCE = "source-1" as SourceId;
const OTHER = "source-2" as SourceId;
const row = (source: SourceId, shortId: number, more: Partial<ShortRow> = {}): ShortRow =>
  ({ sourceId: source, shortId, spec: { id: shortId, title: `short ${String(shortId)}` } as unknown as ShortSpec, clipId: `clip-${String(shortId)}`, state: "queued", kept: false, deleted: false, ...more }) as ShortRow;
const keyOf = (source: SourceId, shortId: number): string => JSON.stringify([source, shortId]);
const keep = (source: SourceId, shortId: number): void => {
  disk.rows.set(keyOf(source, shortId), { schemaVersion: DB_VERSION, value: row(source, shortId, { state: "ready" }) });
};

beforeEach(() => {
  disk.rows.clear();
  disk.transactions.length = 0;
});

describe("putAfterHighest", () => {
  it("numbers the rows after the highest one of the source, row and spec alike, in the order given", async () => {
    keep(SOURCE, 0);
    keep(SOURCE, 1);
    // A row the page never loaded (another tab's), and another source's far higher one.
    keep(SOURCE, 6);
    keep(OTHER, 40);
    const written = await putAfterHighest(SOURCE, [row(SOURCE, 0, { ask: "batch", clipId: "a" as never }), row(SOURCE, 1, { ask: "batch", picked: true, clipId: "b" as never })]);
    expect(written.map((r) => [r.shortId, r.spec.id, r.clipId, r.ask, r.picked])).toEqual([
      [7, 7, "a", "batch", undefined],
      [8, 8, "b", "batch", true],
    ]);
    expect(disk.rows.get(keyOf(SOURCE, 7))).toEqual({ schemaVersion: DB_VERSION, value: written[0] });
    expect(disk.rows.get(keyOf(SOURCE, 8))).toEqual({ schemaVersion: DB_VERSION, value: written[1] });
    // The rows that were there are as they were.
    expect(disk.rows.get(keyOf(SOURCE, 1))?.value).toEqual(row(SOURCE, 1, { state: "ready" }));
    expect(disk.rows.size).toBe(6);
  });

  it("reads the highest id and writes in one read-write transaction", async () => {
    keep(SOURCE, 3);
    await putAfterHighest(SOURCE, [row(SOURCE, 0), row(SOURCE, 0)]);
    expect(disk.transactions).toEqual([{ store: "shorts", mode: "readwrite", ops: ["getAllKeys", "put", "put"], done: true }]);
  });

  it("starts from 0 on a list with no row, and writes nothing for no row", async () => {
    expect((await putAfterHighest(SOURCE, [row(SOURCE, 9)])).map((r) => r.shortId)).toEqual([0]);
    expect(await putAfterHighest(SOURCE, [])).toEqual([]);
    expect(disk.rows.size).toBe(1);
  });
});
