// V6.7 part T (v6.7implementation §13, D-765, DC-39): the 14 December findings, one case per fix, on
// `dist-look` (project `media-look`; part T is not behind `music`). Run once, in P362, with the look suite.
//
// F1 (P355): "Export all" sent shorts out letterboxed: a short whose framing the list had not stored yet
// went out with no path. Here two shorts of the long test video are left with no stored path (their
// `frame.json` removed once the list is ready and framed: the state of a list framed late), kept and
// exported by "Export kept shorts". Each is read whole by its export: its path is stored and finished.
// The batch lets go of its last short when it ends, so the scene is read when that short is opened
// again (the F8a case): it holds the stored path. Without P355 neither has a path after the batch.
//
// F8a (P358): a short with the look opens on its first word. The last short exported is opened: its
// first word starts within `OPEN_LEAD_MAX` of the program's start, by its own map and transcript.
//
// On the reference clip with the fake's catalog-4 plan (its item 0 a hook title):
// F8b (P359b): the hook title has its dark panel (black at `PANEL_ALPHA`), drawn before the title's text.
// F6 (P360): Silk's lines are outlined in their own fill (`SILK_BODY_STROKE`).
// F3 (P361): a clip whose stored `text.json` says the source's subtitles start at 0.9 of its height is
// drawn cut above them: the preview's picture changes when the file is there and the scene set again,
// and is the first picture again once it is gone. No test fixture has burnt-in subtitles: the file is
// written as the vision pass would write it.
//
// F2 and F5 have no fixture (a two-person source; Devanagari speech): measured on the founder's
// sources in their entries. F7 (P362) is a rule of the transcript's numbers, proven by its tests; no
// fixture says a number split with no comma.
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { type BrowserContext, expect, type Page, test } from "@playwright/test";

import { messages } from "../src/copy/messages";
import { shortsCopy } from "../src/copy/shorts";
import type { TimeMap } from "../src/gen/domain";
import { programAt } from "./helpers/cuts";
import { genFixture, opfsList, patient, readIndexedDb } from "./helpers/fixtures";
import { openClipSignedIn } from "./helpers/long-windows";
import { LOOK_PLAN_ANSWER, PLAN_ANSWER } from "./helpers/plan-fixtures";
import { readySnapshots } from "./helpers/shorts";
import { allFramed, longStarted, shortPath, shortRows, storedPath } from "./helpers/vision";

const LONG = genFixture("long_12min.mp4");
const CLIP = genFixture("speech/speech_60s_portrait.mp4");
const scratch = mkdtempSync(path.join(tmpdir(), "offcut-look-findings-"));

/** P358: a short's first word starts at most this far into its program (`OPEN_LEAD_MAX`, timemap.rs). */
const OPEN_LEAD_MAX = 150;
/** P359b: the hook title's panel, black at this alpha (`PANEL_ALPHA`, hook_title.rs). */
const PANEL_ALPHA = 179;
/** P360: the width of the outline round each line of Silk (`SILK_BODY_STROKE`). */
const SILK_BODY_STROKE = 3;
/** Silk's two faces: Inter 400 is key 10 of the font set, the script face key 9 (as `look-captions`). */
const SILK_FONTS = [10, 9];

/** A display list as the worker writes it: each command under its own name. */
type Cmd = Record<string, Record<string, unknown> | undefined>;
type List = { cmds: Cmd[] };
type Rgba = { r: number; g: number; b: number; a: number };
/** The dev hooks this spec reads (`web/src/ui/dev-hooks.ts`). */
type Hooks = {
  flags(): { finished_look: boolean };
  frameList(at: number): Promise<unknown>;
  setGlass(on: boolean): Promise<void>;
  timeMap(): TimeMap | null;
  visionStored(id: string): Promise<{ stored: { keys: unknown[] } | null; scene: unknown[] }>;
};
type Words = { text: string; start_ms: number }[];

/** The words of a clip's stored transcript, whichever member of the record holds them. */
async function storedWords(page: Page, clipId: string): Promise<Words> {
  const record = (await readIndexedDb(page, "transcripts", clipId)) as { value?: Record<string, unknown> } | undefined;
  const value = record?.value ?? {};
  const holder = "words" in value ? value : ((Object.values(value).find((member) => typeof member === "object" && member !== null && "words" in member) as Record<string, unknown> | undefined) ?? {});
  if (!Array.isArray(holder.words) || holder.words.length === 0) {
    throw new Error(`clip ${clipId} has no stored transcript`);
  }
  return holder.words as Words;
}

async function frameList(page: Page, at: number): Promise<List> {
  const list = await page.evaluate((t) => (window as unknown as { __offcutDev: Hooks }).__offcutDev.frameList(t), at);
  if (list === null) {
    throw new Error(`no display list at ${String(at)} ms`);
  }
  return list as List;
}

const plain = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]/g, "");

test.afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

