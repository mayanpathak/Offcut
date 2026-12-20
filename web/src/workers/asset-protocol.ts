// V6.8 (v6.8implementation §6.4, D-879; P396): the messages of the worker that
// takes in one of the person's clips, and the one function that runs it. Its
// own small protocol and its own worker, as `link-protocol.ts`': the shared
// render worker may be preparing shorts, and a strange file that hangs or
// crashes ends only the worker that was made for it.

import type { AssetRef, DurMs } from "../gen/domain";
import assetWorkerUrl from "./asset.worker.ts?worker&url";

export type TakeAsk = {
  /** The item's id: the file is written to `assets/<id>/source`. */
  id: string;
  file: Blob;
  picture: boolean;
};

/** What is known of a file that was taken in: an item's row without its id, its label and its date. */
export type TakenAsset = Omit<AssetRef, "id" | "start"> & { bytes: number; thumb: Blob };

/** Why a file was not taken in, as far as the file itself or the disk says so. `failed`: neither's fault. */
export type TakeRefusal = "too_long" | "too_many_pixels" | "hdr" | "unreadable" | "unreadable_picture" | "no_room" | "failed";

export type TakeResult = { taken: TakenAsset } | { refused: TakeRefusal } | { cancelled: true };

export type AssetWorkerRequest = { type: "take"; ask: TakeAsk } | { type: "cancel" };
/** `written`: the whole file is in the private storage; what is left is to look at it. */
export type AssetWorkerAnswer = { type: "written" } | { type: "done"; result: TakeResult };

/** After a cancel the worker lets go of the file; it is ended anyway when that takes longer. */
export const CANCEL_WAIT_MS = 5_000;
/** Looking at a stored file takes at most this long; a decoder that never answers is a file that cannot be read. */
export const PROVE_MS = 20_000;

/**
 * Takes one file in, in a worker made for it and ended after it. It rejects
 * never. What it wrote is the caller's to remove, unless the answer is `taken`.
 */
export function takeAsset(
  ask: TakeAsk,
  signal: AbortSignal,
  make: () => Worker = () => new Worker(assetWorkerUrl, { type: "module" }),
): Promise<TakeResult> {
  if (signal.aborted) {
    return Promise.resolve({ cancelled: true });
  }
  return new Promise((resolve) => {
    const worker = make();
    const unreadable: TakeResult = { refused: ask.picture ? "unreadable_picture" : "unreadable" };
    let timer: ReturnType<typeof setTimeout> | undefined;
    let written = false;
    const end = (result: TakeResult): void => {
      clearTimeout(timer);
      signal.removeEventListener("abort", cancel);
      worker.terminate();
      resolve(signal.aborted ? { cancelled: true } : result);
    };
    const send = (request: AssetWorkerRequest): void => worker.postMessage(request);
    const cancel = (): void => {
      clearTimeout(timer);
      send({ type: "cancel" });
      timer = setTimeout(() => end({ cancelled: true }), CANCEL_WAIT_MS);
    };
    worker.onmessage = ({ data }: MessageEvent<AssetWorkerAnswer>) => {
      if (data.type === "done") {
        end(data.result);
      } else if (!signal.aborted) {
        written = true;
        timer = setTimeout(() => end(unreadable), PROVE_MS);
      }
    };
    // A worker that died while it looked at the file died of the file.
    worker.onerror = () => end(written ? unreadable : { refused: "failed" });
    signal.addEventListener("abort", cancel, { once: true });
    send({ type: "take", ask });
  });
}

/** A place in an item's file, as an edit keeps it: whole milliseconds from its start, never past its end. */
export function placeIn(item: { readonly duration: DurMs }, ms: number): DurMs {
  return Math.max(0, Math.min(Math.round(ms), item.duration)) as DurMs;
}
