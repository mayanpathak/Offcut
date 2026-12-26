// V6.10's proof that the flag off is today's page (v6.10implementation §15.1 points 6 and 8; P553): on a build where
// `brand_kit` is off, a long video taken from the drop to its list, a short of it opened and one kept, the Style tab,
// then the settings page, the account page and both legal documents: no form, no switch, no line beside Export, no
// row in the table of what leaves the device; no file of the brand is asked for; nothing is kept of it, no record and
// no folder; and nothing that is sent to a worker, so no scene and no export, names a brand. First run on V6.9's own
// build, which has no line of V6.10.

import { expect, type Page, test } from "@playwright/test";

import { ASSETS_STRUCTURE_VERSION, DB_NAME, SHORTS_STRUCTURE_VERSION } from "../src/persistence/schema";
import { dropFile, genFixture, opfsList, patient } from "./helpers/fixtures";
import { openLong, signedInCloud, sourceStoreAll } from "./helpers/long-windows";
import { SHORTS_12MIN, storedShorts } from "./helpers/shorts";

const LONG = genFixture("long_12min.mp4");

/** The files only the brand loads. `brand-store` is not one: every scene goes through it, flag or no flag (§6.1). */
const PARTS =
  /\/assets\/(BrandForm|BrandColorField|BrandLogoField|BrandSwitch|BrandNotes|BrandExportNote|BrandLegal|apply-brand|set-brand|brand-account|brand-colors|brand-logo-intake|brand-posters|brand-repo|brand|brand\.module)-[\w-]{8}\.(js|css)$/u;

/** Every element of the brand carries one of these in its test id. */
const BRAND_IDS = /^(brand-|use-my-brand|batch-logo)/u;

type Seen = { ids: string[]; named: string[]; scenes: number };

/** From before the page loads, on this page and after each navigation: every test id of the brand, and every message to a worker that names one. */
async function watchForBrand(page: Page): Promise<void> {
  await page.addInitScript((source) => {
    const ids = new RegExp(source, "u");
    const seen = JSON.parse(sessionStorage.getItem("brand-seen") ?? '{"ids":[],"named":[],"scenes":0}') as Seen;
    const keep = (): void => {
      sessionStorage.setItem("brand-seen", JSON.stringify(seen));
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
        if (/brand|logo/iu.test(key)) {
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
  }, BRAND_IDS.source);
}

const brandSeen = (page: Page): Promise<Seen> => page.evaluate(() => JSON.parse(sessionStorage.getItem("brand-seen") ?? "{}") as Seen);

test("with brand_kit off nothing of the brand is shown, asked for, stored or sent to a worker", async ({ page }) => {
  test.setTimeout(patient(600_000));
  const asked: string[] = [];
  page.context().on("request", (request) => asked.push(request.url()));
  await watchForBrand(page);
  await openLong(page, { ...signedInCloud(), shorts: { response: SHORTS_12MIN, allowance: { long_videos_remaining: 1, this_source_granted: false } } });

  // 1. The list, and one short kept, so that Free's line of the export bar is there: with no line of the brand.
  await dropFile(page, LONG);
  await expect(page.getByTestId("source-gate")).toHaveAttribute("data-reason", "ready", { timeout: 60_000 });
  await page.getByTestId("source-start").click();
  const cards = SHORTS_12MIN.plan.shorts.length;
  await expect(page.locator('[data-testid="short-card"][data-state="ready"]')).toHaveCount(cards, { timeout: patient(300_000) });
  await page.getByTestId("short-keep").first().click();
  await expect(page.getByTestId("shorts-export-free")).toBeVisible();
  await page.waitForTimeout(2_000);

  // 2. A short opened, and its Style tab: no form and no switch; Export has no line.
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
  const seen = await brandSeen(page);
  expect(seen.ids).toEqual([]);
  // Scenes were sent, and none named a brand, a logo or a switch.
  expect(seen.scenes).toBeGreaterThan(cards);
  expect(seen.named).toEqual([]);

  // 4. Nothing is kept: the database at V6.9's version (the list's; with B-roll in the build, the pictures'), no
  //    record, no mark on a row, no folder.
  const version = await page.evaluate(async (name) => (await indexedDB.databases()).find((db) => db.name === name)?.version, DB_NAME);
  expect([SHORTS_STRUCTURE_VERSION, ASSETS_STRUCTURE_VERSION]).toContain(version);
  expect(((await sourceStoreAll(page, "meta", "keys")) as string[]).filter((key) => /brand/iu.test(String(key)))).toEqual([]);
  const rows = (await storedShorts(page)) as unknown as Record<string, unknown>[];
  expect(rows).toHaveLength(cards);
  expect(rows.filter((row) => "posterBrand" in row)).toEqual([]);
  const root = await opfsList(page, "");
  expect(root.length).toBeGreaterThan(0);
  expect(root).not.toContain("brand");

  // 5. No file of the brand was asked for, on any of these pages.
  const scripts = asked.filter((url) => url.includes("/assets/"));
  expect(scripts.length).toBeGreaterThan(0);
  expect(scripts.filter((url) => PARTS.test(url))).toEqual([]);
});
