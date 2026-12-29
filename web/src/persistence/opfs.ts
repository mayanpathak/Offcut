// The origin private file system: where each file lives, and the few
// operations the app does on it. This is the only file that builds an OPFS
// path (TS §23.1). A path is made of ids and fixed words; no path ever
// contains a name the user supplied (TS §25.1 P-11).

import { type Bytes, type ClipId, type ExportId, SOURCE_LIMITS } from "../gen/domain";

/** Why a storage operation failed: the disk is full, or anything else. */
export class OpfsError extends Error {
  readonly kind: "quota" | "io";

  constructor(kind: "quota" | "io", cause: unknown) {
    super(kind === "quota" ? "storage quota exceeded" : "storage operation failed", { cause });
    this.name = "OpfsError";
    this.kind = kind;
  }
}

/** The one place of this file that turns a number into `Bytes` (D-59). */
function toBytes(n: number): Bytes {
  return n as Bytes;
}

/** A part file's number is a whole number from 0: it is the file's name. */
function partNumber(n: number): number {
  if (!Number.isSafeInteger(n) || n < 0) {
    throw new Error("a part file's number is a whole number from 0");
  }
  return n;
}

/** V6.8 (D-853, D-859): an item of the person's box is named by 16 lower-case hex digits, never by its file's name. */
function assetId(id: string): string {
  if (!/^[0-9a-f]{16}$/.test(id)) {
    throw new Error("an asset's id is 16 hex digits");
  }
  return id;
}

/** A model file name is one path segment: it may not leave its directory. */
function modelName(name: string): string {
  if (name === "" || name.includes("/") || name.includes("..")) {
    throw new Error("a model file name is one path segment");
  }
  return name;
}

export const paths = {
  clipsRoot: (): string => "clips",
  clipDir: (id: ClipId): string => `clips/${id}`,
  clipSource: (id: ClipId): string => `clips/${id}/source`,
  clipOut48: (id: ClipId): string => `clips/${id}/out48.f32`,
  clipProg48: (id: ClipId): string => `clips/${id}/prog48.f32`,
  /** V6.2 (D-487): the levelled voice, beside `out48.f32`, with `motion` on. */
  clipLvl48: (id: ClipId): string => `clips/${id}/lvl48.f32`,
  /** V6.3 (§12.5): a short's part file `n` (from 0), a copy of a stretch of its source (TS §44.8). */
  clipPart: (id: ClipId, n: number): string => `clips/${id}/parts/${partNumber(n)}.mp4`,
  exportsRoot: (): string => "exports",
  exportTmp: (id: ExportId): string => `exports/tmp/${id}.mp4`,
  exportFinal: (id: ExportId): string => `exports/${id}.mp4`,
  modelDir: (modelId: string): string => `models/${modelId}`,
  modelPart: (modelId: string, name: string): string => `models/${modelId}/${modelName(name)}.part`,
  modelFile: (modelId: string, name: string): string => `models/${modelId}/${modelName(name)}`,
  // V6.1 (v6.1implementation §9.2): one long source at a time (D-415). An id is a UUID.
  sourcesRoot: (): string => "sources",
  sourceDir: (id: string): string => `sources/${id}`,
  sourcePcm16: (id: string): string => `sources/${id}/pcm16.f32`,
  // V6.4 (D-586, TS §43.4, the founder's N2 Q6): a short's poster, beside its source's files.
  sourceThumb: (id: string, shortId: number): string => `sources/${id}/thumbs/${String(shortId)}.jpg`,
  // V6.5 (v6.5implementation D-643): a clip's path, beside its other prepared files, and the name it is written under first.
  clipFrame: (id: ClipId): string => `clips/${id}/frame.json`,
  clipFrameTmp: (id: ClipId): string => `clips/${id}/frame.json.tmp`,
  // V6.7 part T (P361, F3): a clip's cut above its burnt-in subtitles, beside its path.
  clipText: (id: ClipId): string => `clips/${id}/text.json`,
  // V6.7 (D-761, D-762): your own music, under its id (16 hex digits of its kept PCM's SHA-256), never its name.
  musicRoot: (): string => "music",
  ownMusic: (id: string): string => `music/${id}/pcm48s.f32`,
  // V6.8 (P395, D-859): the box's folder, and one item's.
  assetsRoot: (): string => "assets",
  assetDir: (id: string): string => `assets/${assetId(id)}`,
  // V6.8 (P391, D-859): a clip or a picture of the person's own, as it was taken in.
  assetSource: (id: string): string => `assets/${assetId(id)}/source`,
  // V6.11 (P573, v6.11implementation §6.2): what is made of a short for its new background, beside its own files; one cut for each cutter, one folder for each background.
  roomDir: (id: ClipId): string => `clips/${id}/room`,
  roomCut: (id: ClipId, cutter: "best" | "fast"): string => `clips/${id}/room/cut-${cutter}`,
  roomBake: (id: ClipId, bake: string): string => `clips/${id}/room/${assetId(bake)}`,
  /** V6.11 (P597): the title's cutouts of the own room; each cut a new folder. */
  roomTitle: (id: ClipId, cut: string): string => `clips/${id}/room/title-${assetId(cut)}`,
  /** V6.11 (P577, D-1178): there while a background is being made; found later, it was not finished. */
  roomRunning: (id: ClipId): string => `clips/${id}/room/running`,
  /** V6.11 (P582, D-1192): a person's own pictures for the wall, each by the first 16 hex digits of its file's SHA-256. */
  wallsRoot: (): string => "walls",
  wall: (sha16: string): string => `walls/${assetId(sha16)}.jpg`,
};

