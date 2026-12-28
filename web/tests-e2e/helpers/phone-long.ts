// App (docs/app P508, P509; §9.6, M6): the long video on a phone, as a person walks it: from its gate to the list, a short
// opened and brought back, the picker, the kept shorts one tap each. The answers are recorded (`shorts.ts`, `long-windows.ts`);
// the work on the phone is real.

import { expect as soon, type Locator, type Page } from "@playwright/test";

import { broll } from "../../src/copy/broll";
import { phoneWords } from "../../src/copy/phone-words";
import type { TranscribeResponse } from "../../src/gen/api";
import { type FakeApi, installFakeApi } from "./fake-api";
import { genFixture, patient, routeAssets } from "./fixtures";
import { signedInCloud } from "./long-windows";
import { tab } from "./phone-controls";
import { SHORTS_12MIN } from "./shorts";

const expect = soon.configure({ timeout: 20_000 });
const id = (page: Page, name: string): Locator => page.getByTestId(name);
/** What each screen is held to; the spec's own four checks. */
export type Holds = (screen: string) => Promise<void>;

export const LONG_VIDEO = genFixture("long_12min.mp4");

/** Home with a person who is signed in and has a long video left. `clip`: what is heard in a short one chosen later. */
export async function openForLong(page: Page, [width, height]: readonly [number, number], clip?: TranscribeResponse): Promise<FakeApi> {
  const cloud = signedInCloud();
  await page.setViewportSize({ width, height });
  await page.addInitScript(() => {
    window.__offcutDev ??= { phoneSeed: { inApp: true } } as unknown as NonNullable<Window["__offcutDev"]>;
  });
  const api = await installFakeApi(page, {
    ...cloud,
    ...(clip !== undefined && { transcribe: { ...cloud.transcribe, response: clip } }),
    meter: { requests: { used: 3, limit: 100 } },
    shorts: { response: SHORTS_12MIN, allowance: { long_videos_remaining: 1, this_source_granted: false } },
  });
  await routeAssets(page);
  await page.goto("/app");
  await expect(id(page, "phone-home")).toBeVisible({ timeout: 30_000 });
  return api;
}

/** Chosen on Home: its gate stands, with nothing in the way of Start. */
export async function toTheGate(page: Page): Promise<void> {
  await id(page, "choose-input").setInputFiles(LONG_VIDEO);
  await expect(id(page, "source-gate")).toHaveAttribute("data-reason", "ready", { timeout: 30_000 });
  await expect(page).toHaveURL(/\/app\/long$/);
}

/** The shorts can be opened: six of the recorded answer, or as many as were wished for. */
export async function listReady(page: Page, many = 6): Promise<void> {
  await expect(id(page, "shorts-page")).toHaveAttribute("data-status", "shorts_ready", { timeout: patient(300_000) });
  await expect(id(page, "short-card")).toHaveCount(many);
}

export async function openFirst(page: Page, n = 0): Promise<void> {
  await id(page, "short-open").nth(n).tap();
  await expect(id(page, "editor")).toBeVisible({ timeout: patient(60_000) });
  await expect(page).toHaveURL(/\/app$/);
}

const asked = (page: Page): Locator => page.locator('[data-testid="phone-ask"]:visible');

/** P508: one of its parts taken out; back, by Android and by the arrow, leads to the list without a question; it stays out. */
export async function partsAndBack(page: Page, holds: Holds): Promise<void> {
  await tab(page, "cuts");
  await expect(id(page, "part-row")).toHaveCount(2);
  await holds("a short's parts");
  await id(page, "part-remove").last().tap();
  await expect(id(page, "part-restore")).toHaveCount(1);
  await page.goBack();
  await expect(id(page, "shorts-page")).toBeVisible();
  await expect(asked(page)).toHaveCount(0);
  await openFirst(page);
  await tab(page, "cuts");
  await expect(id(page, "part-restore")).toHaveCount(1);
  await id(page, "part-restore").tap();
  await expect(id(page, "part-remove")).toHaveCount(2);
  await id(page, "shorts-back").tap();
  await expect(id(page, "shorts-page")).toBeVisible();
  await expect(asked(page)).toHaveCount(0);
}

