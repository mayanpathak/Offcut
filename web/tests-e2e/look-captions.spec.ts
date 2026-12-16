// V6.6b (P311; v6.6bimplementation §14; Milestone M5): the six presets and the
// big emoji of batch B3 in the browser. Project `media-look`, a development
// machine only: the flag-on build (dist-look/, port 4177), real workers, the
// fake API. The reference clip gets the fake's catalog-4 plan
// (`fixtures/plans/look-a01.json`), whose item 16 is an emoji at the place `big`.
//
//  1. The Style tab's picker shows eleven styles: the four of before, then the
//     six, then Silk (P311i, D-701).
//  2. Choosing each new style redraws within the 150 ms edit budget, by the
//     page's own measure (`offcut:style`, as `enhance-panel.spec.ts` reads a
//     switch's), and is one undo step.
//  3. `Solo` shows one word at a time (read through the development hook
//     `frameList`); Clean shows more at the same instants.
//  4. The big emoji is on screen from its word to its sentence's end (at
//     least 1.5 s), and not before or after.
//  5. One export with `Type` and the big emoji passes the verifier's 11 checks.
//  6. (P311i) `Silk` builds its page a line a word, the key word last in the
//     script face, with no layer; read through `frameList`. It runs third, and
//     steps back to Clean, so the tests after it start as they did.

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { type BrowserContext, expect, type Page, test } from "@playwright/test";

import { messages } from "../src/copy/messages";
import type { StyleId, TimeMap } from "../src/gen/domain";
import { exportTo, keptSpans, outDurationMs, programAt, referenceOf, timeMapOf } from "./helpers/cuts";
import { expectAllChecks, genFixture, opfsList, patient, readIndexedDb, verifyMp4 } from "./helpers/fixtures";
import { openClipSignedIn } from "./helpers/long-windows";
import { LOOK_PLAN_ANSWER, PLAN_ANSWER } from "./helpers/plan-fixtures";
import { storedPath } from "./helpers/vision";

const CLIP = genFixture("speech/speech_60s_portrait.mp4");

/** D-488: a change shows within the edit budget (stretched as every wait is on a slower machine). */
const EDIT_BUDGET_MS = 150;
/** The page's measure of a style's switch (`STYLE_MEASURE` in `usecases/set-style.ts`). */
const STYLE_MEASURE = "offcut:style";
/** The first key of the big emoji's pictures (`BIG_BASE`), and their size (`EMOJI_BIG_PX`). */
const BIG_BASE = 2000;
const EMOJI_BIG_PX = 256;
/** The shortest and the longest a big emoji stays (`BIG_MIN_MS`, `BIG_MAX_MS`). */
const BIG_MIN_MS = 1_500;
const BIG_MAX_MS = 4_000;
/** One output frame, rounded up. */
const FRAME_MS = 34;

/** The picker's eleven cards in order: the four of before, D-678's six, then D-701's Silk. */
const STYLES: readonly { id: StyleId; name: string }[] = [
  { id: "clean", name: messages.style.clean },
  { id: "bold", name: messages.style.bold },
  { id: "tech", name: messages.style.mono },
  { id: "glow", name: messages.plan.glow },
  { id: "punch", name: messages.look.styles.punch.name },
  { id: "solo", name: messages.look.styles.solo.name },
  { id: "comic", name: messages.look.styles.comic.name },
  { id: "editorial", name: messages.look.styles.editorial.name },
  { id: "neon", name: messages.look.styles.neon.name },
  { id: "type", name: messages.look.styles.type.name },
  { id: "silk", name: messages.look.styles.silk.name },
];
const NEW_STYLES = STYLES.slice(4);

/** A style of the picker by its id. A missing one is a fault in the list above, said plainly. */
function pickerStyle(id: StyleId): { id: StyleId; name: string } {
  const style = STYLES.find((candidate) => candidate.id === id);
  if (style === undefined) throw new Error(`look-captions: the list of styles has no "${id}"`);
  return style;
}

/** The dev hooks this spec reads (`web/src/ui/dev-hooks.ts`). */
type Hooks = {
  flags(): { finished_look: boolean };
  frameList(at: number): Promise<unknown>;
};

/** A display list as the worker writes it: each command under its own name. */
type Cmd = Record<string, Record<string, unknown> | undefined>;
type List = { cmds: Cmd[] };
type Rect = { x: number; y: number; w: number; h: number };

async function frameList(page: Page, at: number): Promise<List> {
  const list = await page.evaluate((t) => (window as unknown as { __offcutDev: Hooks }).__offcutDev.frameList(t), at);
  if (list === null) {
    throw new Error(`no display list at ${String(at)} ms`);
  }
  return list as List;
}

