// App (docs/app P481): the first path on a phone, as a person walks it: Home, a video chosen, the sign-in it asks for,
// the work, the five tabs, play, a word fixed, the export to "Your short is ready", Share and Save. `pnpm
// e2e:media:phone`, on dist-phone/ (real workers, the fake API with a recorded answer), on a development machine only.
//
// Every screen on the way is held to the four checks of `helpers/phone.ts`, and the checks to a screen that is wrong on
// purpose. Later batches add their steps here, each a small function with a name.

import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { phoneWords } from "../src/copy/phone-words";
import type { TranscribeResponse } from "../src/gen/api";
import { type FakeApi, type FakePlan, installFakeApi } from "./helpers/fake-api";
import { genFixture, patient, routeAssets } from "./helpers/fixtures";
import { faultsOf, SMALL_FOR_NOW } from "./helpers/phone";
import { addOwnFromWord, addStockWhileWatching, changeAndRemove, makeClips, onTheEndCard, standInForStock, standsWhere, timeIt } from "./helpers/phone-broll";
import { CONTROLS, tab, walkControls } from "./helpers/phone-controls";
import { brollAtTheJoin, busyAtHome, exportsAndReturns, hookTitleRow, keptOnesOut, listReady, openFirst, openForLong, partsAndBack, pickOne, tellsWhatItWants, thenAShortClip, toTheGate } from "./helpers/phone-long";
import { walkOneVideo, walkThreeMinutes } from "./helpers/phone-one-video";
import { aComputer, billing, noPriceInTheApp, openAt, PAYS, theAppOffAPhone } from "./helpers/phone-plans";
import { type Visit, walkClip, walkPages } from "./helpers/phone-states";
import { LOOK_PLAN_ANSWER, PLAN_ANSWER } from "./helpers/plan-fixtures";

const CLIP = genFixture("speech/speech_60s_portrait.mp4");
const ANSWER = JSON.parse(readFileSync(path.join(import.meta.dirname, "fixtures/cloud/speech_60s_portrait.json"), "utf8")) as TranscribeResponse;
const PLAN: FakePlan = { response: PLAN_ANSWER, lookResponse: LOOK_PLAN_ANSWER };
const SIZES = [[360, 740], [412, 915]] as const;
const TABS = ["style", "visuals", "framing", "cuts", "captions"] as const;

/** The app's page, as Android opens it. Nobody is signed in. */
async function openHome(page: Page, [width, height]: readonly [number, number], plan: FakePlan = PLAN): Promise<FakeApi> {
  await page.setViewportSize({ width, height });
  await page.addInitScript(() => {
    window.__offcutDev ??= { phoneSeed: { inApp: true } } as unknown as NonNullable<Window["__offcutDev"]>;
  });
  const api = await installFakeApi(page, { healthz: { cloudTranscribe: true }, transcribe: { response: ANSWER }, plan });
  await routeAssets(page);
  await page.goto("/app");
  await expect(page.getByTestId("phone-home")).toBeVisible({ timeout: 30_000 });
  return api;
}

/** The four checks, on what the screen shows now and, in a panel, farther down. `excused` gathers the known exceptions. */
async function holds(page: Page, screen: string, excused: Set<string>): Promise<void> {
  // What slides in has arrived.
  await page.waitForTimeout(450);
  const { excused: known, ...faults } = await faultsOf(page);
  known.forEach((one) => excused.add(one));
  expect.soft(faults, screen).toEqual({ wide: [], small: [], words: [], prices: [] });
}

/** A video from the gallery: signed out, the app asks for the sign-in and keeps the video. */
async function chooseVideo(page: Page): Promise<void> {
  await page.getByTestId("choose-input").setInputFiles(CLIP);
  await expect(page.getByTestId("phone-sign-in")).toBeVisible();
}

/** The address, then the mail's link, opened as another window of the same browser. */
async function signIn(page: Page, api: FakeApi): Promise<void> {
  await page.getByTestId("sign-in-email").fill("someone@example.com");
  await page.getByTestId("sign-in-send").click();
  await expect(page.getByTestId("sign-in-sent")).toBeVisible();
  const mail = await page.context().newPage();
  await installFakeApi(mail, { account: api.account });
  await mail.goto("/auth/callback?token=fake-good-link");
  await expect(page.getByTestId("phone-sign-in")).toBeHidden({ timeout: 30_000 });
  await mail.close();
  await page.bringToFront();
}