test.describe.serial("the long test video's shorts", () => {
  let context: BrowserContext;
  let page: Page;
  let lastClip = "";

  test.beforeAll(async ({ browser }) => {
    context = await browser.newContext({ acceptDownloads: true });
    page = await context.newPage();
  });

  test.afterAll(async () => {
    await context.close();
  });

  test("F1 (P355): \"Export all\" reads the framing of a short with no stored path before it is drawn", async () => {
    test.setTimeout(patient(1_500_000));
    await longStarted(page, LONG);
    await expect(page.getByTestId("shorts-page")).toHaveAttribute("data-status", "shorts_ready", { timeout: patient(900_000) });
    await allFramed(page);
    const rows = (await shortRows(page)).slice(0, 2);
    expect(rows).toHaveLength(2);
    // The list framed late: these two shorts have no stored path when the batch starts.
    for (const row of rows) {
      await page.evaluate(async (clipId) => {
        const clips = await (await navigator.storage.getDirectory()).getDirectoryHandle("clips");
        await (await clips.getDirectoryHandle(clipId)).removeEntry("frame.json");
      }, row.clipId);
      expect(await shortPath(page, row.clipId), `short ${String(row.shortId)} has no path`).toBeNull();
    }
    const cards = page.getByTestId("short-card");
    for (const row of rows) {
      await cards.and(page.locator(`[data-short="${String(row.shortId)}"]`)).getByTestId("short-keep").click();
    }
    await page.getByTestId("shorts-export-start").click();
    const confirm = page.getByTestId("shorts-export-confirm");
    await expect(confirm).toBeVisible();
    await confirm.getByRole("button", { name: messages.export.lastFree.go }).click();
    for (const n of [1, 2]) {
      const button = page.getByTestId("shorts-export-download");
      await expect(button).toHaveText(shortsCopy.export.download(n, 2), { timeout: patient(300_000) });
      const arriving = page.waitForEvent("download");
      await button.click();
      const file = path.join(scratch, `f1-${String(n)}.mp4`);
      await (await arriving).saveAs(file);
      expect(statSync(file).size, `file ${String(n)}`).toBeGreaterThan(0);
    }
    await expect(page.getByTestId("shorts-export")).toHaveAttribute("data-phase", "done", { timeout: patient(300_000) });
    for (const row of rows) {
      const stored = await shortPath(page, row.clipId);
      expect(stored, `short ${String(row.shortId)} was read by its export`).not.toBeNull();
      expect(stored?.finished, `short ${String(row.shortId)} was read whole`).toBe(true);
    }
    // The batch lets go of its last short when it ends (`backToShorts`): what its export drew is
    // read when it is opened again, in the next case.
    lastClip = rows.at(-1)?.clipId ?? "";
  });

  test("F8a (P358): a short with the look opens on its first word", async () => {
    test.setTimeout(patient(300_000));
    const row = (await shortRows(page)).find((one) => one.clipId === lastClip);
    expect(row, "the last short exported").toBeDefined();
    const shortId = String(row?.shortId);
    const before = (await readySnapshots(page)).filter((s) => s.clipId === lastClip).length;
    await page.locator(`[data-testid="short-card"][data-short="${shortId}"]`).getByTestId("short-open").click();
    await expect.poll(async () => (await readySnapshots(page)).filter((s) => s.clipId === lastClip).length, { timeout: patient(120_000) }).toBeGreaterThan(before);
    // F1 (P355): the short opened again is drawn with the path its export stored.
    await expect
      .poll(
        async () => {
          const seen = await page.evaluate(async (clipId) => (window as unknown as { __offcutDev: Hooks }).__offcutDev.visionStored(clipId), lastClip);
          return seen.stored !== null && JSON.stringify(seen.scene) === JSON.stringify(seen.stored.keys);
        },
        { timeout: 60_000, message: "the short is drawn with its stored path" },
      )
      .toBe(true);
    const map = (await readySnapshots(page)).filter((s) => s.clipId === lastClip).at(-1)?.timeMap;
    expect(map, "the short's map").toBeDefined();
    const words = await storedWords(page, lastClip);
    // The first word the program plays, and where in the program it starts.
    const starts = words.map((word) => (map === undefined ? null : programAt(map, word.start_ms))).filter((at): at is number => at !== null);
    expect(starts.length, "the program plays the short's words").toBeGreaterThan(0);
    const first = Math.min(...starts);
    process.stdout.write(`      look-findings F8a: short ${shortId} speaks at ${first.toFixed(0)} ms\n`);
    expect(first, `short ${shortId}: its first word`).toBeLessThanOrEqual(OPEN_LEAD_MAX);
  });
});