const textsOf = (list: List): string[] => list.cmds.flatMap((cmd) => (cmd.GlyphRun === undefined ? [] : [String(cmd.GlyphRun.text)]));
/** The words a list draws, without case or punctuation: what is on screen, whatever the style does to it. */
const wordsOf = (list: List): string[] => [
  ...new Set(
    textsOf(list)
      .flatMap((text) => text.split(/\s+/))
      .map(plain)
      .filter((word) => word !== ""),
  ),
];
const plain = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]/g, "");
/** The big emoji a list draws: its rectangle and opacity. */
const bigOf = (list: List): { rect: Rect; opacity: number }[] =>
  list.cmds.flatMap((cmd) => (cmd.Image === undefined || Number(cmd.Image.image) < BIG_BASE ? [] : [{ rect: cmd.Image.rect as Rect, opacity: Number(cmd.Image.opacity) }]));

type Stored = { words: { text: string; start_ms: number; end_ms: number }[]; sentences: { words: { start: number; end: number } }[] };

/** The clip's stored transcript: its words with their times on the recording, and its sentences. */
async function storedTranscript(page: Page, clipId: string): Promise<Stored> {
  const record = (await readIndexedDb(page, "transcripts", clipId)) as { value?: Record<string, unknown> } | undefined;
  const value = record?.value ?? {};
  const holder = "words" in value ? value : ((Object.values(value).find((member) => typeof member === "object" && member !== null && "words" in member) as Record<string, unknown> | undefined) ?? {});
  if (!Array.isArray(holder.words) || holder.words.length === 0 || !Array.isArray(holder.sentences)) {
    throw new Error("the clip has no stored transcript");
  }
  return holder as unknown as Stored;
}

/** How long the page's last switch of style took to show, in ms. */
async function lastStyleMs(page: Page, count: number): Promise<number> {
  await expect.poll(() => page.evaluate((n) => performance.getEntriesByName(n).length, STYLE_MEASURE), { timeout: 10_000 }).toBe(count);
  return page.evaluate((n) => performance.getEntriesByName(n).at(-1)?.duration ?? Number.NaN, STYLE_MEASURE);
}