/** The same on a page with today's form: the link opens beside it, and the page asks when it comes to the front. */
async function signInHere(page: Page, api: FakeApi): Promise<void> {
  await page.getByTestId("sign-in-email").fill("someone@example.com");
  await page.getByRole("button", { name: "Send me a sign-in link" }).tap();
  await expect(page.getByTestId("sign-in-sent")).toBeVisible();
  const mail = await page.context().newPage();
  await installFakeApi(mail, { account: api.account });
  await mail.goto("/auth/callback?token=fake-good-link");
  await expect.poll(() => api.account.session !== null).toBe(true);
  await mail.close();
  await page.bringToFront();
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
}

async function waitForEditor(page: Page): Promise<void> {
  await expect(page.getByTestId("editor").or(page.getByTestId("clip-failed"))).toBeVisible({ timeout: patient(240_000) });
  await expect(page.getByTestId("editor"), "the clip was processed").toBeVisible();
}

const place = async (page: Page): Promise<number> => Number(await page.getByTestId("preview-scrub").getAttribute("aria-valuenow"));

/** Play at once, before the video is there; a tap on the video stops it. */
async function playsAndStops(page: Page): Promise<void> {
  await page.getByTestId("play").tap();
  await expect(page.getByTestId("play")).toHaveAccessibleName("Pause");
  await expect.poll(() => place(page), { timeout: 60_000 }).toBeGreaterThan(500);
  await page.getByTestId("phone-video").tap();
  await expect(page.getByTestId("play")).toHaveAccessibleName("Play");
  const at = await place(page);
  await page.getByTestId("step-forward").tap();
  await expect.poll(() => place(page)).toBeGreaterThan(at);
}

/** Typed letter by letter, as on the keyboard of a phone, on the word's own surface (P483). */
async function fixWord(page: Page, excused: Set<string>): Promise<void> {
  await page.locator('[data-word="1"]').first().tap();
  await expect(page.getByTestId("phone-word")).toBeVisible();
  await holds(page, "a word that is fixed", excused);
  await page.keyboard.press("Control+A");
  await page.keyboard.type("month", { delay: 30 });
  await page.getByTestId("word-done").tap();
  await expect(page.locator('[data-word="1"]').first()).toHaveText(/^month/);
  await expect(page.getByTestId("phone-word")).toHaveCount(0);
}

/** Share is Android's own: a stand-in writes down what it is given. */
async function standInForShare(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { e2eShared: string[] };
    w.e2eShared = [];
    Object.assign(navigator, {
      canShare: () => true,
      share: (data: ShareData) => {
        w.e2eShared.push(...(data.files ?? []).map((file) => `${file.name} ${file.type} ${file.size > 0 ? "full" : "empty"}`));
        return Promise.resolve();
      },
    });
  });
}

/** From Home to the account, a page of it, and back by the bar and by Android: the video and its edits are still there (P491). */
async function accountAndBack(page: Page, excused: Set<string>): Promise<void> {
  await page.getByTestId("home-account").tap();
  await expect(page.getByTestId("account-signed-in")).toBeVisible();
  await expect(page.getByTestId("account-exports")).toContainText("of 3 exports left");
  await holds(page, "the account", excused);
  await page.getByTestId("account-delete").tap();
  await expect(page.getByTestId("delete-dialog")).toBeVisible();
  await holds(page, "deleting asks first", excused);
  await page.goBack();
  await expect(page.getByTestId("delete-dialog")).toHaveCount(0);
  await page.getByRole("link", { name: "Terms" }).tap();
  await expect(page.getByTestId("phone-chrome")).toHaveText("Terms");
  await page.goBack();
  await expect(page.getByTestId("phone-account")).toBeVisible();
  await page.getByTestId("page-back").tap();
  await page.getByTestId("home-continue").tap();
  await expect(page.locator('[data-word="1"]').first()).toHaveText(/^month/);
}

