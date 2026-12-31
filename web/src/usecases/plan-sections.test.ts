// App (docs/app P519; D-1018, D-1060, D-1072, D-1073, D-1263): a long transcript cut into sections and their plans made one,
// without a word lost or misplaced. The words are made up. The last part gives a joined plan to the real engine.

import { beforeAll, describe, expect, it, vi } from "vitest";

// As live: catalog 4, which is the finished look's.
vi.hoisted(() => { vi.stubGlobal("__OFFCUT_FEATURES__", { finished_look: true, cuts: true }); });

import type { EditPlan, ItemParams, PlanItem, Prosody, Transcript } from "../gen/domain";
import { backfill_rules_cuts, build_time_map, initSync, rules_plan_cuts, validate_clip } from "../wasm/pkg/render/offcut_render";
import { lengthOf } from "../workers/plan-units";
import { readTestFile } from "../workers/worker-test-files";
import { CLIP_LIMITS, COUNTED_ONCE_MS, cutSections, joinPlans, PUNCH_LIMIT, type Section, sectionInput } from "./plan-sections";
import { planRequestOf } from "./request-plan";

const MOST = 90_000;
const read = async (path: string): Promise<string> => new TextDecoder().decode(await readTestFile(new URL(path, import.meta.url)));
const at = <T>(list: readonly T[], i: number): T => {
  const one = list.at(i);
  if (one === undefined) throw new Error(`nothing at ${String(i)}`);
  return one;
};

/** Words of 300 ms with 100 ms between them, `perSentence` to a sentence, from 0 to `ms`; `silence`: nobody speaks there. */
function talk(ms: number, perSentence = 9, silence: readonly [number, number] = [-1, -1]): Transcript {
  const words: { text: string; start_ms: number; end_ms: number; confidence: number }[] = [];
  for (let start = 0; start < ms; ) {
    if (start + 300 > silence[0] && start < silence[1]) { start = silence[1]; continue; }
    const end = ms - start < 400 ? ms : start + 300;
    words.push({ text: `word${String(words.length)}`, start_ms: start, end_ms: end, confidence: 0.9 });
    start = end === ms ? ms : start + 400;
  }
  const sentences = Array.from({ length: Math.ceil(words.length / perSentence) }, (_, i) => {
    const range = { start: i * perSentence, end: Math.min((i + 1) * perSentence, words.length) };
    return { words: range, start_ms: at(words, range.start).start_ms, end_ms: at(words, range.end - 1).end_ms };
  });
  return { words, sentences, numbers: [], model_version: "made-up" } as unknown as Transcript;
}
/** Each word's voice value is its own number, so that a wrong neighbour's shows. */
const voices = (t: Transcript): Prosody => ({ per_word: t.words.map((_, i) => ({ energy_z: i, pitch_z: -i })) });
const lengths = (sections: readonly Section[]): number[] => sections.map(({ startMs, endMs }) => endMs - startMs);

/** `server/src/plan/route.rs`, `transcript`: what it refuses, one rule a row. */
const SERVER: readonly (readonly [string, (body: ReturnType<typeof planRequestOf>) => boolean])[] = [
  ["words", ({ words }) => words.length > 0],
  ["a duration, of a clip at most", ({ duration }) => duration > 0 && duration <= MOST],
  ["every word has a text of one line", ({ words }) => words.every(({ text }) => text.trim() !== "" && !/[\t\n\r]/.test(text))],
  ["every word's voice is a number", ({ words }) => words.every((word) => Number.isFinite(word.energy_z) && Number.isFinite(word.pitch_z))],
  ["no word ends before it starts, or past the end", ({ words, duration }) => words.every(({ start, end }) => start <= end && end <= duration)],
  ["no word starts before the one before it", ({ words }) => words.every(({ start }, i) => i === 0 || start >= at(words, i - 1).start)],
  ["times are whole numbers", ({ words, duration }) => [duration, ...words.flatMap(({ start, end }) => [start, end])].every((n) => Number.isInteger(n) && n >= 0)],
  ["no sentence is empty, overlaps or points past the words", ({ sentences, words }) => sentences.every(({ start, end }, i) => start < end && end <= words.length && (i === 0 || start >= at(sentences, i - 1).end))],
];
function refusals(t: Transcript, durationMs: number): string[] {
  return cutSections(t, durationMs).filter(({ firstWord, endWord }) => endWord > firstWord).flatMap((section, i) => {
    const { transcript, prosody, duration } = sectionInput(t, voices(t), section);
    const body = planRequestOf(transcript, prosody, duration, { cuts: true });
    return SERVER.filter(([, isHeld]) => !isHeld(body)).map(([rule]) => `${String(durationMs)} ms, section ${String(i)}: ${rule}`);
  });
}

