// V6.5 (v6.5implementation D-645, D-646; P273): the landing page's "Long → Shorts", on the
// flags-on build (dist-flags/, `long_video` on). With the flag off the top bar is as it was:
// the last case reads the flags-off build (dist/, port 4173) by its own address, as
// flags-identity.spec.ts reaches both builds. Every case is tagged @no-gpu, so CI's flags
// build runs them (a production build: no development hook is used here).

import { expect, type Locator, type Page, test } from "@playwright/test";

import { messages } from "../src/copy/messages";
import { installFakeApi } from "./helpers/fake-api";
import { axe } from "./helpers/fixtures";

const FLAGS_OFF = "http://localhost:4173";
const BAR_PX = 64;
const PILL_PX = 36;
const nav = messages.landing.nav;

const banner = (page: Page) => page.getByRole("banner");
const longLink = (page: Page) => banner(page).getByTestId("landing-long");
/** The row of the bar: the wordmark, the section links, the pill, the account link, the call to action. */
const barRow = (page: Page) => banner(page).locator("> div").first();

async function openLanding(page: Page): Promise<void> {
  await installFakeApi(page);
  await page.goto("/");
  await expect(banner(page)).toBeVisible();
}

type Box = { x: number; y: number; width: number; height: number };

async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox();
  if (box === null) {
    throw new Error("no box");
  }
  return box;
}

/** The boxes of the row's children that are shown, left to right. */
async function shownChildren(page: Page): Promise<Box[]> {
  const boxes: Box[] = [];
  for (const child of await barRow(page).locator("> *").all()) {
    if (await child.isVisible()) {
      boxes.push(await boxOf(child));
    }
  }
  return boxes.sort((a, b) => a.x - b.x);
}

test("@no-gpu the top bar has a link to the long page, by its name, with its hint", async ({ page }) => {
  await openLanding(page);
  const link = banner(page).getByRole("link", { name: nav.long, exact: true });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute("href", "/app/long");
  await expect(link).toHaveAttribute("title", nav.longHint);
  await expect(link).toHaveAttribute("data-testid", "landing-long");
  // Between the section links and the account link.
  const boxes = {
    sections: await boxOf(banner(page).getByRole("navigation")),
    link: await boxOf(link),
    account: await boxOf(banner(page).getByTestId("landing-account")),
  };
  expect(boxes.sections.x + boxes.sections.width).toBeLessThanOrEqual(boxes.link.x);
  expect(boxes.link.x + boxes.link.width).toBeLessThanOrEqual(boxes.account.x);
});

test("@no-gpu at 1920, 1280, 390 and 360 px the page does not scroll sideways and nothing in the bar overlaps", async ({ page }) => {
  await openLanding(page);
  for (const width of [1920, 1280, 390, 360]) {
    await page.setViewportSize({ width, height: 800 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `sideways at ${String(width)}`).toBeLessThanOrEqual(0);
    await expect(longLink(page), `the pill at ${String(width)}`).toBeVisible();
    const boxes = await shownChildren(page);
    expect(boxes.length, `children shown at ${String(width)}`).toBeGreaterThanOrEqual(4);
    for (let i = 1; i < boxes.length; i += 1) {
      const before = boxes[i - 1];
      const after = boxes[i];
      if (before === undefined || after === undefined) {
        throw new Error("no box");
      }
      expect(before.x + before.width, `children ${String(i - 1)} and ${String(i)} at ${String(width)}`).toBeLessThanOrEqual(after.x + 0.5);
    }
    const last = boxes[boxes.length - 1];
    expect((last?.x ?? 0) + (last?.width ?? 0), `the row's end at ${String(width)}`).toBeLessThanOrEqual(width + 0.5);
  }
});

test("@no-gpu on a phone the pill is 36 px square and the label is still its name", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openLanding(page);
  const link = banner(page).getByRole("link", { name: nav.long, exact: true });
  await expect(link).toBeVisible();
  const box = await boxOf(link);
  expect(Math.abs(box.width - PILL_PX)).toBeLessThanOrEqual(1);
  expect(Math.abs(box.height - PILL_PX)).toBeLessThanOrEqual(1);
  // On a wide screen the pill is as high and holds its label.
  await page.setViewportSize({ width: 1280, height: 800 });
  const wide = await boxOf(link);
  expect(Math.abs(wide.height - PILL_PX)).toBeLessThanOrEqual(1);
  expect(wide.width).toBeGreaterThan(100);
});

test("@no-gpu with reduced motion nothing on the page animates", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openLanding(page);
  await expect(longLink(page)).toBeVisible();
  await page.waitForTimeout(1000);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});

test("@no-gpu without reduced motion the pill's sweep runs, and it animates transform alone", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await openLanding(page);
  await expect(longLink(page)).toBeVisible();
  const sweeps = await longLink(page).evaluate((pill) =>
    document
      .getAnimations()
      .filter((animation) => {
        const effect = animation.effect as KeyframeEffect | null;
        return effect !== null && effect.target === pill;
      })
      .map((animation) => {
        const effect = animation.effect as KeyframeEffect;
        const properties = new Set<string>();
        for (const frame of effect.getKeyframes()) {
          for (const name of Object.keys(frame)) {
            if (!["offset", "computedOffset", "easing", "composite"].includes(name)) {
              properties.add(name);
            }
          }
        }
        return { state: animation.playState, pseudo: effect.pseudoElement, properties: [...properties], duration: effect.getTiming().duration, iterations: effect.getTiming().iterations };
      }),
  );
  expect(sweeps).toEqual([{ state: "running", pseudo: "::before", properties: ["transform"], duration: 4000, iterations: Infinity }]);
});

test("@no-gpu signed out, the link leads to /app/long", async ({ page }) => {
  await openLanding(page);
  await longLink(page).click();
  await expect(page).toHaveURL(/\/app\/long$/);
  await expect(page.getByTestId("long-page").or(page.getByTestId("unsupported-reason"))).toBeVisible({ timeout: 15_000 });
});

test("@no-gpu the bar with the pill has no serious or critical accessibility violation, wide or on a phone", async ({ page }) => {
  await openLanding(page);
  for (const size of [
    { width: 1280, height: 800 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(size);
    await expect(longLink(page)).toBeVisible();
    const found = (await axe(page)).map((v) => `${v.id}: ${String(v.nodes.length)} node(s)`);
    expect(found, `axe at ${String(size.width)}`).toEqual([]);
  }
});

test("@no-gpu the bar is 64 px high with the pill and without it, and the flags-off build has no pill", async ({ page, browser }) => {
  await openLanding(page);
  await expect(longLink(page)).toBeVisible();
  const withPill = await boxOf(barRow(page));
  expect(withPill.height).toBe(BAR_PX);

  const context = await browser.newContext({ baseURL: FLAGS_OFF });
  try {
    const off = await context.newPage();
    await openLanding(off);
    await expect(banner(off).getByTestId("landing-account")).toBeVisible();
    await expect(off.getByTestId("landing-long")).toHaveCount(0);
    expect((await boxOf(barRow(off))).height).toBe(BAR_PX);
    expect((await boxOf(banner(off))).height).toBe((await boxOf(banner(page))).height);
  } finally {
    await context.close();
  }
});
