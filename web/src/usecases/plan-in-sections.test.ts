// @vitest-environment jsdom
// App (docs/app P520; D-1018, D-1020, D-1264): the AI's plan of one video, asked section by section: what is asked for, what
// a failure costs, and what the phone keeps when it is stopped in the middle. The words are made up.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const did = vi.hoisted(() => ({ has: false, broken: false }));
vi.mock("../config/features", () => ({ FEATURES: { finished_look: true, ai_plan: true } }));
vi.mock("../persistence/plans-repo", () => ({ get: () => (did.broken ? Promise.reject(new Error("shut")) : Promise.resolve(did.has ? { plan: {} } : undefined)) }));

import type { EditPlan, Transcript } from "../gen/domain";
import { useClipStore } from "../state/clip-store";
import { useShortsStore } from "../state/shorts-store";
import { lengthOf } from "../workers/plan-units";
import { missingParts, noteMissing } from "./one-video-plan";
import { planInSections } from "./plan-sections";
import type { LookPlanChoice, LookPlanInput } from "./request-plan-tries";

/** A word every half second. */
const talk = (ms: number): Transcript =>
  ({ words: Array.from({ length: ms / 500 }, (_, i) => ({ text: `w${String(i)}`, start_ms: i * 500, end_ms: i * 500 + 400 + (i === ms / 500 - 1 ? 100 : 0), confidence: 1 })), sentences: [], numbers: [], model_version: "m" }) as unknown as Transcript;
const plan = (more: object = {}): EditPlan => ({ format: 1, catalog: 4, source: { kind: "model", provider: "p", model: "m" }, cuts: [], chapters: [], extras: { hook: null, post_caption: null, hashtags: [] }, music: null, items: [{ id: "1", kind: "keyword_pop", anchors: { start: 1, end: 2 }, params: { kind: "keyword_pop", params: { word: 1 } }, confidence: null }], ...more }) as unknown as EditPlan;
let left = 40;
const good = (more: object = {}): LookPlanChoice => ({ source: "model", plan: plan(more), plansRemaining: (left -= 1), music: { track: "t" } }) as unknown as LookPlanChoice;
const no = (why: "unavailable" | "quota" | "timeout" = "unavailable"): LookPlanChoice => ({ source: "rules", why });

let stop: AbortController;
const input = (ms: number, more: Partial<LookPlanInput> = {}): LookPlanInput => {
  const transcript = talk(ms);
  return { transcript, prosody: { per_word: transcript.words.map((_, i) => ({ energy_z: i, pitch_z: 0 })) }, duration: lengthOf(ms), switchOn: true, signal: stop.signal, cuts: true, music: { library: "l" } as never, ...more };
};
/** Asks, with one answer a section; what was asked comes back too. */
async function run(given: LookPlanInput, answers: (LookPlanChoice | (() => LookPlanChoice))[]) {
  const asked: LookPlanInput[] = [];
  const choice = await planInSections(given, (one) => {
    asked.push(one);
    const answer = answers[asked.length - 1];
    if (answer === undefined) throw new Error("asked once too often");
    return Promise.resolve(typeof answer === "function" ? answer() : answer);
  });
  return { asked, choice, items: choice.source === "model" ? choice.plan.items.map(({ anchors }) => anchors.start) : choice.why };
}

beforeEach(() => {
  localStorage.clear();
  Object.assign(did, { has: false, broken: false });
  left = 40;
  stop = new AbortController();
  useClipStore.setState({ clipId: "c" as never });
  useShortsStore.setState({ sourceId: "s" as never });
});
afterEach(() => { vi.unstubAllGlobals(); });

describe("asked", () => {
  it("each section as a clip of its own, in order; the music with the first only; one plan comes back", async () => {
    const { asked, choice, items } = await run(input(240_000), [good(), good(), good()]);
    expect(asked.map(({ duration }) => duration)).toEqual([80_000, 80_000, 80_000]);
    expect(asked.map(({ transcript }) => [transcript.words.length, transcript.words[0]?.text, transcript.words[0]?.start_ms])).toEqual([[160, "w0", 0], [160, "w160", 0], [160, "w320", 0]]);
    expect(asked.map(({ prosody }) => prosody.per_word[0]?.energy_z)).toEqual([0, 160, 320]);
    expect(asked.map((one) => "music" in one)).toEqual([true, false, false]);
    expect(asked.every(({ cuts, switchOn }) => cuts === true && switchOn)).toBe(true);
    expect(items).toEqual([1, 161, 321]);
    expect(choice).toMatchObject({ plansRemaining: 37, music: { track: "t" } });
    expect(missingParts()).toBe(0);
  });

  it("the queue's pace holds for each section", async () => {
    const { asked } = await run(input(120_000, { background: true }), [good(), good()]);
    expect(asked.map(({ background }) => background)).toEqual([true, true]);
  });
});