/** V6.11 (P573): the files of part `n` in the folder of a cut or a background. */
export function roomFiles(dir: string, n: number): { video: string; fix: string } {
  return { video: `${dir}/${partNumber(n)}.mp4`, fix: `${dir}/${partNumber(n)}.fix` };
}

/** V6.10 (P542, D-1117): the person's logo, named by the first 16 hex digits of its file's SHA-256. */
export function brandLogoPath(sha16: string): string {
  return `brand/${assetId(sha16)}.png`;
}

function isNamed(error: unknown, name: string): boolean {
  return error instanceof DOMException && error.name === name;
}

/** Runs one storage operation; a failure is rethrown tagged `quota` or `io`. */
async function guarded<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof OpfsError) {
      throw error;
    }
    throw new OpfsError(isNamed(error, "QuotaExceededError") ? "quota" : "io", error);
  }
}

/** The directory at `segments`. `undefined` when one of them is absent and may not be made. */
async function directory(segments: readonly string[], create: boolean): Promise<FileSystemDirectoryHandle | undefined> {
  let dir = await navigator.storage.getDirectory();
  for (const segment of segments) {
    try {
      dir = await dir.getDirectoryHandle(segment, { create });
    } catch (error) {
      if (!create && isNamed(error, "NotFoundError")) {
        return undefined;
      }
      throw error;
    }
  }
  return dir;
}

/** The directory that holds `path`, and the name of `path` in it. */
async function locate(
  path: string,
  create: boolean,
): Promise<{ dir: FileSystemDirectoryHandle; name: string } | undefined> {
  const segments = path.split("/");
  const name = segments.pop();
  if (name === undefined || name === "") {
    throw new Error("an OPFS path names a file or a directory");
  }
  const dir = await directory(segments, create);
  return dir === undefined ? undefined : { dir, name };
}

/** The handle of a file that exists, or `undefined`. */
async function existing(path: string): Promise<FileSystemFileHandle | undefined> {
  const at = await locate(path, false);
  if (at === undefined) {
    return undefined;
  }
  try {
    return await at.dir.getFileHandle(at.name);
  } catch (error) {
    if (isNamed(error, "NotFoundError")) {
      return undefined;
    }
    throw error;
  }
}

/** With `create`, the file and the directories above it are made when absent. */
export function fileHandle(path: string, o: { create: boolean }): Promise<FileSystemFileHandle> {
  return guarded(async () => {
    const at = await locate(path, o.create);
    if (at === undefined) {
      throw new DOMException("no such file", "NotFoundError");
    }
    return at.dir.getFileHandle(at.name, { create: o.create });
  });
}

export function getFile(path: string): Promise<File> {
  return guarded(async () => (await fileHandle(path, { create: false })).getFile());
}

