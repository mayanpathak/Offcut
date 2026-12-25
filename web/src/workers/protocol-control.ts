// V6.9 (v6.9implementation §6.3, P433): the types of the control's worker
// entries. `protocol.ts` is near its size limit, so it holds one method line
// for each door and re-exports these; the page reads them from there.

import type {
  DroppedShort,
  DurMs,
  SentenceIdx,
  SentenceRange,
  ShortSpec,
  ShortsPlan,
  ShortsRequest,
  ShortsWish,
  SourceSpan,
  Span,
  TimeMs,
  Transcript,
  WordIdx,
  WordRange,
} from "../gen/domain";

/**
 * What the person asked for, as the rules read it (`offcut_plan::Asked`).
 * `part` is of the master's sentences (left out: the whole video); `have` is
 * the source time of every short the person has, the newest first; `first_id`
 * is the id after the highest stored row's (D-928). The wish's own `have` is
 * filled by `shortsRequestAsked`, never by the page.
 */
export type Asked = { part?: SentenceRange; want: number; wish?: ShortsWish; have: Span[]; first_id: number };

/**
 * P440: two places in `master.sentences`, as the page counts them, as the
 * half-open range `Asked.part` is. The one place that makes them a
 * `SentenceIdx` for a wish (a cast to a unit type is this folder's only).
 */
export function sentenceRange(start: number, end: number): SentenceRange {
  return { start: start as SentenceIdx, end: end as SentenceIdx };
}

/**
 * P444 (D-926, §6.2): where the shorts the person has lie in the source, as `Asked.have` takes them: the same
 * milliseconds, read as times (a cast to a unit type is this folder's only).
 */
export function haveSpans(parts: readonly SourceSpan[]): Span[] {
  return parts.map((part) => ({ start: Number(part.start) as TimeMs, end: Number(part.end) as TimeMs }));
}

/**
 * P447 (D-931): the picked words of the master as the door takes them, half-open (a cast to a unit type is
 * this folder's only).
 */
export function wordRange(start: number, end: number): WordRange {
  return { start: start as WordIdx, end: end as WordIdx };
}

/** The request for the part, and `map[i]`: the master's index of the request's sentence `i` (D-925). */
export type AskedRequest = { request: ShortsRequest; map: number[] };

/** Why a short that passed the validator is not in the list: counted for the note, never a text. */
export type LeftOut = "length" | "have";

/** What is kept of an answer to a wish (plan §6.2), or the whole answer refused (S-1). */
export type AskedCheck = { shorts: ShortSpec[]; dropped: DroppedShort[]; left_out: LeftOut[] } | { refused: "Format" };

/** `shortsRequestAsked`'s input: the master transcript, what was asked, and the whole source's `silence`. */
export type AskedRequestInput = { master: Transcript; asked: Asked; silence: Float32Array };

/** `validateShortsAsked`'s input: the answer, the request's `map`, the master transcript, what was asked, `silence`. */
export type AskedValidateInput = {
  plan: ShortsPlan;
  map: number[];
  transcript: Transcript;
  asked: Asked;
  silence: Float32Array;
};

/** V6.9 (P436, D-931): why a pick makes no short (`offcut_plan::PickRefused`). The picker shows it; never a text. */
export type PickRefused = "too_short" | "too_long" | "too_few_words" | "outside";

/** The short of the picked words, or why there is none (plan §6.2). No request leaves the device for it. */
export type PickCheck = { short: ShortSpec } | { refused: PickRefused };

/**
 * `pickShort`'s input: the master transcript; the picked words (half-open, of
 * the master) with the typed title (left out or empty: the short's first
 * words) and the short's id (D-928); the source's length; `silence`.
 */
export type PickInput = {
  transcript: Transcript;
  pick: { words: WordRange; title?: string; id: number };
  duration: DurMs;
  silence: Float32Array;
};
