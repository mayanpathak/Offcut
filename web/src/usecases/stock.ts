// V6.8 (v6.8implementation §10, D-863 to D-867; P403): a stock clip, found and
// chosen by a person: their words go to our server, a result's small picture
// and the one clip they choose come straight from Pixabay (`net/stock.ts`), and
// the clip is taken in by the same door as a person's own (`import-asset.ts`),
// marked with where it is from. **Nothing here runs before the person asks,**
// and without the `stock_broll` flag nothing here runs at all. Nothing is kept
// of a search, and nothing of a download that did not finish.

import { type FeatureFlags, FEATURES } from "../config/features";
import type { StockClip } from "../gen/api";
import { searchStock } from "../net/api-client";
import { fetchStock, STOCK_THUMB_BYTES, STOCK_VIDEO_BYTES } from "../net/stock";
import type { AssetRefusal, BoxItem } from "../state/broll-store";
import { assetRoom, importAsset } from "./import-asset";

export type { StockClip };

/** The longest search, which the server's is too (§6.5). */
export const SEARCH_CHARS = 40;

/** `unavailable`: no key, Pixabay is down, a limit is reached, or nobody is signed in or connected. */
export type StockFound = { clips: readonly StockClip[] } | { unavailable: true } | { cancelled: true };
export type StockTaken = { item: BoxItem } | { refused: AssetRefusal } | { failed: "cut_off" | "too_large" } | { cancelled: true };

export type StockDeps = {
  flags: Pick<FeatureFlags, "stock_broll">;
  search: typeof searchStock;
  fetchFile: typeof fetchStock;
  room: typeof assetRoom;
  importAsset: typeof importAsset;
};

/** `text` as it is searched: letters, digits, spaces, `-` and `'`, whole words of at most 40 characters together; "" when nothing is left. */
export function searchWords(text: string): string {
  const said = text.replaceAll("\u2019", "'").replace(/[^\p{L}\p{N}\u0900-\u0D7F' -]+/gu, " ");
  let words = "";
  for (const word of said.split(/\s+/u)) {
    const longer = `${words} ${word}`.trim();
    if ([...longer].length > SEARCH_CHARS) {
      break;
    }
    words = longer;
  }
  return /[\p{L}\p{N}]/u.test(words) ? words : "";
}

export function createStock(deps: StockDeps) {
  /** At most 12 clips for `words`, which `searchWords` gave. */
  async function findStock(words: string, signal: AbortSignal): Promise<StockFound> {
    if (!deps.flags.stock_broll || words === "") {
      return { cancelled: true };
    }
    const answer = await deps.search(words, signal);
    if (signal.aborted) {
      return { cancelled: true };
    }
    return answer.ok ? { clips: answer.data.results } : { unavailable: true };
  }

  /** A result's small picture, held in memory by who shows it; `undefined` when it does not come. */
  async function stockPicture(clip: StockClip, signal: AbortSignal): Promise<Blob | undefined> {
    if (!deps.flags.stock_broll) {
      return undefined;
    }
    const got = await deps.fetchFile(clip.thumb_url, { most: STOCK_THUMB_BYTES, signal });
    return got.ok ? got.blob : undefined;
  }

  /** The clip a person chose, in their box under the words they searched. `onShare`: how much of it has come, 0 to 100. */
  async function takeStock(clip: StockClip, words: string, signal: AbortSignal, onShare: (percent: number) => void): Promise<StockTaken> {
    if (!deps.flags.stock_broll || signal.aborted) {
      return { cancelled: true };
    }
    // Asked before the download, and again with the file in hand.
    const noRoom = await deps.room(clip.bytes);
    if (noRoom !== undefined) {
      return { refused: noRoom };
    }
    const got = await deps.fetchFile(clip.video_url, {
      most: STOCK_VIDEO_BYTES,
      signal,
      onBytes: (received) => {
        onShare(Math.min(100, Math.floor((received / Math.max(1, clip.bytes)) * 100)));
      },
    });
    if (!got.ok) {
      return got.cause === "cancelled" ? { cancelled: true } : { failed: got.cause === "too_large" ? "too_large" : "cut_off" };
    }
    return (await deps.importAsset(got.blob, signal, { label: words, origin: "pixabay" })) ?? { cancelled: true };
  }

  return { findStock, stockPicture, takeStock };
}

export const { findStock, stockPicture, takeStock } = createStock({ flags: FEATURES, search: searchStock, fetchFile: fetchStock, room: assetRoom, importAsset });