describe("cutSections", () => {
  const seconds = Array.from({ length: 211 }, (_, i) => Math.min(90_001 + i * 1_000, 300_000));

  it.each([
    ["an even talk", (ms: number) => talk(ms)],
    ["one endless sentence", (ms: number) => talk(ms, 5_000)],
    ["eight seconds of silence at the first mark", (ms: number) => { const mark = Math.round(ms / Math.ceil(ms / 85_000)); return talk(ms, 9, [mark - 4_000, mark + 4_000]); }],
  ])("every length from 90,001 to 300,000: %s", (_, make) => {
    for (const ms of seconds) {
      const t = make(ms);
      const sections = cutSections(t, ms);
      expect(sections).toHaveLength(Math.ceil(ms / 85_000));
      expect(Math.max(...lengths(sections)), String(ms)).toBeLessThanOrEqual(MOST);
      expect(Math.min(...lengths(sections)), String(ms)).toBeGreaterThan(0);
      // None lost, none twice, no gap between two sections.
      expect(sections.map(({ firstWord }) => firstWord)).toEqual([0, ...sections.slice(0, -1).map(({ endWord }) => endWord)]);
      expect(sections.map(({ startMs }) => startMs)).toEqual([0, ...sections.slice(0, -1).map(({ endMs }) => endMs)]);
      expect([at(sections, -1).endWord, at(sections, -1).endMs]).toEqual([t.words.length, ms]);
      expect(refusals(t, ms)).toEqual([]);
    }
  });

  it("the server's rules are still the ones held here", async () => {
    const route = await read("../../../server/src/plan/route.rs");
    for (const line of ["duration > MAX_CLIP_DURATION.get()", "start > end || end > duration || start < previous_start", "contains(['\\t', '\\n', '\\r'])", "start >= end || start < previous_end"]) expect(route).toContain(line);
  });

  it("one section for a clip, and its request is today's", () => {
    const t = talk(90_000);
    const [only, ...more] = cutSections(t, 90_000);
    expect(more).toEqual([]);
    const cut = sectionInput(t, voices(t), only ?? { firstWord: 0, endWord: 0, startMs: 0, endMs: 0 });
    expect(planRequestOf(cut.transcript, cut.prosody, cut.duration, { cuts: true })).toEqual(planRequestOf(t, voices(t), lengthOf(90_000), { cuts: true }));
  });

  it("speech that ends early is one section, of a clip's length at most", () => {
    expect(cutSections(talk(80_000), 170_000)).toEqual([{ firstWord: 0, endWord: 200, startMs: 0, endMs: 90_000 }]);
  });

  it("on a sentence's end; else in the longest pause; else between two words; else at the mark", () => {
    const ended = talk(120_000);
    const [first] = cutSections(ended, 120_000);
    expect(ended.sentences.map(({ words }) => words.end)).toContain(first?.endWord);
    // No sentence ends within reach: the longest pause is taken, though a word boundary is nearer to the mark.
    const paused = talk(120_000, 5_000, [52_000, 54_000]);
    expect(at(cutSections(paused, 120_000), 0).endWord).toBe(paused.words.findIndex(({ start_ms }) => start_ms >= 54_000));
    const run = { ...talk(120_000, 5_000), words: talk(120_000, 5_000).words.map((word, i) => ({ ...word, start_ms: i * 400, end_ms: (i + 1) * 400 })) } as unknown as Transcript;
    expect(at(cutSections(run, 120_000), 0)).toMatchObject({ endWord: 150, endMs: 60_000 });
    // One word from 20 to 100 seconds: nothing in reach.
    const long = { ...talk(1_000), words: [[0, 20_000], [20_000, 100_000], [100_000, 120_000]].map(([start_ms, end_ms]) => ({ text: "a", start_ms, end_ms, confidence: 1 })), sentences: [{ words: { start: 0, end: 3 }, start_ms: 0, end_ms: 120_000 }] } as unknown as Transcript;
    expect(cutSections(long, 120_000).map(({ endWord, endMs }) => [endWord, endMs])).toEqual([[2, 60_000], [3, 120_000]]);
    expect(refusals(long, 120_000)).toEqual([]);
  });

  it("a section of silence, in the middle or as the first, holds no word and moves none", () => {
    const middle = talk(255_000, 9, [80_000, 175_000]);
    const [, silent] = cutSections(middle, 255_000);
    expect(silent?.firstWord).toBe(silent?.endWord);
    const late = talk(200_000, 9, [0, 95_000]);
    const [none, second] = cutSections(late, 200_000);
    expect([none?.endWord, second?.firstWord]).toEqual([0, 0]);
    expect([...refusals(middle, 255_000), ...refusals(late, 200_000)]).toEqual([]);
  });

  it("words the recogniser put out of order are asked in order", () => {
    const t = talk(120_000);
    const swapped = { ...t, words: t.words.map((word, i) => (i === 201 ? { ...word, start_ms: word.start_ms - 900 } : word)) } as Transcript;
    expect(refusals(swapped, 120_000)).toEqual([]);
  });
});

