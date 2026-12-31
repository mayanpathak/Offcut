// V6.4 (D-590, F-6 A, PS §9.3; P265): a folder the person chooses once for a
// batch of exports, and each finished file written into it. Chrome and Edge
// have the picker (`showDirectoryPicker`); elsewhere, or when the person
// cancels or refuses it, there is no folder and the batch asks for one click
// per short (AQ-6). Feature-detected, no dependency.

import { phoneAllowed } from "./phone"; // App (P507)

/** The picker, as Chrome and Edge give it; the DOM's types do not carry it. */
type DirectoryPicker = (options: { mode: "readwrite"; id?: string; startIn?: "downloads" }) => Promise<FileSystemDirectoryHandle>;

declare global {
  interface Window {
    showDirectoryPicker?: DirectoryPicker;
  }
}

/** A folder chosen for a batch: its name, for the bar, and its handle. */
export type SaveFolder = { name: string; handle: FileSystemDirectoryHandle };

/** Whether this browser can be asked for a folder. */
export function canChooseFolder(): boolean {
  if (phoneAllowed()) return false; // App (P507, D-1030): on a phone kept shorts are saved one at a time
  return typeof window.showDirectoryPicker === "function";
}

/**
 * Asks for a folder to write into. Must be called in a click (a user
 * gesture). `null` when the browser has no picker, or the person cancels or
 * refuses it: the batch then asks for a click per short.
 */
export async function chooseFolder(): Promise<SaveFolder | null> {
  const picker = window.showDirectoryPicker;
  if (picker === undefined) {
    return null;
  }
  try {
    const handle = await picker.call(window, { mode: "readwrite", id: "offcut-shorts", startIn: "downloads" });
    return { name: handle.name, handle };
  } catch (error) {
    // Cancelled (AbortError) or refused (NotAllowedError, SecurityError): no folder.
    if (error instanceof DOMException) {
      return null;
    }
    throw error;
  }
}

/** Writes `file` into `folder` as `name`, replacing a file of that name. */
export async function saveInto(folder: SaveFolder, name: string, file: File): Promise<void> {
  const handle = await folder.handle.getFileHandle(name, { create: true });
  const writable = await handle.createWritable();
  try {
    await writable.write(file);
  } catch (error) {
    // Nothing half-written is kept: the folder keeps what it had.
    await writable.abort().catch(() => undefined);
    throw error;
  }
  await writable.close();
}