test.describe.serial("the presets and the big emoji on dist-look", () => {
  test.setTimeout(patient(900_000));

  const scratch = mkdtempSync(path.join(tmpdir(), "offcut-look-captions-"));
  let context: BrowserContext;
  let page: Page;
  let map: TimeMap;
  let clipId = "";
  let transcript: Stored;
  /** How many switches of style the page has measured. */
  let switches = 0;

  const cards = () => page.getByTestId("style-cards");
  const card = (name: string) => cards().locator("button", { has: page.locator("span", { hasText: new RegExp(`^${name}$`) }) });
  const styleOf = async (): Promise<unknown> => ((await readIndexedDb(page, "edits", clipId)) as { value: { editState: { style: unknown } } }).value.editState.style;
  /** The program time (ms) at which the word `i` of the recording starts. */
  const startOf = (i: number): number => programAt(map, transcript.words[i]?.start_ms ?? -1) ?? Number.NaN;
  /** How long the word `i` is on the recording (a pause after it may be trimmed: its start is what the program keeps for sure). */
  const lengthOf = (i: number): number => (transcript.words[i]?.end_ms ?? 0) - (transcript.words[i]?.start_ms ?? 0);

  async function choose(style: { id: StyleId; name: string }): Promise<number> {
    await card(style.name).click();
    await expect(card(style.name)).toHaveAttribute("aria-pressed", "true");
    switches += 1;
    const ms = await lastStyleMs(page, switches);
    await expect.poll(styleOf, { timeout: 30_000 }).toBe(style.id);
    return ms;
  }

  test.beforeAll(async ({ browser }) => {
    context = await browser.newContext({ acceptDownloads: true });
    page = await context.newPage();
    await openClipSignedIn(page, CLIP, { plan: "creator", fakePlan: { response: PLAN_ANSWER, lookResponse: LOOK_PLAN_ANSWER } });
    // The clip's framing is settled before anything is read: a path that lands later sets the scene again.
    await expect
      .poll(
        async () => {
          const now = await storedPath(page);
          return now.stored !== null && (now.stored.outcome !== "partial" || now.stored.finished === true) && JSON.stringify(now.scene) === JSON.stringify(now.stored.keys);
        },
        { timeout: 120_000 },
      )
      .toBe(true);
    expect(await page.evaluate(() => (window as unknown as { __offcutDev: Hooks }).__offcutDev.flags().finished_look)).toBe(true);
    map = await timeMapOf(page);
    [clipId = ""] = await opfsList(page, "clips");
    transcript = await storedTranscript(page, clipId);
    await page.getByRole("tab", { name: messages.panel.style }).click();
    await expect(cards()).toBeVisible();
  });

  test.afterAll(async () => {
    await context.close();
    rmSync(scratch, { recursive: true, force: true });
  });

  test("the picker shows eleven styles, the four of before first", async () => {
    await expect(cards().locator("li")).toHaveCount(STYLES.length);
    const names = await cards().locator("li button > span:nth-of-type(2)").allTextContents();
    expect(names).toEqual(STYLES.map((style) => style.name));
    // Every card has its picture: the eleven thumbnails are drawn before a switch is timed.
    await expect(cards().locator("canvas")).toHaveCount(STYLES.length, { timeout: 120_000 });
    await expect(card(messages.style.clean)).toHaveAttribute("aria-pressed", "true");
    expect(await styleOf()).toBe("clean");
  });

  test("each new style redraws within the edit budget and is one undo step", async () => {
    // A time at which captions are on screen and no card: "The slow part was always a rough cut."
    const at = startOf(40) + 100;
    const clean = await frameList(page, at);
    expect(textsOf(clean).length).toBeGreaterThan(0);
    const times: string[] = [];
    for (const style of NEW_STYLES) {
      const ms = await choose(style);
      times.push(`${style.id} ${ms.toFixed(0)} ms`);
      expect(ms, `${style.id}: the switch's redraw`).toBeLessThanOrEqual(patient(EDIT_BUDGET_MS));
      // The frame is the new style's, not Clean's.
      expect(await frameList(page, at), style.id).not.toEqual(clean);
      // One step back: Clean, and the frame it had.
      await page.evaluate(() => {
        (document.activeElement as HTMLElement | null)?.blur();
      });
      await page.keyboard.press("ControlOrMeta+z");
      await expect(card(messages.style.clean), `${style.id}: undone`).toHaveAttribute("aria-pressed", "true");
      await expect.poll(styleOf, { timeout: 30_000 }).toBe("clean");
      await expect.poll(() => frameList(page, at), { timeout: 30_000, message: `${style.id}: Clean's frame again` }).toEqual(clean);
    }
    process.stdout.write(`      look-captions: ${times.join("; ")} (budget ${String(patient(EDIT_BUDGET_MS))} ms)\n`);
  });

  test("Silk builds its page a line a word, the key word last in the script face", async () => {
    // Silk's two faces are no other text's: Inter 400 is key 10 of the font set, the script face key 9.
    const [LIGHT, SCRIPT] = [10, 9];
    /** The caption's lines a list draws, top to bottom, each once (its shadow, its edge and its trail are the same text). */
    const linesOf = (list: List): { text: string; font: number }[] => {
      const lines: { text: string; font: number }[] = [];
      for (const cmd of list.cmds) {
        const run = cmd.GlyphRun;
        if (run === undefined || (run.font !== LIGHT && run.font !== SCRIPT)) continue;
        if (!lines.some((line) => line.text === String(run.text))) lines.push({ text: String(run.text), font: Number(run.font) });
      }
      return lines;
    };
    const unclipped = (list: List): number => list.cmds.filter((cmd) => cmd.PushLayer !== undefined && cmd.PushLayer.clip === null).length;
    /**
     * (P328) The layers with no clip that are the captions': one that holds a line of Silk's, or no
     * text of another face. Since P318 the plan's step tracker is on words 38 to 43, and a card or a
     * step that is entering draws in a layer with no clip, its own text inside it.
     */
    const ofCaptions = (list: List): number => {
      const open: { whole: boolean; silk: number; other: number }[] = [];
      const mine = (layer: { whole: boolean; silk: number; other: number }): boolean => layer.whole && (layer.silk > 0 || layer.other === 0);
      let found = 0;
      for (const cmd of list.cmds as unknown[]) {
        if (cmd === "PopLayer") {
          const layer = open.pop();
          if (layer !== undefined && mine(layer)) found += 1;
          continue;
        }
        const { PushLayer: push, GlyphRun: run } = cmd as Cmd;
        if (push !== undefined) open.push({ whole: push.clip === null, silk: 0, other: 0 });
        if (run === undefined) continue;
        const silk = run.font === LIGHT || run.font === SCRIPT;
        for (const layer of open) {
          if (silk) layer.silk += 1;
          else layer.other += 1;
        }
      }
      return found + open.filter(mine).length;
    };
    const middle = (i: number): number => startOf(i) + Math.round(lengthOf(i) / 2);
    await choose(pickerStyle("silk"));

    // Words 36 to 43, "The slow part was always a rough cut.": no emoji, no hook, no key word over
    // them (and, since P318, the step tracker's card from word 38 on).
    // Eight words with no key word among them would be two pages of four lines; in this programme
    // the last word comes after a silence in which nothing is shown (the programme's cut is in the
    // pause that word carries; Clean shows "cut." alone there too), so it is a page of its own.
    const said = [36, 37, 38, 39, 40, 41, 42, 43];
    const counts: number[] = [];
    const whole: number[] = [];
    let before: string[] = [];
    for (const i of said) {
      const list = await frameList(page, middle(i));
      const lines = linesOf(list);
      const texts = lines.map((line) => line.text);
      // The newest line is the word being spoken, in capitals, in the light face; so is every line above it.
      expect(plain(texts.at(-1) ?? ""), `word ${String(i)} at ${String(middle(i))} ms`).toBe(plain(transcript.words[i]?.text ?? ""));
      for (const line of lines) {
        expect(line.font, line.text).toBe(LIGHT);
        expect(line.text, "capitals").toBe(line.text.toUpperCase());
      }
      // One more line than at the word before, or a new page of one line.
      if (texts.length > 1) {
        expect(texts.slice(0, -1), `word ${String(i)}: the lines above`).toEqual(before);
      }
      // TE-45: a layer with no clip is the whole canvas to the renderer; a stack page has none.
      // Before the card (words 36 and 37) the frame has none at all; under the card, none is the captions'.
      expect(ofCaptions(list), `word ${String(i)}: the captions' layers with no clip`).toBe(0);
      if (i < 38) {
        expect(unclipped(list), `word ${String(i)}: layers with no clip`).toBe(0);
      }
      whole.push(unclipped(list));
      counts.push(texts.length);
      before = texts;
    }
    process.stdout.write(`      look-captions: layers with no clip at words 36 to 43: ${whole.join(", ")} (the card's)\n`);
    process.stdout.write(`      look-captions: Silk's lines at words 36 to 43: ${counts.join(", ")}
`);
    // V6.7 part T (P360, F6; DC-39): a page of four lines no longer fits above `STACK_MIN_SCALE`; it is split in two.
    expect(counts).toEqual([1, 2, 1, 2, 1, 2, 3, 1]);

    // The plan's emphasis on word 30 makes it Silk's key word: the last line of its page, with a
    // capital and small letters, in the script face; the word after it starts a new page. A pause
    // sits before the word in this programme (as before "cut."), so its page is looked for from the
    // word's start on, on the product's own clock.
    const key = 30;
    const spoken = transcript.words[key]?.text ?? "";
    let page30: { text: string; font: number }[] = [];
    let next: { text: string; font: number }[] = [];
    for (let t = startOf(key); t <= startOf(key) + 2_500 && next.length === 0; t += 50) {
      const lines = linesOf(await frameList(page, t));
      if (lines.some((line) => line.font === SCRIPT)) {
        page30 = lines;
      } else if (page30.length > 0 && lines.length > 0) {
        next = lines;
      }
    }
    const last = page30.at(-1);
    expect(last?.font, `the key word "${spoken}"`).toBe(SCRIPT);
    expect(last?.text).toBe(spoken.charAt(0).toUpperCase() + spoken.slice(1).toLowerCase());
    expect(page30.slice(0, -1).every((line) => line.font === LIGHT)).toBe(true);
    expect(next.map((line) => plain(line.text))).toEqual([plain(transcript.words[key + 1]?.text ?? "")]);
    process.stdout.write(`      look-captions: Silk's key word page: ${page30.map((line) => line.text).join(" / ")}
`);

    // One step back: Clean again, so the tests after this one start as they did.
    await page.evaluate(() => {
      (document.activeElement as HTMLElement | null)?.blur();
    });
    await page.keyboard.press("ControlOrMeta+z");
    await expect(card(messages.style.clean)).toHaveAttribute("aria-pressed", "true");
    await expect.poll(styleOf, { timeout: 30_000 }).toBe("clean");
  });

  test("Solo shows one word at a time", async () => {
    // Words 36 to 43, "The slow part was always a rough cut.": no emoji, no hook over them.
    // (P328) Since P318 the step tracker's card is over words 38 to 43, and its labels are words of
    // this sentence. So Clean's line is read before the card (words 36 and 37), and Solo's caption is
    // read by its face: the condensed one, key 6 of the font set, which no card's text is in. Before
    // the card that word is the frame's whole text.
    const CONDENSED = 6;
    const said = [36, 37, 38, 39, 40, 41, 42, 43];
    const middle = (i: number): number => startOf(i) + Math.round(lengthOf(i) / 2);
    const inClean = await Promise.all(said.filter((i) => i < 38).map(async (i) => wordsOf(await frameList(page, middle(i)))));
    expect(Math.max(...inClean.map((words) => words.length)), "Clean shows a line").toBeGreaterThan(1);
    await choose(pickerStyle("solo"));
    for (const i of said) {
      const list = await frameList(page, middle(i));
      const words = wordsOf({ cmds: list.cmds.filter((cmd) => cmd.GlyphRun?.font === CONDENSED) });
      expect(words, `word ${String(i)} at ${String(middle(i))} ms`).toEqual([plain(transcript.words[i]?.text ?? "")]);
      if (i < 38) {
        expect(wordsOf(list), `word ${String(i)}: nothing else is written`).toEqual(words);
      }
    }
  });

  test("the big emoji is on screen from its word to its sentence's end", async () => {
    const item = LOOK_PLAN_ANSWER.plan.items.find((candidate) => candidate.params.kind === "emoji" && candidate.params.params.place === "big");
    expect(item, "the fake's plan holds a big emoji").toBeDefined();
    const word = item?.params.kind === "emoji" ? item.params.params.word : -1;
    const sentence = transcript.sentences.find((s) => s.words.start <= word && word < s.words.end);
    expect(sentence, "the word's sentence").toBeDefined();
    const start = startOf(word);
    const last = (sentence?.words.end ?? 0) - 1;
    const sentenceEnd = startOf(last) + lengthOf(last);
    const until = start + Math.min(Math.max(sentenceEnd - start, BIG_MIN_MS), BIG_MAX_MS);
    process.stdout.write(`      look-captions: the big emoji from ${String(start)} to ${String(until)} ms (its sentence ends at ${String(sentenceEnd)})\n`);
    // Shown: just after it starts, in the middle, and in its last frame.
    for (const t of [start + FRAME_MS, Math.round((start + until) / 2), until - FRAME_MS]) {
      const drawn = bigOf(await frameList(page, t));
      expect(drawn.length, `at ${String(t)} ms`).toBe(1);
      const rect = drawn[0]?.rect ?? { x: 0, y: 0, w: 0, h: 0 };
      expect(rect.w, `at ${String(t)} ms`).toBeGreaterThan(0);
      expect(rect.w).toBeLessThanOrEqual(EMOJI_BIG_PX + 0.01);
      expect(Math.abs(rect.w - rect.h)).toBeLessThan(0.01);
      // On the canvas.
      expect(rect.x).toBeGreaterThanOrEqual(0);
      expect(rect.y).toBeGreaterThanOrEqual(0);
      expect(rect.x + rect.w).toBeLessThanOrEqual(1080);
      expect(rect.y + rect.h).toBeLessThanOrEqual(1920);
    }
    // At rest it is whole; in its last frame it is fading.
    expect(bigOf(await frameList(page, Math.round((start + until) / 2)))[0]?.opacity).toBe(1);
    expect(bigOf(await frameList(page, until - FRAME_MS))[0]?.opacity).toBeLessThan(1);
    // Not before its word, and not after.
    for (const t of [start - FRAME_MS, until + FRAME_MS, Math.max(0, start - 3_000), until + 3_000]) {
      expect(bigOf(await frameList(page, t)).length, `at ${String(t)} ms`).toBe(0);
    }
  });

  test("one export with Type and the big emoji passes the verifier's 11 checks", async () => {
    await choose(pickerStyle("type"));
    // The lists the export draws hold the emoji in this style too.
    const item = LOOK_PLAN_ANSWER.plan.items.find((candidate) => candidate.params.kind === "emoji" && candidate.params.params.place === "big");
    const word = item?.params.kind === "emoji" ? item.params.params.word : -1;
    expect(bigOf(await frameList(page, startOf(word) + 600)).length).toBe(1);
    const now = await timeMapOf(page);
    const file = path.join(scratch, "captions.mp4");
    await exportTo(page, file);
    const reference = path.join(scratch, "captions-reference.mp4");
    referenceOf(CLIP, keptSpans(now), reference);
    const verdict = verifyMp4(file, "creator", outDurationMs(now), reference);
    process.stdout.write(`      look-captions: ${String(outDurationMs(now))} ms out; ${(verdict.output.match(/INFO 8:[^\n]*/g) ?? []).join("; ")}\n`);
    expectAllChecks(verdict);
  });
});