test.describe.serial("the reference clip with the look's plan", () => {
  test.setTimeout(patient(600_000));
  let context: BrowserContext;
  let page: Page;
  let clipId = "";

  const cards = () => page.getByTestId("style-cards");
  const card = (name: string) => cards().locator("button", { has: page.locator("span", { hasText: new RegExp(`^${name}$`) }) });
  const styleOf = async (): Promise<unknown> => ((await readIndexedDb(page, "edits", clipId)) as { value: { editState: { style: unknown } } }).value.editState.style;

  test.beforeAll(async ({ browser }) => {
    context = await browser.newContext();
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
    [clipId = ""] = await opfsList(page, "clips");
  });

  test.afterAll(async () => {
    await context.close();
  });

  test("F8b (P359b): the hook title is drawn on its dark panel", async () => {
    const hook = plain(LOOK_PLAN_ANSWER.plan.extras.hook ?? "");
    expect(hook, "the plan has a hook").not.toBe("");
    // Half a second in: the title has entered, and no caption shows under it (D-484).
    const list = await frameList(page, 500);
    const panelAt = list.cmds.findIndex((cmd) => {
      const color = cmd.FillRect?.color as Rgba | undefined;
      return color !== undefined && color.r === 0 && color.g === 0 && color.b === 0 && color.a === PANEL_ALPHA;
    });
    expect(panelAt, "the panel").toBeGreaterThanOrEqual(0);
    const titleAt = list.cmds.flatMap((cmd, i) => {
      const text = cmd.GlyphRun === undefined ? "" : plain(String(cmd.GlyphRun.text));
      return text !== "" && hook.includes(text) ? [i] : [];
    });
    expect(titleAt.length, "the title's text").toBeGreaterThan(0);
    expect(Math.min(...titleAt), "the panel is under the title").toBeGreaterThan(panelAt);
  });

  test("F6 (P360): each line of Silk is outlined in its own fill", async () => {
    await page.getByRole("tab", { name: messages.panel.style }).click();
    await expect(cards()).toBeVisible();
    await card(messages.look.styles.silk.name).click();
    await expect.poll(styleOf, { timeout: 30_000 }).toBe("silk");
    // A time well after the title, in the clip's speech: word 40 of the transcript.
    const words = await storedWords(page, clipId);
    const map = await page.evaluate(() => (window as unknown as { __offcutDev: Hooks }).__offcutDev.timeMap());
    expect(map, "the clip's map").not.toBeNull();
    const at = (map === null ? null : programAt(map, words[40]?.start_ms ?? -1)) ?? Number.NaN;
    expect(Number.isFinite(at), "word 40 is played").toBe(true);
    const silkRuns = async (): Promise<Record<string, unknown>[]> =>
      (await frameList(page, at + 100)).cmds.flatMap((cmd) => (cmd.GlyphRun !== undefined && SILK_FONTS.includes(Number(cmd.GlyphRun.font)) ? [cmd.GlyphRun] : []));
    await expect.poll(async () => (await silkRuns()).length, { timeout: 30_000 }).toBeGreaterThan(0);
    const outlined = (await silkRuns()).filter((run) => {
      const stroke = run.stroke as { width: number; color: Rgba } | null;
      const fill = run.fill as Rgba;
      return stroke !== null && stroke.width === SILK_BODY_STROKE && stroke.color.r === fill.r && stroke.color.g === fill.g && stroke.color.b === fill.b;
    });
    expect(outlined.length, "lines outlined in their fill").toBeGreaterThan(0);
    // Back to Clean, so the case after this one starts as the clip opened.
    await card(messages.style.clean).click();
    await expect.poll(styleOf, { timeout: 30_000 }).toBe("clean");
  });

  test("F3 (P361): a clip whose source has subtitles at its foot is drawn cut above them", async () => {
    const canvas = page.getByTestId("preview-canvas");
    await expect(canvas).toBeVisible();
    /** The scene set again, as any review change sets it: the glass on, then off as it was. */
    const setAgain = async (): Promise<void> => {
      await page.evaluate(async () => {
        const dev = (window as unknown as { __offcutDev: Hooks }).__offcutDev;
        await dev.setGlass(true);
        await dev.setGlass(false);
      });
    };
    /** The preview's picture once it holds still: the same twice in a row, a redraw after a change done. */
    const steady = async (): Promise<Buffer> => {
      let last = await canvas.screenshot();
      for (let i = 0; i < 20; i += 1) {
        await page.waitForTimeout(250);
        const now = await canvas.screenshot();
        if (now.equals(last)) return now;
        last = now;
      }
      throw new Error("the preview's picture does not hold still");
    };
    /** The clip's `text.json` as the vision pass writes it (`top`), or removed (`null`). */
    const textFile = async (top: number | null): Promise<void> => {
      await page.evaluate(
        async ({ id, at }) => {
          const clips = await (await navigator.storage.getDirectory()).getDirectoryHandle("clips");
          const dir = await clips.getDirectoryHandle(id);
          if (at === null) {
            await dir.removeEntry("text.json").catch(() => undefined);
            return;
          }
          const writable = await (await dir.getFileHandle("text.json", { create: true })).createWritable();
          await writable.write(JSON.stringify({ v: 1, top: at }));
          await writable.close();
        },
        { id: clipId, at: top },
      );
    };
    await textFile(null);
    await setAgain();
    const first = await steady();
    await textFile(0.9);
    await setAgain();
    await expect.poll(async () => (await canvas.screenshot()).equals(first), { timeout: 30_000, message: "the picture is cut above the subtitles" }).toBe(false);
    await textFile(null);
    await setAgain();
    await expect.poll(async () => (await canvas.screenshot()).equals(first), { timeout: 30_000, message: "the first picture again" }).toBe(true);
  });
});