async function exports(page: Page, excused: Set<string>): Promise<void> {
  const screen = page.getByTestId("phone-export");
  await page.getByTestId("export").tap();
  await expect(screen).toHaveAttribute("data-state", "working");
  await holds(page, "the export at work", excused);
  await expect(screen).toHaveAttribute("data-state", "ready", { timeout: patient(300_000) });
  await expect(page.getByTestId("export-ready")).toHaveText(phoneWords.exporting.ready);
  await holds(page, "the short is ready", excused);
}

async function sharesAndSaves(page: Page): Promise<void> {
  await page.getByTestId("export-share").tap();
  const shared = await page.evaluate(() => (window as unknown as { e2eShared: string[] }).e2eShared);
  expect(shared).toEqual([expect.stringMatching(/^offcut-\d{8}-\d{4}\.mp4 video\/mp4 full$/)]);
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByTestId("export-save").tap()]);
  expect(file.suggestedFilename()).toMatch(/^offcut-\d{8}-\d{4}\.mp4$/);
  await expect(page.getByTestId("export-save")).toBeDisabled();
}

for (const size of SIZES) {
  test(`from Home to a short in the gallery, ${size.join(" x ")}`, async ({ page }) => {
    test.setTimeout(patient(600_000));
    const excused = new Set<string>();
    const api = await openHome(page, size);
    await holds(page, "Home", excused);
    await chooseVideo(page);
    await holds(page, "the sign-in", excused);
    await signIn(page, api);
    await expect(page.getByTestId("processing")).toBeVisible({ timeout: 30_000 });
    await holds(page, "the work", excused);
    await waitForEditor(page);
    await playsAndStops(page);
    for (const tab of TABS) {
      await page.locator(`#phone-tab-${tab}`).tap();
      await holds(page, `the tab ${tab}`, excused);
      await page.locator("#phone-tab-panel").evaluate((panel) => { panel.lastElementChild?.scrollIntoView({ block: "end" }); });
      await holds(page, `the tab ${tab}, its end`, excused);
    }
    await page.locator("#phone-tab-panel").evaluate((panel) => { panel.scrollIntoView({ block: "start" }); });
    await fixWord(page, excused);
    await standInForShare(page);
    await exports(page, excused);
    await sharesAndSaves(page);
    await page.getByTestId("export-finish").tap();
    await expect(page.getByTestId("export-kept")).toBeVisible();
    await page.goBack();
    await expect(page.getByTestId("home-continue")).toBeVisible();
    await holds(page, "Home, with the video", excused);
    await accountAndBack(page, excused);
    expect([...excused].sort(), "an exception that is not met any more must go from the list").toEqual(SMALL_FOR_NOW.map(({ what }) => what).sort());
  });
}

