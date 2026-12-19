// YouTube's words as Offcut's words (docs/link D-806). Pure. No word is corrected; only its end is fitted, because
// the helper's end is the next word's start (its contract, section 6) and Offcut's pause rules need the real gaps.

import type { CloudWord } from "../gen/api";
import type { CaptionWord } from "../net/helper-types";
import { CAPTION_MS_PER_LETTER, CAPTION_SHIFT_MS, CAPTION_WORD_MIN_MS } from "./captions-config";

/** The letters and digits of a word, as TE-56 counted them for the fit. */
const letters = (text: string): number => [...text.matchAll(/[\p{L}\p{N}_]/gu)].length;

/**
 * The words of a track on a file of `durationMs`: each trimmed, moved by `shiftMs`, inside the file, and ending at
 * the helper's end, the next word's start or its fitted length, whichever comes first. A word with no text is
 * dropped, and one that starts at or after the file's end.
 */
export function captionWords(words: readonly CaptionWord[], durationMs: number, shiftMs = CAPTION_SHIFT_MS): CloudWord[] {
  const placed = words
    .map((word) => ({ text: word.text.trim(), start_ms: Math.max(0, word.start_ms + shiftMs), end_ms: word.end_ms + shiftMs }))
    .filter((word) => word.text !== "" && word.start_ms < durationMs);
  return placed.map(({ text, start_ms, end_ms }, index) => {
    const fitted = start_ms + Math.max(CAPTION_WORD_MIN_MS, letters(text) * CAPTION_MS_PER_LETTER);
    const next = placed[index + 1]?.start_ms ?? durationMs;
    return { text, start_ms, end_ms: Math.max(start_ms, Math.min(end_ms, fitted, next, durationMs)) };
  });
}