describe("sectionInput", () => {
  it("the second section's words have their own voice values, counted from its own start", () => {
    const t = talk(171_000);
    const section = at(cutSections(t, 171_000), 1);
    const { transcript, prosody } = sectionInput(t, voices(t), section);
    expect(prosody.per_word[0]).toEqual({ energy_z: section.firstWord, pitch_z: -section.firstWord });
    expect(prosody.per_word).toHaveLength(transcript.words.length);
    expect(at(transcript.words, 0).text).toBe(at(t.words, section.firstWord).text);
    expect(at(transcript.words, 0).start_ms).toBe(at(t.words, section.firstWord).start_ms - section.startMs);
  });

  it("a sentence that crosses a cut is split there; a number that does is left out", () => {
    const t = { ...talk(120_000, 5_000), numbers: [{ words: { start: 1, end: 3 } }, { words: { start: 149, end: 152 } }, { words: { start: 200, end: 201 } }] } as unknown as Transcript;
    const [a, b] = cutSections(t, 120_000).map((section) => ({ section, ...sectionInput(t, voices(t), section) }));
    expect([a, b].map((part) => part?.transcript.sentences.map(({ words }) => words))).toEqual([[{ start: 0, end: 150 }], [{ start: 0, end: 150 }]]);
    expect([a, b].map((part) => part?.transcript.numbers.map(({ words }) => words))).toEqual([[{ start: 1, end: 3 }], [{ start: 50, end: 51 }]]);
  });
});

// --- The join ----------------------------------------------------------------

