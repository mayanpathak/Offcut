// V6.6b (P304; v6.6bimplementation §14; Milestone M3): the four cards of batch
// B2 in the browser. Project `media-look`, a development machine only: the
// flag-on build (dist-look/, port 4177), real workers, the fake API. The
// reference clip gets the fake's catalog-4 plan (`fixtures/plans/look-a01.json`:
// a list, a number, a quote and a comparison among the kinds of before).
//
//  1. The visuals list names the four kinds.
//  2. The preview's display list at each kind's time holds its card: the
//     card's solid panel and the kind's own text (read through the development
//     hook `frameList`).
//  3. A kind switched off in the list is gone from the frame, and back on undo.
//  4. Glass (P303): with the look's glass on, the card of a Single frame starts
//     with a `Frost`; off again the frame is the frame it was and the stored
//     edit holds the look the clip started with (P313: a new clip's
//     `Look::defaults`, the reveal on and the glass off). No control sets the
//     glass: the development hook `setGlass` changes the edit as a review
//     change does.
//  5. One export, with the glass on, passes the verifier's 11 checks.

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { type BrowserContext, expect, type Page, test } from "@playwright/test";

import { messages } from "../src/copy/messages";
import type { EventKind, TimeMap } from "../src/gen/domain";
import { exportTo, keptSpans, outDurationMs, programAt, referenceOf, timeMapOf } from "./helpers/cuts";
import { expectAllChecks, genFixture, opfsList, patient, readIndexedDb, verifyMp4 } from "./helpers/fixtures";
import { openClipSignedIn } from "./helpers/long-windows";
import { LOOK_PLAN_ANSWER, PLAN_ANSWER } from "./helpers/plan-fixtures";
import { storedPath } from "./helpers/vision";

const CLIP = genFixture("speech/speech_60s_portrait.mp4");

/** The solid panel's and the glass panel's opacity as a colour's byte (`CARD_ALPHA` 0.82, `GLASS_ALPHA` 0.38). */
const SOLID = 209;
const GLASS = 97;

type Card = "list_builder" | "number_moment" | "quote_card" | "versus";

/** Each card kind of the fake's plan: its name in the list, and a text only its card draws. */
const CARDS: readonly { kind: Card; name: string; text: string }[] = [
  { kind: "list_builder", name: "List", text: "If a caption is wrong" },
  { kind: "number_moment", name: "Number", text: "editing by hand" },
  { kind: "quote_card", name: "Quote", text: "“" },
  { kind: "versus", name: "Versus", text: "VS" },
];

/** The dev hooks this spec reads (`web/src/ui/dev-hooks.ts`). */
type Hooks = {
  flags(): { finished_look: boolean };
  frameList(at: number): Promise<unknown>;
  setGlass(on: boolean): Promise<void>;
};

/** A display list as the worker writes it: each command under its own name. */
type Cmd = Record<string, Record<string, unknown> | undefined>;
type List = { cmds: Cmd[] };

async function frameList(page: Page, at: number): Promise<List> {
  const list = await page.evaluate((t) => (window as unknown as { __offcutDev: Hooks }).__offcutDev.frameList(t), at);
  if (list === null) {
    throw new Error(`no display list at ${String(at)} ms`);
  }
  return list as List;
}

async function setGlass(page: Page, on: boolean): Promise<void> {
  await page.evaluate((glass) => (window as unknown as { __offcutDev: Hooks }).__offcutDev.setGlass(glass), on);
}

const namesOf = (list: List): string[] => list.cmds.map((cmd) => Object.keys(cmd)[0] ?? "");
const textsOf = (list: List): string[] => list.cmds.flatMap((cmd) => (cmd.GlyphRun === undefined ? [] : [String(cmd.GlyphRun.text)]));
/** The opacity bytes of the list's rounded rectangles: a card's panel is one of them. */
const panelAlphas = (list: List): number[] =>
  list.cmds.flatMap((cmd) => {
    const rect = cmd.FillRect;
    return rect === undefined || Number(rect.radius) <= 0 ? [] : [Number((rect.color as { a: number }).a)];
  });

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

