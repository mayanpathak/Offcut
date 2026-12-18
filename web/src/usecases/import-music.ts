// V6.7 (v6.7implementation D-761, D-762, §8, §12; P352): your own music file.
//
// The Music row's "Your own music file…" hands a file here. It is refused
// over `OWN_MAX_MB` or `OWN_MAX_MIN` (its length read from an `<audio>`
// element's metadata, before anything is decoded), and under `OWN_MIN_S` once
// decoded. It is decoded once (`decode.ts`, 48 kHz, two channels: one channel
// is copied to both, more are down-mixed), and its first `OWN_KEEP_S` seconds
// are kept as stereo float PCM in OPFS `music/<id>/pcm48s.f32`, `id` being the
// first 16 hex digits of that PCM's SHA-256. Its body loudness is measured
// after the EQ over the whole kept PCM (the audio worker's `ownBodyLufs`).
// Before the write the room is checked, as the export's is. The row in
// `musicTracks` holds the id, the length, the loudness and the date added.
//
// **The file's name is never read, stored or sent** (PS §17): this file takes
// a `Blob` and nothing of it leaves the computer. Without the `music` flag
// nothing here runs, and structure 5 is never opened (D-762).

import { type FeatureFlags, FEATURES } from "../config/features";
import * as musicTracksRepo from "../persistence/music-tracks-repo";
import * as opfs from "../persistence/opfs";
import type { MusicTrackRow } from "../persistence/schema";
import { DECODE_RATE, decodeStereo, type Stereo } from "../sound/decode";
import { pool, whenFree } from "../workers/pool";

/** The largest file taken, in MB of 1,048,576 bytes (D-761; TE-55). */
export const OWN_MAX_MB = 40;
/**
 * The longest file taken, in minutes, read from its metadata before decoding (D-761). Lowered from 15
 * by TE-55 (P352, (U)): with a clip open, a 15-minute mp3 imports in 3.0 to 3.6 s, a 10-minute one in
 * 2.4 to 2.7 s (the limit is 3 s).
 */
export const OWN_MAX_MIN = 10;
/** The shortest file taken once decoded, in seconds (D-761). */
export const OWN_MIN_S = 5;
/** How much of a file is kept, in seconds from its start (D-761): a short is at most 90 s and the hold. */
export const OWN_KEEP_S = 180;
/** A file takes this much more room than its bytes, as the export's room check says (TS §12.5's margin). */
export const OWN_ROOM_MARGIN = 1.2;
/** How long the `<audio>` element may take to read the file's length before the file is "could not be read". */
export const OWN_META_TIMEOUT_MS = 10_000;

/** Why a file was not taken: each has its words in `copy/sound.ts` (§12). */
export type OwnRefusal = "too_large" | "too_long" | "unreadable" | "too_short" | "no_room";

/** A file taken (`known`: this very music was imported before, so nothing was written again), or why not. */
export type OwnImport = { track: MusicTrackRow; known: boolean } | { refused: OwnRefusal };

export type ImportDeps = {
  flags: Pick<FeatureFlags, "music">;
  /** The file's length in seconds from its metadata; `null` when it cannot be read. */
  durationS: (file: Blob) => Promise<number | null>;
  decode: (bytes: Uint8Array<ArrayBuffer>) => Promise<Stereo>;
  /** The body loudness of the kept planes; `null` when it cannot be measured. */
  bodyLufs: (left: Float32Array, right: Float32Array) => Promise<number | null>;
  freeBytes: () => Promise<number | null>;
  sha256: (bytes: ArrayBuffer) => Promise<ArrayBuffer>;
  write: (id: string, planes: Float32Array<ArrayBuffer>) => Promise<void>;
  rows: { get: (id: string) => Promise<MusicTrackRow | undefined>; put: (row: MusicTrackRow) => Promise<void> };
  now: () => number;
};

const BYTES_PER_MB = 1_048_576;

