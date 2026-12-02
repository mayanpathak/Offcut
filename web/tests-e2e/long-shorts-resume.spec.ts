// V6.4 (P267; v6.4implementation §14.3, D-582, D-584, D-600, D-601): a long
// video's Director stages survive a reload, on the flags-on build with
// `director` on (project `media-flags`). One job, reloaded in each stage in
// turn, to keep the suite short (A-44): in `directing` it directs again
// without the file, then asks for it to copy; in `copying_parts` it asks for
// the file and refuses another; in `preparing_shorts` it goes on at once from
// the first short not ready; with the list shown, the same list comes back,
// kept marks and all. And DC-24: the development hook `directorOff()` holds
// across a reload (a session key, A-12), so a job ends at `transcribed`.
// Every case runs on a development machine (none is @no-gpu): CI's flags-on
// build is a production build with V6.2's flags, without `director` or the
// development hooks (P268b). The fake API answers `/transcribe` from `helpers/long-windows.ts` and
// `/shorts` with three shorts of distinct passages (three, so the list is the
// Director's alone: S-10 tops a shorter list up to three); nothing reaches Groq or the AI.

import { expect, type Page, test } from "@playwright/test";

import { messages } from "../src/copy/messages";
import { axe, dropFile, genFixture, patient } from "./helpers/fixtures";
import { keptWindows, openLong, signedInCloud, sourceRecord } from "./helpers/long-windows";

const LONG = genFixture("long_12min.mp4");
const OTHER = genFixture("rej_too_long_91s.mp4");
const copy = messages.long;
/** From the drop to a list of three prepared shorts: the audio, the windows, the Director, the copies, three preparations. */
const LIST_TIMEOUT_MS = patient(600_000);
/** The fake Director's answer takes this long, so a reload finds the job in `directing`. */
const DIRECTOR_DELAY_MS = 8_000;

/**
 * Three shorts of distinct passages of loops 0 to 2 (16 sentences a loop),
 * which `validate_shorts` keeps, all three, on the 12-minute talk (checked
 * in Rust for B7's Q16; the first three of the long-to-shorts answer).
 */
const ANSWER = {
  plan: {
    format: 1,
    source: { kind: "model", provider: "deepseek", model: "deepseek-chat" },
    shorts: [
      {
        title: "The first thing I learned",
        style: "story",
        parts: [
          { sentences: { start: 0, end: 3 }, role: "hook" },
          { sentences: { start: 3, end: 6 }, role: "body" },
        ],
        why: "The opening and what it led to.",
      },
      {
        title: "Why it took so long",
        style: "listicle",
        parts: [
          { sentences: { start: 22, end: 24 }, role: "hook" },
          { sentences: { start: 24, end: 26 }, role: "payoff" },
        ],
        why: "A question answered in two steps.",
      },
      {
        title: "What changed at the end",
        style: "explainer",
        parts: [
          { sentences: { start: 42, end: 45 }, role: "hook" },
          { sentences: { start: 45, end: 48 }, role: "payoff" },
        ],
        why: "The turn of the talk and its result.",
      },
    ],
  },
  long_videos_remaining: null,
};

const shortsPage = (page: Page) => page.getByTestId("shorts-page");
const cards = (page: Page) => page.getByTestId("short-card");

/** Drops the 12-minute video and presses Start at the gate. */
async function start(page: Page): Promise<void> {
  await dropFile(page, LONG);
  await expect(page.getByTestId("source-gate")).toHaveAttribute("data-reason", "ready", { timeout: 60_000 });
  await page.getByTestId("source-start").click();
}

/** The page asks for the video again to copy the parts (D-582): the same file is needed. */
async function expectAskedForTheFile(page: Page): Promise<void> {
  const waiting = page.getByTestId("source-awaiting-file");
  await expect(waiting).toContainText(copy.awaitingFile, { timeout: LIST_TIMEOUT_MS });
  expect(await axe(page)).toEqual([]);
}

/** Resolves as soon as the shorts page shows `status`: polled each frame, so a short stage is not missed. */
async function whenStatus(page: Page, status: string): Promise<void> {
  await page.waitForFunction((s) => document.querySelector('[data-testid="shorts-page"]')?.getAttribute("data-status") === s, status, {
    polling: "raf",
    timeout: LIST_TIMEOUT_MS,
  });
}