/** `null` when the file is absent. */
export function size(path: string): Promise<Bytes | null> {
  return guarded(async () => {
    const handle = await existing(path);
    return handle === undefined ? null : toBytes((await handle.getFile()).size);
  });
}

/**
 * Changes a file through a writable stream and closes it: the change is in
 * the file only once the stream has closed. When the change fails, its
 * failure is the one that is thrown and the file stays as it was. A stream
 * that failed cannot be closed, and what it says to that names no cause: a
 * full disk would be reported as any other failure.
 */
async function write(
  handle: FileSystemFileHandle,
  keepExistingData: boolean,
  change: (writable: FileSystemWritableFileStream) => Promise<void>,
): Promise<void> {
  const writable = await handle.createWritable({ keepExistingData });
  try {
    await change(writable);
  } catch (error) {
    await writable.abort().catch(() => undefined);
    throw error;
  }
  await writable.close();
}

/** Writes at an offset and closes the file, so the bytes survive a closed tab (D-36). */
export function writeAt(path: string, offset: Bytes, data: Uint8Array<ArrayBuffer>): Promise<void> {
  return guarded(async () => {
    const handle = await fileHandle(path, { create: true });
    await write(handle, true, (writable) => writable.write({ type: "write", position: offset, data }));
  });
}

export function truncate(path: string, length: Bytes): Promise<void> {
  return guarded(async () => {
    const handle = await fileHandle(path, { create: true });
    await write(handle, true, (writable) => writable.truncate(length));
  });
}

// Chrome moves a file of the origin private file system in place. The
// method is not in the TypeScript library yet.
type Movable = FileSystemFileHandle & { move(dir: FileSystemDirectoryHandle, name: string): Promise<void> };

/** Renames a file, replacing one already at `to`. */
export function move(from: string, to: string): Promise<void> {
  return guarded(async () => {
    const source: Partial<Movable> = await fileHandle(from, { create: false });
    const target = await locate(to, true);
    if (source.move === undefined || target === undefined) {
      throw new Error("this browser cannot move a file in OPFS");
    }
    await source.move(target.dir, target.name);
  });
}

/** A file, or a directory with everything in it. An absent path is not an error. */
export function remove(path: string): Promise<void> {
  return guarded(async () => {
    const at = await locate(path, false);
    if (at === undefined) {
      return;
    }
    try {
      await at.dir.removeEntry(at.name, { recursive: true });
    } catch (error) {
      if (!isNamed(error, "NotFoundError")) {
        throw error;
      }
    }
  });
}

/** The names in a directory. An absent directory gives `[]`. */
export function list(dir: string): Promise<readonly string[]> {
  return guarded(async () => {
    const handle = await directory(dir.split("/"), false);
    if (handle === undefined) {
      return [];
    }
    const names: string[] = [];
    for await (const name of handle.keys()) {
      names.push(name);
    }
    return names;
  });
}

/** What the browser says is left for this site, or `null` when it does not say (v5implementation D-229). */
export async function freeBytes(): Promise<number | null> {
  try {
    const { quota, usage } = await navigator.storage.estimate();
    return quota === undefined || usage === undefined ? null : quota - usage;
  } catch {
    return null;
  }
}

/** V6.4 (D-586, P261): a short's poster, as the render worker encoded it (JPEG). */
export function writePoster(path: string, jpeg: Blob): Promise<void> {
  return guarded(async () => {
    const handle = await fileHandle(path, { create: true });
    await write(handle, false, (writable) => writable.write(jpeg));
  });
}

/**
 * V6.5 (D-643): `text` written whole at `path`, but only beside what is there
 * already: when the directory of `path` is absent nothing is written and the
 * answer is `false`. A clip removed while its pass ran is not made again by
 * the pass's file.
 */
export function writeBeside(path: string, text: string): Promise<boolean> {
  return guarded(async () => {
    const at = await locate(path, false);
    if (at === undefined) {
      return false;
    }
    const handle = await at.dir.getFileHandle(at.name, { create: true });
    await write(handle, false, (writable) => writable.write(text));
    return true;
  });
}

