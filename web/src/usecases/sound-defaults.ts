// V6.7 (v6.7implementation D-726, D-748, D-757): a clip's Sound as this build plays it.
//
// `EditState.sound` holds the music and sound-effect switches of one clip and
// its track. A build without the `music` flag never sets it, and plays none of
// it whatever a record holds: a sound stored by a build with the flag stays in
// the record, and is left out of the mix and of the export's cache key. So
// with the flag off the sound and the key are V6.6b's.
//
// `effectiveSound` is the one place that decides it. It is read by
// `sound-program.ts` and by `start-export.ts`' key lines only: the scene never
// reads the sound, so the calls of `setScene` are not touched.

import type { FeatureFlags } from "../config/features";
import type { Sound } from "../gen/domain";

/** `Sound::none()`: no music, no sound effects, no track. An edit without the member is this. */
export const SOUND_NONE: Sound = Object.freeze({ effects: false, music: false });

/**
 * The identity path (D-757): neither switch on. Such a clip, like one of a
 * build without the flag, plays and exports today's mono program.
 */
export function isSilent(sound: Sound): boolean {
  return !sound.effects && !sound.music;
}

/**
 * The sound this build plays for a clip whose record holds `stored`: `stored`
 * itself with the flag, and `SOUND_NONE` without it, whatever is stored.
 */
export function effectiveSound(flags: Pick<FeatureFlags, "music">, stored: Sound | undefined): Sound {
  return flags.music && stored !== undefined ? stored : SOUND_NONE;
}