/** The opening title's own row, which only a short out of a long video has (§9.4). */
export async function hookTitleRow(page: Page): Promise<void> {
  await tab(page, "visuals");
  const one = id(page, "plan-items").locator("li").first().getByRole("switch");
  await one.tap();
  await expect(one).toHaveAttribute("aria-checked", "false");
  await one.tap();
  await expect(one).toHaveAttribute("aria-checked", "true");
}

/** The arrow of one end, until the word shown is `word`. */
async function stepTo(page: Page, edge: "start" | "end", way: "earlier" | "later", word: string): Promise<void> {
  const shown = id(page, `broll-${edge}-word`);
  for (let i = 0; i < 40 && (await shown.innerText()) !== word; i += 1) await id(page, `broll-${edge}-${way}`).tap();
  await expect(shown).toHaveText(word);
}

/**
 * P508: B-roll where two parts meet. `last` ends the first part. A range over the join is shown on its longer side, at the
 * times its row says; `last` alone, which has no room on its side, is refused with the reason, and nothing changes.
 */
export async function brollAtTheJoin(page: Page, file: string, last: string): Promise<void> {
  await tab(page, "captions");
  const words = await page.locator("[data-word]").evaluateAll((all) => all.map((e) => e.textContent.trim()));
  const at = words.indexOf(last);
  expect(at, `the short says "${last}"`).toBeGreaterThan(4);
  await page.locator("[data-word]").nth(at - 4).tap();
  await id(page, "word-broll").tap();
  await id(page, "broll-choice-own").tap();
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), id(page, "asset-add").tap()]);
  await chooser.setFiles(file);
  await expect(id(page, "broll-timing")).toBeVisible({ timeout: 60_000 });
  await id(page, "broll-add").tap();
  await tab(page, "visuals");
  const when = id(page, "broll-when");
  const added = await when.innerText();
  await id(page, "broll-times").tap();
  await stepTo(page, "end", "earlier", last);
  // More of it is said after the join than before.
  for (let i = 0; i < 9; i += 1) await id(page, "broll-end-later").tap();
  await id(page, "broll-edit-done").tap();
  await expect(id(page, "broll-edit")).toHaveCount(0);
  await expect(when).not.toHaveText(added);
  const fitted = await when.innerText();
  await id(page, "broll-times").tap();
  await stepTo(page, "end", "earlier", last);
  await stepTo(page, "start", "later", last);
  await id(page, "broll-edit-done").tap();
  await expect(id(page, "broll-edit").getByTestId("broll-refused")).toHaveText(broll.noRoom.at_join);
  await page.goBack();
  await expect(id(page, "broll-edit")).toHaveCount(0);
  await expect(when).toHaveText(fitted);
}

/** The short's export has the same screen as any other; done, the list is one step back. */
export async function exportsAndReturns(page: Page): Promise<void> {
  await id(page, "export").tap();
  const screen = id(page, "phone-export");
  await expect(screen).toHaveAttribute("data-state", "ready", { timeout: patient(300_000) });
  await expect(id(page, "export-ready")).toHaveText(phoneWords.exporting.ready);
  const [file] = await Promise.all([page.waitForEvent("download"), id(page, "export-save").tap()]);
  expect(file.suggestedFilename()).toMatch(/^offcut-\d{8}-\d{4}\.mp4$/);
  await id(page, "export-finish").tap();
  await id(page, "shorts-back").tap();
  await expect(id(page, "shorts-page")).toBeVisible();
}

const card = (page: Page): Locator => id(page, "home-continue");

/** While it is being made: Home says so and takes no other video, and "Continue" leads back to it. */
export async function busyAtHome(page: Page, holds: Holds): Promise<void> {
  await page.goBack();
  await expect(id(page, "phone-home")).toBeVisible();
  await expect(card(page)).toBeVisible();
  await expect(id(page, "choose")).toBeDisabled();
  await expect(id(page, "record")).toBeDisabled();
  await holds("Home while a long video is at work");
  // A chooser that was already open brings its video too late: it is not taken.
  await id(page, "choose-input").setInputFiles(genFixture("speech/speech_60s_portrait.mp4"));
  await page.waitForTimeout(700);
  await expect(id(page, "phone-home")).toBeVisible();
  await expect(id(page, "intake-sheet")).toHaveCount(0);
  await card(page).tap();
  await expect(id(page, "phone-long")).toBeVisible();
}

