// V6.9 (v6.9implementation D-924, §8.3): the free-text line of a wish, read on the device. No AI call reads a
// sentence (requirement 8): this finds the count, the length, the part of the video and "summary", and what it
// cannot read is the topic text, sent as written. What it understood comes back as labels, each a key with its
// numbers and the words it was read from: the card words them (`copy/control.ts`) and can give them back.
// English. Pure: no store, no worker, no network.

import { WISH_LIMITS, type WishLength } from "../gen/domain";
import { newDraft, WISH_COUNT_MAX, WISH_COUNT_MIN, type WishDraft, type WishLabelKey } from "../state/wish-store";

/**
 * What the card offers (plan §1.5): the summary short since the founder would post 4 of TE-72's 5 (CP 1, P451;
 * the line was 3), the hand picker since P447.
 */
export const ASK_SUMMARY = true;
export const PICK_MYSELF = true;

/** `words` is what the label was read from, as typed. `capped`: more than the most was asked. `under`: an upper bound was typed. */
export type WishLabel =
  | { key: "count"; words: string; count: number; capped: boolean }
  | { key: "length"; words: string; length: WishLength; under: number | null }
  | { key: "part"; words: string; fromMs: number; toMs: number }
  | { key: "summary"; words: string };

export type { WishLabelKey };

/** `summary`: whether the summary's rows are read (`ASK_SUMMARY` when left out). `skip`: kinds left in the text, as a label taken away is. */
export type ReadOptions = { summary?: boolean; skip?: readonly WishLabelKey[] };

export type WishRead = { changes: Partial<WishDraft>; rest: string; labels: WishLabel[] };

type Span = { start: number; end: number };
type Part = { fromMs: number; toMs: number };
type Rule<T> = { re: RegExp; read: (groups: Record<string, string | undefined>, durationMs: number) => T | null };
type Found<T> = { at: Span; value: T };

/** What a read span becomes in the working text: nothing matches across it, and every index stays the original's. */
const GONE = "\u0000";

const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  fifteen: 15,
  twenty: 20,
  thirty: 30,
};
const NUM = String.raw`(?<![\d:.])\d{1,3}(?![\d:])|\b(?:${Object.keys(NUMBER_WORDS).join("|")})\b`;
const DIGITS = String.raw`(?<![\d:.])\d{1,3}`;
const CLOCK = String.raw`(?<![\d:])\d{1,3}:\d{2}(?::\d{2})?(?![\d:])`;
const SEC = String.raw`\s*-?\s*(?:seconds?|secs?|s)\b`;
const MINUTE = String.raw`\b(?:a|one|1)[\s-]+min(?:ute)?\b`;
const DASH = String.raw`-|\u2013|\u2014`;

const rule = <T>(source: string, read: Rule<T>["read"]): Rule<T> => ({ re: new RegExp(source, "iu"), read });

const numberOf = (text: string | undefined): number => (text === undefined ? Number.NaN : (NUMBER_WORDS[text.toLowerCase()] ?? Number.parseInt(text, 10)));

/** "12:30" or "1:05:00" in milliseconds; `null` when a part after the first is 60 or more. */
function clockMs(text: string | undefined): number | null {
  if (text === undefined) return null;
  const [a = 0, b = 0, c] = text.split(":").map((part) => Number.parseInt(part, 10));
  if (b >= 60 || (c !== undefined && c >= 60)) return null;
  return (c === undefined ? a * 60 + b : a * 3600 + b * 60 + c) * 1000;
}

/** A part that ends after the video ends with it; one that starts at its end or later, or has no length, is none. */
function partOf(fromMs: number | null, toMs: number | null, durationMs: number): Part | null {
  if (fromMs === null || toMs === null) return null;
  const end = durationMs > 0 ? Math.min(toMs, durationMs) : toMs;
  return fromMs >= 0 && fromMs < end ? { fromMs, toMs: end } : null;
}

const PLACE = String.raw`(?:\b(?:in|from|of|within)\s+)?(?:\bthe\s+)?`;

