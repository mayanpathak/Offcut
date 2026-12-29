// V6.3 (P237, §1.3 item 4): the Cuts tab on the flags build (`cuts` on).
// The pause fixture opens cut; its tab lists each cut with "Keep this" and
// the total; keeping one is a review change (the row says Kept, the total
// drops), undone by Undo; the filler switch is on (App D-1257) and turns off. Axe finds
// nothing serious on the review page with the tab open, light and dark.
// Project `media-flags`, on a development machine (no @no-gpu case).

import { expect, test } from "@playwright/test";

import { messages } from "../src/copy/messages";
import { axe, genFixture, openTab } from "./helpers/fixtures";
import { openClipSignedIn } from "./helpers/long-windows";

const CLIP = genFixture("speech/speech_20s_long_pause.mp4");

test("the Cuts tab: each cut, the total, Keep this and Undo, the filler switch; axe light and dark", async ({ page }) => {
  await openClipSignedIn(page, CLIP);
  await openTab(page, messages.cuts.title);
  const rows = page.getByTestId("cut-row");
  await expect(rows.first()).toBeVisible();
  const count = await rows.count();
  expect(count).toBeGreaterThan(0);
  // Every row is cut at first, and the total counts them.
  await expect(page.locator('[data-testid="cut-row"][data-cut="true"]')).toHaveCount(count);
  const section = page.getByTestId("cut-rows").locator("xpath=ancestor::section[1]");
  await expect(section).toContainText(count === 1 ? "1 cut" : `${String(count)} cuts`);

  expect(await axe(page)).toEqual([]);
  await page.emulateMedia({ colorScheme: "dark" });
  expect(await axe(page)).toEqual([]);
  await page.emulateMedia({ colorScheme: "light" });

  // Keep the first cut: its row says Kept and offers "Cut this"; one cut fewer.
  const first = rows.first();
  await first.getByRole("button", { name: messages.cuts.restore }).click();
  await expect(first).toHaveAttribute("data-cut", "false");
  await expect(first).toContainText(messages.cuts.kept);
  await expect(first.getByRole("button", { name: messages.cuts.remove })).toBeVisible();
  await expect(section).toContainText(count - 1 === 1 ? "1 cut" : `${String(count - 1)} cuts`);

  // Undo puts the cut back.
  await page.getByRole("button", { name: messages.editor.undo, exact: true }).click();
  await expect(first).toHaveAttribute("data-cut", "true");

  // The filler switch: on by default (App D-1257), off when pressed.
  const fillers = page.getByRole("switch", { name: messages.cuts.fillers });
  await expect(fillers).toHaveAttribute("aria-checked", "true");
  await fillers.click();
  await expect(fillers).toHaveAttribute("aria-checked", "false");
});

// V6.3 (P237a, the founder's CP 3 answer): on a phone the five tabs show
// their icons only, each still named; the top bar says the cut video's length.
test("a phone shows the five tabs as icons, still named; the top bar has the cut length", async ({ page }) => {
  await openClipSignedIn(page, CLIP);
  // The scrub bar runs to the program's length; the top bar names the same length.
  const programMs = Number(await page.getByTestId("preview-scrub").getAttribute("max"));
  expect(programMs).toBeGreaterThan(0);
  expect(programMs).toBeLessThan(20_000);
  await expect(page.getByRole("banner")).toContainText(messages.editor.lengthLabel(programMs));
  await page.setViewportSize({ width: 390, height: 844 });
  const tabs = page.getByRole("tab");
  await expect(tabs).toHaveCount(5);
  for (const name of [messages.panel.captions, messages.panel.style, messages.panel.visuals, messages.panel.framing, messages.cuts.title]) {
    const tab = page.getByRole("tab", { name, exact: true });
    await expect(tab).toBeVisible();
    // The label is there for assistive technology, one pixel wide on screen.
    const box = await tab.locator("span").last().boundingBox();
    expect(box?.width ?? 0, name).toBeLessThanOrEqual(1);
  }
  const shot = process.env.CP3_OUT;
  if (shot !== undefined) {
    await openTab(page, messages.cuts.title);
    await page.screenshot({ path: `${shot}/cuts_390x844_after_p237a.png` });
  }
  expect(await axe(page)).toEqual([]);
});