test("one job, reloaded in directing, copying_parts, preparing_shorts and with the list shown", async ({ page }) => {
  test.setTimeout(LIST_TIMEOUT_MS * 2);
  const api = await openLong(page, { ...signedInCloud(), shorts: { response: ANSWER, delayMs: DIRECTOR_DELAY_MS } });
  await start(page);

  // 1. directing: the stored master is directed again without the file; copying then asks for it.
  await expect(page.getByTestId("source-directing")).toBeVisible({ timeout: LIST_TIMEOUT_MS });
  expect((await sourceRecord(page))?.stage).toBe("transcribed");
  await page.reload();
  await expectAskedForTheFile(page);
  expect((await sourceRecord(page))?.stage).toBe("directed");
  expect(api.shortsSources.length).toBeGreaterThanOrEqual(1);

  // 2. copying_parts: the same file copies; reloaded mid-copy, it asks again and refuses another file.
  await dropFile(page, LONG);
  await whenStatus(page, "copying_parts");
  await page.reload();
  expect((await sourceRecord(page))?.stage).toBe("directed");
  await expectAskedForTheFile(page);
  const waiting = page.getByTestId("source-awaiting-file");
  await dropFile(page, OTHER);
  await expect(waiting.getByRole("alert")).toHaveText(copy.differentFile, { timeout: 30_000 });
  expect(await axe(page)).toEqual([]);
  await dropFile(page, LONG);

  // 3. preparing_shorts: reloaded while the first short is prepared, it goes on at once, without the file.
  await whenStatus(page, "preparing_shorts");
  await expect(cards(page).first()).toHaveAttribute("data-state", "preparing", { timeout: LIST_TIMEOUT_MS });
  await page.reload();
  expect((await sourceRecord(page))?.stage).toBe("parts_copied");
  await expect(shortsPage(page)).toHaveAttribute("data-status", "shorts_ready", { timeout: LIST_TIMEOUT_MS });
  await expect(cards(page)).toHaveCount(ANSWER.plan.shorts.length);
  for (const card of await cards(page).all()) {
    await expect(card).toHaveAttribute("data-state", "ready");
  }
  await expect(page.getByTestId("source-awaiting-file")).toHaveCount(0);

  // 4. The list shown: the same list comes back, with its kept mark, and nothing is asked again.
  const titles = await cards(page).locator("h3").allInnerTexts();
  await cards(page).first().getByTestId("short-keep").click();
  await expect(cards(page).first().getByTestId("short-keep")).toBeChecked();
  const asked = api.shortsSources.length;
  await page.reload();
  await expect(shortsPage(page)).toHaveAttribute("data-status", "shorts_ready", { timeout: 30_000 });
  expect(await cards(page).locator("h3").allInnerTexts()).toEqual(titles);
  await expect(cards(page).first().getByTestId("short-keep")).toBeChecked();
  await expect(cards(page).nth(1).getByTestId("short-keep")).not.toBeChecked();
  expect(api.shortsSources.length).toBe(asked);
  expect((await sourceRecord(page))?.stage).toBe("shorts_ready");
  expect(await axe(page)).toEqual([]);
});

test("DC-24: directorOff() holds across a reload mid-job, so the job ends at transcribed and asks no Director", async ({ page }) => {
  const api = await openLong(page, { ...signedInCloud(1_500), shorts: { response: ANSWER } });
  await page.evaluate(() => (window as unknown as { __offcutDev: { directorOff(): Promise<void> } }).__offcutDev.directorOff());
  await start(page);
  await expect.poll(() => keptWindows(page), { timeout: LIST_TIMEOUT_MS }).toEqual(expect.arrayContaining([0, 1, 2]));
  await page.reload();
  // The page's memory is gone; the session's key is not.
  expect(await page.evaluate(() => sessionStorage.length)).toBeGreaterThan(0);
  await page.getByTestId("source-resume").click();
  await expect(page.getByTestId("source-transcript")).toBeVisible({ timeout: LIST_TIMEOUT_MS });
  expect((await sourceRecord(page))?.stage).toBe("transcribed");
  // A job started at the gate of a director build, held back by the hook only.
  await expect(page.getByTestId("source-make-shorts")).toBeVisible();
  expect(api.shortsSources).toEqual([]);
});
