// V6.11 (P578; §6.5, B3-8): the two doors' only way to a new background. What a session opens is decided in
// `drawn-media.ts`, a file of its own that is loaded when it is needed; one that does not load, or that fails, must
// never keep a short from opening, one without a background least of all.

import type { ClipId, ClipInfo } from "../gen/domain";
import { FEATURES } from "../config/features";
import { broke, show, useBackgroundStore } from "../state/background-store";
import { WorkerCallError } from "../workers/pool";
import type { Baked, Owed } from "../workers/render/baked";

/** What `openSession` is told besides the clip: nothing for a clip as it is today. */
export type OpenedAs = { baked?: Baked; owed?: Owed };

/** How the clip opens. Never a failure: then as today, and the store is empty. */
export async function openedAs(clipId: ClipId, clipInfo: ClipInfo, isAgain = false): Promise<OpenedAs> {
  try {
    return await (await import("./drawn-media")).drawnMedia(clipId, clipInfo, isAgain);
  } catch {
    show(null);
    return {};
  }
}

/** Whether `error` says nothing about the file: another tab holds the short (B3-2), or the worker was not free. */
function saysNothing(error: unknown): boolean {
  const detail = error instanceof WorkerCallError ? error.failure.detail : undefined;
  return detail === "NoModificationAllowedError" || detail === "Busy";
}

/** Opens the clip through `open`. A finished file that does not open is told as gone, and the clip opens once more, on its original (D-1212). `isAgain`: a reload. */
export async function openDrawn<T>(clipId: ClipId, clipInfo: ClipInfo, open: (as: OpenedAs) => Promise<T>, isAgain = false): Promise<T> {
  const as = await openedAs(clipId, clipInfo, isAgain);
  try {
    return await open(as);
  } catch (error) {
    if (as.baked === undefined || saysNothing(error)) {
      throw error;
    }
    const id = useBackgroundStore.getState().shown?.background?.id;
    if (id !== undefined) {
      broke(id);
    }
    if (FEATURES.words_behind) {
      // The title's cutouts are the other room's from here on (B3-11).
      await openedAs(clipId, clipInfo, true);
    }
    return open({ owed: "gone" });
  }
}
