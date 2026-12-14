// V6.7 (v6.7implementation D-732, D-733, §10): the music library's manifest,
// `config/sound/library-v1.json`, as the page reads it: each track's file,
// timing, level and origin, and the one pack of sounds with each sound's
// place in it. What the model and the rules read (id, energy, label,
// description) is `offcut-plan`'s `music_library.rs`; a test holds the two
// lists of ids equal, through the render worker's `musicLibraryIds`.

import manifest from "../config/sound/library-v1.json";
import type { CueSound } from "../gen/domain";
import type { ManifestFile } from "../models/download";

/** A track's timing, measured on the decoded output with the decoder's delay inside (D-733). */
export type TrackTiming = {
  bpm: number;
  first_downbeat_s: number;
  natural_end_s: number;
  /** Recorded only: the page trims nothing. */
  lead_samples: number;
  /** The length the decode gives; `decode.ts` (P341) compares the one it decodes. */
  decoded_samples: number;
};

/** One track of the library. */
export type LibraryTrackFile = {
  id: string;
  file: ManifestFile;
  timing: TrackTiming;
  /** Two channels, after the music's EQ, over `TRACK_BODY` (plan §8). */
  levels: { body_lufs: number };
  origin: { model: string; date: string; song_id: string };
};

/** One sound of the pack: where it starts in the pack and how long it is, in samples at 48 kHz. */
export type LibrarySound = {
  id: string;
  offset_samples: number;
  length_samples: number;
  peak_offset_s: number;
  body_lufs: number;
  origin: { date: string; prompt: string; bytes: number; request_id: string };
};

/** The whole manifest. */
export type SoundLibrary = {
  library: number;
  licence: string;
  timing_note: string;
  tracks: LibraryTrackFile[];
  sounds: { file: ManifestFile; sample_rate: number; channels: number; items: LibrarySound[] };
};

/** Library version 1, as shipped. */
export const SOUND_LIBRARY: SoundLibrary = manifest;

/** The library's version: the `MUSIC_LIBRARY` a plan request names. */
export const LIBRARY_VERSION = SOUND_LIBRARY.library;

/** The ids of the library's tracks, in the manifest's order. */
export function libraryTrackIds(library: SoundLibrary = SOUND_LIBRARY): string[] {
  return library.tracks.map((t) => t.id);
}

/** The track `id`, or `undefined` when this library has none of that id (D-734). */
export function libraryTrack(id: string, library: SoundLibrary = SOUND_LIBRARY): LibraryTrackFile | undefined {
  return library.tracks.find((t) => t.id === id);
}

/** The sound `sound` of the pack, or `undefined` when the pack has none. */
export function librarySound(sound: CueSound, library: SoundLibrary = SOUND_LIBRARY): LibrarySound | undefined {
  return library.sounds.items.find((s) => s.id === sound);
}