/** Every variant of `ItemParams` with its fields, read from the generated type: a new one is walked, or fails by name. */
async function variants(): Promise<{ kind: string; fields: [string, string][] }[]> {
  const domain = await read("../gen/domain.ts");
  const line = /export type ItemParams = (.*);\r?\n/.exec(domain)?.[1] ?? "";
  return line.split(/ \| (?=\{ "kind")/).map((text) => {
    const kind = /"kind": "(\w+)"/.exec(text)?.[1] ?? "";
    const params = /"params": \{ (.*), \} \}$/.exec(text)?.[1];
    return { kind, fields: params === undefined ? [] : params.split(/, (?=\w+: )/).map((field): [string, string] => [field.split(": ")[0] ?? "", field.split(": ").slice(1).join(": ")]) };
  });
}
/** A field's value with its word places moved by `by`. An unknown type stops the test: it may hold a word's place. */
function valueOf(type: string, by: number): unknown {
  const plain = type.replace(" | null", "");
  if (plain === "WordIdx") return 3 + by;
  if (plain === "WordRange") return { start: 3 + by, end: 5 + by };
  if (plain === "QuantityRef") return { words: { start: 3 + by, end: 5 + by } };
  if (plain === "Array<ListPoint>") return [{ at: 3 + by, label: "one" }, { at: 4 + by, label: "two" }];
  if (["Label", "number", "Treatment", "EmphasisSize", "IconId", "ZoomScale", "ZoomMotion", "EmojiId", "EmojiPlace", "NumberForm", "ShapeId", "TransitionId"].includes(plain)) return "same";
  throw new Error(`plan-sections.test.ts does not know the type ${type}: does it hold a word's place?`);
}
const itemOf = (kind: string, params: object, start = 3, id = "1"): PlanItem => ({ id, kind, anchors: { start, end: start + 2 }, params: { kind, params } as unknown as ItemParams, confidence: null }) as unknown as PlanItem;
const planOf = (items: PlanItem[], more: object = {}): EditPlan =>
  ({ format: 1, catalog: 4, source: { kind: "model", provider: "p", model: "m" }, cuts: [], items, chapters: [], extras: { hook: null, post_caption: null, hashtags: [] }, music: null, ...more }) as unknown as EditPlan;
/** Two sections of a hundred words, or as many as `count`. */
const hundreds = (count = 2): Section[] => Array.from({ length: count }, (_, i) => ({ firstWord: i * 100, endWord: (i + 1) * 100, startMs: i * 80_000, endMs: (i + 1) * 80_000 }));
const LONG = 160_000;

describe("joinPlans", () => {
  it("walks every kind of item: each word's place moves by the section's first word, and nothing else does", async () => {
    const all = await variants();
    expect(all.length).toBeGreaterThanOrEqual(22);
    const walked = all.filter(({ kind }) => !["detected", "hook_title", "end_card"].includes(kind));
    for (const { kind, fields } of walked) {
      const given = (by: number, nulls: boolean) => Object.fromEntries(fields.map(([name, type]) => [name, nulls && type.endsWith("| null") ? null : valueOf(type, by)]));
      for (const nulls of [false, true]) {
        const joined = joinPlans([planOf([]), planOf([itemOf(kind, given(0, nulls))])], hundreds(), 200, LONG);
        expect(joined.items, kind).toEqual([{ ...itemOf(kind, given(100, nulls)), anchors: { start: 103, end: 105 } }]);
      }
    }
  });

  it("the numbers of the items are given anew, in play order", () => {
    const emoji = (start: number, id: string) => itemOf("emoji", { word: start, emoji: "fire", place: "under" }, start, id);
    const joined = joinPlans([planOf([emoji(40, "1"), emoji(5, "2")]), planOf([emoji(7, "1")])], hundreds(), 200, LONG);
    expect(joined.items.map(({ id, anchors }) => [id, anchors.start])).toEqual([["1", 5], ["2", 40], ["3", 107]]);
  });

  it("one title, the first section's, and one end card, the last's, over every word; the accent stays", () => {
    const both = (accent: number, cta: string) => planOf([itemOf("hook_title", { accent }, 0), itemOf("end_card", { cta }, 0)], { extras: { hook: `hook ${cta}`, post_caption: cta, hashtags: [`#${cta}`] }, music: { fits: true, energy: cta } });
    const joined = joinPlans([both(2, "a"), both(1, "b")], hundreds(), 200, LONG);
    expect(joined.items.map(({ kind, anchors, params }) => [kind, anchors, params.params])).toEqual([
      ["hook_title", { start: 0, end: 200 }, { accent: 2 }],
      ["end_card", { start: 0, end: 200 }, { cta: "b" }],
    ]);
    expect(joined.extras).toEqual({ hook: "hook a", post_caption: "a", hashtags: ["#a"] });
    expect(joined.music).toEqual({ fits: true, energy: "a" });
  });

  it("the cuts move with their words; the seams' own beginning and end go", () => {
    const cuts = [{ kind: "lead", keep: 100 }, { kind: "gap", after: 3, keep: 200 }, { kind: "keep_gap", after: 9 }, { kind: "words", range: { start: 4, end: 6 }, why: "filler" }, { kind: "trail", keep: 300 }];
    const joined = joinPlans([planOf([], { cuts }), planOf([], { cuts, chapters: [{ starts_at: 8, title: "t" }] })], hundreds(), 200, LONG);
    expect(joined.cuts).toEqual([
      cuts[0], cuts[1], cuts[2], cuts[3],
      { kind: "gap", after: 103, keep: 200 }, { kind: "keep_gap", after: 109 }, { kind: "words", range: { start: 104, end: 106 }, why: "filler" }, cuts[4],
    ]);
    expect(joined.chapters).toEqual([{ starts_at: 108, title: "t" }]);
    // The last section has no plan: the one before it does not end the video.
    expect(joinPlans([planOf([], { cuts }), null], hundreds(), 200, LONG).cuts.map(({ kind }) => kind)).toEqual(["lead", "gap", "keep_gap", "words"]);
  });

  it("a video has one step tracker, one timeline and one checklist: the first", () => {
    const steps = [{ at: 3, label: "one" }];
    const plan = planOf([itemOf("step_tracker", { steps }), itemOf("timeline", { points: steps }, 20), itemOf("checklist", { items: steps }, 40)]);
    expect(joinPlans([plan, plan], hundreds(), 200, LONG).items.map(({ kind, anchors }) => [kind, anchors.start])).toEqual([["step_tracker", 3], ["timeline", 20], ["checklist", 40]]);
    expect(joinPlans([planOf([]), plan], hundreds(), 200, LONG).items.map(({ anchors }) => anchors.start)).toEqual([103, 120, 140]);
  });

  it("a section without a plan adds nothing; one of an older catalog counts as one", () => {
    const pop = planOf([itemOf("keyword_pop", { word: 3 })]);
    expect(joinPlans([pop, null, pop], hundreds(3), 300, 240_000).items.map(({ anchors }) => anchors.start)).toEqual([3, 203]);
    expect(joinPlans([pop, { ...pop, catalog: 2 }], hundreds(), 200, LONG).items).toHaveLength(1);
    expect(joinPlans([pop, { ...pop, catalog: 2 }], hundreds(), 200, LONG).catalog).toBe(4);
  });
});

