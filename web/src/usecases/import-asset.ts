// V6.8 (v6.8implementation D-856 to D-862, D-879; P396): one of the person's
// clips or pictures, taken into the box.
//
// The limits that need no decoder are looked at here, before a byte is
// written; the rest is the worker's (`workers/asset.worker.ts`). One file at a
// time, the others wait in line. The item's id is held (a Web Lock) from its
// folder's first byte until its row is written, which is last of all: whatever
// ends in between leaves a folder without a row, and that is removed here, or
// by the next visit's clean-up when the page itself went away.
//
// **The file's name is never read, stored or sent** (PS §17): this file takes
// a `Blob`, and nothing of it leaves the computer. Without the `layers` flag
// nothing here runs, and structure 6 is never opened (DC-50).

import { type FeatureFlags, FEATURES } from "../config/features";
import * as assetsRepo from "../persistence/assets-repo";
import * as opfs from "../persistence/opfs";
import type { AssetRow } from "../persistence/schema";
import { type AssetRefusal, useBrollStore } from "../state/broll-store";
import { type TakeAsk, takeAsset, type TakeResult } from "../workers/asset-protocol";

const MB = 1_048_576;
/** The largest files taken (D-856). */
export const VIDEO_MAX_BYTES = 1_024 * MB;
export const PICTURE_MAX_BYTES = 20 * MB;
/** What the box holds at most (D-856). */
export const BOX_MAX_ITEMS = 50;
export const BOX_MAX_BYTES = 10_240 * MB;
/** A file takes this much more room than its bytes, as the export's room check says (TS §12.5's margin). */
export const ROOM_MARGIN = 1.2;

/** What a clip brings with it that did not come from the person's own files (D-864): its first name, and where it is from. */
export type AssetFrom = Pick<AssetRow, "label" | "origin">;

export type AssetImport = { item: AssetRow } | { refused: AssetRefusal } | { cancelled: true };

export type ImportDeps = {
  flags: Pick<FeatureFlags, "layers">;
  take: (ask: TakeAsk, signal: AbortSignal) => Promise<TakeResult>;
  repo: Pick<typeof assetsRepo, "cleanUp" | "totals" | "whileHeld" | "put" | "removeFolder">;
  freeBytes: () => Promise<number | null>;
  newId: () => string;
  now: () => number;
  /** Asks the browser for lasting storage; whether it agreed. */
  persist: () => Promise<boolean>;
};

const ascii = (bytes: Uint8Array, from: number, to: number): string => String.fromCharCode(...bytes.subarray(from, to));
/** What an MP4 or a MOV begins with. */
const FILM_BOXES = ["ftyp", "moov", "mdat", "wide", "free", "skip", "pnot"];
/** The brands of pictures that come in the same wrapping as an MP4 (HEIC, AVIF). */
const PICTURE_BRANDS = ["heic", "heix", "mif1", "msf1", "avif"];

/** What a file is by its first bytes, never by its name or by what the browser calls it. */
export function kindOf(head: Uint8Array): "video" | "picture" | "other_picture" | undefined {
  const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
  if (isJpeg || ascii(head, 1, 4) === "PNG" || (ascii(head, 0, 4) === "RIFF" && ascii(head, 8, 12) === "WEBP")) {
    return "picture";
  }
  if (!FILM_BOXES.includes(ascii(head, 4, 8))) {
    return undefined;
  }
  return PICTURE_BRANDS.includes(ascii(head, 8, 12)) ? "other_picture" : "video";
}

/** Why a file of `size` bytes has no place in the box or on the disk; `undefined` when it has. */
async function noRoomFor(size: number, deps: Pick<ImportDeps, "freeBytes">, { count, bytes }: { count: number; bytes: number }): Promise<AssetRefusal | undefined> {
  if (count >= BOX_MAX_ITEMS) {
    return "box_full";
  }
  if (bytes + size > BOX_MAX_BYTES) {
    return "box_heavy";
  }
  const free = await deps.freeBytes();
  return free !== null && free < size * ROOM_MARGIN ? "no_room" : undefined;
}