test.describe.serial("the four cards on dist-look", () => {
  test.setTimeout(patient(900_000));

  const scratch = mkdtempSync(path.join(tmpdir(), "offcut-look-cards-"));
  let context: BrowserContext;
  let page: Page;
  let map: TimeMap;
  /** Each kind's time: the program time at which the last word of its item starts (its card is up, and held). */
  const at = new Map<EventKind, number>();

  test.beforeAll(async ({ browser }) => {
    context = await browser.newContext({ acceptDownloads: true });
    page = await context.newPage();
    await openClipSignedIn(page, CLIP, { plan: "creator", fakePlan: { response: PLAN_ANSWER, lookResponse: LOOK_PLAN_ANSWER } });
    // The vision pass is over and the scene on screen is built with what it stored: no scene is built under the reads below.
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
    const [clipId] = await opfsList(page, "clips");
    const words = await storedWords(page, clipId ?? "");
    for (const item of LOOK_PLAN_ANSWER.plan.items) {
      const last = words[item.anchors.end - 1];
      const when = last === undefined ? null : programAt(map, last.start_ms);
      if (CARDS.some((card) => card.kind === item.kind)) {
        expect(when, `${item.kind}: its last word plays in the program`).not.toBeNull();
        at.set(item.kind, when ?? 0);
      }
    }
    expect([...at.keys()].sort()).toEqual(CARDS.map((card) => card.kind).sort());
  });

  test.afterAll(async () => {
    await context.close();
    rmSync(scratch, { recursive: true, force: true });
  });

  const timeOf = (kind: Card): number => at.get(kind) ?? 0;
  const row = (kind: Card) => page.getByTestId("plan-items").locator(`li[data-kind="${kind}"]`);
  const shown = async (card: (typeof CARDS)[number]): Promise<boolean> => textsOf(await frameList(page, timeOf(card.kind))).includes(card.text);

  test("the visuals list names the four kinds", async () => {
    await page.getByRole("tab", { name: messages.panel.visuals }).click();
    for (const card of CARDS) {
      await expect(row(card.kind), card.kind).toHaveCount(1);
      await expect(row(card.kind)).toContainText(card.name);
      await expect(row(card.kind).getByRole("switch")).toHaveAttribute("aria-checked", "true");
    }
  });

  test("the display list at each kind's time holds its card", async () => {
    for (const card of CARDS) {
      const list = await frameList(page, timeOf(card.kind));
      expect(textsOf(list), `${card.kind} at ${String(timeOf(card.kind))} ms`).toContain(card.text);
      expect(panelAlphas(list), `${card.kind}: the solid panel`).toContain(SOLID);
      // A new clip's look (P313): no glass, and no frost at a card's time.
      expect(namesOf(list)).not.toContain("Frost");
    }
    // Before the first card and after the last one's fade: none of their texts.
    const first = Math.min(...CARDS.map((card) => timeOf(card.kind)));
    for (const t of [Math.max(0, first - 3_000), outDurationMs(map) - 34]) {
      const texts = textsOf(await frameList(page, t));
      for (const card of CARDS) {
        expect(texts, `${card.kind} at ${String(t)} ms`).not.toContain(card.text);
      }
    }
  });

  test("a kind switched off is gone, and back on undo", async () => {
    for (const card of CARDS) {
      const others = CARDS.filter((other) => other.kind !== card.kind);
      const toggle = row(card.kind).getByRole("switch");
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-checked", "false");
      await expect.poll(() => shown(card), { timeout: 30_000, message: `${card.kind} switched off` }).toBe(false);
      // The other three are where they were.
      for (const other of others) {
        expect(await shown(other), `${other.kind} with ${card.kind} off`).toBe(true);
      }
      await page.evaluate(() => {
        (document.activeElement as HTMLElement | null)?.blur();
      });
      await page.keyboard.press("ControlOrMeta+z");
      await expect(toggle).toHaveAttribute("aria-checked", "true");
      await expect.poll(() => shown(card), { timeout: 30_000, message: `${card.kind} back on undo` }).toBe(true);
    }
  });

  test("with the look's glass a Single frame's card starts with a Frost, and without it the frame is the frame it was", async () => {
    const [clipId] = await opfsList(page, "clips");
    const editOf = async (): Promise<Record<string, unknown>> => ((await readIndexedDb(page, "edits", clipId ?? "")) as { value: { editState: Record<string, unknown> } }).value.editState;
    const before = new Map<Card, List>();
    for (const card of CARDS) {
      before.set(card.kind, await frameList(page, timeOf(card.kind)));
    }
    // P313: a new clip starts with `Look::defaults(false)`.
    const started = { progress_bar: false, reveal: true, glass: false };
    expect((await editOf()).look).toEqual(started);

    await setGlass(page, true);
    await expect.poll(async () => namesOf(await frameList(page, timeOf("list_builder"))).includes("Frost"), { timeout: 30_000 }).toBe(true);
    for (const card of CARDS) {
      const list = await frameList(page, timeOf(card.kind));
      const names = namesOf(list);
      // The reference clip is one Single shot: the list starts with its one video, and a frost may follow it.
      expect(names[0], card.kind).toBe("Video");
      const frost = names.indexOf("Frost");
      expect(frost, `${card.kind}: a frost`).toBeGreaterThan(0);
      // After the frost: the panel at the glass's strength (a layer first while the card fades), then its border.
      const after = list.cmds.slice(frost + 1).filter((cmd) => cmd.PushLayer === undefined);
      expect(Number((after[0]?.FillRect?.color as { a: number } | undefined)?.a), `${card.kind}: the glass panel`).toBe(GLASS);
      expect(after[0]?.FillRect?.rect, `${card.kind}: the frost is the panel's rectangle`).toEqual(list.cmds[frost]?.Frost?.rect);
      expect(Object.keys(after[1] ?? {})[0], `${card.kind}: the border`).toBe("FillPath");
      expect(textsOf(list)).toContain(card.text);
    }
    await expect.poll(async () => (await editOf()).look, { timeout: 30_000 }).toEqual({ ...started, glass: true });

    await setGlass(page, false);
    await expect.poll(async () => namesOf(await frameList(page, timeOf("list_builder"))).includes("Frost"), { timeout: 30_000 }).toBe(false);
    for (const card of CARDS) {
      expect(await frameList(page, timeOf(card.kind)), `${card.kind} without glass`).toEqual(before.get(card.kind));
    }
    await expect.poll(async () => (await editOf()).look, { timeout: 30_000 }).toEqual(started);
  });

  test("one export with the cards on glass passes the verifier's 11 checks", async () => {
    await setGlass(page, true);
    await expect.poll(async () => namesOf(await frameList(page, timeOf("list_builder"))).includes("Frost"), { timeout: 30_000 }).toBe(true);
    const now = await timeMapOf(page);
    const file = path.join(scratch, "cards.mp4");
    await exportTo(page, file);
    const reference = path.join(scratch, "cards-reference.mp4");
    referenceOf(CLIP, keptSpans(now), reference);
    const verdict = verifyMp4(file, "creator", outDurationMs(now), reference);
    process.stdout.write(`      look-cards: ${String(outDurationMs(now))} ms out; ${(verdict.output.match(/INFO 8:[^\n]*/g) ?? []).join("; ")}\n`);
    expectAllChecks(verdict);
  });
});
