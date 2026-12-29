// App (docs/app D-1018, D-1060, D-1072, D-1073, §6.8b; P519): the AI's plan of one video. The server plans at most 90 seconds
// at a time and is not changed, so a longer transcript is cut into sections, each asked for as a clip of its own, and their
// plans become one. Pure functions, but for the last: `planInSections` (P520) asks for them.

import {
  type Cut,
  type DurMs,
  type EditPlan,
  type EventKind,
  type ItemParams,
  LIMITS,
  type ListPoint,
  type PlanItem,
  type Prosody,
  type QuantityRef,
  type Transcript,
  type WordIdx,
  type WordRange,
} from "../gen/domain";
import { itemId, lengthOf, timeAt, wordPlace } from "../workers/plan-units";
import { askedAs, dropAnswers, hasPlan, keepAnswers, keptAnswers, noteMissing } from "./one-video-plan";
import { planCatalog } from "./request-plan";
import type { LookPlanChoice, LookPlanInput, planForLook } from "./request-plan-tries";

/** This much speech decides how many sections there are; `LIMITS.MAX_CLIP_DURATION` is what none of them passes (D-1072). */
export const SECTION_MAX_MS = 85_000;

/** Half-open; `endMs` is the instant of the cut. */
export interface Section {
  readonly firstWord: number;
  readonly endWord: number;
  readonly startMs: number;
  readonly endMs: number;
}

const spokenMs = (t: Transcript): number => t.words.at(-1)?.end_ms ?? 0;

/** A place between two words where a section may end: before word `k`, at `at`. */
interface Place {
  readonly k: number;
  readonly at: number;
  readonly pause: number;
  readonly far: number;
}

/** The cut near `mark`: a sentence's end, else the longest pause, else the nearest word boundary, else the mark itself. */
function cutNear(t: Transcript, ends: ReadonlySet<number>, mark: number, reach: number, from: number): { k: number; at: number } {
  const places: Place[] = [];
  t.words.forEach((word, k) => {
    const before = t.words[k - 1];
    if (before === undefined || k <= from) return;
    const at = Math.min(Math.max(mark, before.end_ms), Math.max(before.end_ms, word.start_ms));
    const far = Math.abs(at - mark);
    if (far <= reach) places.push({ k, at, pause: word.start_ms - before.end_ms, far });
  });
  const nearest = (of: readonly Place[]): Place | undefined => of.reduce<Place | undefined>((best, one) => (best === undefined || one.far < best.far ? one : best), undefined);
  const longest = Math.max(0, ...places.map(({ pause }) => pause));
  const chosen = nearest(places.filter(({ k }) => ends.has(k))) ?? (longest > 0 ? nearest(places.filter(({ pause }) => pause === longest)) : undefined) ?? nearest(places);
  if (chosen !== undefined) return chosen;
  const after = t.words.findIndex((word, k) => k >= from && word.start_ms >= mark);
  return { k: after === -1 ? t.words.length : after, at: mark };
}

/** The sections of a transcript, whole and in order; one for a clip. A section may hold no word. */
export function cutSections(t: Transcript, durationMs: number): readonly Section[] {
  const spoken = spokenMs(t);
  const most: number = LIMITS.MAX_CLIP_DURATION;
  const count = spoken <= most ? 1 : Math.ceil(spoken / SECTION_MAX_MS);
  // Counted from the rounded-up length, so that two cuts at the far ends of their reach still leave at most 90,000 ms between them.
  const reach = Math.floor((most - Math.ceil(spoken / count)) / 2);
  const ends = new Set(t.sentences.map(({ words }) => words.end as number));
  const sections: Section[] = [];
  let [firstWord, startMs] = [0, 0];
  for (let i = 1; i < count; i += 1) {
    const { k, at } = cutNear(t, ends, Math.round((i * spoken) / count), reach, firstWord);
    sections.push({ firstWord, endWord: k, startMs, endMs: at });
    [firstWord, startMs] = [k, at];
  }
  return [...sections, { firstWord, endWord: t.words.length, startMs, endMs: Math.min(durationMs, startMs + most) }];
}

