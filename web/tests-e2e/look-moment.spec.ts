// V6.6b (K2, P321f; v6.6bimplementation D-712, D-714; Milestone MK2): the
// text moment in the browser. Project `media-look`, a development machine
// only: the flag-on build (dist-look/, port 4177), real workers, the fake API.
// The reference clip gets the fake's catalog-4 plan
// (`fixtures/plans/look-a01.json`), whose item 22 is a text moment over
// "Then I checked my" (words 44 to 47). Its step tracker (words 38 to 42)
// leaves 1.59 s before the moment in the program (the pause between them is
// cut shorter), inside the card's hold and fade (1.5 s and 0.2 s): the
// moment's rule in program time (P321f, D-711 as run) leaves the moment out
// there (4). Cases 1 to 3 read the same plan without its step tracker.
//
//  1. While the moment is shown its frame's list holds the scrim (a fill of the
//     whole canvas, from its origin, in the ink #101014 at `MOMENT_DIM` once
//     faded in) and the moment's words, and no caption: every glyph run is one
//     of its words; no layer.
//  2. Before its first word and after its frame (its last word's end, then
//     `MOMENT_HOLD_MS` and `MOMENT_FADE_MS`) the captions are back and no scrim.
//  3. The Visuals tab lists it, and its switch takes it away: the same instant
//     then holds a caption and no scrim.
//  4. With the step tracker before it, the moment is left out: no row, no
//     scrim, the captions as before.

import { type BrowserContext, expect, type Page, test } from "@playwright/test";

import type { TimeMap } from "../src/gen/domain";
import { programAt, timeMapOf } from "./helpers/cuts";
import { genFixture, opfsList, patient, readIndexedDb } from "./helpers/fixtures";
import { openClipSignedIn } from "./helpers/long-windows";
import { LOOK_PLAN_ANSWER, PLAN_ANSWER } from "./helpers/plan-fixtures";
import { storedPath } from "./helpers/vision";

const CLIP = genFixture("speech/speech_60s_portrait.mp4");

/** The scrim's opacity once in (`MOMENT_DIM` 0.72), its hold and fade after the last word (D-711, D-712). */
const SCRIM_ALPHA = Math.round(0.72 * 255);
const HOLD_MS = 400;
const FADE_MS = 160;
/** A word has landed this long after its start (`MOMENT_IN_MS`). */
const IN_MS = 140;
/** The moment's words as the validator shows them, and its anchors in the fake's plan. */
const WORDS = ["then", "i", "checked", "my"];

/** The dev hooks this spec reads (`web/src/ui/dev-hooks.ts`). */
type Hooks = {
  flags(): { finished_look: boolean };
  frameList(at: number): Promise<unknown>;
};

type Cmd = Record<string, Record<string, unknown> | undefined>;
type List = { cmds: Cmd[] };
type Fill = { rect: { x: number; y: number; w: number; h: number }; color: { r: number; g: number; b: number; a: number } };

async function frameList(page: Page, at: number): Promise<List> {
  const list = await page.evaluate((t) => (window as unknown as { __offcutDev: Hooks }).__offcutDev.frameList(t), at);
  if (list === null) {
    throw new Error(`no display list at ${String(at)} ms`);
  }
  return list as List;
}

const textsOf = (list: List): string[] => list.cmds.flatMap((cmd) => (cmd.GlyphRun === undefined ? [] : [String(cmd.GlyphRun.text)]));

/** The scrim's opacity in `list`, if it holds one: a fill from the canvas's origin, wider than any card, in the ink. */
function scrimOf(list: List): number | null {
  for (const cmd of list.cmds) {
    const fill = cmd.FillRect as Fill | undefined;
    if (fill === undefined) continue;
    const { rect, color } = fill;
    if (rect.x === 0 && rect.y === 0 && rect.w > 300 && color.r === 16 && color.g === 16 && color.b === 20) {
      return color.a;
    }
  }
  return null;
}

/** The words of the clip's stored transcript, with their times on the recording. */
async function storedWords(page: Page, clipId: string): Promise<{ start_ms: number; end_ms: number }[]> {
  const record = (await readIndexedDb(page, "transcripts", clipId)) as { value?: Record<string, unknown> } | undefined;
  const value = record?.value ?? {};
  const holder = "words" in value ? value : ((Object.values(value).find((member) => typeof member === "object" && member !== null && "words" in member) as Record<string, unknown> | undefined) ?? {});
  const words = holder.words;
  if (!Array.isArray(words) || words.length === 0) {
    throw new Error("the clip has no stored transcript");
  }
  return words as { start_ms: number; end_ms: number }[];
}

/** The fake's catalog-4 plan without its step tracker: nothing stands before the moment. */
const CLEAR_ANSWER = { ...LOOK_PLAN_ANSWER, plan: { ...LOOK_PLAN_ANSWER.plan, items: LOOK_PLAN_ANSWER.plan.items.filter((item) => item.kind !== "step_tracker") } };

