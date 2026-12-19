// The Link release's proof that the flag off is V6.7's page (docs/link P383, plan section 13.3, line 3): on the flags
// build, where `link_source` is off, the long page has no link box, asks for no file of it, and asks nothing of the
// person's own computer. A fake helper would answer: the page must never reach it. The `media-flags` project.

import { expect, test } from "@playwright/test";

import { dropFile, genFixture, patient } from "./helpers/fixtures";
import { openLong, signedInCloud } from "./helpers/long-windows";

test("with link_source off there is no link box, no file of it and no request to this computer", async ({ page }) => {
  test.setTimeout(patient(180_000));
  const asked: string[] = [];
  page.context().on("request", (request) => asked.push(request.url()));

  await openLong(page, signedInCloud());
  await expect(page.getByTestId("long-page")).toBeVisible({ timeout: 60_000 });
  // Time enough for a lazy part to come, were there one.
  await page.waitForTimeout(3_000);
  await expect(page.getByTestId("link-box")).toHaveCount(0);
  await expect(page.getByTestId("link-input")).toHaveCount(0);

  // A dropped file goes the way it always went.
  await dropFile(page, genFixture("long_12min.mp4"));
  await expect(page.getByTestId("source-gate")).toHaveAttribute("data-reason", "ready", { timeout: 60_000 });

  const scripts = asked.filter((url) => url.includes("/assets/"));
  expect(scripts.length).toBeGreaterThan(0);
  expect(scripts.filter((url) => /\/(LinkBox|LinkCards|LinkResume|link)[-.]/i.test(url))).toEqual([]);
  expect(asked.filter((url) => /127\.0\.0\.1|offcut-helper/.test(url))).toEqual([]);
});
