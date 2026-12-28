// V6.11 (P590, v6.11implementation D-1177, D-1212, §6.9): what a click on Export does before the export: the short that
// is open is the one the plan calls for, or it is opened again first. The worker is the last guard behind it. Reached
// only from `after-brand.ts`, by `import()` behind the flags; a batch never comes here: each of its shorts is opened anew.

import { freshClaims, isCreatorNow } from "./drawn-media";
import { changesDone } from "./one-heavy-thing";
import { swapSession } from "./control-preview";
import type { ClipId } from "../gen/domain";
import { type Shown, undecoded, useBackgroundStore } from "../state/background-store";
import { forExport } from "../state/blockers";
import { useClipStore } from "../state/clip-store";
import { useExportStore } from "../state/export-store";
import { usePreviewStore } from "../state/preview-store";

/** The short is opened again and its player has its canvas, or nothing is exported (4H-2). */
const OPEN_WAIT_MS = 20_000;

/** The background of the short that is open, drawn or owed; none when it is known that its file is gone (4A-2). */
function roomOf(clipId: ClipId | undefined): (Shown & { background: { id: string } }) | undefined {
  const { shown } = useBackgroundStore.getState();
  if (shown === null || shown.background === null || shown.clipId !== clipId || shown.owed === "gone") {
    return undefined;
  }
  return { ...shown, background: shown.background };
}

/** The background that the last export was sent off with: only of that one does its failure say anything. */
let sent: string | undefined;

/** A picture that could not be decoded in the export of this background is its file's: the original opens from now on (D-1212). */
function blameLast(id: string): void {
  const { status, failure } = useExportStore.getState();
  if (status === "failed" && sent === id) {
    undecoded(failure);
  }
}

/** The player has the new canvas; `false`: the clip has failed, or the page has gone on to another one. */
function canvasThere(clipId: ClipId, signal: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    const stops: (() => void)[] = [];
    const end = (is: boolean): void => {
      for (const stop of stops) {
        stop();
      }
      resolve(is);
    };
    const look = (): void => {
      const clip = useClipStore.getState();
      const { status } = usePreviewStore.getState();
      if (signal.aborted || clip.clipId !== clipId || clip.status !== "ready" || clip.failure !== undefined) {
        end(false);
      } else if (status !== "detached" && status !== "locked") {
        end(true);
      }
    };
    stops.push(usePreviewStore.subscribe(look), useClipStore.subscribe(look));
    signal.addEventListener("abort", look);
    look();
  });
}

/** The short opened again with the room that its plan calls for. */
async function openedAgain(clipId: ClipId): Promise<"go" | "no"> {
  const late = new AbortController();
  const timer = setTimeout(() => {
    late.abort();
  }, OPEN_WAIT_MS);
  const tooLate = new Promise<false>((resolve) => {
    late.signal.addEventListener("abort", () => {
      resolve(false);
    });
  });
  try {
    const opened = swapSession().then((how) => how === "open" && canvasThere(clipId, late.signal));
    return (await Promise.race([opened, tooLate])) ? "go" : "no";
  } finally {
    clearTimeout(timer);
  }
}

async function look(): Promise<"go" | "no"> {
  const { clipId } = useClipStore.getState();
  if (clipId === undefined || roomOf(clipId) === undefined) {
    return "go";
  }
  // B3-6: a swap while a change is under way would do nothing.
  await changesDone();
  const claims = await freshClaims();
  const room = roomOf(clipId);
  // What stops the export itself says so, as today: nobody signed in, none left, a token that cannot be renewed.
  if (room === undefined || useClipStore.getState().clipId !== clipId || forExport() !== null) {
    return "go";
  }
  const { id } = room.background;
  blameLast(id);
  const wantsNew = isCreatorNow(claims) && !useBackgroundStore.getState().broken.has(id);
  sent = id;
  return wantsNew === (room.owed === undefined) ? "go" : openedAgain(clipId);
}

let under: Promise<"go" | "no"> | undefined;

/** `"no"`: what the plan calls for could not be opened; the failure is shown, and nothing is exported. A second click waits for the same answer. */
export function beforeExport(): Promise<"go" | "no"> {
  under ??= look().finally(() => {
    under = undefined;
  });
  return under;
}
