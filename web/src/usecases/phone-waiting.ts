// App (docs/app D-1089): a chosen video lives through the sign-in. While the sheet waits, a copy lies in the browser's own
// storage; the page that comes back with a session finds it and goes on, once. A lock says that a page still has the video:
// a link that opened in Chrome then leaves it to the app, and a copy that is being read is not swept away.

import * as opfs from "../persistence/opfs";
import * as waiting from "../persistence/waiting-video";
import { useSourceStore } from "../state/source-store";

const MEGABYTE = 1024 * 1024;
/** A larger one is not copied: the person chooses it again. */
export const MOST_BYTES = 500 * MEGABYTE;
/** Left free on the phone after the copy: the work on the video needs room as well. */
export const ROOM_BYTES = 300 * MEGABYTE;
export const DAY_MS = 24 * 60 * 60 * 1000;
const LOCK = "offcut-phone-waiting";

let release: (() => void) | undefined;
let copying: AbortController | undefined;
/** The writes one after the other: a copy that is given up is off the disk before the next begins. */
let turn: Promise<void> = Promise.resolve();

function next(step: () => Promise<void>): Promise<void> {
  // Storage that fails leaves the person to choose again; it stops nothing else.
  turn = turn.then(step).catch(() => undefined);
  return turn;
}

/** Whether this page has the lock now. */
function hold(): Promise<boolean> {
  if (release !== undefined) {
    return Promise.resolve(true);
  }
  return new Promise((resolve) => {
    void navigator.locks.request(LOCK, { ifAvailable: true }, (lock) => {
      if (lock === null) {
        resolve(false);
        return undefined;
      }
      return new Promise<void>((letGo) => {
        release = letGo;
        resolve(true);
      });
    });
  });
}

/** Another window has a video that waits: a link opened beside the app has nothing to go on with. */
export async function waitsElsewhere(): Promise<boolean> {
  const { held } = await navigator.locks.query();
  return release === undefined && held?.some((lock) => lock.name === LOCK) === true;
}

/** Keeps a copy, if it is not too large and there is room. The note comes first: a page closed meanwhile says so. */
export async function keepWaiting(video: File, picture: Blob | null): Promise<void> {
  copying?.abort();
  const mine = new AbortController();
  // Before the lock: a copy that is just being given up then keeps it for this one.
  copying = mine;
  if (!(await hold())) {
    return;
  }
  await next(async () => {
    await waiting.removeAll();
    const note = { at: Date.now(), kept: false, type: video.type };
    await waiting.writeNote(note);
    const free = await opfs.freeBytes();
    if (video.size > MOST_BYTES || free === null || free < video.size + ROOM_BYTES || mine.signal.aborted) {
      return;
    }
    await waiting.writeVideo(video, picture, mine.signal);
    await waiting.writeNote({ ...note, kept: true });
  });
}

/** Nothing waits any more: it was taken by the page that chose it, another was chosen, or the sheet was closed. */
export function dropWaiting(): Promise<void> {
  copying?.abort();
  copying = undefined;
  if (release === undefined) {
    return Promise.resolve();
  }
  return next(async () => {
    await waiting.removeAll();
    if (copying === undefined) {
      release?.();
      release = undefined;
    }
  });
}

export type Found = { file: File; picture: Blob | null } | "not_kept" | undefined;

/** At a page's start: the video that waited, if no other page has it. What is older than a day goes. */
export async function findWaiting(): Promise<Found> {
  if (!(await hold())) {
    return undefined;
  }
  const note = await waiting.readNote().catch(() => undefined);
  if (note === undefined || Date.now() - note.at > DAY_MS) {
    await dropWaiting();
    return undefined;
  }
  if (!note.kept) {
    await dropWaiting();
    return "not_kept";
  }
  return waiting.readVideo(note.type).catch(async () => {
    await dropWaiting();
    return "not_kept" as const;
  });
}

/** It is on its way: a page that starts now does not take it again, though the file is still read. */
export async function takenWaiting(): Promise<void> {
  if (release !== undefined) {
    copying?.abort();
    await next(() => waiting.removeNote());
  }
}

/** A long video is read where it lies until its shorts have their parts; then the copy goes. */
export function dropWhenRead(): void {
  if (release === undefined) {
    return;
  }
  const over = (): boolean => ["preparing_shorts", "shorts_ready", "idle", "cancelled"].includes(useSourceStore.getState().status);
  if (over()) {
    void dropWaiting();
    return;
  }
  const stop = useSourceStore.subscribe(() => {
    if (over()) {
      stop();
      void dropWaiting();
    }
  });
}
