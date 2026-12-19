// The one video that came from a link, in the browser's private storage until the next one (docs/link D-798, L-9):
// `link/video.mp4`, which the download worker writes, its captions, and what the page needs to know it again after
// a reload. No link, no ID, no title and no channel is in it (D-800). `opfs.ts` is a closed file of this release,
// so this folder's paths are built here, and only here.

import * as opfs from "./opfs";

const FOLDER = "link";
const FOLDER_LOCK = "offcut-link-folder";

export const linkPaths = {
  video: `${FOLDER}/video.mp4`,
  captions: `${FOLDER}/captions.json`,
  meta: `${FOLDER}/meta.json`,
} as const;

/**
 * What became of the captions: `kept` with the video, or the verdict on them once the transcript was made
 * (`usecases/judge-captions.ts` says what each means).
 */
const CAPTION_STATES = ["kept", "none", "not_english", "line_timed", "sparse", "short_cover", "no_punctuation", "guard_dropped", "used"] as const;
export type LinkCaptions = (typeof CAPTION_STATES)[number];

export type LinkMeta = {
  format: 1;
  /** The hash `dropSource` takes of the same file, by which the source is known again. */
  hashPrefix: string;
  bytes: number;
  /** Unix milliseconds. */
  madeAt: number;
  captions: LinkCaptions;
  /** The language spoken in the video, as YouTube names it ("en"); `null` when it does not say. */
  language: string | null;
};

/** `text` whole at `path`, the folder made when it is absent. */
async function writeText(path: string, text: string): Promise<void> {
  // The one primitive of `opfs.ts` that writes a blob whole and makes the folders above it.
  await opfs.writePoster(path, new Blob([text], { type: "application/json" }));
}

/** The JSON at `path`; `undefined` when there is none, or when a closed tab left half of it. */
async function readJson(path: string): Promise<unknown> {
  const text = await opfs.readText(path);
  if (text === undefined) {
    return undefined;
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    if (error instanceof SyntaxError) {
      return undefined;
    }
    throw error;
  }
}

export function writeMeta(meta: Omit<LinkMeta, "format">): Promise<void> {
  const { hashPrefix, bytes, madeAt, captions, language } = meta;
  return writeText(linkPaths.meta, JSON.stringify({ format: 1, hashPrefix, bytes, madeAt, captions, language } satisfies LinkMeta));
}

/** What `writeMeta` wrote; a file of another format is as if it were absent. */
export async function readMeta(): Promise<LinkMeta | undefined> {
  const value = (await readJson(linkPaths.meta)) as Partial<Record<keyof LinkMeta, unknown>> | null | undefined;
  if (value?.format !== 1) {
    return undefined;
  }
  const { hashPrefix, bytes, madeAt, language = null } = value;
  const captions = CAPTION_STATES.find((state) => state === value.captions);
  const good = typeof hashPrefix === "string" && typeof bytes === "number" && typeof madeAt === "number" && (language === null || typeof language === "string");
  return good && captions !== undefined ? { format: 1, hashPrefix, bytes, madeAt, captions, language } : undefined;
}

/** The helper's caption answer, as it was read. */
export function writeCaptions(track: object): Promise<void> {
  return writeText(linkPaths.captions, JSON.stringify(track));
}

/** What `writeCaptions` wrote, for `net/helper-types.ts` to read again; `undefined` when there is none. */
export function readCaptions(): Promise<unknown> {
  return readJson(linkPaths.captions);
}

/** The stored video, or `undefined` when it is absent or not whole. */
export async function videoFile(): Promise<File | undefined> {
  const meta = await readMeta();
  return meta !== undefined && (await opfs.size(linkPaths.video)) === meta.bytes ? opfs.getFile(linkPaths.video) : undefined;
}

/** The file the worker has just written, before `meta.json` exists. */
export function writtenFile(): Promise<File> {
  return opfs.getFile(linkPaths.video);
}

/**
 * Runs `work` with the folder held for this tab (D-819), so that two tabs never write one video and a tab that
 * opens never cleans up under another one's download; `taken` when another tab holds it.
 */
export async function withFolder<T>(work: () => Promise<T>): Promise<T | "taken"> {
  return navigator.locks.request(FOLDER_LOCK, { ifAvailable: true }, async (lock) => (lock === null ? "taken" : work()));
}

/** Removes the folder with everything in it. An absent folder is not an error. */
export function empty(): Promise<void> {
  return opfs.remove(FOLDER);
}