const PART_RULES: readonly Rule<Part>[] = [
  // "from 10:00 to 25:00", "between 1:05:00 and 1:20:00", "10:00-25:00"
  rule(String.raw`(?:\b(?:from|between)\s+)?(?<a>${CLOCK})\s*(?:to|and|until|till|${DASH})\s*(?<b>${CLOCK})`, (g, d) => partOf(clockMs(g.a), clockMs(g.b), d)),
  // "first 10 minutes", "last 15 minutes": the last ones need the video's length
  rule(String.raw`${PLACE}\b(?<edge>first|last)\s+(?<n>${NUM})\s*(?:minutes?|mins?)\b`, (g, d) => {
    const ms = numberOf(g.n) * 60_000;
    if (!(ms > 0)) return null;
    if (g.edge?.toLowerCase() === "first") return partOf(0, ms, d);
    return d > 0 ? partOf(Math.max(0, d - ms), d, d) : null;
  }),
  // "first half", "second half"
  rule(String.raw`${PLACE}\b(?<half>first|second|last)\s+half\b(?:\s+of\s+the\s+video\b)?`, (g, d) => {
    if (!(d > 0)) return null;
    const middle = Math.round(d / 2);
    return g.half?.toLowerCase() === "first" ? partOf(0, middle, d) : partOf(middle, d, d);
  }),
  // "after 30:00": to the video's end
  rule(String.raw`\b(?:after|from)\s+(?<a>${CLOCK})(?:\s+on(?:wards?)?\b)?`, (g, d) => (d > 0 ? partOf(clockMs(g.a), d, d) : null)),
  // "before 12:00"
  rule(String.raw`\b(?:before|until|till)\s+(?<b>${CLOCK})`, (g, d) => partOf(0, clockMs(g.b), d)),
];

type Length = { length: WishLength; under: number | null };

const clampAbout = (seconds: number): number => Math.min(WISH_LIMITS.WISH_ABOUT_MAX_S, Math.max(WISH_LIMITS.WISH_ABOUT_MIN_S, Math.round(seconds)));

/** A length the card has as a choice, by the two numbers typed. */
function choiceOf(a: number, b: number): WishLength | null {
  if (b === 30 && (a === 0 || a === 15)) return { kind: "under_30" };
  if (a === 30 && b === 60) return { kind: "from_30_to_60" };
  if (a === 60 && b === 90) return { kind: "from_60_to_90" };
  return null;
}

/**
 * "under N": the choice that ends at N, or the exact length whose longest kept short (N plus 20%, plan §8.2)
 * does not pass N. At 90 or more nothing is asked that today's limits do not give; under 18 nothing can be kept.
 */
function underOf(seconds: number): Length | null {
  if (!(seconds > 0) || seconds >= 90) return null;
  const choice = seconds === 30 ? choiceOf(15, 30) : seconds === 60 ? choiceOf(30, 60) : null;
  if (choice !== null) return { length: choice, under: seconds };
  const about = Math.floor(seconds / 1.2);
  return about >= WISH_LIMITS.WISH_ABOUT_MIN_S ? { length: { kind: "about", seconds: about }, under: seconds } : null;
}

const secondsOf = (g: Record<string, string | undefined>): number => (g.h !== undefined ? 30 : g.m !== undefined ? 60 : numberOf(g.n));
const AMOUNT = String.raw`(?:(?<n>${DIGITS})${SEC}|(?<m>${MINUTE})|(?<h>\bhalf\s+a\s+min(?:ute)?\b))`;

const LENGTH_RULES: readonly Rule<Length>[] = [
  // "30 to 60 seconds", "between 20 and 40 seconds"
  rule(String.raw`(?:\b(?:between|from)\s+)?(?<a>${DIGITS})\s*(?:to|and|${DASH})\s*(?<b>\d{1,3})${SEC}`, (g) => {
    const [a, b] = [numberOf(g.a), numberOf(g.b)];
    if (!(a < b)) return null;
    return { length: choiceOf(a, b) ?? { kind: "about", seconds: clampAbout((a + b) / 2) }, under: null };
  }),
  // "under 30 seconds", "less than 45 s", "max 20 sec"
  rule(
    String.raw`(?:\b(?:each|all|that\s+are|lasting)\s+)?\b(?:under|below|less\s+than|shorter\s+than|no\s+longer\s+than|no\s+more\s+than|at\s+most|up\s+to|max(?:imum)?(?:\s+of)?)\s+${AMOUNT}`,
    (g) => underOf(secondsOf(g)),
  ),
  // "about a minute", "45-second", "40 seconds long"
  rule(String.raw`(?:\b(?:about|around|roughly|approximately)\s+|~\s*)?${AMOUNT}(?:\s+(?:long|each)\b)?`, (g) => {
    const seconds = secondsOf(g);
    return seconds > 0 ? { length: { kind: "about", seconds: clampAbout(seconds) }, under: null } : null;
  }),
];

