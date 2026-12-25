// V6.9's proof that the flag off is today's page (v6.9implementation §14.1, §15.1 points 6 and 7; P449): on
// the flags build, where `shorts_control` is off, a long video taken from the drop to its list of shorts, then
// the settings page, the account page and both legal documents: no new request leaves (the request for shorts
// has today's body and no ask id; the month's meter is never read), no file of the control is asked for, no
// new row or line is shown on any page, the database opens at today's version, and nothing of a wish is kept
// on the device. The `media-flags` project, with a fake API of an older server (no meter).

import { expect, type Page, test } from "@playwright/test";

import { DB_NAME, SHORTS_STRUCTURE_VERSION } from "../src/persistence/schema";
import { dropFile, genFixture, patient } from "./helpers/fixtures";
import { openLong, signedInCloud } from "./helpers/long-windows";
import { SHORTS_12MIN, storedShorts } from "./helpers/shorts";

const LONG = genFixture("long_12min.mp4");
/** What today's request asks for: "Best moments, 8 shorts". */
const TODAY_WANT = 8;

/** The files only the control loads, each a file of its own in every build (reached only with the flag on). */
const PARTS =
  /\/assets\/(WishCard|WishCardSlot|MoreCard|TranscriptPicker|MeterLine|ControlLegal|ask-shorts|ask-more|pick-short|rules-plan|find-words|wish-text|wish-store|more-store|meter-store|read-meter|control)-[\w-]{8}\.(js|css)$/u;

/** Every element the control draws carries one of these beginnings in its test id. */
const CONTROL_IDS = /^(wish-|more-|picker|meter-line|gate-meter|list-note|short-picked|improve-hint|control-|account-requests|account-styling)/u;

/** From before the page loads: every test id of the control that is ever drawn, on this page and after each navigation. */
async function watchForControl(page: Page): Promise<void> {
  await page.addInitScript((source) => {
    const ids = new RegExp(source, "u");
    const seen = new Set<string>(JSON.parse(sessionStorage.getItem("control-seen") ?? "[]") as string[]);
    const look = (): void => {
      for (const element of document.querySelectorAll("[data-testid]")) {
        const id = element.getAttribute("data-testid") ?? "";
        if (ids.test(id) && !seen.has(id)) {
          seen.add(id);
          sessionStorage.setItem("control-seen", JSON.stringify([...seen]));
        }
      }
    };
    new MutationObserver(look).observe(document, { childList: true, subtree: true });
  }, CONTROL_IDS.source);
}

const controlSeen = (page: Page): Promise<string[]> => page.evaluate(() => JSON.parse(sessionStorage.getItem("control-seen") ?? "[]") as string[]);

function databaseVersion(page: Page): Promise<number | undefined> {
  return page.evaluate(async (name) => (await indexedDB.databases()).find((db) => db.name === name)?.version, DB_NAME);
}

test("with shorts_control off nothing of the control is asked for, shown or stored", async ({ page }) => {
  test.setTimeout(patient(1_800_000));
  const asked: string[] = [];
  page.context().on("request", (request) => asked.push(request.url()));
  await watchForControl(page);
  // Each window of the transcription waits a little, so the screens of the work are drawn, as a person meets them.
  const api = await openLong(page, { ...signedInCloud(1500), shorts: { response: SHORTS_12MIN, allowance: { long_videos_remaining: 1, this_source_granted: false } } });

  // 1. The gate says today's line on the month's long video, and the video goes on by itself to its list.
  await dropFile(page, LONG);
  await expect(page.getByTestId("source-gate")).toHaveAttribute("data-reason", "ready", { timeout: 60_000 });
  await expect(page.getByTestId("source-allowance")).toBeVisible();
  await page.getByTestId("source-start").click();
  await expect(page.getByTestId("shorts-page")).toHaveAttribute("data-status", "shorts_ready", { timeout: patient(1_500_000) });
  const cards = SHORTS_12MIN.plan.shorts.length;
  await expect(page.locator('[data-testid="short-card"][data-state="ready"]')).toHaveCount(cards, { timeout: patient(900_000) });
  // Time enough for a lazy part to come, were there one.
  await page.waitForTimeout(3_000);

  // 2. One request for shorts, with today's body: no wish, no ask id. The month's meter was never read.
  expect(api.shortsAsks).toEqual([{ ask: "", want: TODAY_WANT, wish: undefined }]);
  const sent = api.requests.filter((request) => request.path === "/shorts");
  expect(sent).toHaveLength(1);
  expect(Object.keys(sent[0]?.body as Record<string, unknown>).sort()).toEqual(["duration", "sentences", "want"]);
  expect(api.requests.filter((request) => request.path.startsWith("/ai/"))).toEqual([]);

  // 3. What is kept on the device is today's: the database at the list's version, rows with no mark of a request
  //    or of a pick, and nothing of a wish.
  expect(await databaseVersion(page)).toBe(SHORTS_STRUCTURE_VERSION);
  const rows = (await storedShorts(page)) as unknown as Record<string, unknown>[];
  expect(rows).toHaveLength(cards);
  expect(rows.filter((row) => "ask" in row || "picked" in row)).toEqual([]);
  // A wish is kept under `offcut.wish.<source id>` (`WISH_KEY` of `state/wish-store.ts`).
  const kept = await page.evaluate(() => Object.keys(localStorage));
  expect(kept.filter((key) => key.startsWith("offcut.wish."))).toEqual([]);

  // 4. A short opened: the button that styles it again says today's words, with no line under it.
  await page.getByTestId("short-open").first().click();
  await expect(page.getByTestId("preview-canvas")).toBeVisible({ timeout: patient(180_000) });
  await page.waitForTimeout(3_000);
  expect(await controlSeen(page)).toEqual([]);

  // 5. The other pages: settings (what leaves the device), the account, both legal documents.
  for (const path of ["/settings", "/account", "/legal/privacy", "/legal/terms"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 30_000 });
    if (path === "/account") {
      await expect(page.getByTestId("account-plan")).toBeVisible({ timeout: 30_000 });
    }
    await page.waitForTimeout(1_500);
    expect(await controlSeen(page), path).toEqual([]);
  }
  expect(api.requests.filter((request) => request.path.startsWith("/ai/"))).toEqual([]);
  expect(await databaseVersion(page)).toBe(SHORTS_STRUCTURE_VERSION);

  // 6. No file of the control was asked for, on any of these pages.
  const scripts = asked.filter((url) => url.includes("/assets/"));
  expect(scripts.length).toBeGreaterThan(0);
  expect(scripts.filter((url) => PARTS.test(url))).toEqual([]);
});