describe("between 90 and 112.5 seconds of speech two sections share one set of limits (D-1259, D-1263)", () => {
  it("the limits here are the engine's", async () => {
    const rows = (source: string) => [...(source.split("#[cfg(test)]")[0] ?? "").matchAll(/kind: EventKind::(\w+),[\s\S]*?max_per_clip: (\d+)/g)].map(([, kind = "", most]): [string, number] => [kind.replace(/(?<!^)([A-Z])/g, "_$1").toLowerCase(), Number(most)]);
    const engine = [...rows(await read("../../../crates/offcut-plan/src/catalog.rs")), ...rows(await read("../../../crates/offcut-plan/src/catalog_look.rs"))];
    expect(engine).toHaveLength(21);
    expect(CLIP_LIMITS).toEqual(Object.fromEntries(engine.filter(([, most]) => most > 1)));
    const validate = await read("../../../crates/offcut-plan/src/validate.rs");
    expect(validate).toContain(`const MAX_PUNCH: usize = ${String(PUNCH_LIMIT)};`);
    expect(validate).toContain("const SPEECH_UNIT_MS: u32 = 75_000;");
    expect(validate).toContain("const COUNTED_ONCE_MS: u32 = SPEECH_UNIT_MS + SPEECH_UNIT_MS / 2;");
    expect(COUNTED_ONCE_MS).toBe(75_000 * 1.5);
  });

  const icons = (count: number) => planOf(Array.from({ length: count }, (_, i) => itemOf("icon_pop", { word: i * 10, icon: "star" }, i * 10)));
  const starts = (a: number, b: number, spoken: number) => joinPlans([icons(a), icons(b)], hundreds(), 200, spoken).items.map(({ anchors }) => anchors.start);
  it("in turn, the first section first; what one leaves free is the other's; elsewhere nothing is thinned", () => {
    expect(starts(6, 6, 100_000)).toEqual([0, 10, 20, 100, 110, 120]);
    expect(starts(1, 6, 100_000)).toEqual([0, 100, 110, 120, 130, 140]);
    expect(starts(6, 1, 100_000)).toEqual([0, 10, 20, 30, 40, 100]);
    expect(starts(6, 6, 112_500)).toHaveLength(6);
    expect(starts(6, 6, 112_501)).toHaveLength(12);
    expect(starts(6, 6, 90_000)).toHaveLength(12);
  });

  it("punch words have a limit of their own", () => {
    const punch = planOf(Array.from({ length: 4 }, (_, i) => itemOf("emphasis", { word: i * 20, treatment: "color", size: "punch" }, i * 20)));
    expect(joinPlans([punch, punch], hundreds(), 200, 100_000).items.map(({ anchors }) => anchors.start)).toEqual([0, 20, 100, 120]);
  });
});