type Count = { count: number; capped: boolean };

const LEAD_IN = String.raw`(?:\b(?:please\s+)?(?:give\s+me|make(?:\s+me)?|i\s+want|i\s+need|get\s+me|find(?:\s+me)?|show\s+me|create)\s+)?`;

const COUNT_RULES: readonly Rule<Count>[] = [
  // "5 shorts", "three clips", "one short", "2 more shorts"; a length read before may stand between ("five 45-second clips")
  rule(String.raw`${LEAD_IN}(?<n>${NUM})\s+(?:${GONE}+\s+)?(?:more\s+)?(?:short\s+)?(?:shorts?|clips?)\b`, (g) => {
    const asked = numberOf(g.n);
    return asked >= 1 ? { count: Math.min(asked, WISH_COUNT_MAX), capped: asked > WISH_COUNT_MAX } : null;
  }),
];

const SUMMARY_RULES: readonly Rule<true>[] = [
  rule(String.raw`\bthe\s+whole\s+video\s+in\s+one\s+(?:short|clip)\b`, () => true),
  rule(String.raw`(?:\b(?:a|the|one)\s+)?\b(?:summary|summari[sz]e|recap)\b(?:\s+of\s+the\s+(?:whole\s+)?video\b)?`, () => true),
];

const gone = (text: string, at: Span): string => text.slice(0, at.start) + GONE.repeat(at.end - at.start) + text.slice(at.end);

/** The first place a rule reads, rule by rule. A place that matches and cannot be read is closed to the later rules. */
function firstRead<T>(text: string, rules: readonly Rule<T>[], durationMs: number): Found<T> | null {
  let scan = text;
  for (const { re, read } of rules) {
    for (let m = re.exec(scan); m !== null; m = re.exec(scan)) {
      const at = { start: m.index, end: m.index + m[0].length };
      const value = read(m.groups ?? {}, durationMs);
      if (value !== null) return { at, value };
      scan = gone(scan, at);
    }
  }
  return null;
}

/** The typed words of `at`, without what an earlier label took from between them. */
function wordsAt(text: string, left: string, at: Span): string {
  let words = "";
  for (let i = at.start; i < at.end; i += 1) words += left[i] === GONE ? " " : (text[i] ?? "");
  return words.replace(/\s+/gu, " ").trim();
}

/** What is left, as written: the gaps closed, and no comma or "and" left hanging where a label stood. */
function restOf(left: string): string {
  return left
    .replaceAll(GONE, " ")
    .replace(/\s+/gu, " ")
    .replace(/\s+([,;.!?])/gu, "$1")
    .replace(/([,;])(?:\s*[,;])+/gu, "$1")
    .replace(/^(?:[\s,;:.\u2013\u2014-]+|and\s+)+/iu, "")
    .replace(/(?:[\s,;:\u2013\u2014-]|\s+and)+$/iu, "")
    .trim();
}

/**
 * Reads `text` for a video of `durationMs` (0 while it is not known: "last 15 minutes", "second half" and
 * "after 30:00" are then left in the text). One label of a kind at most: a second count or part stays in `rest`.
 */
export function readWish(text: string, durationMs: number, options: ReadOptions = {}): WishRead {
  const skip = new Set<WishLabelKey>(options.skip ?? []);
  const labels: WishLabel[] = [];
  const changes: Partial<WishDraft> = {};
  let left = text;
  const take = <T>(key: WishLabelKey, rules: readonly Rule<T>[], put: (value: T, words: string) => WishLabel): void => {
    if (skip.has(key)) return;
    const found = firstRead(left, rules, durationMs);
    if (found === null) return;
    labels.push(put(found.value, wordsAt(text, left, found.at)));
    left = gone(left, found.at);
  };

  if (options.summary ?? ASK_SUMMARY) {
    take("summary", SUMMARY_RULES, (_, words) => {
      changes.kind = "summary";
      return { key: "summary", words };
    });
  }
  take("part", PART_RULES, (part, words) => {
    changes.part = part;
    return { key: "part", words, ...part };
  });
  take("length", LENGTH_RULES, ({ length, under }, words) => {
    changes.length = length;
    return { key: "length", words, length, under };
  });
  take("count", COUNT_RULES, ({ count, capped }, words) => {
    changes.count = count;
    return { key: "count", words, count, capped };
  });

  return { changes, rest: labels.length === 0 ? text.trim() : restOf(left), labels };
}

