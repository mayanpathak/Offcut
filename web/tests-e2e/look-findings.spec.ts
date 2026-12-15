// V6.7 part T (v6.7implementation §13, D-765, DC-39): the 14 December findings, one case per fix, on
// `dist-look` (project `media-look`; part T is not behind `music`). Run once, in P362, with the look suite.
//
// F1 (P355): "Export all" sent shorts out letterboxed: a short whose framing the list had not stored yet
// went out with no path. Here two shorts of the long test video are left with no stored path (their
// `frame.json` removed once the list is ready and framed: the state of a list framed late), kept and
// exported by "Export kept shorts". Each is read whole by its export: its path is stored, finished, and
// the scene the export drew holds it. Without P355 neither has a path after the batch.
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { expect, test } from "@playwright/test";

import { messages } from "../src/copy/messages";
import { shortsCopy } from "../src/copy/shorts";
import { genFixture, patient } from "./helpers/fixtures";
import { allFramed, longStarted, shortPath, shortRows } from "./helpers/vision";

const LONG = genFixture("long_12min.mp4");
const scratch = mkdtempSync(path.join(tmpdir(), "offcut-look-findings-"));

test.afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

test("F1 (P355): \"Export all\" reads the framing of a short with no stored path before it is drawn", async ({ page }) => {
  test.setTimeout(patient(1_500_000));
  await longStarted(page, LONG);
  await expect(page.getByTestId("shorts-page")).toHaveAttribute("data-status", "shorts_ready", { timeout: patient(900_000) });
  await allFramed(page);
  const rows = (await shortRows(page)).slice(0, 2);
  expect(rows).toHaveLength(2);
  // The list framed late: these two shorts have no stored path when the batch starts.
  for (const row of rows) {
    await page.evaluate(async (clipId) => {
      const clips = await (await navigator.storage.getDirectory()).getDirectoryHandle("clips");
      await (await clips.getDirectoryHandle(clipId)).removeEntry("frame.json");
    }, row.clipId);
    expect(await shortPath(page, row.clipId), `short ${String(row.shortId)} has no path`).toBeNull();
  }
  const cards = page.getByTestId("short-card");
  for (const row of rows) {
    await cards.and(page.locator(`[data-short="${String(row.shortId)}"]`)).getByTestId("short-keep").click();
  }
  await page.getByTestId("shorts-export-start").click();
  const confirm = page.getByTestId("shorts-export-confirm");
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: messages.export.lastFree.go }).click();
  for (const n of [1, 2]) {
    const button = page.getByTestId("shorts-export-download");
    await expect(button).toHaveText(shortsCopy.export.download(n, 2), { timeout: patient(300_000) });
    const arriving = page.waitForEvent("download");
    await button.click();
    const file = path.join(scratch, `f1-${String(n)}.mp4`);
    await (await arriving).saveAs(file);
    expect(statSync(file).size, `file ${String(n)}`).toBeGreaterThan(0);
  }
  await expect(page.getByTestId("shorts-export")).toHaveAttribute("data-phase", "done", { timeout: patient(300_000) });
  for (const row of rows) {
    const stored = await shortPath(page, row.clipId);
    expect(stored, `short ${String(row.shortId)} was read by its export`).not.toBeNull();
    expect(stored?.finished, `short ${String(row.shortId)} was read whole`).toBe(true);
  }
  // The last short exported is on screen: the scene it was drawn with holds its stored path.
  const last = rows.at(-1);
  const seen = await page.evaluate(
    async (clipId) => (window as unknown as { __offcutDev: { visionStored(id: string): Promise<{ stored: { keys: unknown[] } | null; scene: unknown[] }> } }).__offcutDev.visionStored(clipId),
    last?.clipId ?? "",
  );
  expect(seen.scene).toEqual(seen.stored?.keys ?? []);
});
