// V6.8 (D-856 to D-862, P396): the intake's limits, its line of waiting files,
// and that nothing half-finished stays, with a worker, a storage and a disk in
// memory. The worker itself: `asset.worker.test.ts`, and once in the browser.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AssetRow } from "../persistence/schema";
import { useBrollStore } from "../state/broll-store";
import type { TakeAsk, TakenAsset, TakeRefusal, TakeResult } from "../workers/asset-protocol";
import { BOX_MAX_BYTES, BOX_MAX_ITEMS, createImportAsset, type ImportDeps, kindOf, PICTURE_MAX_BYTES, VIDEO_MAX_BYTES } from "./import-asset";

const bytes = (...parts: (string | number)[]) => new Uint8Array(parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : [p])));
const MP4 = bytes(0, 0, 0, 24, "ftypisom", 0, 0, 2, 0);
const JPEG = bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0);
/** A file that begins with `head` and says it has `size` bytes. */
function file(head: Uint8Array<ArrayBuffer> = MP4, size = 1_000): Blob {
  const blob = new Blob([head]);
  Object.defineProperty(blob, "size", { value: size });
  return blob;
}
const TAKEN = { picture: false, width: 1920, height: 1080, rotation: "r0", duration: 8_000, bytes: 1_000, thumb: new Blob(["t"]) } as unknown as TakenAsset;

/** A browser: rows and folders that outlive the page, the ids held now, and what happened in order. */
function browser(o: { flag?: boolean; free?: number | null; have?: { count: number; bytes: number } } = {}) {
  const rows = new Map<string, AssetRow>();
  const folders = new Set<string>();
  const did: string[] = [];
  const held = new Set<string>();
  let next = 0;
  const w = { answer: (): Promise<TakeResult> | TakeResult => ({ taken: TAKEN }), put: undefined as Error | undefined, persist: vi.fn(() => Promise.resolve(true)), takes: 0, mostAtOnce: 0 };
  const deps: ImportDeps = {
    flags: { layers: o.flag ?? true },
    take: async (ask: TakeAsk, signal) => {
      w.takes += 1;
      w.mostAtOnce = Math.max(w.mostAtOnce, w.takes);
      expect(held.has(ask.id)).toBe(true);
      folders.add(ask.id);
      did.push(`take ${ask.id} ${ask.picture ? "picture" : "video"}`);
      const result = await w.answer();
      w.takes -= 1;
      return signal.aborted ? { cancelled: true } : result;
    },
    repo: {
      cleanUp: () => {
        did.push("clean up");
        return Promise.resolve();
      },
      totals: () => Promise.resolve(o.have ?? { count: rows.size, bytes: 0 }),
      whileHeld: async (id, work) => {
        held.add(id);
        try {
          return await work();
        } finally {
          held.delete(id);
        }
      },
      put: (row) => {
        if (w.put !== undefined) {
          return Promise.reject(w.put);
        }
        did.push(`row ${row.id}`);
        rows.set(row.id, row);
        return Promise.resolve();
      },
      removeFolder: (id) => {
        expect(held.has(id)).toBe(true);
        folders.delete(id);
        return Promise.resolve();
      },
    },
    freeBytes: () => Promise.resolve(o.free === undefined ? 1e12 : o.free),
    newId: () => `id${String((next += 1))}`,
    now: () => 7,
    persist: w.persist,
  };
  return { w, deps, rows, folders, did, take: createImportAsset(deps) };
}

beforeEach(() => {
  useBrollStore.setState({ items: [], waiting: 0, refused: null, lasting: null });
});

