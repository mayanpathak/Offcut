// V6.5 (v6.5implementation D-643, §11): a clip's path as a file,
// `clips/<clipId>/frame.json`, beside the clip's other prepared files, so
// whatever removes the clip removes it (the sweep, Start over, a cancel). No
// store's structure changes. The file is written under another name and then
// moved, so a torn file is never read; one that cannot be read, or is not
// this shape, is no file: the clip is then framed as before V6.5.
//
// Only numbers are kept: the keys of the path, how the pass ended, and the
// recording times where it found a face.

import type { ClipId, FrameKey } from "../gen/domain";
import * as opfs from "./opfs";

/** The version of the file's shape; a file of another version is not read. */
export const FRAME_FILE_VERSION = 1;

export type StoredFrame = {
  /** The path's keys, on the clip's recording clock; empty when the pass found nothing to follow. */
  keys: FrameKey[];
  /** How the pass ended (`workers/protocol.ts` `FramedClip`). */
  outcome: "ok" | "partial" | "none";
  /** The recording times (ms) of the samples in which a face was found, ascending (D-644's poster). */
  found: number[];
  /** The path came after the clip's scene was set: what was drawn then (a short's poster) is not framed by it. */
  late?: boolean;
  /** P280a: the unhurried pass has read the clip again after a `partial` first pass: it is not read a third time, however that pass ended. */
  finished?: boolean;
};

const OUTCOMES: readonly string[] = ["ok", "partial", "none"];

function isKey(value: unknown): value is FrameKey {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const key = value as { at?: unknown; cx?: unknown; cut?: unknown };
  return typeof key.at === "number" && Number.isFinite(key.at) && typeof key.cx === "number" && Number.isFinite(key.cx) && typeof key.cut === "boolean";
}

/** `value` as a stored path, or `undefined` when it is not one of this version. The core checks every bound again (`FramePath::from_stored`). */
function parsed(value: unknown): StoredFrame | undefined {
  if (typeof value !== "object" || value === null) {
    return undefined;
  }
  const file = value as { v?: unknown; keys?: unknown; outcome?: unknown; found?: unknown; late?: unknown; finished?: unknown };
  if (file.v !== FRAME_FILE_VERSION || !Array.isArray(file.keys) || !file.keys.every(isKey)) {
    return undefined;
  }
  if (typeof file.outcome !== "string" || !OUTCOMES.includes(file.outcome)) {
    return undefined;
  }
  if (!Array.isArray(file.found) || !file.found.every((at) => typeof at === "number" && Number.isFinite(at))) {
    return undefined;
  }
  return {
    keys: file.keys,
    outcome: file.outcome as StoredFrame["outcome"],
    found: file.found as number[],
    ...(file.late === true && { late: true }),
    ...(file.finished === true && { finished: true }),
  };
}

/**
 * Writes the clip's path, whole: under the temporary name, then moved. `false`,
 * and nothing left behind, when the clip's directory is gone (the clip was
 * removed while its pass ran) or the device refuses the write: the path is an
 * optimization of the picture, never a failure of the clip.
 */
export async function write(clipId: ClipId, frame: StoredFrame): Promise<boolean> {
  const tmp = opfs.paths.clipFrameTmp(clipId);
  try {
    const text = JSON.stringify({
      v: FRAME_FILE_VERSION,
      keys: frame.keys,
      outcome: frame.outcome,
      found: frame.found,
      ...(frame.late === true && { late: true }),
      ...(frame.finished === true && { finished: true }),
    });
    if (!(await opfs.writeBeside(tmp, text))) {
      return false;
    }
    await opfs.move(tmp, opfs.paths.clipFrame(clipId));
    return true;
  } catch {
    await opfs.remove(tmp).catch(() => undefined);
    return false;
  }
}

/** The clip's stored path; `undefined` when there is none, or the file cannot be read or is not a path of this version. */
export async function read(clipId: ClipId): Promise<StoredFrame | undefined> {
  try {
    const text = await opfs.readText(opfs.paths.clipFrame(clipId));
    return text === undefined ? undefined : parsed(JSON.parse(text) as unknown);
  } catch {
    return undefined;
  }
}
