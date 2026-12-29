// V6.11's proof that the flags off are today's page (v6.11implementation §15.1 points 6 to 8; P595): on a build where
// `new_background` and `words_behind` are off, a long video taken from the drop to its list, a short of it opened and one
// kept, the Style tab, then the settings page, the account page and both legal documents: no section, no line beside
// Export, no row in the table of what leaves the device; no file of the background, no wall and no cut-out tool is asked
// for; nothing is kept of it, no record and no folder; and nothing that is sent to a worker, so no scene and no export,
// names a baked file. It is run on the base's own build too, which has no line of V6.11.

import { expect, type Page, test } from "@playwright/test";

import { ASSETS_STRUCTURE_VERSION, DB_NAME, SHORTS_STRUCTURE_VERSION } from "../src/persistence/schema";
import { dropFile, genFixture, opfsList, patient, readIndexedDb } from "./helpers/fixtures";
import { openLong, signedInCloud, sourceStoreAll } from "./helpers/long-windows";
import { SHORTS_12MIN, storedShorts } from "./helpers/shorts";

const LONG = genFixture("long_12min.mp4");

/** The files only the new background loads. `background-store` is not one: the pipeline asks it what is shown, flag or no flag (§15.1). */
const PARTS =
  /\/assets\/((Background(Done|ExportNote|Legal|Panel|Run|Notes|Walls)|EmptyRoom|apply-background|still-background|save-empty-room|before-export|bake\.worker|fake-cutter|background\.module|background)-[\w-]{8}\.(js|css)$)|\/(walls|models\/cutout)/u;

/** Every element of it carries one of these in its test id. */
const ROOM_IDS = /^(background-|framing-locked)/u;

type Seen = { ids: string[]; named: string[]; scenes: number };

/** From before the page loads, on this page and after each navigation: every test id of the background, and every message to a worker that names a baked file. */
async function watchForRoom(page: Page): Promise<void> {
  await page.addInitScript((source) => {
    const ids = new RegExp(source, "u");
    const seen = JSON.parse(sessionStorage.getItem("room-seen") ?? '{"ids":[],"named":[],"scenes":0}') as Seen;
    const keep = (): void => {
      sessionStorage.setItem("room-seen", JSON.stringify(seen));
    };
    new MutationObserver(() => {
      for (const element of document.querySelectorAll("[data-testid]")) {
        const id = element.getAttribute("data-testid") ?? "";
        if (ids.test(id) && !seen.ids.includes(id)) {
          seen.ids.push(id);
          keep();
        }
      }
    }).observe(document, { childList: true, subtree: true });
    const look = (value: unknown, path: string, depth: number): void => {
      if (value === null || typeof value !== "object" || ArrayBuffer.isView(value) || value instanceof ArrayBuffer || depth > 8) {
        return;
      }
      if (Array.isArray(value)) {
        value.slice(0, 20).forEach((item) => {
          look(item, path, depth + 1);
        });
        return;
      }
      if (Object.getPrototypeOf(value) !== Object.prototype) {
        return;
      }
      for (const [key, inner] of Object.entries(value)) {
        if (key === "caption_position") {
          seen.scenes += 1;
        }
        if (/^(room|baked|matte|behind)$/iu.test(key)) {
          seen.named.push(`${path}.${key}`);
        }
        look(inner, `${path}.${key}`, depth + 1);
      }
    };
    type Post = (this: Worker, message: unknown, ...rest: unknown[]) => void;
    // eslint-disable-next-line @typescript-eslint/unbound-method -- called with its own worker below
    const post = Worker.prototype.postMessage as Post;
    Worker.prototype.postMessage = function (this: Worker, message: unknown, ...rest: unknown[]) {
      look(message, "", 0);
      keep();
      post.call(this, message, ...rest);
    } as typeof Worker.prototype.postMessage;
  }, ROOM_IDS.source);
}

const roomSeen = (page: Page): Promise<Seen> => page.evaluate(() => JSON.parse(sessionStorage.getItem("room-seen") ?? "{}") as Seen);

test("with both flags of V6.11 off nothing of the new background is shown, asked for, stored or sent to a worker", async ({ page }) => {
  test.setTimeout(patient(600_000));
  const asked: string[] = [];
  page.context().on("request", (request) => asked.push(request.url()));
  await watchForRoom(page);
  await openLong(page, { ...signedInCloud(), shorts: { response: SHORTS_12MIN, allowance: { long_videos_remaining: 1, this_source_granted: false } } });

  // 1. The list, and one short kept, so that Free's line of the export bar is there: with no line of the background.
  await dropFile(page, LONG);
  await expect(page.getByTestId("source-gate")).toHaveAttribute("data-reason", "ready", { timeout: 60_000 });
  await page.getByTestId("source-start").click();
  const cards = SHORTS_12MIN.plan.shorts.length;
  await expect(page.locator('[data-testid="short-card"][data-state="ready"]')).toHaveCount(cards, { timeout: patient(300_000) });
  await page.getByTestId("short-keep").first().click();
  await expect(page.getByTestId("shorts-export-free")).toBeVisible();
  await page.waitForTimeout(2_000);

  // 2. A short opened, and its Style tab: no section; Export has no line.
  await page.getByTestId("short-open").first().click();
  await expect(page.getByTestId("preview-canvas")).toBeVisible({ timeout: patient(120_000) });
  await page.getByRole("tab", { name: "Style" }).click();
  await expect(page.getByTestId("style-cards")).toBeVisible();
  await page.waitForTimeout(2_000);

  // 3. The other pages: settings (what leaves the device), the account, both legal documents.
  for (const path of ["/settings", "/account", "/legal/privacy", "/legal/terms"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(1_000);
  }
  const seen = await roomSeen(page);
  expect(seen.ids).toEqual([]);
  // Scenes were sent, and none named a baked file, a cutout or a title behind.
  expect(seen.scenes).toBeGreaterThan(cards);
  expect(seen.named).toEqual([]);

  // 4. Nothing is kept: the database at today's versions, no record of a room, no picture of a wall, no folder of either.
  const version = await page.evaluate(async (name) => (await indexedDB.databases()).find((db) => db.name === name)?.version, DB_NAME);
  expect([SHORTS_STRUCTURE_VERSION, ASSETS_STRUCTURE_VERSION]).toContain(version);
  expect(((await sourceStoreAll(page, "meta", "keys")) as string[]).filter((key) => /wall|room|cutout|background/iu.test(String(key)))).toEqual([]);
  const rows = await storedShorts(page);
  expect(rows).toHaveLength(cards);
  for (const { clipId } of rows) {
    expect(Object.keys((await readIndexedDb(page, "clips", clipId)) as object)).not.toContain("room");
    expect(await opfsList(page, `clips/${clipId}`)).not.toContain("room");
  }
  const root = await opfsList(page, "");
  expect(root.length).toBeGreaterThan(0);
  expect(root).not.toContain("walls");

  // 5. No file of it was asked for, on any of these pages.
  const scripts = asked.filter((url) => url.includes("/assets/"));
  expect(scripts.length).toBeGreaterThan(0);
  expect(asked.filter((url) => PARTS.test(url))).toEqual([]);
});
