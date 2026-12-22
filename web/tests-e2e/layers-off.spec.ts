// V6.8's proof that the flags off are today's page (v6.8implementation §14.2, §15.1 line 6; P416): on the flags
// build, where `layers` and `stock_broll` are off, a clip taken through the clip page, its Visuals and Captions
// tabs, the settings page and both legal documents ask for no new file and no new address, open the database at
// no new version, make no new private folder, and show no new row. The `media-flags` project.

import { expect, type Page, test } from "@playwright/test";

import { broll } from "../src/copy/broll";
import { messages } from "../src/copy/messages";
import { ASSETS_STRUCTURE_VERSION, DB_NAME } from "../src/persistence/schema";
import { genFixture, opfsList, patient } from "./helpers/fixtures";
import { openClipSignedIn } from "./helpers/long-windows";

/** The parts V6.8 adds to the page that only `layers` loads, each a file of its own (`broll-store` is not one: Entry 446). */
const PARTS = /\/assets\/((AssetBox|BrollIdeas|BrollLegal|BrollNotes|BrollPicker|BrollRows|StockTab|asset\.worker|plan-broll|broll\.module)-[^/]+\.js|broll-[^/]+\.css)$/;

function databaseVersion(page: Page): Promise<number | undefined> {
  return page.evaluate(async (name) => (await indexedDB.databases()).find((db) => db.name === name)?.version, DB_NAME);
}

test("with layers off nothing of B-roll is asked for, shown, opened or stored", async ({ page }) => {
  test.setTimeout(patient(240_000));
  const asked: string[] = [];
  page.context().on("request", (request) => asked.push(request.url()));

  await openClipSignedIn(page, genFixture("speech/speech_60s_portrait.mp4"), { plan: "creator" });
  await expect(page.getByTestId("preview-canvas")).toBeVisible({ timeout: patient(120_000) });
  // Time enough for a lazy part to come, were there one.
  await page.waitForTimeout(3_000);

  await page.getByRole("tab", { name: messages.panel.visuals, exact: true }).click();
  await expect(page.getByTestId("broll-rows")).toHaveCount(0);
  await expect(page.getByTestId("broll-row")).toHaveCount(0);
  await expect(page.getByTestId("asset-box")).toHaveCount(0);

  await page.getByRole("tab", { name: messages.panel.captions, exact: true }).click();
  const word = page.getByTestId("caption-editor").locator('button[data-word="5"]');
  await word.scrollIntoViewIfNeeded();
  await word.hover();
  await page.getByRole("button", { name: messages.captions.wordMenu }).click();
  await expect(page.getByRole("menuitem").first()).toBeVisible();
  await expect(page.getByRole("menuitem", { name: broll.here })).toHaveCount(0);
  await page.keyboard.press("Escape");

  expect(await databaseVersion(page)).toBeLessThan(ASSETS_STRUCTURE_VERSION);
  expect(await opfsList(page, "")).not.toContain("assets");

  await page.goto("/settings");
  await expect(page.getByTestId("what-leaves")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(broll.leaves.searches.data, { exact: true })).toHaveCount(0);
  await expect(page.getByText(broll.leaves.names.data, { exact: true })).toHaveCount(0);
  for (const doc of ["privacy", "terms"]) {
    await page.goto(`/legal/${doc}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByTestId("broll-legal")).toHaveCount(0);
  }

  const scripts = asked.filter((url) => url.includes("/assets/"));
  expect(scripts.length).toBeGreaterThan(0);
  expect(scripts.filter((url) => PARTS.test(url))).toEqual([]);
  expect(asked.filter((url) => /\/broll\/|pixabay/i.test(url))).toEqual([]);
});
