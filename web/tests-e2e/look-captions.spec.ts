// V6.6b (P311; v6.6bimplementation §14; Milestone M5): the six presets and the
// big emoji of batch B3 in the browser. Project `media-look`, a development
// machine only: the flag-on build (dist-look/, port 4177), real workers, the
// fake API. The reference clip gets the fake's catalog-4 plan
// (`fixtures/plans/look-a01.json`), whose item 16 is an emoji at the place `big`.
//
//  1. The Style tab's picker shows ten styles: the four of before, then the six.
//  2. Choosing each new style redraws within the 150 ms edit budget, by the
//     page's own measure (`offcut:style`, as `enhance-panel.spec.ts` reads a
//     switch's), and is one undo step.
//  3. `Solo` shows one word at a time (read through the development hook
//     `frameList`); Clean shows more at the same instants.
//  4. The big emoji is on screen from its word to its sentence's end (at
//     least 1.5 s), and not before or after.
//  5. One export with `Type` and the big emoji passes the verifier's 11 checks.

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

/** The picker's ten cards in order: the four of before, then D-678's six. */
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
          return now.stored !== null && now.stored.outcome !== "partial" && JSON.stringify(now.scene) === JSON.stringify(now.stored.keys);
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

  test("the picker shows ten styles, the four of before first", async () => {
    await expect(cards().locator("li")).toHaveCount(STYLES.length);
    const names = await cards().locator("li button > span:nth-of-type(2)").allTextContents();
    expect(names).toEqual(STYLES.map((style) => style.name));
    // Every card has its picture: the ten thumbnails are drawn before a switch is timed.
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

  test("Solo shows one word at a time", async () => {
    // Words 36 to 43, "The slow part was always a rough cut.": no card, no emoji, no hook over them.
    const said = [36, 37, 38, 39, 40, 41, 42, 43];
    const middle = (i: number): number => startOf(i) + Math.round(lengthOf(i) / 2);
    const inClean = await Promise.all(said.map(async (i) => wordsOf(await frameList(page, middle(i)))));
    expect(Math.max(...inClean.map((words) => words.length)), "Clean shows a line").toBeGreaterThan(1);
    await choose(pickerStyle("solo"));
    for (const i of said) {
      const words = wordsOf(await frameList(page, middle(i)));
      expect(words, `word ${String(i)} at ${String(middle(i))} ms`).toEqual([plain(transcript.words[i]?.text ?? "")]);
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