export function createImportAsset(deps: ImportDeps): (file: Blob, signal?: AbortSignal, from?: AssetFrom) => Promise<AssetImport | undefined> {
  /** The last file's turn, over: the next one starts after it. */
  let line: Promise<unknown> = Promise.resolve();

  /** What can be said before anything is written. */
  async function looked(file: Blob): Promise<{ picture: boolean; first: boolean } | { refused: AssetRefusal }> {
    const have = await deps.repo.totals();
    if (have.count >= BOX_MAX_ITEMS) {
      return { refused: "box_full" };
    }
    const kind = kindOf(new Uint8Array(await file.slice(0, 16).arrayBuffer()));
    if (kind === undefined) {
      return { refused: "unknown_kind" };
    }
    if (kind === "other_picture") {
      return { refused: "unreadable_picture" };
    }
    const picture = kind === "picture";
    if (file.size > (picture ? PICTURE_MAX_BYTES : VIDEO_MAX_BYTES)) {
      return { refused: picture ? "too_large_picture" : "too_large" };
    }
    const refused = await noRoomFor(file.size, deps, have);
    return refused === undefined ? { picture, first: have.count === 0 } : { refused };
  }

  /** The box's first item asks the browser for lasting storage (D-862). Nobody waits: a browser may ask the person. */
  function askToKeep(): void {
    deps.persist().then(
      (lasting) => {
        useBrollStore.getState().asked(lasting);
      },
      () => {
        useBrollStore.getState().asked(false);
      },
    );
  }

  async function taken(file: Blob, signal: AbortSignal, from: AssetFrom): Promise<AssetImport> {
    if (signal.aborted) {
      return { cancelled: true };
    }
    await deps.repo.cleanUp();
    const look = await looked(file);
    if ("refused" in look) {
      return look;
    }
    const id = deps.newId();
    return deps.repo.whileHeld(id, async () => {
      let kept = false;
      try {
        const result = await deps.take({ id, file, picture: look.picture }, signal);
        if (!("taken" in result) || signal.aborted) {
          return "taken" in result ? { cancelled: true } : result;
        }
        const item: AssetRow = { id, ...result.taken, ...from, addedAt: deps.now() };
        await deps.repo.put(item);
        kept = true;
        if (look.first) {
          askToKeep();
        }
        return { item };
      } finally {
        if (!kept) {
          await deps.repo.removeFolder(id);
        }
      }
    });
  }

  async function inTurn(file: Blob, signal: AbortSignal, from: AssetFrom): Promise<AssetImport> {
    const store = useBrollStore.getState();
    let result: AssetImport;
    try {
      result = await taken(file, signal, from);
    } catch (thrown) {
      result = { refused: thrown instanceof opfs.OpfsError && thrown.kind === "quota" ? "no_room" : "failed" };
    }
    // Why a stock clip was refused is said where it was chosen, not in the box.
    store.ended("cancelled" in result || ("refused" in result && from.origin !== undefined) ? null : result);
    return result;
  }

  return (file, signal = new AbortController().signal, from = { label: "" }) => {
    if (!deps.flags.layers) {
      return Promise.resolve(undefined);
    }
    useBrollStore.getState().started();
    const turn = line.then(() => inTurn(file, signal, from));
    line = turn;
    return turn;
  };
}

/** The page's: `file` taken into the box, in its turn; `undefined` on a build without `layers`. It rejects never. */
export const importAsset = createImportAsset({
  flags: FEATURES,
  take: (ask, signal) => takeAsset(ask, signal),
  repo: assetsRepo,
  freeBytes: () => opfs.freeBytes(),
  newId: () => [...crypto.getRandomValues(new Uint8Array(8))].map((byte) => byte.toString(16).padStart(2, "0")).join(""),
  now: () => Date.now(),
  persist: async () => (await navigator.storage.persisted()) || (await navigator.storage.persist()),
});

/** Why a file of `size` bytes would not be taken in, asked before it is there; `undefined` when it would, or when nobody can say. */
export async function assetRoom(size: number): Promise<AssetRefusal | undefined> {
  const have = await assetsRepo.totals().catch(() => undefined);
  return have === undefined ? undefined : noRoomFor(size, { freeBytes: () => opfs.freeBytes() }, have);
}
