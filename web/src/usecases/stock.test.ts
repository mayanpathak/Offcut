// V6.8 (v6.8implementation §10, D-863 to D-867; P403): what is asked, of whom,
// and when; that a clip comes in through the one door; every way it can fail.

import { describe, expect, it, vi } from "vitest";

import type { StockClip } from "../gen/api";
import { STOCK_THUMB_BYTES, STOCK_VIDEO_BYTES } from "../net/stock";
import type { BoxItem } from "../state/broll-store";
import { createStock, SEARCH_CHARS, searchWords, type StockDeps } from "./stock";

const CLIP: StockClip = { id: 7, duration_ms: 12_000, width: 1920, height: 1080, bytes: 200, thumb_url: "https://cdn.pixabay.com/t.jpg", video_url: "https://cdn.pixabay.com/v.mp4" };
const ITEM = { id: "a", label: "city at night", origin: "pixabay" } as unknown as BoxItem;
const signal = (): AbortSignal => new AbortController().signal;

function stock(more: Partial<StockDeps> = {}) {
  const deps = {
    flags: { stock_broll: true },
    search: vi.fn<StockDeps["search"]>(() => Promise.resolve({ ok: true, status: 200, data: { results: [CLIP] } })),
    fetchFile: vi.fn<StockDeps["fetchFile"]>((_, o) => {
      o.onBytes?.(50);
      o.onBytes?.(230);
      return Promise.resolve({ ok: true, blob: new Blob(["film"]) });
    }),
    room: vi.fn<StockDeps["room"]>(() => Promise.resolve(undefined)),
    importAsset: vi.fn<StockDeps["importAsset"]>(() => Promise.resolve({ item: ITEM } as Awaited<ReturnType<StockDeps["importAsset"]>>)),
    ...more,
  };
  return { deps, ...createStock(deps) };
}

describe("the words of a search", () => {
  it.each([
    ["the city, at night!", "the city at night"],
    ["  don\u2019t   look-back ", "don't look-back"],
    ["50% off (today)", "50 off today"],
    ["रात में शहर", "रात में शहर"],
    ["…", ""],
    ["- '", ""],
    ["", ""],
  ])("%s → %s", (text, words) => {
    expect(searchWords(text)).toBe(words);
  });

  it("are whole words, 40 characters at most", () => {
    const words = searchWords("I walked through the whole city at night and then home");
    expect(words).toBe("I walked through the whole city at night");
    expect([...words]).toHaveLength(SEARCH_CHARS);
    expect(searchWords(`${"a".repeat(SEARCH_CHARS + 1)} b`)).toBe("");
  });
});

describe("a search", () => {
  it("is one question to our server", async () => {
    const { deps, findStock } = stock();
    expect(await findStock("city at night", signal())).toEqual({ clips: [CLIP] });
    expect(deps.search).toHaveBeenCalledExactlyOnceWith("city at night", expect.any(AbortSignal));
    expect(deps.fetchFile).not.toHaveBeenCalled();
  });

  it("that cannot be answered is unavailable, whatever the reason; one that was stopped is nothing", async () => {
    const refused = vi.fn<StockDeps["search"]>(() => Promise.resolve({ ok: false, failure: { code: "E_NETWORK" } } as unknown as Awaited<ReturnType<StockDeps["search"]>>));
    expect(await stock({ search: refused }).findStock("city", signal())).toEqual({ unavailable: true });
    const stop = new AbortController();
    const asked = stock({ search: refused }).findStock("city", stop.signal);
    stop.abort();
    expect(await asked).toEqual({ cancelled: true });
  });
});

describe("a chosen clip", () => {
  it("is downloaded once and goes through the one door, with its first name and where it is from", async () => {
    const { deps, takeStock } = stock();
    const shares: number[] = [];
    const own = signal();
    expect(await takeStock(CLIP, "city at night", own, (share) => shares.push(share))).toEqual({ item: ITEM });
    expect(deps.room).toHaveBeenCalledExactlyOnceWith(200);
    expect(deps.fetchFile).toHaveBeenCalledExactlyOnceWith(CLIP.video_url, expect.objectContaining({ most: STOCK_VIDEO_BYTES, signal: own }));
    expect(deps.importAsset).toHaveBeenCalledExactlyOnceWith(expect.any(Blob), own, { label: "city at night", origin: "pixabay" });
    // The size told before is approximate: never more than all of it.
    expect(shares).toEqual([25, 100]);
  });

  it("is not downloaded where it has no room", async () => {
    const { deps, takeStock } = stock({ room: () => Promise.resolve("no_room") });
    expect(await takeStock(CLIP, "city", signal(), () => undefined)).toEqual({ refused: "no_room" });
    expect(deps.fetchFile).not.toHaveBeenCalled();
  });

  it.each([
    ["cut_off", { failed: "cut_off" }],
    ["status", { failed: "cut_off" }],
    ["address", { failed: "cut_off" }],
    ["too_large", { failed: "too_large" }],
    ["cancelled", { cancelled: true }],
  ] as const)("a download that ended with %s: nothing is taken in", async (cause, said) => {
    const { deps, takeStock } = stock({ fetchFile: () => Promise.resolve({ ok: false, cause }) });
    expect(await takeStock(CLIP, "city", signal(), () => undefined)).toEqual(said);
    expect(deps.importAsset).not.toHaveBeenCalled();
  });

  it("that the door refuses says the door's own reason", async () => {
    const { takeStock } = stock({ importAsset: () => Promise.resolve({ refused: "unreadable" }) });
    expect(await takeStock(CLIP, "city", signal(), () => undefined)).toEqual({ refused: "unreadable" });
  });
});

it("a result's picture is asked for alone, and one that does not come is none", async () => {
  const { deps, stockPicture } = stock();
  expect(await stockPicture(CLIP, signal())).toBeInstanceOf(Blob);
  expect(deps.fetchFile).toHaveBeenCalledExactlyOnceWith(CLIP.thumb_url, expect.objectContaining({ most: STOCK_THUMB_BYTES }));
  expect(await stock({ fetchFile: () => Promise.resolve({ ok: false, cause: "status" }) }).stockPicture(CLIP, signal())).toBeUndefined();
});

it("without the flag nothing is asked of anybody", async () => {
  const { deps, findStock, stockPicture, takeStock } = stock({ flags: { stock_broll: false } });
  await findStock("city", signal());
  await stockPicture(CLIP, signal());
  await takeStock(CLIP, "city", signal(), () => undefined);
  for (const asked of [deps.search, deps.fetchFile, deps.room, deps.importAsset]) {
    expect(asked).not.toHaveBeenCalled();
  }
});