/** What a request of one section reads, cut out together (D-1072): the words, their voice values and the sentences, counted from its own start. */
export function sectionInput(t: Transcript, prosody: Prosody, { firstWord, endWord, startMs, endMs }: Section): { transcript: Transcript; prosody: Prosody; duration: DurMs } {
  const length = endMs - startMs;
  // In order too: the server refuses a word that starts before the one before it (`wordsInOrder` helps the first section only).
  let last = 0;
  const words = t.words.slice(firstWord, endWord).map((word) => {
    const start = Math.min(Math.max(word.start_ms - startMs, last), length);
    last = start;
    return { ...word, start_ms: timeAt(start), end_ms: timeAt(Math.min(Math.max(word.end_ms - startMs, start), length)) };
  });
  const inside = (range: WordRange): WordRange => ({
    start: wordPlace(Math.max(range.start, firstWord) - firstWord),
    end: wordPlace(Math.min(range.end, endWord) - firstWord),
  });
  return {
    transcript: {
      ...t,
      words,
      sentences: t.sentences.flatMap((sentence) => {
        const range = inside(sentence.words);
        const [first, final] = [words[range.start], words[range.end - 1]];
        return range.start >= range.end || first === undefined || final === undefined ? [] : [{ words: range, start_ms: first.start_ms, end_ms: final.end_ms }];
      }),
      numbers: t.numbers.flatMap((span) => (span.words.start >= firstWord && span.words.end <= endWord ? [{ ...span, words: inside(span.words) }] : [])),
    },
    prosody: { per_word: prosody.per_word.slice(firstWord, endWord) },
    duration: lengthOf(length),
  };
}

// --- The join ----------------------------------------------------------------

const word = (at: WordIdx, by: number): WordIdx => wordPlace(at + by);
const range = ({ start, end }: WordRange, by: number): WordRange => ({ start: word(start, by), end: word(end, by) });
const said = (ref: QuantityRef, by: number): QuantityRef => ({ words: range(ref.words, by) });
const points = (list: readonly ListPoint[], by: number): ListPoint[] => list.map((point) => ({ ...point, at: word(point.at, by) }));

/**
 * An item's own word places, moved by its section's first word: every variant that holds one is named, and one that is added
 * does not compile until it is (`plan-sections.test.ts` also reads the variants' fields from the generated type).
 */
function shifted(item: ItemParams, by: number): ItemParams {
  switch (item.kind) {
    case "number_reveal":
      return { kind: item.kind, params: { ...item.params, value: said(item.params.value, by) } };
    case "number_moment":
      return { kind: item.kind, params: { ...item.params, value: said(item.params.value, by) } };
    case "from_to":
      return { kind: item.kind, params: { ...item.params, from: said(item.params.from, by), to: said(item.params.to, by) } };
    case "versus": {
      const { left_value, right_value } = item.params;
      return { kind: item.kind, params: { ...item.params, left_value: left_value && said(left_value, by), right_value: right_value && said(right_value, by) } };
    }
    case "list_reveal":
      return { kind: item.kind, params: { ...item.params, items: points(item.params.items, by) } };
    case "list_builder":
      return { kind: item.kind, params: { ...item.params, items: points(item.params.items, by) } };
    case "checklist":
      return { kind: item.kind, params: { items: points(item.params.items, by) } };
    case "step_tracker":
      return { kind: item.kind, params: { steps: points(item.params.steps, by) } };
    case "timeline":
      return { kind: item.kind, params: { points: points(item.params.points, by) } };
    case "keyword_pop":
      return { kind: item.kind, params: { word: word(item.params.word, by) } };
    case "emphasis":
      return { kind: item.kind, params: { ...item.params, word: word(item.params.word, by) } };
    case "icon_pop":
      return { kind: item.kind, params: { ...item.params, word: word(item.params.word, by) } };
    case "emoji":
      return { kind: item.kind, params: { ...item.params, word: word(item.params.word, by) } };
    case "quote_card":
      return { kind: item.kind, params: { quote: range(item.params.quote, by) } };
    case "transition":
      return { kind: item.kind, params: { ...item.params, at: word(item.params.at, by) } };
    case "kinetic_moment": {
      const { key, also } = item.params;
      return { kind: item.kind, params: { key: word(key, by), also: also === null ? null : word(also, by) } };
    }
    // `accent` is a word of the title's own text, not of the talk.
    case "hook_title":
    case "end_card":
    case "definition_card":
    case "punch_in":
    case "shape_frame":
    // The rules' own reading: never in a model's plan, which is what a section answers (the engine drops it there).
    case "detected":
      return item;
    default:
      return item satisfies never;
  }
}

