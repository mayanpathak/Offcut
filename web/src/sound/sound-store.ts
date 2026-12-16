// V6.7 (v6.7implementation D-754): a library track, or the pack of sounds,
// fetched once from the asset host, checked and kept in OPFS `sound/lib-v1/`.
// A file in OPFS whose bytes and SHA-256 are the manifest's is used as it
// is; otherwise one GET of `sound/lib-v1/<file>` (no query), checked, kept.
// It never fetches while processing runs: a call made then waits for its
// end (PS §17's network test). A failure or being offline gives
// `{ unavailable }`, never a throw: no music, never a failed render (D-772).

import type { ManifestFile } from "../models/download";
import { fetchAsset } from "../net/asset-fetch";
import * as opfs from "../persistence/opfs";
import { useClipStore } from "../state/clip-store";
import type { ClipStatus } from "../state/machines/clip-machine";
import type { SourceStatus } from "../state/machines/source-machine";
import { useSourceStore } from "../state/source-store";
import { libraryTrack, SOUND_LIBRARY } from "./library";

/** The folder of OPFS that holds the library's files, under their stored names. */
export const SOUND_DIR = "sound/lib-v1";

/** Why a file cannot be had now. */
export type SoundUnavailable = "offline" | "download" | "hash" | "aborted" | "unknown_track";

/** A file's checked bytes, and where they came from; or why there are none. */
export type SoundFile =
  | { bytes: Uint8Array<ArrayBuffer>; from: "cache" | "network" }
  | { unavailable: SoundUnavailable };

/** Whether processing runs now, and a way to hear that it may have changed. */
export type ProcessingState = {
  now: () => boolean;
  subscribe: (listener: () => void) => () => void;
};

export type SoundStoreDeps = {
  fetchAsset: typeof fetchAsset;
  opfs: Pick<typeof opfs, "getFile" | "fileHandle" | "remove">;
  /** The lower-case hex SHA-256 of `bytes`. */
  sha256Hex: (bytes: Uint8Array<ArrayBuffer>) => Promise<string>;
  processing: ProcessingState;
};

/** The clip's states that run the pipeline, and the source's that hold the workers (as `blockers.ts` reads them). */
const CLIP_PROCESSING: readonly ClipStatus[] = ["importing", "processing", "updating"];
const SOURCE_PROCESSING: readonly SourceStatus[] = ["probing", "extracting_audio", "transcribing"];

/** The name a file is kept under in OPFS: the last segment of its path, hash included. */
export function soundPath(file: ManifestFile): string {
  return `${SOUND_DIR}/${file.path.slice(file.path.lastIndexOf("/") + 1)}`;
}

/** Resolves `true` once nothing is processing, or `false` when `signal` aborts first. */
function whenIdle(processing: ProcessingState, signal: AbortSignal): Promise<boolean> {
  if (signal.aborted) {
    return Promise.resolve(false);
  }
  if (!processing.now()) {
    return Promise.resolve(true);
  }
  return new Promise((resolve) => {
    let unsubscribe = (): void => undefined;
    const settle = (idle: boolean): void => {
      unsubscribe();
      signal.removeEventListener("abort", onAbort);
      resolve(idle);
    };
    const onAbort = (): void => {
      settle(false);
    };
    unsubscribe = processing.subscribe(() => {
      if (!processing.now()) {
        settle(true);
      }
    });
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

export function createSoundStore(deps: SoundStoreDeps): {
  fileOf: (file: ManifestFile, signal: AbortSignal) => Promise<SoundFile>;
} {
  const matches = async (bytes: Uint8Array<ArrayBuffer>, file: ManifestFile): Promise<boolean> =>
    bytes.length === file.bytes && (await deps.sha256Hex(bytes)) === file.sha256;

  /** The kept file when its bytes are the manifest's; a kept file that is not is deleted. */
  async function cached(file: ManifestFile): Promise<Uint8Array<ArrayBuffer> | undefined> {
    const at = soundPath(file);
    try {
      const bytes = new Uint8Array(await (await deps.opfs.getFile(at)).arrayBuffer());
      if (await matches(bytes, file)) {
        return bytes;
      }
      await deps.opfs.remove(at);
      return undefined;
    } catch (error) {
      // An absent file, or a storage that cannot be read, is a file not kept: the network gives it.
      // V6.7 QT1 (D-772): a kept file whose read fails (`File.arrayBuffer()`'s own `DOMException`,
      // for one a writer replaced meanwhile) is not kept either.
      if (error instanceof opfs.OpfsError || error instanceof DOMException) {
        return undefined;
      }
      throw error;
    }
  }

  /**
   * Keeps checked bytes in OPFS. A writable stream replaces the file only when
   * it closes, so a closed tab leaves the old file or none, never half of one
   * (and a kept file is checked again on every read). A storage failure only
   * loses the cache.
   */
  async function keep(file: ManifestFile, bytes: Uint8Array<ArrayBuffer>): Promise<void> {
    try {
      const handle = await deps.opfs.fileHandle(soundPath(file), { create: true });
      const writable = await handle.createWritable({ keepExistingData: false });
      try {
        await writable.write(bytes);
      } catch (error) {
        await writable.abort();
        throw error;
      }
      await writable.close();
    } catch (error) {
      if (!(error instanceof opfs.OpfsError) && !(error instanceof DOMException)) {
        throw error;
      }
    }
  }

  async function fileOf(file: ManifestFile, signal: AbortSignal): Promise<SoundFile> {
    if (signal.aborted) {
      return { unavailable: "aborted" };
    }
    const kept = await cached(file);
    if (kept !== undefined) {
      return { bytes: kept, from: "cache" };
    }
    if (!(await whenIdle(deps.processing, signal))) {
      return { unavailable: "aborted" };
    }
    const result = await deps.fetchAsset(file.path, { signal });
    if (!result.ok) {
      return { unavailable: result.cause === "status" ? "download" : result.cause };
    }
    let bytes: Uint8Array<ArrayBuffer>;
    try {
      bytes = new Uint8Array(await result.response.arrayBuffer());
    } catch {
      // The body broke off: the page's cancel, or the network.
      return { unavailable: signal.aborted ? "aborted" : "download" };
    }
    if (!(await matches(bytes, file))) {
      return { unavailable: "hash" };
    }
    await keep(file, bytes);
    return { bytes, from: "network" };
  }

  return { fileOf };
}

async function sha256Hex(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Processing as the stores say it: the clip's pipeline, or the source's job, holding the workers. */
const pipelineProcessing: ProcessingState = {
  now: () =>
    CLIP_PROCESSING.includes(useClipStore.getState().status) ||
    SOURCE_PROCESSING.includes(useSourceStore.getState().status),
  subscribe: (listener) => {
    const offClip = useClipStore.subscribe(listener);
    const offSource = useSourceStore.subscribe(listener);
    return () => {
      offClip();
      offSource();
    };
  },
};

const store = createSoundStore({ fetchAsset, opfs, sha256Hex, processing: pipelineProcessing });

/** Library track `id`'s file, checked: from OPFS, or fetched once processing has ended. */
export function trackFile(id: string, signal: AbortSignal): Promise<SoundFile> {
  const track = libraryTrack(id);
  if (track === undefined) {
    return Promise.resolve({ unavailable: "unknown_track" });
  }
  return store.fileOf(track.file, signal);
}

/** The pack of sounds' file, checked: from OPFS, or fetched once processing has ended. */
export function packFile(signal: AbortSignal): Promise<SoundFile> {
  return store.fileOf(SOUND_LIBRARY.sounds.file, signal);
}
