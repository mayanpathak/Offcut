// The Link release (docs/link plan section 12): a pasted link on the build with `link_source` on (project
// `media-link`), under the production headers, real workers, the fake API and the stand-in helper. P376: the whole
// way to the list of shorts; the cards; a reload after the Director answered. The other cases of the plan come with
// the prompts that make what they prove (P378, P380).

import { expect, type Page, test } from "@playwright/test";

import { HELPER_ORIGINS } from "../src/config/helper-hosts";
import { linkCopy, linkFailures } from "../src/copy/link";
import { axe, dropFile, genFixture, opfsList, patient } from "./helpers/fixtures";
import { type FakeHelper, installFakeHelper, PASTED, routeHelperList, VIDEO } from "./helpers/fake-helper";
import { LONG_12MIN_MS, openLong, signedInCloud, sourceRecord } from "./helpers/long-windows";
import { expectPosters, SHORTS_12MIN, SHORTS_12MIN_DRAFTS } from "./helpers/shorts";
import type { FakeApi } from "./helpers/fake-api";

const LONG = genFixture("long_12min.mp4");
/** From Start to the prepared shorts, as `long-to-shorts.spec.ts` allows from the drop. */
const LIST_TIMEOUT_MS = patient(900_000);

const shortsPage = (page: Page) => page.getByTestId("shorts-page");
const cards = (page: Page) => page.getByTestId("short-card");
const box = (page: Page) => page.getByTestId("link-box");

async function open(page: Page, change?: (helper: FakeHelper) => void): Promise<{ helper: FakeHelper; api: FakeApi }> {
  const helper = await installFakeHelper(page, LONG, LONG_12MIN_MS);
  change?.(helper);
  const api = await openLong(page, {
    ...signedInCloud(),
    session: { plan: "free", freeExportsRemaining: 10 },
    shorts: { response: SHORTS_12MIN, allowance: { long_videos_remaining: 1, this_source_granted: false } },
  });
  await routeHelperList(page);
  await expect(box(page)).toBeVisible({ timeout: 30_000 });
  return { helper, api };
}

async function paste(page: Page): Promise<void> {
  await page.getByTestId("link-input").fill(PASTED);
  await page.getByTestId("link-input").press("Enter");
}

/** The whole list, each short prepared with its poster. */
async function expectShorts(page: Page): Promise<void> {
  await expect(shortsPage(page)).toHaveAttribute("data-status", "shorts_ready", { timeout: LIST_TIMEOUT_MS });
  await expect(cards(page)).toHaveCount(SHORTS_12MIN_DRAFTS.length);
  for (const card of await cards(page).all()) {
    await expect(card).toHaveAttribute("data-state", "ready");
  }
  await expectPosters(page, SHORTS_12MIN_DRAFTS.length);
}

test("at rest the page asks nothing of the helper, and a dropped file is taken as before", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (request) => asked.push(request.url()));
  const { helper } = await open(page);
  await page.waitForTimeout(3_000);
  expect(helper.requests).toEqual([]);
  expect(asked.filter((url) => url.includes("127.0.0.1"))).toEqual([]);
  expect(await axe(page)).toEqual([]);

  await dropFile(page, LONG);
  await expect(page.getByTestId("source-gate")).toHaveAttribute("data-reason", "ready", { timeout: 60_000 });
  await expect(page.getByTestId("source-start")).toBeVisible();
  expect(helper.requests).toEqual([]);
});

test("a pasted link becomes shorts, under the production headers", async ({ page }) => {
  test.setTimeout(LIST_TIMEOUT_MS * 2);
  const { helper, api } = await open(page, (stand) => {
    stand.failsFirst = true;
  });
  const policy = (await page.request.get("/")).headers()["content-security-policy"] ?? "";
  for (const origin of HELPER_ORIGINS) {
    expect(policy).toContain(origin);
  }

  await paste(page);
  const details = page.getByTestId("link-details");
  await expect(details).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("link-title")).toHaveText(VIDEO.title);
  await expect(details).toContainText(`${VIDEO.channel} · 12 min`);
  await expect(details.locator("img")).toHaveJSProperty("naturalWidth", 1);
  await expect(page.getByTestId("link-height-1080")).toBeChecked();
  expect(await axe(page)).toEqual([]);
  await page.getByTestId("link-height-720").check();
  await page.getByTestId("link-start").click();

  await expect(page.getByTestId("link-stage")).toHaveAttribute("data-stage", "downloading");
  await expect(page.getByTestId("link-figures")).toContainText("50%");
  // Then the page's own stages, without a second Start (D-799).
  await expect(page.getByTestId("link-work")).toHaveCount(0, { timeout: patient(120_000) });
  await expectShorts(page);

  expect(helper.asks).toEqual([{ probe_id: expect.any(String) as unknown, height: 720, accept: ["avc1"], max_duration_ms: 2_700_000 }]);
  expect(helper.requests.filter((call) => call.endsWith("/received"))).toHaveLength(1);
  expect(helper.requests.filter((call) => call.startsWith("DELETE"))).toEqual([]);
  expect(api.shortsSources).toHaveLength(1);
  // The video stays for what comes after (L-9); no captions were had.
  expect(await opfsList(page, "link")).toEqual(["meta.json", "video.mp4"]);
});