function shiftedCut(cut: Cut, by: number): Cut {
  switch (cut.kind) {
    case "gap":
      return { ...cut, after: word(cut.after, by) };
    case "keep_gap":
      return { ...cut, after: word(cut.after, by) };
    case "words":
      return { ...cut, range: range(cut.range, by) };
    case "lead":
    case "trail":
      return cut;
    default:
      return cut satisfies never;
  }
}

/** The parts whose catalog is the newest of all; an older one counts as failed (§6.8b point 8). */
export function ofOneCatalog(parts: readonly (EditPlan | null)[]): readonly (EditPlan | null)[] {
  const newest = Math.max(0, ...parts.map((plan) => plan?.catalog ?? 0));
  return parts.map((plan) => (plan?.catalog === newest ? plan : null));
}

/** What a video has once, whatever its length: the first in time stays (§6.8b point 5). */
const ONCE: ReadonlySet<EventKind> = new Set<EventKind>(["step_tracker", "timeline", "checklist"]);

/** Up to here the engine counts a clip's limits once (`validate.rs`, `COUNTED_ONCE_MS`; D-1259). A test holds the two together. */
export const COUNTED_ONCE_MS = 112_500;

/** A clip's limits above one, as `catalog.rs` and `catalog_look.rs` have them (`max_per_clip`), and the punch words' (`MAX_PUNCH`). A test reads them there. */
export const CLIP_LIMITS: Readonly<Partial<Record<EventKind, number>>> = {
  number_reveal: 8, list_reveal: 3, from_to: 4, keyword_pop: 12, emphasis: 12, icon_pop: 6, punch_in: 8, emoji: 6,
  list_builder: 2, number_moment: 4, quote_card: 2, versus: 2, definition_card: 2, shape_frame: 2, transition: 4, kinetic_moment: 2,
};
export const PUNCH_LIMIT = 4;

/** D-1263: `most` places given in turn, the first section first; what one does not use is the other's. */
function inTurn(sections: readonly (readonly PlanItem[])[], most: number): ReadonlySet<PlanItem> {
  const stay = new Set<PlanItem>();
  for (let place = 0; sections.some((items) => place < items.length); place += 1) {
    for (const items of sections) {
      const item = items[place];
      if (item !== undefined && stay.size < most) stay.add(item);
    }
  }
  return stay;
}

/**
 * D-1263: between 90 and 112.5 seconds of speech there are two sections and one set of limits, and the engine drops what comes
 * last. Here the two share each limit, so that the video's end is not left bare.
 */
function shared(sections: readonly (readonly PlanItem[])[]): readonly (readonly PlanItem[])[] {
  const only = (from: readonly (readonly PlanItem[])[], is: (item: PlanItem) => boolean, most: number): readonly (readonly PlanItem[])[] => {
    const stay = inTurn(from.map((items) => items.filter(is)), most);
    return from.map((items) => items.filter((item) => !is(item) || stay.has(item)));
  };
  const punches = only(sections, ({ params }) => params.kind === "emphasis" && params.params.size === "punch", PUNCH_LIMIT);
  return Object.entries(CLIP_LIMITS).reduce((from, [kind, most]) => only(from, (item) => item.kind === kind, most), punches);
}

/**
 * One plan from the sections' (§6.8b, "exactly"). `null`: that section has none, and adds nothing. `words`: how many the joined
 * transcript has; `spoken`: where its last one ends. The AI's own B-roll is not asked for today (`ASK_BROLL`): each section would
 * bring word numbers of its own, to be shifted here.
 */