/** "Tell us": the typed line fills the boxes. Three shorts are wished for. */
export async function tellsWhatItWants(page: Page, holds: Holds): Promise<void> {
  await id(page, "wish-way-tell").tap();
  await id(page, "wish-line").fill("3 shorts under 30 seconds from 2:10 to 9:00");
  await expect(id(page, "wish-from")).toHaveValue("2:10");
  await expect(id(page, "wish-to")).toHaveValue("9:00");
  await holds("the wish, told");
  await id(page, "wish-make").tap();
}

/** Two sentences of the transcript become a short, without the AI. */
export async function pickOne(page: Page, holds: Holds): Promise<void> {
  const before = await id(page, "short-card").count();
  await id(page, "more-pick").tap();
  await expect(id(page, "picker")).toBeVisible();
  await id(page, "picker-search").fill("workflow");
  await expect(id(page, "picker-places")).toBeVisible();
  await holds("the picker, searched");
  await id(page, "picker-search").fill("");
  for (const [at, which] of [[72, "first"], [79, "last"]] as const) {
    const row = page.locator(`[data-s="${String(at)}"]`);
    await row.scrollIntoViewIfNeeded();
    await row.tap();
    await row.locator("[data-w]")[which]().tap();
  }
  await expect(id(page, "picker-length")).toContainText(/\d/);
  await holds("the picker, chosen");
  await id(page, "picker-title").fill("Picked by hand");
  await id(page, "picker-make").tap();
  await expect(id(page, "short-card")).toHaveCount(before + 1, { timeout: patient(60_000) });
  await expect(id(page, "more-card").locator('[role="status"]')).toHaveCount(0, { timeout: patient(120_000) });
}

/** Two kept shorts: Free is asked once for both; one is saved, one shared and saved by nobody; the list is there again. */
export async function keptOnesOut(page: Page, holds: Holds): Promise<void> {
  await id(page, "short-keep").nth(0).tap();
  await id(page, "short-keep").nth(2).tap();
  await holds("the list with two kept");
  await id(page, "shorts-export-start").tap();
  await expect(asked(page)).toBeVisible();
  await holds("both are asked about");
  await id(page, "ask-yes").tap();
  const screen = id(page, "shorts-export");
  await expect(screen).toHaveAttribute("data-phase", "running");
  await holds("the kept ones at work");
  const ready = id(page, "kept-ready");
  await expect(ready).toHaveText(phoneWords.kept.ready(1, 2), { timeout: patient(240_000) });
  await holds("the first is ready");
  const [file] = await Promise.all([page.waitForEvent("download"), id(page, "shorts-export-download").tap()]);
  expect(file.suggestedFilename()).toMatch(/^offcut-\d{8}-\d{4}-1\.mp4$/);
  await expect(ready).toHaveText(phoneWords.kept.ready(2, 2), { timeout: patient(240_000) });
  await id(page, "kept-share").tap();
  const shared = await page.evaluate(() => (window as unknown as { e2eShared: string[] }).e2eShared);
  expect(shared).toEqual([expect.stringMatching(/^offcut-\d{8}-\d{4}-2\.mp4 video\/mp4 full$/)]);
  await id(page, "kept-next").tap();
  await expect(id(page, "kept-done")).toHaveText(phoneWords.kept.saved(2));
  await holds("both are out");
  await id(page, "shorts-export-close").tap();
  await expect(screen).toHaveCount(0);
  await expect(id(page, "kept-bar")).toContainText("1 export left");
}

/** A short clip after a list: Home has the clip's card, and it leads back to the clip. */
export async function thenAShortClip(page: Page, holds: Holds, shorts: number): Promise<void> {
  await id(page, "page-back").tap();
  await expect(id(page, "home-card")).toContainText(phoneWords.home.shorts(shorts));
  await holds("Home, with the list");
  await id(page, "choose-input").setInputFiles(genFixture("speech/speech_60s_portrait.mp4"));
  await expect(id(page, "editor").or(id(page, "clip-failed"))).toBeVisible({ timeout: patient(240_000) });
  await expect(id(page, "editor"), "the clip was processed").toBeVisible();
  await page.goBack();
  await expect(card(page)).toBeVisible();
  await holds("Home, with the clip after a list");
  await card(page).tap();
  await expect(id(page, "editor")).toBeVisible();
}
