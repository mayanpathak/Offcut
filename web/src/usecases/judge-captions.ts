// Is a YouTube caption track good enough to take the place of our transcription (docs/link D-804, D-805)? Pure.

import type { CaptionTrack } from "../net/helper-types";
import { CAPTION_MAX_GUARD_DROP_PERMILLE, CAPTION_MIN_COVER_PERMILLE, CAPTION_MIN_SENTENCE_ENDS, CAPTION_MIN_WORDS_PER_MIN } from "./captions-config";

/** What became of a video's captions: the first rule that failed, or `used`. */
export type CaptionVerdict = "none" | "not_english" | "line_timed" | "sparse" | "short_cover" | "no_punctuation" | "guard_dropped" | "used";

const MS_PER_MINUTE = 60_000;

const isEnglish = (language: string): boolean => language.toLowerCase().startsWith("en");

/**
 * The first rule the track fails before the silence guard has heard the sound, or `undefined` when it passes them
 * all. `soundLanguage` is the probe's, `null` when YouTube did not say: the track's own language then decides.
 * `durationMs` is the length of the file, which may be only the first part of the video.
 */
export function judgeCaptions(
  track: CaptionTrack | undefined,
  soundLanguage: string | null,
  durationMs: number,
): Exclude<CaptionVerdict, "guard_dropped" | "used"> | undefined {
  if (track === undefined) {
    return "none";
  }
  if (!isEnglish(track.language) || (soundLanguage !== null && !isEnglish(soundLanguage))) {
    return "not_english";
  }
  if (!track.word_timed) {
    return "line_timed";
  }
  const used = track.words.filter((word) => word.text.trim() !== "" && word.start_ms < durationMs);
  if (used.length * MS_PER_MINUTE < CAPTION_MIN_WORDS_PER_MIN * durationMs) {
    return "sparse";
  }
  const from = used.at(0)?.start_ms ?? 0;
  const until = Math.min(used.at(-1)?.end_ms ?? 0, durationMs);
  if ((until - from) * 1000 < CAPTION_MIN_COVER_PERMILLE * durationMs) {
    return "short_cover";
  }
  return track.sentence_ends_per_100_words < CAPTION_MIN_SENTENCE_ENDS ? "no_punctuation" : undefined;
}

/** D-805: of `given` words the silence guard kept `kept`. Too many over silence means that the captions are not this sound's. */
export function guardVerdict(given: number, kept: number): "used" | "guard_dropped" {
  return given === 0 || (given - kept) * 1000 > CAPTION_MAX_GUARD_DROP_PERMILLE * given ? "guard_dropped" : "used";
}
