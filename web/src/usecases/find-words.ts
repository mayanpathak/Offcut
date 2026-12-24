// V6.9 P446 (v6.9implementation §8.4, §6.2 "The length shown while choosing", D-931, D-933, AB-5, AB-24): the
// picker's search and its arithmetic, on the device and pure: nothing here calls a worker, a store or the network.
// A search reads letters and digits only, in any case; a phrase is words in a row, also over a sentence edge.
// The length is the number the door checks first: the last word's end less the first word's start.

import type { Word } from "../gen/domain";
import type { PickRefused } from "../workers/protocol";

/** §8.4's numbers. The door (`pick_short`) holds the same three for a pick; the title's is the box's. */
export const PICK_LIMITS = {
  FIND_MIN_CHARS: 2,
  FIND_MAX_PLACES: 200,
  MIN_MS: 15_000,
  MAX_MS: 90_000,
  MIN_WORDS: 5,
  TITLE_MAX_CHARS: 60,
} as const;

/** One place a search found: the first and the last word, both inside. */
export type FoundPlace = { first: number; last: number };

/** Letters and digits only, in lower case: "Don't!" is "dont", "$10,000" is "10000". */
export function plainWord(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

type Plain = {
  /** The words that have a letter or a digit, as plain text. */
  texts: string[];
  /** For each of them, its place in the transcript. */
  at: number[];
};

/** A transcript's words are read once: the same list is asked on every keystroke. */
const read = new WeakMap<readonly Word[], Plain>();

function plainOf(words: readonly Word[]): Plain {
  const known = read.get(words);
  if (known !== undefined) return known;
  const plain: Plain = { texts: [], at: [] };
  words.forEach((word, index) => {
    const text = plainWord(word.text);
    if (text !== "") {
      plain.texts.push(text);
      plain.at.push(index);
    }
  });
  read.set(words, plain);
  return plain;
}

/**
 * Where the typed words are said: at most 200 places, in the transcript's order. Nothing below two letters or
 * digits. Every typed word but the last is a whole word; the last one may be a word's beginning, because the
 * person is still typing it. Words in a row: a mark between them, or a sentence's edge, does not part them.
 */
export function findWords(words: readonly Word[], query: string): FoundPlace[] {
  const terms = query.split(/\s+/u).map(plainWord).filter((term) => term !== "");
  const letters = terms.reduce((sum, term) => sum + term.length, 0);
  const lastTerm = terms.at(-1);
  if (lastTerm === undefined || letters < PICK_LIMITS.FIND_MIN_CHARS) return [];
  const { texts, at } = plainOf(words);
  const places: FoundPlace[] = [];
  const whole = terms.length - 1;
  for (let start = 0; start + terms.length <= texts.length && places.length < PICK_LIMITS.FIND_MAX_PLACES; start += 1) {
    let same = texts[start + whole]?.startsWith(lastTerm) === true;
    for (let k = 0; same && k < whole; k += 1) {
      same = texts[start + k] === terms[k];
    }
    const first = at[start];
    const last = at[start + whole];
    if (same && first !== undefined && last !== undefined) {
      places.push({ first, last });
    }
  }
  return places;
}

/** A pick's length in ms, as the picker shows it and as the door checks it; 0 for a place that is none. */
export function pickLength(words: readonly Word[], first: number, last: number): number {
  const from = words[first];
  const to = words[last];
  return from === undefined || to === undefined || last < first ? 0 : Math.max(0, to.end_ms - from.start_ms);
}

/** §12's refusals by the word times, before anything is made; the door says the same for the same pick. */
export function pickRefusal(words: readonly Word[], first: number, last: number): PickRefused | undefined {
  if (words[first] === undefined || words[last] === undefined || last < first) return "outside";
  const length = pickLength(words, first, last);
  if (last - first + 1 < PICK_LIMITS.MIN_WORDS) return "too_few_words";
  if (length < PICK_LIMITS.MIN_MS) return "too_short";
  return length > PICK_LIMITS.MAX_MS ? "too_long" : undefined;
}

/**
 * A typed time snapped to the nearest word edge: for "from" the word whose start is nearest, for "to" the word
 * whose end is nearest (of two as near, the earlier). `undefined` for a time outside the video, or with no words.
 */
export function wordAt(words: readonly Word[], ms: number, edge: "from" | "to", durationMs: number): number | undefined {
  if (words.length === 0 || !Number.isFinite(ms) || ms < 0 || ms > durationMs) return undefined;
  const edgeOf = (index: number): number => {
    const word = words[index];
    return word === undefined ? Number.POSITIVE_INFINITY : edge === "from" ? word.start_ms : word.end_ms;
  };
  // The first word whose edge is at or after the time; the nearer of it and the one before.
  let low = 0;
  let high = words.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (edgeOf(middle) < ms) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  if (low === 0) return 0;
  if (low === words.length) return words.length - 1;
  return ms - edgeOf(low - 1) <= edgeOf(low) - ms ? low - 1 : low;
}

/** The sentence a word is in, by the sentences' first words (each sentence's `words.start`, rising). */
export function sentenceOf(starts: readonly number[], word: number): number {
  let low = 0;
  let high = starts.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((starts[middle] ?? Number.POSITIVE_INFINITY) <= word) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return Math.max(0, low - 1);
}

/** A time as the picker writes it: "4:07", "1:02:09". */
export function clockText(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  const two = (n: number): string => String(n).padStart(2, "0");
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return hours > 0 ? `${String(hours)}:${two(minutes)}:${two(seconds % 60)}` : `${String(minutes)}:${two(seconds % 60)}`;
}

/** Whether a typed search is long enough to be asked: two letters or digits. */
export function searchable(query: string): boolean {
  return plainWord(query).length >= PICK_LIMITS.FIND_MIN_CHARS;
}

/** The first and the last word of a pick while it is chosen; either may be missing. */
export type Marks = { first: number | null; last: number | null };

/**
 * A word marked by a click or by Enter: the first word, then the last one (in either order); with a whole
 * pick marked, the word starts a new one. A last word that came from a typed time keeps its place when the
 * word is before it.
 */
export function markWord(marks: Marks, word: number): Marks {
  if (marks.first !== null && marks.last === null) {
    return word >= marks.first ? { first: marks.first, last: word } : { first: word, last: marks.first };
  }
  if (marks.first === null && marks.last !== null && word <= marks.last) {
    return { first: word, last: marks.last };
  }
  return { first: word, last: null };
}

/**
 * A pick's length in whole seconds, never on the wrong side of a limit: 14.6 s reads 14 beside "at least 15
 * seconds", 90.4 s reads 91 beside "at most 90 seconds".
 */
export function shownSeconds(ms: number): number {
  if (ms < PICK_LIMITS.MIN_MS) return Math.floor(ms / 1000);
  return ms > PICK_LIMITS.MAX_MS ? Math.ceil(ms / 1000) : Math.round(ms / 1000);
}

/** The runs of ASCII digits in a text: "$10,000" holds "10" and "000". */
function digitRuns(text: string): string[] {
  return text.split(/[^0-9]+/u).filter((run) => run !== "");
}

/**
 * P447 (§8.4 "The title"): a title cannot hold a number the speaker does not say. The door's own rule
 * (`title_of`, S-7), read the same way: every run of digits in the title is a run of digits of a picked
 * word. The door would put the short's first words in place of such a title; the picker says so before.
 */
export function titleNumberSaid(words: readonly Word[], first: number, last: number, title: string): boolean {
  const typed = digitRuns(title);
  if (typed.length === 0) return true;
  const said = new Set(words.slice(Math.max(0, first), Math.max(0, last + 1)).flatMap((word) => digitRuns(word.text)));
  return typed.every((run) => said.has(run));
}
