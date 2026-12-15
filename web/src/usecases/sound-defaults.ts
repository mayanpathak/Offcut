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
// V6.7 (P349): the music ask and the speech signals.
import { FEATURES } from "../config/features";
import type { MusicAsk } from "../gen/api";
import { CATALOG_LOOK, type ClipId, type DurMs, type MusicAnswer, type Prosody, type SpeechSignals, type Transcript } from "../gen/domain";
import * as clipsRepo from "../persistence/clips-repo";
import { LIBRARY_VERSION } from "../sound/library";
import { pool, whenFree } from "../workers/pool";
import { planRequestOf } from "./request-plan";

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

// --- V6.7 (P349, D-746, D-748, D-751): the music ask and the clip's speech signals ---------
//
// With `music` on, a clip's run measures the voice's loudness range (the audio
// worker's `loudnessRange`, on the cleaned voice the plan is asked with) and
// computes the speech signals (the render worker's `speechSignals`, the
// server's own function). The signals are written to the clip record whatever
// the plan's outcome (signed out, AI off, timeout), for the rules' suggestion;
// the range rides on the plan request as `MusicAsk`. Without the flag none of
// it runs and nothing is written (D-726).

/** V6.7 (D-748): the plan request's music ask: this build's library and, when measured, the voice's loudness range. */
export function musicAskOf(loudnessRangeLu: number | null | undefined): MusicAsk {
  const measured = typeof loudnessRangeLu === "number" && Number.isFinite(loudnessRangeLu);
  return { library: LIBRARY_VERSION, ...(measured && { loudness_range_lu: loudnessRangeLu }) };
}

/** Whether a worker's answer is the signals it computes. */
function isSignals(value: unknown): value is SpeechSignals {
  return typeof value === "object" && value !== null && "pace_wpm" in value && typeof value.pace_wpm === "number";
}

/** The clip record with its speech signals; a clip with no record, or a failed write, keeps none. */
async function keepSignals(clipId: ClipId, signals: SpeechSignals): Promise<void> {
  const record = await clipsRepo.get(clipId);
  if (record !== undefined) {
    await clipsRepo.put({ ...record, speechSignals: signals });
  }
}

/**
 * V6.7 (D-746, D-751): with `music` on, the voice's loudness range and the
 * clip's speech signals, kept on its record; the plan's music ask. `out48` is
 * copied to the workers, never transferred: the pipeline still uses it.
 * `undefined` without the flag. Never throws: a range that cannot be measured
 * is left out of the ask, and signals that cannot be computed or written are
 * computed again on first need.
 */
export async function measureSpeech(
  clipId: ClipId,
  transcript: Transcript,
  prosody: Prosody,
  duration: DurMs,
  out48: Float32Array,
  flags: Pick<FeatureFlags, "music"> = FEATURES,
): Promise<MusicAsk | undefined> {
  if (!flags.music) {
    return undefined;
  }
  const measured: unknown = await whenFree(() => pool.audio.loudnessRange({ pcm48: out48 })).catch(() => null);
  const range = typeof measured === "number" ? measured : null;
  const { words } = planRequestOf(transcript, prosody, duration, { cuts: false, catalog: CATALOG_LOOK });
  const signals: unknown = await whenFree(() => pool.render.speechSignals({ words, durationMs: duration, loudnessRangeLu: range })).catch(() => null);
  if (isSignals(signals)) {
    // A write that fails keeps them nowhere: the suggestion computes them again on first need.
    await keepSignals(clipId, signals).catch(() => undefined);
  }
  return musicAskOf(range);
}

/** V6.7 (D-751): the music ask of a clip asked for again (Regenerate, the late plan): its kept range, if any. */
export async function musicAskFor(clipId: ClipId, flags: Pick<FeatureFlags, "music"> = FEATURES): Promise<MusicAsk | undefined> {
  if (!flags.music) {
    return undefined;
  }
  const record = await clipsRepo.get(clipId).catch(() => undefined);
  return musicAskOf(record?.speechSignals?.loudness_range_lu);
}

/** V6.7 (D-751): a choice's music answer as a plan record keeps it, or nothing. */
export function musicKept(choice: { music?: MusicAnswer }): { music?: MusicAnswer } {
  return choice.music !== undefined ? { music: choice.music } : {};
}
