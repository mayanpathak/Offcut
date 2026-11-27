// V6.4 (D-590, F-6 A, AQ-6; P265): the two ways a batch of exports reaches
// the person, each a `deliver` for `startExport` (a function given the
// finished file). Into the folder chosen once: written there before the next
// export clears `exports/` (D-40's one export on disk). With no folder: the
// batch waits on one "Download short n of m" button, and the click (a user
// gesture, so Chrome never asks about multiple downloads) downloads the file
// and lets the next export start.

import { saveInto, type SaveFolder } from "../platform/save-folder";

/** How long a download's object URL is kept before it is revoked. */
const REVOKE_AFTER_MS = 60_000;

/** `offcut-<yyyymmdd-hhmm>-<n>.mp4`, in local time from the batch's start (D-590). Never derived from the source. */
export function batchName(at: Date, n: number): string {
  const two = (v: number): string => String(v).padStart(2, "0");
  const day = `${String(at.getFullYear())}${two(at.getMonth() + 1)}${two(at.getDate())}`;
  return `offcut-${day}-${two(at.getHours())}${two(at.getMinutes())}-${String(n)}.mp4`;
}

/** The `n`th short's file, written into `folder` (D-590). */
export function intoFolder(folder: SaveFolder, at: Date, n: number): (file: File) => Promise<void> {
  return (file) => saveInto(folder, batchName(at, n), file);
}

/** The file waiting for its click; one at a time. */
let waiting: { file: File; name: string; resolve: () => void } | null = null;

/**
 * The `n`th short's file, held until "Download short n of m" is clicked
 * (AQ-6): `onWait` shows the button; the export ends only after the click.
 */
export function afterClick(at: Date, n: number, onWait: () => void): (file: File) => Promise<void> {
  return (file) =>
    new Promise<void>((resolve) => {
      waiting = { file, name: batchName(at, n), resolve };
      onWait();
    });
}

/** Hands `file` to the browser as a download named `name`. */
function download(file: File, name: string): void {
  const url = URL.createObjectURL(file);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, REVOKE_AFTER_MS);
}

/** "Download short n of m", in its click: the waiting file downloads and the batch goes on. `false` when none waits. */
export function downloadWaiting(): boolean {
  const held = waiting;
  if (held === null) {
    return false;
  }
  waiting = null;
  download(held.file, held.name);
  held.resolve();
  return true;
}

/** Whether a file waits for its click. */
export function isWaiting(): boolean {
  return waiting !== null;
}