/** The reference clip opened on `lookAnswer`, once its vision pass is stored; the program time of a word (its start, or its last instant). */
async function openOn(page: Page, lookAnswer: typeof LOOK_PLAN_ANSWER): Promise<(i: number, end?: boolean) => number> {
  await openClipSignedIn(page, CLIP, { plan: "creator", fakePlan: { response: PLAN_ANSWER, lookResponse: lookAnswer } });
  // The vision pass is over and the scene on screen is built with what it stored.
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
  const map: TimeMap = await timeMapOf(page);
  const [clipId] = await opfsList(page, "clips");
  const words = await storedWords(page, clipId ?? "");
  return (i: number, end = false): number => {
    const word = words[i];
    const t = word === undefined ? null : programAt(map, end ? word.end_ms - 1 : word.start_ms);
    expect(t, `word ${String(i)} plays in the program`).not.toBeNull();
    return t ?? 0;
  };
}

test.describe.serial("the text moment on dist-look", () => {
  test.setTimeout(patient(900_000));

  let context: BrowserContext;
  let page: Page;
  /** The moment's program times: its first word's start, its last word's start, its frame's end. */
  let from = 0;
  let last = 0;
  let until = 0;
  /** The program time of the word before it ("cut."), being said. */
  let before = 0;

  test.beforeAll(async ({ browser }) => {
    const item = LOOK_PLAN_ANSWER.plan.items.find((candidate) => candidate.kind === "kinetic_moment");
    expect(item?.anchors, "the fake's plan holds the moment").toEqual({ start: 44, end: 48 });
    context = await browser.newContext();
    page = await context.newPage();
    const at = await openOn(page, CLEAR_ANSWER);
    from = at(44);
    last = at(47);
    until = at(47, true) + 1 + HOLD_MS + FADE_MS;
    before = at(43) + 100;
    process.stdout.write(`      look-moment: from ${String(from)} ms, last word ${String(last)} ms, frame until ${String(until)} ms\n`);
  });

  test.afterAll(async () => {
    await context.close();
  });

  test("while the moment is shown, its scrim and its words are drawn and no caption", async () => {
    // Every word said and landed, the scrim fully in.
    const shown = await frameList(page, last + IN_MS + 40);
    expect(scrimOf(shown)).toBe(SCRIM_ALPHA);
    expect(textsOf(shown)).toEqual(WORDS);
    // From its first word on: only its words, never a caption, never a layer.
    for (let t = from + 40; t < until - 40; t += 100) {
      const list = await frameList(page, t);
      expect(scrimOf(list), `the scrim at ${String(t)} ms`).not.toBeNull();
      for (const text of textsOf(list)) {
        expect(WORDS, `${text} at ${String(t)} ms`).toContain(text);
      }
      expect(list.cmds.some((cmd) => cmd.PushLayer !== undefined), `no layer at ${String(t)} ms`).toBe(false);
    }
  });

  test("before its first word and after its frame the captions are back and no scrim", async () => {
    const earlier = await frameList(page, before);
    expect(scrimOf(earlier)).toBeNull();
    expect(textsOf(earlier).length, `a caption at ${String(before)} ms`).toBeGreaterThan(0);
    // After the frame: no scrim from its end on, and a caption within 2 s (the next words, said).
    let captioned: number | null = null;
    for (let t = until + 20; t < until + 2_000 && captioned === null; t += 100) {
      const list = await frameList(page, t);
      expect(scrimOf(list), `no scrim at ${String(t)} ms`).toBeNull();
      if (textsOf(list).length > 0) captioned = t;
    }
    expect(captioned, "the captions are back after the moment").not.toBeNull();
  });

  test("the Visuals tab lists the moment and its switch takes it away", async () => {
    await page.getByRole("tab", { name: "Visuals", exact: true }).click();
    const row = page.getByTestId("plan-items").locator('li[data-kind="kinetic_moment"]');
    await expect(row).toHaveCount(1);
    const at = last + IN_MS + 40;
    await row.getByRole("switch").click();
    await expect.poll(async () => scrimOf(await frameList(page, at)), { timeout: 30_000 }).toBeNull();
    expect(textsOf(await frameList(page, at)).length, "a caption where the moment was").toBeGreaterThan(0);
    // On again: the moment is back.
    await row.getByRole("switch").click();
    await expect.poll(async () => scrimOf(await frameList(page, at)), { timeout: 30_000 }).toBe(SCRIM_ALPHA);
  });
});

test.describe.serial("the text moment with a card fading before it", () => {
  test.setTimeout(patient(900_000));

  test("the moment is left out where the step tracker still fades", async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      const at = await openOn(page, LOOK_PLAN_ANSWER);
      await page.getByRole("tab", { name: "Visuals", exact: true }).click();
      const rows = page.getByTestId("plan-items");
      await expect(rows.locator('li[data-kind="step_tracker"]')).toHaveCount(1);
      await expect(rows.locator('li[data-kind="kinetic_moment"]')).toHaveCount(0);
      // Where the moment would have been: no scrim, and the words said are captioned.
      const where = at(47) + IN_MS + 40;
      for (const t of [at(44) + 40, where]) {
        const list = await frameList(page, t);
        expect(scrimOf(list), `no scrim at ${String(t)} ms`).toBeNull();
      }
      expect(textsOf(await frameList(page, where)).length, "a caption where the moment would be").toBeGreaterThan(0);
    } finally {
      await context.close();
    }
  });
});
