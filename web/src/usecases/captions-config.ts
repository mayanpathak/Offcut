// The captions shortcut in numbers (docs/link/linkimplementation.md section 8), each set by TE-56 on eight real
// episodes (docs/link/experiments.md).

/**
 * Whether good YouTube captions may take the place of our transcription. Off by TE-56's fallback: helper 0.1.2
 * serves six of the eight tracks timed by line, and the two timed by word have no punctuation, so 0 of 8 pass.
 */
export const CAPTIONS_SHORTCUT = false;

/** Words ending a sentence, per 100. Measured: 0.0 on the three tracks without punctuation, 6.4 to 10.3 on the five with it. */
export const CAPTION_MIN_SENTENCE_ENDS = 2.0;

/** Measured: the slowest talk has 153 words a minute. */
export const CAPTION_MIN_WORDS_PER_MIN = 40;

/** How much of the used length the words must span. Measured: the lowest is 996. */
export const CAPTION_MIN_COVER_PERMILLE = 850;

/** Added to every time. Measured: the episodes' medians against our own words have both signs (-50 to +150 ms), so nothing is added. */
export const CAPTION_SHIFT_MS = 0;

/** A word lasts at most this, or its letters times the next number, whichever is more: fitted to 15,004 of our own words. */
export const CAPTION_WORD_MIN_MS = 240;
export const CAPTION_MS_PER_LETTER = 55;

/** Words the silence guard may drop. Measured: our own words 0 to 2.8, captions with punctuation 2.6 to 52.9. */
export const CAPTION_MAX_GUARD_DROP_PERMILLE = 60;