export function joinPlans(parts: readonly (EditPlan | null)[], sections: readonly Section[], words: number, spoken: number): EditPlan {
  const answered = ofOneCatalog(parts).flatMap((plan, i) => {
    const section = sections[i];
    return plan === null || section === undefined ? [] : [{ plan, section }];
  });
  const [first, last] = [answered[0], answered.at(-1)];
  if (first === undefined || last === undefined) {
    throw new Error("joinPlans needs a section's plan");
  }
  // The first and the last word of the video lie in these; the seams' own `lead` and `trail` go (point 4).
  const opens = sections.find(({ firstWord, endWord }) => endWord > firstWord);
  const closes = sections.findLast(({ firstWord, endWord }) => endWord > firstWord);
  const whole: WordRange = { start: wordPlace(0), end: wordPlace(words) };
  const clipWide = (from: typeof first, kind: EventKind): PlanItem[] => from.plan.items.filter((item) => item.kind === kind).slice(0, 1).map((item) => ({ ...item, anchors: whole }));

  const moved = answered.map(({ plan, section }) =>
    plan.items
      .filter(({ kind }) => kind !== "hook_title" && kind !== "end_card")
      .map((item) => ({ ...item, anchors: range(item.anchors, section.firstWord), params: shifted(item.params, section.firstWord) }))
      .sort((a, b) => a.anchors.start - b.anchors.start),
  );
  const fair = spoken > LIMITS.MAX_CLIP_DURATION && spoken <= COUNTED_ONCE_MS ? shared(moved) : moved;
  const seen = new Set<EventKind>();
  const between = fair.flat().filter(({ kind }) => {
    if (!ONCE.has(kind)) return true;
    const isFirst = !seen.has(kind);
    seen.add(kind);
    return isFirst;
  });
  const items = [...clipWide(first, "hook_title"), ...between, ...clipWide(last, "end_card")];
  return {
    ...first.plan,
    items: items.map((item, i) => ({ ...item, id: itemId(i + 1) })),
    cuts: answered.flatMap(({ plan, section }) =>
      plan.cuts.filter(({ kind }) => (kind !== "lead" || section === opens) && (kind !== "trail" || section === closes)).map((cut) => shiftedCut(cut, section.firstWord)),
    ),
    chapters: answered.flatMap(({ plan, section }) => plan.chapters.map((chapter) => ({ ...chapter, starts_at: word(chapter.starts_at, section.firstWord) }))),
  };
}

// --- The asking (P520) -------------------------------------------------------

/**
 * One video's plan: each section asked through `ask` (`planForLook`: its tries, its music step, the queue's pace) as a clip of
 * its own, one after another, the first one alone. A failure there asks nothing more, and so does one that leaves more than
 * half without a plan: that section's reason is the answer. A later one that fails adds nothing and is counted for the screen.
 * A person who asked for a new plan gets a whole one, or keeps the old.
 */
export async function planInSections(input: LookPlanInput, ask: typeof planForLook): Promise<LookPlanChoice> {
  const { transcript, prosody, duration, music, ...rest } = input;
  const sections = cutSections(transcript, duration).filter(({ firstWord, endWord }) => endWord > firstWord);
  const asked = askedAs([planCatalog(), rest.cuts === true, music !== undefined, sections, transcript.words.map(({ text, start_ms, end_ms }) => [text, start_ms, end_ms])]);
  const answers = new Map(keptAnswers(asked));
  const isAnew = rest.background !== true && (await hasPlan());
  const tooMany = (missing: number): boolean => missing * 2 > sections.length;
  let missing = 0;
  for (const [i, section] of sections.entries()) {
    if (answers.has(i)) continue;
    const choice = await ask({ ...rest, ...sectionInput(transcript, prosody, section), ...(i === 0 && music !== undefined && { music }) });
    if (rest.signal.aborted) {
      return { source: "rules", why: "unavailable" };
    }
    if (choice.source === "rules") {
      missing += 1;
      if (i === 0 || isAnew || tooMany(missing)) return choice;
      continue;
    }
    answers.set(i, { plan: choice.plan, plansRemaining: choice.plansRemaining, ...(choice.music !== undefined && { music: choice.music }) });
    keepAnswers(asked, answers);
  }
  const parts = ofOneCatalog(sections.map((_, i) => answers.get(i)?.plan ?? null));
  missing = parts.filter((plan) => plan === null).length;
  const [first] = parts;
  // The server changed its catalog between two sections: what it has now is asked for whole the next time.
  dropAnswers();
  if (first === null || first === undefined || tooMany(missing) || (isAnew && missing > 0)) {
    return { source: "rules", why: sections.length === 0 ? "invalid" : "catalog" };
  }
  noteMissing(missing);
  const last = answers.get(parts.findLastIndex((plan) => plan !== null));
  const song = answers.get(0)?.music;
  return { source: "model", plan: joinPlans(parts, sections, transcript.words.length, spokenMs(transcript)), plansRemaining: last?.plansRemaining ?? null, ...(song !== undefined && { music: song }) };
}
