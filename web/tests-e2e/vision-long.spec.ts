// V6.5 (P287; v6.5implementation D-641, D-644, D-647, §14): the long path with vision, on the
// vision build (dist-vision/; the `media-vision` project, a development machine only), the fake
// API. `long_12min.mp4` (the long test video: no face, no screen) and
// `vision/long_screen_window.mp4` (its sound under a screen with a speaker's window: every short
// is a Split). Every short is ready and framed, and its poster is drawn with its path; a reload
// while the shorts are prepared goes on and frames; shorts made without a path (as V6.4 made
// them) are upgraded quietly when their list is shown again, their posters change, and a short
// opened meanwhile pauses the upgrade; the first-run note shows on the long page and passes axe.

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { messages } from "../src/copy/messages";
import { axe, genFixture, patient } from "./helpers/fixtures";
import { SHORTS_12MIN_DRAFTS } from "./helpers/shorts";
import { ssim } from "./helpers/ssim";
import { allFramed, bandOf, framedShorts, HEIGHT, longStarted, opfsFile, posterRun, postersSettled, shortPath, shortRows, visionOff, WIDTH } from "./helpers/vision";

const scratch = mkdtempSync(path.join(tmpdir(), "offcut-vision-long-"));

test.afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

const VISION_URL = "http://localhost:4175";
const LIST_TIMEOUT_MS = patient(900_000);
const COUNT = SHORTS_12MIN_DRAFTS.length;
/** The recipe's window in `long_screen_window.mp4` (screen_window.mp4's), as shares of the frame. */
const WINDOW = { x: 936 / WIDTH, y: 516 / HEIGHT, w: 320 / WIDTH, h: 180 / HEIGHT };
/** The development hook `visionOff` keeps its word here (`frame-clip.ts` `VISION_OFF_KEY`). */
const VISION_OFF_KEY = "offcut.dev.visionOff";

const shortsPage = (page: Page) => page.getByTestId("shorts-page");
const cards = (page: Page) => page.getByTestId("short-card");

async function listReady(page: Page): Promise<void> {
  await expect(shortsPage(page)).toHaveAttribute("data-status", "shorts_ready", { timeout: LIST_TIMEOUT_MS });
  await expect(cards(page)).toHaveCount(COUNT);
  for (const card of await cards(page).all()) {
    await expect(card).toHaveAttribute("data-state", "ready");
  }
}

test("the long screen video: every short is ready and a Split with the recipe's window, and each poster is drawn with its path", async ({ browser }) => {
  test.setTimeout(LIST_TIMEOUT_MS * 2);
  const run = await posterRun(browser, VISION_URL, genFixture("vision/long_screen_window.mp4"), scratch, 0);
  process.stdout.write(
    `      the long screen video: ${run.shorts.map((s) => `${s.keys.map((key) => key.layout.kind).join("+")}${s.late ? " late" : ""}${s.posterAfterPath ? "" : ", POSTER BEFORE"}`).join("; ")}\n`,
  );
  expect(run.shorts).toHaveLength(COUNT);
  for (const [i, short] of run.shorts.entries()) {
    expect(short.keys.length, `short ${String(i)}`).toBeGreaterThan(0);
    for (const key of short.keys) {
      if (key.layout.kind !== "split") {
        throw new Error(`short ${String(i)}: a key is ${key.layout.kind}`);
      }
      const { bottom } = key.layout;
      expect(Math.abs(bottom.x - WINDOW.x), `short ${String(i)}`).toBeLessThanOrEqual(0.05);
      expect(Math.abs(bottom.y - WINDOW.y), `short ${String(i)}`).toBeLessThanOrEqual(0.05);
      expect(Math.abs(bottom.x + bottom.w - (WINDOW.x + WINDOW.w)), `short ${String(i)}`).toBeLessThanOrEqual(0.05);
      expect(Math.abs(bottom.y + bottom.h - (WINDOW.y + WINDOW.h)), `short ${String(i)}`).toBeLessThanOrEqual(0.05);
    }
    expect(short.posterAfterPath, `short ${String(i)}`).toBe(true);
  }
  // The opened short is framed by its path, and its poster is that picture (a Split) at its time.
  expect(run.framed).toBe(true);
  const similar = ssim(bandOf(run.poster, 45, 40, undefined, 0.05), bandOf(run.preview, 45, 40, undefined, 0.05));
  process.stdout.write(`      the long screen video: the poster against the framed preview at ${String(run.atMs)} ms: SSIM ${similar.toFixed(4)}\n`);
  expect(similar).toBeGreaterThanOrEqual(0.9);
});