/** The first 16 hex digits of `digest`. */
function idOf(digest: ArrayBuffer): string {
  return [...new Uint8Array(digest).slice(0, 8)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** The first `OWN_KEEP_S` seconds of `stereo` as one buffer, the left plane then the right (the file's form). */
function keptPlanes(stereo: Stereo): Float32Array<ArrayBuffer> {
  const kept = Math.min(stereo.left.length, OWN_KEEP_S * DECODE_RATE);
  const planes = new Float32Array(kept * 2);
  planes.set(stereo.left.subarray(0, kept), 0);
  planes.set(stereo.right.subarray(0, kept), kept);
  return planes;
}

export function createImportMusic(deps: ImportDeps): (file: Blob) => Promise<OwnImport | undefined> {
  /** The decoded file, or why it is refused before anything is kept. */
  async function decoded(file: Blob): Promise<{ stereo: Stereo } | { refused: OwnRefusal }> {
    if (file.size > OWN_MAX_MB * BYTES_PER_MB) {
      return { refused: "too_large" };
    }
    const seconds = await deps.durationS(file).catch(() => null);
    if (seconds === null || !Number.isFinite(seconds)) {
      return { refused: "unreadable" };
    }
    if (seconds > OWN_MAX_MIN * 60) {
      return { refused: "too_long" };
    }
    const stereo = await deps.decode(new Uint8Array(await file.arrayBuffer())).catch(() => undefined);
    if (stereo === undefined) {
      return { refused: "unreadable" };
    }
    return stereo.left.length < OWN_MIN_S * DECODE_RATE ? { refused: "too_short" } : { stereo };
  }

  return async (file) => {
    if (!deps.flags.music) {
      return undefined;
    }
    const read = await decoded(file);
    if ("refused" in read) {
      return read;
    }
    const durationMs = Math.round((read.stereo.left.length * 1000) / DECODE_RATE);
    const planes = keptPlanes(read.stereo);
    const half = planes.length / 2;
    const bodyLufs = await deps.bodyLufs(planes.subarray(0, half), planes.subarray(half)).catch(() => null);
    if (bodyLufs === null) {
      return { refused: "unreadable" };
    }
    const id = idOf(await deps.sha256(planes.buffer));
    const known = await deps.rows.get(id);
    if (known !== undefined) {
      return { track: known, known: true };
    }
    const free = await deps.freeBytes();
    if (free !== null && free < planes.byteLength * OWN_ROOM_MARGIN) {
      return { refused: "no_room" };
    }
    try {
      await deps.write(id, planes);
    } catch (error) {
      if (error instanceof opfs.OpfsError && error.kind === "quota") {
        return { refused: "no_room" };
      }
      throw error;
    }
    const track: MusicTrackRow = { id, durationMs, bodyLufs, addedAt: deps.now() };
    await deps.rows.put(track);
    return { track, known: false };
  };
}

/** The file's length from an `<audio>` element's metadata, nothing decoded; `null` when it cannot be read in time. */
export function audioDurationS(file: Blob): Promise<number | null> {
  return new Promise((resolve) => {
    const audio = document.createElement("audio");
    const url = URL.createObjectURL(file);
    let settled = false;
    const done = (seconds: number | null): void => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      audio.removeAttribute("src");
      audio.load();
      URL.revokeObjectURL(url);
      resolve(seconds);
    };
    const timer = setTimeout(() => {
      done(null);
    }, OWN_META_TIMEOUT_MS);
    audio.preload = "metadata";
    audio.onloadedmetadata = () => {
      done(Number.isFinite(audio.duration) ? audio.duration : null);
    };
    audio.onerror = () => {
      done(null);
    };
    audio.src = url;
  });
}

/** The page's import: the browser's metadata, decoder, digest and storage, the audio worker's loudness. */
export const importMusic = createImportMusic({
  flags: FEATURES,
  durationS: audioDurationS,
  decode: (bytes) => decodeStereo(bytes),
  bodyLufs: async (left, right) => {
    const answer: unknown = await whenFree(() => pool.audio.ownBodyLufs({ left, right }));
    return typeof answer === "number" ? answer : null;
  },
  freeBytes: () => opfs.freeBytes(),
  sha256: (bytes) => crypto.subtle.digest("SHA-256", bytes),
  write: (id, planes) => opfs.writeOwnMusic(id, planes),
  rows: { get: (id) => musicTracksRepo.get(id), put: (row) => musicTracksRepo.put(row) },
  now: () => Date.now(),
});