/** V6.5 (D-643): the text of the file at `path`, or `undefined` when there is none. */
export function readText(path: string): Promise<string | undefined> {
  return guarded(async () => {
    const handle = await existing(path);
    return handle === undefined ? undefined : (await handle.getFile()).text();
  });
}

/** Raw little-endian 32-bit floats, 48 kHz mono. */
export function writeAudio(id: ClipId, out48: Float32Array<ArrayBuffer>): Promise<void> {
  return guarded(async () => {
    const handle = await fileHandle(paths.clipOut48(id), { create: true });
    await write(handle, false, (writable) => writable.write(out48));
  });
}

/** The program's audio, which the export encodes, in the same form (v5implementation D-213). */
export function writeProgram(id: ClipId, prog48: Float32Array<ArrayBuffer>): Promise<void> {
  return guarded(async () => {
    const handle = await fileHandle(paths.clipProg48(id), { create: true });
    await write(handle, false, (writable) => writable.write(prog48));
  });
}

/** What `writeProgram` wrote. */
export function readProgram(id: ClipId): Promise<Float32Array<ArrayBuffer>> {
  return guarded(async () => new Float32Array(await (await getFile(paths.clipProg48(id))).arrayBuffer()));
}

/** V6.2 (D-487): the levelled voice, in the same form, beside `out48.f32`. */
export function writeLevel(id: ClipId, lvl48: Float32Array<ArrayBuffer>): Promise<void> {
  return guarded(async () => {
    const handle = await fileHandle(paths.clipLvl48(id), { create: true });
    await write(handle, false, (writable) => writable.write(lvl48));
  });
}

/** What `writeLevel` wrote. */
export function readLevel(id: ClipId): Promise<Float32Array<ArrayBuffer>> {
  return guarded(async () => new Float32Array(await (await getFile(paths.clipLvl48(id))).arrayBuffer()));
}

/** What `writeAudio` wrote (D-51). */
export function readAudio(id: ClipId): Promise<Float32Array<ArrayBuffer>> {
  return guarded(async () => new Float32Array(await (await getFile(paths.clipOut48(id))).arrayBuffer()));
}

// --- V6.1: a long source's sound (v6.1implementation §9.2) -------------------

/** `pcm16.f32` is 16 kHz mono float. */
const PCM16_BYTES_PER_SECOND = 16_000 * 4;

/**
 * Window `k` of a source's `pcm16.f32`: `[step × k, step × k + 90)` seconds,
 * where the step is the window less the overlap (80 s, D-405 as read). The
 * last window is shorter: the file ends there.
 */
export function readPcm16Window(id: string, k: number): Promise<Float32Array<ArrayBuffer>> {
  const step = SOURCE_LIMITS.CLOUD_WINDOW_S - SOURCE_LIMITS.CLOUD_OVERLAP_S;
  const from = k * step * PCM16_BYTES_PER_SECOND;
  const to = from + SOURCE_LIMITS.CLOUD_WINDOW_S * PCM16_BYTES_PER_SECOND;
  return guarded(async () => new Float32Array(await (await getFile(paths.sourcePcm16(id))).slice(from, to).arrayBuffer()));
}

// --- V6.7: your own music (v6.7implementation D-761, D-762) -------------------

/**
 * Your own file's kept PCM at `music/<id>/pcm48s.f32`: raw little-endian
 * 32-bit floats at 48 kHz, the left plane then the right plane, each half of
 * the file.
 */
export function writeOwnMusic(id: string, planes: Float32Array<ArrayBuffer>): Promise<void> {
  return guarded(async () => {
    const handle = await fileHandle(paths.ownMusic(id), { create: true });
    await write(handle, false, (writable) => writable.write(planes));
  });
}

/** What `writeOwnMusic` wrote, as its two planes; `undefined` when the file is not on this computer. */
export function readOwnMusic(id: string): Promise<{ left: Float32Array<ArrayBuffer>; right: Float32Array<ArrayBuffer> } | undefined> {
  return guarded(async () => {
    const handle = await existing(paths.ownMusic(id));
    if (handle === undefined) {
      return undefined;
    }
    const planes = new Float32Array(await (await handle.getFile()).arrayBuffer());
    const half = Math.floor(planes.length / 2);
    return { left: planes.slice(0, half), right: planes.slice(half, half * 2) };
  });
}