describe("on the real engine", () => {
  beforeAll(async () => { initSync({ module: await readTestFile(new URL("../wasm/pkg/render/offcut_render_bg.wasm", import.meta.url)) }); });

  it("100 seconds, both sections full: the second keeps its half; thrown together, the first would take all", () => {
    const t = talk(100_000);
    const sections = cutSections(t, 100_000);
    const icons = planOf(Array.from({ length: 6 }, (_, i) => itemOf("icon_pop", { word: 4 + i * 18, icon: "star" }, 4 + i * 18, String(i + 1))).map((item) => ({ ...item, anchors: { start: item.anchors.start, end: item.anchors.start + 1 } }) as PlanItem));
    const half = at(sections, 1).firstWord;
    const kept = (plan: EditPlan): { kept: number[]; dropped: { reason: string }[] } => {
      const answer = validate_clip({ transcript: t, plan, wordEdits: {}, duration: 100_000, catalog: 4 }) as { kept: number[] | number; dropped: { reason: string }[]; items?: { id: string }[] };
      return answer as never;
    };
    const joined = joinPlans([icons, icons], sections, t.words.length, 100_000);
    expect(joined.items.filter(({ anchors }) => anchors.start >= half)).toHaveLength(3);
    const shared = kept(joined);
    expect(shared.dropped).toEqual([]);
    // As the engine alone would have it.
    const thrown = kept(joinPlans([icons, icons], sections, t.words.length, 112_501));
    expect(thrown.dropped.filter(({ reason }) => reason === "over_limit")).toHaveLength(6);
  });

  it("four minutes: the rules' cuts and the filler words leave in every section, not only in the first (D-1257)", () => {
    // The engine reads "5 um" as a length, so no word here is a number. An "um," at 30, 110 and 190 seconds, and three seconds of silence at 50, 130 and 210.
    const spoken = talk(240_000);
    const ums = [30_000, 110_000, 190_000];
    const t = { ...spoken, words: spoken.words.filter(({ start_ms }) => ![50_000, 130_000, 210_000].some((from) => start_ms >= from && start_ms < from + 3_000)).map((word) => ({ ...word, text: ums.includes(word.start_ms) ? "um," : "so" })), sentences: [] } as unknown as Transcript;
    const whole = { ...t, sentences: [{ words: { start: 0, end: t.words.length }, start_ms: 0, end_ms: 240_000 }] } as unknown as Transcript;
    const sections = cutSections(whole, 240_000);
    expect(sections).toHaveLength(3);
    const pop = planOf([itemOf("keyword_pop", { word: 3 })]);
    const joined = joinPlans([pop, pop, pop], sections, whole.words.length, 240_000);
    const plan = backfill_rules_cuts(joined, rules_plan_cuts({ transcript: whole, events: [], duration: 240_000 })) as EditPlan;
    // Quiet everywhere, so that no word is in the way of a cut.
    const quiet = new Float32Array(240_000 / 10).fill(-90);
    const { applied } = build_time_map({ transcript: whole, plan, wordEdits: {}, duration: 240_000, restores: [], fillers: true, catalog: 4 }, quiet) as { applied: { removed: { start: number } }[] };
    const cutsIn = ({ startMs, endMs }: Section): number => applied.filter(({ removed: { start } }) => start >= startMs && start < endMs).length;
    expect(applied).toHaveLength(6);
    expect(sections.map(cutsIn)).toEqual([2, 2, 2]);
  });
});