describe("a failure", () => {
  it("of the first section asks nothing more: its reason is the answer", async () => {
    const { asked, choice } = await run(input(300_000), [{ source: "rules", why: "unavailable", retryAfterSecs: 9 }]);
    expect(asked).toHaveLength(1);
    expect(choice).toEqual({ source: "rules", why: "unavailable", retryAfterSecs: 9 });
  });

  it("of a later one adds nothing, and is said, also after a reload; a whole plan clears it", async () => {
    const { items } = await run(input(240_000), [good(), no(), good()]);
    expect(items).toEqual([1, 321]);
    expect(missingParts()).toBe(1);
    // Another video is open.
    useShortsStore.setState({ sourceId: "other" as never });
    expect(missingParts()).toBe(0);
    useShortsStore.setState({ sourceId: "s" as never });
    await run(input(240_000), [good(), good(), good()]);
    expect(missingParts()).toBe(0);
  });

  it("of more than half ends the asking; half of them does not", async () => {
    expect((await run(input(240_000), [good(), no(), no("timeout")])).items).toBe("timeout");
    expect((await run(input(120_000), [good(), no()])).items).toEqual([1]);
    localStorage.clear();
    // Four sections: two may fail, the third failure ends it.
    expect((await run(input(300_000), [good(), no(), no(), good()])).items).toEqual([1, 451]);
  });

  it("in a new plan the person asked for: that is the answer, and nothing about the old one changes", async () => {
    did.has = true;
    noteMissing(2);
    const { asked, items } = await run(input(300_000), [good(), no("quota")]);
    expect([asked.length, items, missingParts()]).toEqual([2, "quota", 2]);
    // The next press asks for what is missing, not for what was answered.
    const again = await run(input(300_000), [good(), good(), good()]);
    expect(again.asked.map(({ transcript }) => transcript.words[0]?.text)).toEqual(["w150", "w300", "w450"]);
    expect([again.items, missingParts()]).toEqual([[1, 151, 301, 451], 0]);
  });

  it("a section of an older catalog counts as failed; the first one of an older catalog, or a store that is shut, too", async () => {
    expect((await run(input(240_000), [good(), good({ catalog: 2 }), good()])).items).toEqual([1, 321]);
    expect(missingParts()).toBe(1);
    expect((await run(input(240_000), [good({ catalog: 2 }), good(), good()])).items).toBe("catalog");
    did.broken = true;
    expect((await run(input(240_000), [good(), no(), good()])).items).toEqual([1, 321]);
  });

  it("no word at all is no plan, and nothing is asked", async () => {
    expect((await run({ ...input(120_000), transcript: { ...talk(120_000), words: [] } }, [])).items).toBe("invalid");
  });
});

describe("stopped between two sections", () => {
  it("leaves no half plan, and the next try asks for the rest only, also in a page loaded again", async () => {
    const first = await run(input(240_000), [good(), () => { stop.abort(); return no(); }]);
    expect([first.asked.length, first.items]).toEqual([2, "unavailable"]);
    vi.resetModules();
    stop = new AbortController();
    const fresh = await import("./plan-sections");
    const words: (string | undefined)[] = [];
    const choice = await fresh.planInSections(input(240_000), ({ transcript }) => { words.push(transcript.words[0]?.text); return Promise.resolve(good()); });
    expect(words).toEqual(["w160", "w320"]);
    expect(choice).toMatchObject({ source: "model", music: { track: "t" }, plansRemaining: 37 });
    // The plan is made: a new one is asked for whole.
    expect((await run(input(240_000), [good(), good(), good()])).asked).toHaveLength(3);
  });

  it("what is kept holds no word of the talk, and belongs to that ask alone", async () => {
    await run(input(240_000), [good(), () => { stop.abort(); return no(); }]);
    expect(JSON.stringify({ ...localStorage })).not.toContain("w160");
    stop = new AbortController();
    expect((await run(input(240_000, { cuts: false }), [good(), good(), good()])).asked).toHaveLength(3);
  });

  it("a phone that keeps nothing still has it in this page", async () => {
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("no"); }, setItem: () => { throw new Error("no"); }, removeItem: () => { throw new Error("no"); } });
    await run(input(240_000), [good(), no(), good()]);
    expect(missingParts()).toBe(1);
    await run(input(240_000), [good(), good(), good()]);
    expect(missingParts()).toBe(0);
  });
});
