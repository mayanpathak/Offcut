// App (docs/app D-1089): the copy of a chosen video while its person signs in. The mail's link loads the page again, and a
// file that only the page's memory holds would be gone. One at a time, in this browser's own storage; it never leaves the
// phone. The note beside it says what stands there: a note without `kept` means the video could not be copied, or not yet.

import * as opfs from "./opfs";

const ROOT = "phone-waiting";
const VIDEO = `${ROOT}/video`;
const PICTURE = `${ROOT}/picture`;
const NOTE = `${ROOT}/note.json`;

export type WaitingNote = { at: number; kept: boolean; type: string };

async function write(path: string, blob: Blob, signal?: AbortSignal): Promise<void> {
  const handle = await opfs.fileHandle(path, { create: true });
  // In pieces: a video never stands whole in the page's memory.
  await blob.stream().pipeTo(await handle.createWritable(), signal === undefined ? {} : { signal });
}

export function writeNote(note: WaitingNote): Promise<void> {
  return write(NOTE, new Blob([JSON.stringify(note)]));
}

export async function readNote(): Promise<WaitingNote | undefined> {
  const text = await opfs.readText(NOTE);
  if (text === undefined) {
    return undefined;
  }
  const note: Partial<WaitingNote> = JSON.parse(text) as Partial<WaitingNote>;
  return typeof note.at === "number" ? { at: note.at, kept: note.kept === true, type: note.type ?? "" } : undefined;
}

/** From here on nobody takes this video a second time; the file itself may still be read. */
export function removeNote(): Promise<void> {
  return opfs.remove(NOTE);
}

export async function writeVideo(video: Blob, picture: Blob | null, signal: AbortSignal): Promise<void> {
  if (picture !== null) {
    await write(PICTURE, picture, signal);
  }
  await write(VIDEO, video, signal);
}

/** The file is read where it lies; its own name was never kept. */
export async function readVideo(type: string): Promise<{ file: File; picture: Blob | null }> {
  const file = await opfs.getFile(VIDEO);
  const picture = await opfs.getFile(PICTURE).catch(() => null);
  return { file: new File([file], "video", { type }), picture };
}

export function removeAll(): Promise<void> {
  return opfs.remove(ROOT);
}
