// V6.10 (P557, D-1108, §6.6): a request for more shorts that a reload cut off. While "Ask for more
// shorts" waits for the AI, a mark stands in `sessionStorage` (`offcut.asking`: this tab's, gone with it).
// A page that is loaded again finds the mark and says so over the form, with the wish as it was
// (`MoreCard.tsx`); before, the list stood there and said nothing. **Nothing is asked again by itself:**
// the person presses "Make shorts", and the request keeps its id, so the server counts it once. The mark
// goes as soon as the new rows are written, because the id is spent then. A storage that throws holds no mark.

import { useShortsStore } from "../state/shorts-store";
import { editWish, savedWish } from "../state/wish-store";

export const ASKING_KEY = "offcut.asking";

/** The request that waits: whose list it is for, and since when. */
type Mark = { sourceId: string; at: number };

/** A batch has asked on this page: the mark that stands is its own, and says nothing of a reload. */
let begun = false;
/** The mark was read: once in a page's life, as the card is made again at each return from Settings. */
let looked = false;

function isMark(value: unknown): value is Mark {
  return typeof value === "object" && value !== null && "sourceId" in value && typeof value.sourceId === "string" && "at" in value && typeof value.at === "number";
}

function stored(): Mark | null {
  try {
    const text = sessionStorage.getItem(ASKING_KEY);
    const value: unknown = text === null ? null : JSON.parse(text);
    return isMark(value) ? value : null;
  } catch {
    // The storage is switched off, or what is there is not a mark.
    return null;
  }
}

/**
 * The batch starts asking for `sourceId`, and no request has left yet. The
 * wish's entry is made first where there is none (a card nobody touched), so
 * that the request's id is kept on the device with it.
 */
export function markAsking(sourceId: string): void {
  begun = true;
  if (savedWish(sourceId) === null) {
    editWish(sourceId, {});
  }
  try {
    sessionStorage.setItem(ASKING_KEY, JSON.stringify({ sourceId, at: Date.now() } satisfies Mark));
  } catch {
    // Without a mark a reload says nothing, as before.
    return;
  }
}

/** The rows are written, the batch ended without rows, or the person sent or closed the form. */
export function unmarkAsking(): void {
  try {
    sessionStorage.removeItem(ASKING_KEY);
  } catch {
    // The storage is switched off: nothing is there to remove.
    return;
  }
}

/**
 * Whether a reload cut off a request for more shorts of `sourceId`, whose list
 * is on the page. Rows still `queued` say that the answer had come: they ask
 * for the video by themselves, and the mark goes.
 */
export function cutAsk(sourceId: string): boolean {
  if (begun || looked) {
    return false;
  }
  looked = true;
  if (stored()?.sourceId !== sourceId) {
    return false;
  }
  if (useShortsStore.getState().rows.some((row) => row.state === "queued")) {
    unmarkAsking();
    return false;
  }
  return true;
}
