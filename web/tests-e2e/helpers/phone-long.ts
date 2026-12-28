// App (docs/app P508, P509; §9.6, M6): the long video on a phone, as a person walks it: from its gate to the list, a short
// opened and brought back, the picker, the kept shorts one tap each. The answers are recorded (`shorts.ts`, `long-windows.ts`);
// the work on the phone is real.

import { expect as soon, type Locator, type Page } from "@playwright/test";

import { broll } from "../../src/copy/broll";
import { phoneWords } from "../../src/copy/phone-words";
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

/** Home with a person who is signed in and has a long video left. */
export async function openForLong(page: Page, [width, height]: readonly [number, number]): Promise<FakeApi> {
  await page.setViewportSize({ width, height });
  await page.addInitScript(() => {
    window.__offcutDev ??= { phoneSeed: { inApp: true } } as unknown as NonNullable<Window["__offcutDev"]>;
  });
  const api = await installFakeApi(page, {
    ...signedInCloud(),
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

/** From Start to six shorts that can be opened. */
export async function listReady(page: Page): Promise<void> {
  await expect(id(page, "shorts-page")).toHaveAttribute("data-status", "shorts_ready", { timeout: patient(300_000) });
  await expect(id(page, "short-card")).toHaveCount(6);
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