describe("importAsset", () => {
  it("takes a clip in: the clean-up first, the row last, without a name, and the box shows it", async () => {
    const b = browser();
    const named = Object.assign(file(), { name: "IMG_1234.mov" });
    const result = await b.take(named);
    const row = { id: "id1", ...TAKEN, label: "", addedAt: 7 };
    expect(result).toEqual({ item: row });
    expect(b.did).toEqual(["clean up", "take id1 video", "row id1"]);
    expect([...b.folders]).toEqual(["id1"]);
    expect(JSON.stringify([...b.rows.values()])).not.toContain("IMG");
    expect(useBrollStore.getState()).toMatchObject({ items: [row], waiting: 0, refused: null });
  });

  it("a stock clip (P403) brings its name and where it is from; why it was refused is not the box's to say", async () => {
    const b = browser();
    expect(await b.take(file(), undefined, { label: "city at night", origin: "pixabay" })).toEqual({ item: { id: "id1", ...TAKEN, label: "city at night", origin: "pixabay", addedAt: 7 } });
    expect(await b.take(file(bytes("not a film")), undefined, { label: "x", origin: "pixabay" })).toEqual({ refused: "unknown_kind" });
    expect(useBrollStore.getState()).toMatchObject({ waiting: 0, refused: null });
  });

  it("a silent video is taken like any other: nothing asks whether it has sound", async () => {
    const b = browser();
    expect(await b.take(file())).toHaveProperty("item");
    expect(Object.keys(TAKEN)).not.toContain("audio");
  });

  it("without the flag nothing runs and nothing is opened", async () => {
    const b = browser({ flag: false });
    expect(await b.take(file())).toBeUndefined();
    expect(b.did).toEqual([]);
    expect(useBrollStore.getState().waiting).toBe(0);
  });

  it.each([
    ["a video over 1 GB", file(MP4, VIDEO_MAX_BYTES + 1), {}, "too_large"],
    ["a picture over 20 MB", file(JPEG, PICTURE_MAX_BYTES + 1), {}, "too_large_picture"],
    ["a text", file(bytes("hello, this is a text")), {}, "unknown_kind"],
    ["an empty file", new Blob([]), {}, "unknown_kind"],
    ["a HEIC photo", file(bytes(0, 0, 0, 24, "ftypheic", 0, 0, 0, 0)), {}, "unreadable_picture"],
    ["the 51st", file(), { have: { count: BOX_MAX_ITEMS, bytes: 5 } }, "box_full"],
    ["one more than 10 GB", file(MP4, 1_000), { have: { count: 3, bytes: BOX_MAX_BYTES - 999 } }, "box_heavy"],
    ["no room on the disk", file(MP4, 1_000), { free: 1_199 }, "no_room"],
  ])("%s is refused before anything is written", async (_what, blob, o, why) => {
    const b = browser(o);
    expect(await b.take(blob)).toEqual({ refused: why });
    expect(b.did).toEqual(["clean up"]);
    expect(b.folders.size).toBe(0);
    expect(useBrollStore.getState()).toMatchObject({ items: [], refused: why });
  });

  it("at each limit exactly it is taken, and when the browser does not say what is free", async () => {
    expect(await browser().take(file(MP4, VIDEO_MAX_BYTES))).toHaveProperty("item");
    expect(await browser().take(file(JPEG, PICTURE_MAX_BYTES))).toHaveProperty("item");
    expect(await browser({ have: { count: BOX_MAX_ITEMS - 1, bytes: BOX_MAX_BYTES - 1_000 } }).take(file())).toHaveProperty("item");
    expect(await browser({ free: null }).take(file())).toHaveProperty("item");
  });

  it("what the worker refuses is refused, and its folder is gone", async () => {
    for (const why of ["too_long", "too_many_pixels", "hdr", "unreadable", "unreadable_picture", "no_room", "failed"] as TakeRefusal[]) {
      const b = browser();
      b.w.answer = () => ({ refused: why });
      expect(await b.take(file())).toEqual({ refused: why });
      expect(b.folders.size).toBe(0);
      expect(b.rows.size).toBe(0);
    }
  });

  it("a row that cannot be written, or a worker that throws, leaves nothing behind", async () => {
    const { OpfsError } = await import("../persistence/opfs");
    const full = browser();
    full.w.put = new OpfsError("quota", undefined);
    expect(await full.take(file())).toEqual({ refused: "no_room" });
    const thrown = browser();
    thrown.w.answer = () => Promise.reject(new Error("no"));
    expect(await thrown.take(file())).toEqual({ refused: "failed" });
    expect(full.folders.size + thrown.folders.size).toBe(0);
    // And the next file has its turn.
    full.w.put = undefined;
    expect(await full.take(file())).toHaveProperty("item");
  });

  it("cancelled in the middle leaves nothing behind, says nothing, and the next has its turn", async () => {
    const b = browser();
    const stop = new AbortController();
    b.w.answer = () => {
      stop.abort();
      return { taken: TAKEN };
    };
    const first = b.take(file(), stop.signal);
    const second = b.take(file());
    expect(await first).toEqual({ cancelled: true });
    expect(b.rows.has("id1")).toBe(false);
    expect(await second).toHaveProperty("item");
    expect([...b.folders]).toEqual(["id2"]);
    expect(useBrollStore.getState()).toMatchObject({ waiting: 0, refused: null });
  });

  it("cancelled while it waits is never begun", async () => {
    const b = browser();
    const stop = new AbortController();
    const first = b.take(file());
    const second = b.take(file(), stop.signal);
    stop.abort();
    expect(await first).toHaveProperty("item");
    expect(await second).toEqual({ cancelled: true });
    expect(b.did.filter((d) => d.startsWith("take"))).toHaveLength(1);
  });

  it("a page that goes away in the middle has written no row: the folder is the clean-up's", async () => {
    const b = browser();
    b.w.answer = () => new Promise<TakeResult>(() => undefined);
    void b.take(file());
    await vi.waitFor(() => {
      expect(b.folders.size).toBe(1);
    });
    expect(b.rows.size).toBe(0);
  });

  it("several at once are taken one at a time, in their order", async () => {
    const b = browser();
    const all = [file(), file(JPEG), file()].map((f) => b.take(f));
    expect(useBrollStore.getState().waiting).toBe(3);
    await Promise.all(all);
    expect(b.w.mostAtOnce).toBe(1);
    expect(b.did.filter((d) => d !== "clean up")).toEqual(["take id1 video", "row id1", "take id2 picture", "row id2", "take id3 video", "row id3"]);
    expect(useBrollStore.getState()).toMatchObject({ waiting: 0 });
  });

  it("the first item asks for lasting storage, once, and nobody waits for the answer", async () => {
    const b = browser();
    let answer: (kept: boolean) => void = () => undefined;
    b.w.persist.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    await b.take(file());
    await b.take(file());
    expect(b.w.persist).toHaveBeenCalledTimes(1);
    expect(useBrollStore.getState().lasting).toBeNull();
    answer(false);
    await vi.waitFor(() => {
      expect(useBrollStore.getState().lasting).toBe(false);
    });
  });
});

describe("kindOf", () => {
  it("goes by the first bytes", () => {
    expect(kindOf(MP4)).toBe("video");
    for (const box of ["moov", "mdat", "wide", "free"]) {
      expect(kindOf(bytes(0, 0, 0, 8, box))).toBe("video");
    }
    expect(kindOf(JPEG)).toBe("picture");
    expect(kindOf(bytes(0x89, "PNG", 13, 10, 26, 10))).toBe("picture");
    expect(kindOf(bytes("RIFF", 0, 0, 0, 0, "WEBP"))).toBe("picture");
    expect(kindOf(bytes("RIFF", 0, 0, 0, 0, "WAVE"))).toBeUndefined();
    expect(kindOf(bytes("GIF89a"))).toBeUndefined();
    expect(kindOf(bytes(0, 0, 0, 24, "ftypavif"))).toBe("other_picture");
  });
});