test("the cards, a refused video, and a cancel", async ({ page }) => {
  test.setTimeout(patient(300_000));
  const { helper } = await open(page, (stand) => {
    stand.running = false;
  });

  // Not running, and not there yet: the steps and the setup file; once it runs the page goes on by itself.
  await paste(page);
  await expect(page.getByTestId("link-card-open")).toBeVisible({ timeout: 30_000 });
  expect(await axe(page)).toEqual([]);
  await page.getByTestId("link-get-helper").click();
  await expect(page.getByTestId("link-setup")).toHaveAttribute("href", /\/helper\/v1\/OffcutHelperSetup-0\.1\.2\.exe$/);
  expect(await axe(page)).toEqual([]);
  helper.running = true;
  await expect(page.getByTestId("link-details")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("link-cancel").click();
  await expect(box(page)).toHaveAttribute("data-status", "idle");

  // The browser refuses the address.
  await helper.setPermission("denied");
  const before = helper.requests.length;
  await paste(page);
  await expect(page.getByTestId("link-card-allow")).toContainText(linkCopy.cards.allow.text);
  expect(helper.requests).toHaveLength(before);
  await helper.setPermission("granted");

  // Allowed now, but too old: it updates itself and the same link goes on.
  helper.version = "0.1.1";
  await page.getByTestId("link-retry").click();
  await expect(page.getByTestId("link-card-update")).toContainText(linkCopy.cards.update.text);
  await expect(page.getByTestId("link-details")).toBeVisible({ timeout: 30_000 });
  expect(helper.requests.filter((call) => call === "POST /v1/update")).toHaveLength(1);
  await page.getByTestId("link-cancel").click();

  // A video that cannot be had: its sentence, and the field free for another.
  helper.probeFails = "private";
  await paste(page);
  await expect(page.getByTestId("link-failure")).toHaveText(linkFailures.private());
  await expect(page.getByTestId("link-input")).toHaveValue("");
  expect(await axe(page)).toEqual([]);
  helper.probeFails = undefined;

  // A cancel in the middle of a download: the helper is told, and nothing is left.
  helper.slow = true;
  await paste(page);
  await page.getByTestId("link-start").click();
  await expect(page.getByTestId("link-figures")).toContainText("50%", { timeout: 30_000 });
  expect(await axe(page)).toEqual([]);
  await page.getByTestId("link-cancel").click();
  await expect(box(page)).toHaveAttribute("data-status", "idle");
  await expect.poll(() => helper.requests.filter((call) => call.startsWith("DELETE")).length).toBe(1);
  await expect.poll(() => opfsList(page, "link")).toEqual([]);
  await expect(page.getByTestId("drop-zone")).toBeVisible();
});

test("a reload after the Director answered goes on by itself", async ({ page }) => {
  test.setTimeout(LIST_TIMEOUT_MS * 2);
  const { helper, api } = await open(page);
  await paste(page);
  await page.getByTestId("link-start").click();
  await page.waitForFunction(() => document.querySelector('[data-testid="shorts-page"]')?.getAttribute("data-status") === "copying_parts", undefined, {
    polling: "raf",
    timeout: LIST_TIMEOUT_MS,
  });
  await page.reload();
  expect((await sourceRecord(page))?.stage).toBe("directed");
  const asked = helper.requests.length;
  // No drop and no second download: the stored video is given to the job.
  await expectShorts(page);
  await expect(page.getByTestId("link-gone")).toHaveCount(0);
  expect(helper.requests).toHaveLength(asked);
  expect(api.shortsSources).toHaveLength(1);
});