test("long_12min.mp4 reloaded while its shorts are prepared goes on without the file: every short is ready and framed", async ({ page }) => {
  test.setTimeout(LIST_TIMEOUT_MS * 2);
  await longStarted(page, genFixture("long_12min.mp4"));
  // Reloaded while the first short is being prepared.
  await page.waitForFunction(() => document.querySelector('[data-testid="shorts-page"]')?.getAttribute("data-status") === "preparing_shorts", undefined, {
    polling: "raf",
    timeout: LIST_TIMEOUT_MS,
  });
  await expect(cards(page).first()).toHaveAttribute("data-state", "preparing", { timeout: LIST_TIMEOUT_MS });
  await page.reload();
  await listReady(page);
  await expect(page.getByTestId("source-awaiting-file")).toHaveCount(0);
  // Framed, each: the shorts prepared before the reload and those prepared after it.
  await allFramed(page);
  await postersSettled(page);
  const shorts = await framedShorts(page);
  process.stdout.write(`      reloaded while preparing: ${shorts.map((s) => `${String(s.keys.length)} keys${s.late ? " late" : ""}`).join("; ")}\n`);
  expect(shorts).toHaveLength(COUNT);
  for (const [i, short] of shorts.entries()) {
    expect(short.keys.length, `short ${String(i)}`).toBeGreaterThan(0);
    expect(short.posterAfterPath, `short ${String(i)}`).toBe(true);
  }
});

test("shorts made without a path are upgraded when their list is shown again: framed, their posters changed; a short opened meanwhile pauses it", async ({ page }) => {
  test.setTimeout(LIST_TIMEOUT_MS * 2);
  // As V6.4 made them: the whole job with the pass off.
  await longStarted(page, genFixture("vision/long_screen_window.mp4"), visionOff);
  await listReady(page);
  const rows = await shortRows(page);
  expect(rows).toHaveLength(COUNT);
  const framed = async (): Promise<number> => (await Promise.all(rows.map((row) => shortPath(page, row.clipId)))).filter((one) => one !== null).length;
  expect(await framed()).toBe(0);
  const old: string[] = [];
  for (const row of rows) {
    const file = path.join(scratch, `old-${String(row.shortId)}.jpg`);
    writeFileSync(file, (await opfsFile(page, row.posterPath ?? ""))?.bytes ?? Buffer.alloc(0));
    old.push(file);
  }

  // The pass on again, and the list shown again: the upgrade starts by itself.
  await page.evaluate((key) => {
    sessionStorage.removeItem(key);
  }, VISION_OFF_KEY);
  await page.reload();
  await listReady(page);

  // A short opened at once (the last of the list): while it is open, no short is framed.
  await cards(page).nth(COUNT - 1).getByTestId("short-open").click();
  await expect(page.getByTestId("preview-canvas")).toBeVisible({ timeout: patient(120_000) });
  const held = await framed();
  expect(held).toBeLessThan(COUNT);
  await page.waitForTimeout(8_000);
  expect(await framed()).toBe(held);

  // Back to the list: the upgrade goes on to the end.
  await page.getByTestId("shorts-back").click();
  await listReady(page);
  await allFramed(page, patient(600_000));
  await postersSettled(page);
  const shorts = await framedShorts(page);
  const changed: number[] = [];
  for (const [i, row] of rows.entries()) {
    const short = shorts[i];
    expect(short?.keys.length, `short ${String(i)}`).toBeGreaterThan(0);
    expect(short?.keys.every((key) => key.layout.kind === "split"), `short ${String(i)}`).toBe(true);
    expect(short?.posterAfterPath, `short ${String(i)}`).toBe(true);
    const now = path.join(scratch, `new-${String(row.shortId)}.jpg`);
    writeFileSync(now, (await opfsFile(page, row.posterPath ?? ""))?.bytes ?? Buffer.alloc(0));
    changed.push(ssim(bandOf(old[i] ?? "", 45, 40), bandOf(now, 45, 40)));
  }
  process.stdout.write(`      upgraded: ${String(held)} framed while a short was open; old poster against new ${changed.map((s) => s.toFixed(3)).join(", ")}\n`);
  // The old poster is the middle of the slide; the new one is the Split: another picture.
  for (const [i, score] of changed.entries()) {
    expect(score, `short ${String(i)}`).toBeLessThan(0.8);
  }
});

test("the first-run note shows on the long page while the face model's runtime is fetched the first time, and the page passes axe with it", async ({ page, context }) => {
  test.setTimeout(LIST_TIMEOUT_MS);
  // The runtime's files are held back, so the first fetch is in progress for as long as the case needs.
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await context.route("**/ort/**", async (route) => {
    await held;
    await route.continue();
  });
  await longStarted(page, genFixture("long_12min.mp4"));
  const note = page.getByTestId("vision-first-run");
  await expect(note).toHaveText(messages.long.vision.firstRun, { timeout: 60_000 });
  expect(await axe(page)).toEqual([]);
  // It goes when the files are in, and the job never waited for it.
  release();
  await expect(note).toHaveCount(0, { timeout: patient(120_000) });
  await listReady(page);
});
