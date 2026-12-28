// App (docs/app §6.6, D-999, D-1030): a finished export on a phone is kept for the person's tap, in place of a silent
// download. `start-export.ts`' `deliver()` asks here first, whichever button started the export.
//
// Taken only while a screen is there that shows it: with none, the file goes the website's way and is not lost.

import { useClipStore } from "../state/clip-store";
import { useExportStore } from "../state/export-store";
import { useReadyStore } from "../state/phone-ready-store";
import { phoneState } from "../state/phone-store";

/** How long the page keeps the address of a file it handed over, as `start-export.ts` does. */
const REVOKE_AFTER_MS = 60_000;

let held: File | undefined;
let screens = 0;

/** What the short is made of besides the source, to be compared with later. */
export function editNow(): string {
  const { clipId, edit, plan } = useClipStore.getState();
  return JSON.stringify([clipId, edit, plan]);
}

/** `true`: the phone keeps the file, and its screen offers it. */
export function phoneTakes(file: File, name: string): boolean {
  const { clipId } = useClipStore.getState();
  if (!phoneState().phone || screens === 0 || clipId === undefined) {
    return false;
  }
  // The file in the browser's storage has the storage's name; an app it is shared to shows the short's. Copies nothing.
  held = new File([file], name, { type: "video/mp4" });
  useReadyStore.setState({ ready: { clipId, name, bytes: file.size }, kept: editNow() });
  return true;
}

/** The kept file, for Share: it must be at hand before the person taps. */
export function readyFile(): File | undefined {
  return held;
}

/** From a tap: Android puts it in the gallery (TE-76). */
export function saveToPhone(): void {
  if (held !== undefined) handToPhone(held);
}

/** Chrome saves `file` under its name; it may ask where. */
export function handToPhone(file: File): void {
  const url = URL.createObjectURL(file);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = file.name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, REVOKE_AFTER_MS);
}

export function letGoReady(): void {
  held = undefined;
  if (useReadyStore.getState().ready !== null) {
    useReadyStore.setState({ ready: null });
  }
}

/**
 * The screen that shows a finished short is there, until the answer is called. Meanwhile the short is let go of when its
 * file is about to go: at the next export's start, and with its clip.
 */
export function readyScreen(): () => void {
  screens += 1;
  const stops = [
    useExportStore.subscribe(({ status }) => { if (status !== "saving" && status !== "done") letGoReady(); }),
    useClipStore.subscribe(({ clipId }) => { if (clipId !== useReadyStore.getState().ready?.clipId) letGoReady(); }),
  ];
  return () => {
    stops.forEach((stop) => { stop(); });
    screens -= 1;
    if (screens === 0) letGoReady();
  };
}