/** M5: a picture over what is being said, from the button to the finished file, and each way to change one's mind. */
test("B-roll at the moment that is watched, timed, changed, removed, in the file", async ({ page }) => {
  test.setTimeout(patient(600_000));
  const folder = mkdtempSync(path.join(tmpdir(), "offcut-phone-broll-"));
  try {
    const clips = makeClips(folder);
    const none = new Set<string>();
    const api = await openHome(page, SIZES[0]);
    const asked = await standInForStock(page, clips);
    await chooseVideo(page);
    await signIn(page, api);
    await waitForEditor(page);
    // A step that cannot be taken says so, long before the test is out of time.
    page.setDefaultTimeout(20_000);
    await addStockWhileWatching(page, asked);
    await holds(page, "a B-roll's row", none);
    await timeIt(page);
    await addOwnFromWord(page, 60, clips.own);
    await changeAndRemove(page);
    const said = await page.getByTestId("broll-when").innerText();
    await onTheEndCard(page);
    await page.getByTestId("export").tap();
    await expect(page.getByTestId("phone-export")).toHaveAttribute("data-state", "working");
    await expect(page.getByTestId("broll-button"), "during an export").toBeDisabled();
    await expect(page.getByTestId("phone-export")).toHaveAttribute("data-state", "ready", { timeout: patient(300_000) });
    const [file] = await Promise.all([page.waitForEvent("download", { timeout: 60_000 }), page.getByTestId("export-save").tap()]);
    const saved = path.join(folder, "short.mp4");
    await file.saveAs(saved);
    standsWhere(saved, said);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

/** M4: the rows of §9 that exist by now, on a wide clip, at the smaller size. */
for (const [part, rows] of Object.entries(CONTROLS)) {
  test(`every control answers its first tap: ${part}`, async ({ page }) => {
    test.setTimeout(patient(300_000));
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    const api = await openHome(page, SIZES[0]);
    await page.getByTestId("choose-input").setInputFiles(genFixture("speech/speech_60s_landscape.mp4"));
    await expect(page.getByTestId("phone-sign-in")).toBeVisible();
    await signIn(page, api);
    await waitForEditor(page);
    expect(await walkControls(page, rows)).toEqual([]);
  });
}

/** M6, P509: the whole way of a long video, with every screen on it held to the four checks. */
test("a long video from Home to kept shorts in the gallery, one picked by hand, then a short clip", async ({ page }) => {
  test.setTimeout(patient(600_000));
  const none = new Set<string>();
  const held = (screen: string) => holds(page, screen, none);
  await openForLong(page, SIZES[0], ANSWER);
  page.setDefaultTimeout(20_000);
  await standInForShare(page);
  await toTheGate(page);
  await held("the gate");
  await page.getByTestId("source-start").tap();
  await expect(page.getByTestId("source-progress")).toBeVisible();
  await held("the long video at work");
  await busyAtHome(page, held);
  await tellsWhatItWants(page, held);
  await listReady(page, 3);
  await held("the list");
  await pickOne(page, held);
  await keptOnesOut(page, held);
  await thenAShortClip(page, held, 4);
});

/** M6, P508: one short of a long video's list, opened, changed, exported, and the list again each time. */
test("a short of a list: its parts, its title, a join, back without a question, its export", async ({ page }) => {
  test.setTimeout(patient(400_000));
  const folder = mkdtempSync(path.join(tmpdir(), "offcut-phone-short-"));
  try {
    await openForLong(page, SIZES[0]);
    page.setDefaultTimeout(20_000);
    await toTheGate(page);
    await page.getByTestId("source-start").tap();
    await listReady(page);
    await openFirst(page);
    await partsAndBack(page, (screen) => holds(page, screen, new Set()));
    await openFirst(page, 2);
    await hookTitleRow(page);
    await brollAtTheJoin(page, makeClips(folder).own, "laptop.");
    await exportsAndReturns(page);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

/** P518: a recording that stays one video; `PHONE_LOOKS` names a folder for the pictures a person looks at. */
SIZES.forEach(([width, height]) => {
  test(`one video at ${String(width)}: the choice, its work, the editor by itself, Home, and a page loaded again`, async ({ page }) => {
    test.setTimeout(patient(600_000));
    const folder = mkdtempSync(path.join(tmpdir(), "offcut-phone-one-"));
    const looks = process.env.PHONE_LOOKS;
    try {
      await page.setViewportSize({ width, height });
      page.setDefaultTimeout(20_000);
      await walkOneVideo(page, folder, (screen) => holds(page, screen, new Set()), async (name) => {
        if (looks !== undefined) await page.screenshot({ path: path.join(looks, `one-${name}-${String(width)}.png`) });
      });
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});

/** P525 (M8): the plan in sections, what can fail on the way, and the export of one video. */
test("three minutes as one video: a preparation that failed, a part without a plan, a new plan, the export", async ({ page }) => {
  test.setTimeout(patient(1_200_000));
  const folder = mkdtempSync(path.join(tmpdir(), "offcut-phone-three-"));
  const looks = process.env.PHONE_LOOKS;
  try {
    await page.setViewportSize({ width: 360, height: 740 });
    page.setDefaultTimeout(20_000);
    const saved = await walkThreeMinutes(page, folder, (screen) => holds(page, screen, new Set()), async (name) => {
      if (looks !== undefined) await page.screenshot({ path: path.join(looks, `three-${name}.png`) });
    });
    const [picture = 0, sound = 0] = execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=duration", "-of", "csv=p=0", saved], { encoding: "utf8" }).trim().split(/\s+/).map(Number);
    expect(Math.abs(picture - sound)).toBeLessThan(0.1);
    // Of the 176 seconds the silences and the pauses go: about 44, as the pause rule reads them (132 was measured).
    expect(picture).toBeGreaterThan(125);
    expect(picture).toBeLessThan(140);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

/** §9.4: what stands in the Visuals tab when the AI's plan did not come. The opening title's own row is walked in a short of a list, above. */
test("a late plan: Try again, Use the AI plan", async ({ page }) => {
  test.setTimeout(patient(300_000));
  const api = await openHome(page, SIZES[0], { failure: { status: 503, code: "plan_unavailable" } });
  await chooseVideo(page);
  await signIn(page, api);
  await waitForEditor(page);
  await tab(page, "visuals");
  const late = page.getByTestId("late-plan");
  await expect(late).toHaveAttribute("data-state", "failed", { timeout: 60_000 });
  const kinds = page.getByTestId("plan-items").locator("li");
  const first = kinds.first().getByRole("switch");
  await first.tap();
  await expect(first).toHaveAttribute("aria-checked", "false");
  await holds(page, "a late plan", new Set());
  const before = await kinds.count();
  api.setPlan(PLAN);
  await page.getByTestId("late-plan-again").tap();
  // The person has changed something: the plan waits for a yes.
  await expect(late).toHaveAttribute("data-state", "offered", { timeout: 60_000 });
  await holds(page, "a late plan is offered", new Set());
  await page.getByTestId("late-plan-use").tap();
  await expect.poll(() => kinds.count(), { timeout: 30_000 }).toBeGreaterThan(before);
});

test("each of the four checks sees what it is for", async ({ page }) => {
  await openHome(page, SIZES[0]);
  expect(await faultsOf(page)).toEqual({ wide: [], small: [], words: [], prices: [], excused: [] });
  const wrong = (html: string) => page.evaluate((inner) => { document.getElementById("wrong")?.remove(); const e = document.createElement("div"); e.id = "wrong"; e.innerHTML = inner; document.querySelector('[data-testid="phone-home"]')?.prepend(e); }, html);
  await wrong('<p data-testid="far">.</p>');
  await page.getByTestId("far").evaluate((e) => { e.style.width = "500px"; });
  expect((await faultsOf(page)).wide).toContain("far");
  await wrong('<button data-testid="tiny">.</button>');
  expect((await faultsOf(page)).small).toEqual([expect.stringMatching(/^tiny /)]);
  await wrong("<p>Click here on your computer</p>");
  expect((await faultsOf(page)).words).toHaveLength(2);
  await wrong("<p>Only $15 a month</p>");
  expect((await faultsOf(page)).prices).toEqual(["Only $15 a month"]);
  for (const paying of ["Creator, 15/month", "or 144 / year", "Upgrade", "Buy it now", "Subscribe"]) {
    await wrong(`<p>${paying}</p>`);
    expect((await faultsOf(page)).prices, paying).toEqual([paying]);
  }
  await wrong("<p><b>$</b><span>15</span></p>");
  expect((await faultsOf(page)).prices).toEqual(["$15"]);
  // The app's own sentence passes as words, and in nothing that can be tapped (D-1239).
  await wrong(`<p>${phoneWords.usedUp.goOn}</p>`);
  expect((await faultsOf(page)).prices).toEqual([]);
  await wrong(`<p><a href="/x">${phoneWords.usedUp.goOn}</a></p>`);
  expect((await faultsOf(page)).prices).toEqual([phoneWords.usedUp.goOn]);
  await wrong("<p>Any subscription is cancelled. 3 exports a month. <code>upgrade_prompt</code></p>");
  expect((await faultsOf(page)).prices).toEqual([]);
});

/** In a visit without phone screens the words are a computer's, and its list of the anonymous events names one "Upgrade prompt". */
const EVENTS = '[data-testid="analytics-events"]';
const toPay = (api: FakeApi) => api.requests.filter(({ path: at }) => at.startsWith("/billing/"));
/** Where the plans can be seen (P525c): in a phone's Chrome on these screens, and inside the app nowhere. */
const plansLinks = (page: Page) => page.locator('a[href*="plans"]').count();
const LEADS_TO_PLANS = ["the account, Free", "the account, Creator", "the account, Creator that ends", "the account, past due", "deleting the account", "back from paying", "back without paying", "the long page, the month used up", "the month's exports used up"];

/**
 * P492 and P493: no price, no way to pay and no word of a computer, on every page and in every state of it. M6 and M8 run it
 * again. A visit without phone screens has today's words.
 */
for (const visit of ["app", "chrome", "denied"] as const satisfies readonly Visit[]) {
  test(`no price and no computer's word on any page: ${visit}`, async ({ browser }) => {
    test.setTimeout(patient(180_000));
    const reached = await walkPages(browser, visit, async ({ page, api, name }) => {
      const { prices, words } = await faultsOf(page, visit === "denied" ? EVENTS : undefined);
      expect.soft({ prices, words: visit === "denied" ? [] : words }, name).toEqual({ prices: [], words: [] });
      expect.soft(toPay(api), name).toEqual([]);
      expect.soft(await plansLinks(page), `${name}: ways to the plans`).toBe(visit === "chrome" && LEADS_TO_PLANS.includes(name) ? 1 : 0);
    });
    expect(reached).toBeGreaterThan(15);
  });
}

/** A visit without phone screens takes no video at all on a phone, so there is no clip to walk around. */
for (const visit of ["app", "chrome"] as const) {
  test(`no price and no computer's word around a finished clip: ${visit}`, async ({ page }) => {
    test.setTimeout(patient(120_000));
    const names: string[] = [];
    await walkClip(page, visit, ANSWER, async ({ api, name }) => {
      expect.soft(await plansLinks(page), `${name}: ways to the plans`).toBe(visit === "chrome" && LEADS_TO_PLANS.includes(name) ? 1 : 0);
      names.push(name);
      const { prices, words } = await faultsOf(page);
      expect.soft({ prices, words }, name).toEqual({ prices: [], words: [] });
      expect.soft(toPay(api), name).toEqual([]);
    });
    expect(names.length).toBe(6);
  });
}

test("a phone's ordinary Chrome keeps the landing page's prices", async ({ page }) => {
  await installFakeApi(page);
  for (const address of ["/", "/no/such/page"]) {
    await page.goto(address, { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("pricing")).toContainText("$15/month");
    await expect(page.getByTestId("capability-line")).toHaveText("Your browser can do this.");
  }
});

/** P525b (D-1235): the one page where a person who has only a phone pays and cancels. Its prices are the one exception to the walks above. */
test.describe("the plans page", () => {
  const NO_FAULTS = { wide: [], small: [], words: [] };
  const plansHold = async (page: Page, screen: string): Promise<void> => {
    await page.waitForTimeout(450);
    const { wide, small, words, prices } = await faultsOf(page);
    expect.soft({ wide, small, words }, screen).toEqual(NO_FAULTS);
    expect.soft(prices.length > 0, `${screen}: its prices are read`).toBe(screen !== "Creator");
    const looks = process.env.PHONE_LOOKS;
    if (looks !== undefined) await page.screenshot({ path: path.join(looks, `plans-${screen.replaceAll(/\W+/gu, "-")}-${String(page.viewportSize()?.width)}.png`), fullPage: true });
  };

  SIZES.forEach(([width, height]) => {
    test(`in a phone's Chrome at ${String(width)}: read signed out, bought signed in, and the way back`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      const api = await openAt(page, "/plans", "chrome");
      await expect(page.getByTestId("offer-creator_monthly")).toHaveText("$15/month");
      await expect(page.getByTestId("offer-creator_annual")).toHaveText("$144/year");
      await expect(page.getByTestId("offer-creator_monthly")).toBeDisabled();
      await plansHold(page, "signed out");
      await signInHere(page, api);
      await expect(page.getByTestId("plans-plan")).toHaveText("Your plan: Free");
      await expect(page.getByTestId("offer-creator_monthly")).toBeEnabled();
      await plansHold(page, "Free");
      await page.getByTestId("offer-creator_monthly").tap();
      await expect(page).toHaveTitle("Fake checkout");
      expect(billing(api).map(({ method, path: at, body }) => ({ method, at, body }))).toEqual([{ method: "POST", at: "/billing/checkout", body: { offer: "creator_monthly" } }]);
      // Paid: the merchant sends the person to the account, and the server knows.
      if (api.account.session !== null) Object.assign(api.account.session, PAYS);
      await page.goto("/account?checkout=success", { waitUntil: "domcontentloaded" });
      await expect(page.getByTestId("checkout-notice")).toHaveText("You are on Creator now. Go back to the app.", { timeout: 20_000 });
      await expect(page).toHaveURL(/\/account$/);
      await expect(page.getByTestId("account-plan-line")).toHaveText("Your plan: Creator");
      await holds(page, "back from paying", new Set());
    });
  });

  test("Creator manages or cancels with the merchant, and a phone whose screens did not load can pay too", async ({ page, context }) => {
    const api = await openAt(page, "/plans", "chrome", { session: PAYS });
    await expect(page.getByTestId("plans-period")).toContainText("It renews on 3 January 2030.");
    await expect(page.getByTestId("plans-offers")).toHaveCount(0);
    await plansHold(page, "Creator");
    await page.getByTestId("plans-manage").tap();
    await expect(page).toHaveTitle("Fake portal");
    expect(billing(api).map(({ path: at }) => at)).toEqual(["/billing/portal"]);
    const denied = await context.newPage();
    const other = await openAt(denied, "/plans", "denied", { session: { plan: "free" } });
    await denied.getByTestId("offer-creator_annual").tap();
    await expect(denied).toHaveTitle("Fake checkout");
    expect(billing(other)).toHaveLength(1);
  });

  test("a browser that cannot run Offcut sells all the same", async ({ page }) => {
    await page.addInitScript(() => {
      for (const name of ["VideoEncoder", "VideoDecoder", "OffscreenCanvas"]) Reflect.deleteProperty(window, name);
      Object.defineProperty(navigator, "gpu", { value: undefined });
    });
    await openAt(page, "/plans", "chrome", { session: { plan: "free" } });
    await expect(page.getByTestId("offer-creator_monthly")).toBeEnabled();
  });

  test("“See plans” opens beside the page, and what was paid there is seen on the way back", async ({ page, context }) => {
    const api = await openAt(page, "/account", "chrome", { session: { plan: "free" } });
    const [beside] = await Promise.all([context.waitForEvent("page"), page.getByTestId("see-plans").tap()]);
    await expect(beside).toHaveURL(/\/plans$/);
    await beside.close();
    if (api.account.session !== null) Object.assign(api.account.session, PAYS);
    // The page was away for longer than a look at a message: its clock is moved, not waited for.
    await page.evaluate(() => {
      const show = (state: string): void => { Object.defineProperty(document, "visibilityState", { configurable: true, value: state }); document.dispatchEvent(new Event("visibilitychange")); };
      const now = Date.now.bind(Date);
      show("hidden");
      Date.now = () => now() + 60_000;
      show("visible");
      Date.now = now;
    });
    await expect(page.getByTestId("account-plan-line")).toHaveText("Your plan: Creator");
    await expect(page.getByTestId("account-subscription")).toHaveText("It renews on 3 January 2030.");
  });

  test("inside the app: the account, and no price for one frame; a return from paying says so there", async ({ page, context }) => {
    await noPriceInTheApp(page);
    const back = await context.newPage();
    await openAt(back, "/account?checkout=success", "app", { session: PAYS });
    await expect(back.getByTestId("checkout-notice")).toHaveText("You are on Creator now.", { timeout: 20_000 });
    expect((await faultsOf(back)).prices).toEqual([]);
  });

  test("on a computer: the account's page, as it is", async ({ browser }) => {
    await aComputer(browser);
  });

  test("the app where the device is no phone (a tablet, Desktop site): the website's page, and no price", async ({ browser }) => {
    await theAppOffAPhone(browser);
  });
});
