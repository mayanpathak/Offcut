// V6.5 (v6.5implementation D-641, D-644; P278): `markPosterStale`, the one
// write of the shorts store that reads and writes in one transaction, so it
// never puts back a state another write has since replaced.

import { beforeEach, describe, expect, it, vi } from "vitest";

import { DB_VERSION, type ShortRow, type SourceId } from "./schema";

const disk = vi.hoisted(() => ({
  rows: new Map<string, { schemaVersion: number; value: unknown }>(),
  /** Every transaction opened, with what was done in it. */
  transactions: [] as { store: string; mode: string; ops: string[]; done: boolean }[],
}));

vi.mock("./db", () => ({
  openShortsDb: () =>
    Promise.resolve({
      transaction: (store: string, mode: string) => {
        const tx = { store, mode, ops: [] as string[], done: false };
        disk.transactions.push(tx);
        return {
          store: {
            get: (key: unknown) => {
              tx.ops.push("get");
              return Promise.resolve(disk.rows.get(JSON.stringify(key)));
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

const { markPosterStale } = await import("./shorts-repo");

const SOURCE = "source-1" as SourceId;
const row = (shortId: number, more: Partial<ShortRow> = {}): ShortRow =>
  ({ sourceId: SOURCE, shortId, spec: {}, clipId: `clip-${String(shortId)}`, state: "ready", kept: true, deleted: false, posterPath: "sources/source-1/thumbs/3.jpg", ...more }) as ShortRow;
const keyOf = (shortId: number): string => JSON.stringify([SOURCE, shortId]);

beforeEach(() => {
  disk.rows.clear();
  disk.transactions.length = 0;
});

describe("markPosterStale", () => {
  it("marks the row and keeps everything else of it, in one read-write transaction", async () => {
    disk.rows.set(keyOf(3), { schemaVersion: DB_VERSION, value: row(3) });
    disk.rows.set(keyOf(4), { schemaVersion: DB_VERSION, value: row(4) });
    expect(await markPosterStale(SOURCE, 3)).toBe(true);
    expect(disk.rows.get(keyOf(3))).toEqual({ schemaVersion: DB_VERSION, value: { ...row(3), posterStale: true } });
    // Another short's row is not touched.
    expect(disk.rows.get(keyOf(4))?.value).toEqual(row(4));
    expect(disk.transactions).toEqual([{ store: "shorts", mode: "readwrite", ops: ["get", "put"], done: true }]);
  });

  it("writes nothing when there is no such row, or the row is a newer build's", async () => {
    expect(await markPosterStale(SOURCE, 9)).toBe(false);
    disk.rows.set(keyOf(5), { schemaVersion: DB_VERSION + 1, value: row(5) });
    expect(await markPosterStale(SOURCE, 5)).toBe(false);
    expect(disk.rows.get(keyOf(5))?.value).toEqual(row(5));
    expect(disk.transactions.map((tx) => tx.ops)).toEqual([["get"], ["get"]]);
    expect(disk.transactions.every((tx) => tx.done)).toBe(true);
  });
});