/** The controls the line fills, and what each held before the line was first read for it. */
const LINE_FIELDS = ["count", "length", "part", "kind"] as const;
export type BeforeLine = Partial<Pick<WishDraft, (typeof LINE_FIELDS)[number]>>;

/**
 * P456b: the line typed in, one key at a time. What it says fills the controls; what it no longer says goes back
 * to what the control held before (`before`, or a new draft's value), so that "3 s" on the way to "3 shorts" does
 * not leave a length of 15 seconds. A control changed by hand since then stays as the person set it.
 */
export function typeLine(draft: WishDraft, typed: string, durationMs: number, before: BeforeLine): { patch: Partial<Omit<WishDraft, "touched">>; before: BeforeLine } {
  const text = typed.slice(0, WISH_LIMITS.WISH_TEXT_MAX_CHARS);
  const unread = text.trim() === "" ? [] : draft.unread;
  const was = readWish(draft.text, durationMs, { skip: draft.unread }).changes;
  const now = readWish(text, durationMs, { skip: unread }).changes;
  const held: BeforeLine = { ...before };
  const back: BeforeLine = {};
  for (const field of LINE_FIELDS) {
    if (field in now) {
      if (!(field in was)) Object.assign(held, { [field]: draft[field] });
    } else if (field in was && JSON.stringify(was[field]) === JSON.stringify(draft[field])) {
      Object.assign(back, { [field]: (field in before ? before : newDraft())[field] });
    }
  }
  return { patch: { text, unread, ...back, ...now }, before: held };
}

/** A time typed on the card: "12:30", "1:05:00", or whole minutes ("12"). `null` when it is none. */
export function readClock(text: string): number | null {
  const typed = text.trim();
  if (/^\d{1,3}$/u.test(typed)) return Number.parseInt(typed, 10) * 60_000;
  return new RegExp(`^${CLOCK}$`, "u").test(typed) ? clockMs(typed) : null;
}

/** The line's topic text for a draft: what is sent as the wish's `text`. */
export function wishRest(draft: WishDraft, durationMs: number): string {
  return readWish(draft.text, durationMs, { skip: draft.unread }).rest;
}

const sameLength = (a: WishLength, b: WishLength): boolean => a.kind === b.kind && (a.kind !== "about" || (b.kind === "about" && a.seconds === b.seconds));

/**
 * The labels the card shows: the kinds the line was read for, with the draft's own numbers, so that a control
 * changed after the typing is what the label says, and what is asked. A kind the controls put back to nothing
 * ("Any", the whole video) has no label.
 */
export function shownLabels(draft: WishDraft, durationMs: number): WishLabel[] {
  const shown: WishLabel[] = [];
  for (const label of readWish(draft.text, durationMs, { skip: draft.unread }).labels) {
    if (label.key === "count") {
      shown.push(label.count === draft.count ? label : { ...label, count: draft.count, capped: false });
    } else if (label.key === "length" && draft.length !== null) {
      shown.push(sameLength(label.length, draft.length) ? label : { ...label, length: draft.length, under: null });
    } else if (label.key === "part" && draft.part !== null) {
      shown.push({ ...label, ...draft.part });
    } else if (label.key === "summary" && draft.kind === "summary") {
      shown.push(label);
    }
  }
  return shown;
}

/** Plan §8.1: a part is at least 60 seconds, and at least the length asked (an exact length over a minute). */
const PART_MIN_MS = 60_000;
export function partFloorMs(length: WishLength | null): number {
  return Math.max(PART_MIN_MS, length?.kind === "about" ? length.seconds * 1000 : 0);
}

export type HeldBack = "part" | "count" | "topic" | "text";

/** What keeps a wish from being asked (plan §8.1), or `null`. Only "Tell us what you want" has limits to keep. */
export function holdsBack(draft: WishDraft, durationMs: number): HeldBack | null {
  if (draft.way !== "tell") return null;
  if (!Number.isInteger(draft.count) || draft.count < WISH_COUNT_MIN || draft.count > WISH_COUNT_MAX) return "count";
  if ([...draft.topic].length > WISH_LIMITS.WISH_TOPIC_MAX_CHARS) return "topic";
  if ([...draft.text].length > WISH_LIMITS.WISH_TEXT_MAX_CHARS) return "text";
  if (draft.part !== null) {
    const end = durationMs > 0 ? Math.min(draft.part.toMs, durationMs) : draft.part.toMs;
    if (draft.part.fromMs < 0 || end - draft.part.fromMs < partFloorMs(draft.length)) return "part";
  }
  return null;
}
