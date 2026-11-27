// V6.4 (P268; v6.4implementation §14.3, D-585, D-589, D-591, D-595, A-8,
// A-15, A-44): the Director's whole path on the flags-on build with
// `director` on (project `media-flags`), real workers, the fake API.
// `long_12min.mp4` with the fake transcription and the fake Director's six
// shorts (`helpers/shorts.ts`) → the list, every poster drawn → two kept
// shorts exported by the batch, each passing the 11 checks at its own
// duration → one opened, its plan, map and program sound equal to the short
// as it was prepared → a part removed and the short exported shorter → a
// reload with no file in hand, and a short still opens. Then cases that stop
// at the list: `/shorts` down, the AI switch off (no `/shorts` request at
// all, D-595), and the Opus long source. Kept short for the test-time budget
// (A-44): one long job for the main case, three for the list cases.

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { messages } from "../src/copy/messages";
import { shortsCopy } from "../src/copy/shorts";
import type { TimeMap } from "../src/gen/domain";
import { exportTo, framesFor, frameCount, keptSpans, outDurationMs, referenceOf, timeMapOf } from "./helpers/cuts";
import { dropFile, expectAllChecks, genFixture, patient, verifyMp4 } from "./helpers/fixtures";
import { openLong, signedInCloud } from "./helpers/long-windows";
import { expectPosters, pickerCancels, type ReadySnapshot, readySnapshots, SHORTS_12MIN, SHORTS_12MIN_DRAFTS, sourceSpansOf, STITCHED, storedShorts } from "./helpers/shorts";

const LONG = genFixture("long_12min.mp4");
const LONG_OPUS = genFixture("long_12min_opus.mp4");
/** From the drop to six prepared shorts: the audio, the windows, the Director, the copies, six preparations. */
const LIST_TIMEOUT_MS = patient(900_000);

const shortsPage = (page: Page) => page.getByTestId("shorts-page");
const cards = (page: Page) => page.getByTestId("short-card");

const scratch = mkdtempSync(path.join(tmpdir(), "offcut-long-to-shorts-"));
test.afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

/** Drops `file` and presses Start once the gate is ready. */
async function start(page: Page, file = LONG): Promise<void> {
  await dropFile(page, file);
  await expect(page.getByTestId("source-gate")).toHaveAttribute("data-reason", "ready", { timeout: 60_000 });
  await page.getByTestId("source-start").click();
}

/** The list is on screen with `count` cards (preparing or ready): where the list cases stop. */
async function expectList(page: Page, count: number): Promise<void> {
  await expect(shortsPage(page)).toBeVisible({ timeout: LIST_TIMEOUT_MS });
  await expect(cards(page)).toHaveCount(count, { timeout: LIST_TIMEOUT_MS });
}

/** `file`, an export of a short whose map is `map`, passes the 11 checks at the map's duration (as `stitched.spec.ts`). */
function expectShortExport(file: string, map: TimeMap, assembly: Parameters<typeof sourceSpansOf>[0], name: string): void {
  const expectedMs = outDurationMs(map);
  expect(frameCount(file), `${name}: frames`).toBe(framesFor(expectedMs));
  const reference = path.join(scratch, `${name}-reference.mp4`);
  referenceOf(LONG, sourceSpansOf(assembly, keptSpans(map)), reference);
  expectAllChecks(verifyMp4(file, "free", expectedMs, reference));
}

/** The moments clip `clipId` was ready, as `dev-hooks.ts` recorded them. */
async function snapshotsOf(page: Page, clipId: string): Promise<ReadySnapshot[]> {
  return (await readySnapshots(page)).filter((s) => s.clipId === clipId);
}

test("long_12min.mp4 to shorts: posters, two kept exported, opening equality, a part removed, the Free line, a reload without the file", async ({ page }) => {
  test.setTimeout(LIST_TIMEOUT_MS * 2);
  await pickerCancels(page);
  await openLong(page, {
    ...signedInCloud(),
    session: { plan: "free", freeExportsRemaining: 10 },
    shorts: { response: SHORTS_12MIN, allowance: { long_videos_remaining: 1, this_source_granted: false } },
  });

  // The Free count line at the gate (D-591), then Start.
  await dropFile(page, LONG);
  await expect(page.getByTestId("source-gate")).toHaveAttribute("data-reason", "ready", { timeout: 60_000 });
  await expect(page.getByTestId("source-allowance")).toHaveText(shortsCopy.gate.free(1), { timeout: 30_000 });
  await page.getByTestId("source-start").click();

  // The list: six shorts of distinct passages, all prepared, each with its poster (A-15).
  await expect(shortsPage(page)).toHaveAttribute("data-status", "shorts_ready", { timeout: LIST_TIMEOUT_MS });
  await expect(cards(page)).toHaveCount(SHORTS_12MIN_DRAFTS.length);
  expect(await cards(page).locator("h3").allInnerTexts()).toEqual(SHORTS_12MIN_DRAFTS.map((d) => d.title));
  for (const card of await cards(page).all()) {
    await expect(card).toHaveAttribute("data-state", "ready");
  }
  await expectPosters(page, SHORTS_12MIN_DRAFTS.length);
  const rows = await storedShorts(page);
  expect(rows).toHaveLength(SHORTS_12MIN_DRAFTS.length);
  for (const k of STITCHED) {
    expect(rows[k]?.spec.assembly.parts.length, `short ${String(k)} is stitched across loops`).toBe(2);
  }
  // Each short as it was prepared: its plan, map and program sound (D-585).
  const prepared = new Map<string, ReadySnapshot>();
  for (const row of rows) {
    const [first] = await snapshotsOf(page, row.clipId);
    expect(first, `short ${String(row.shortId)} was ready once prepared`).toBeDefined();
    if (first !== undefined) {
      prepared.set(row.clipId, first);
    }
  }

  // Two kept shorts, one of them stitched across loops, exported by the batch: Free's one confirm, a click per short (AQ-6).
  const exported = [0, STITCHED[0]] as const;
  for (const k of exported) {
    await cards(page).nth(k).getByTestId("short-keep").click();
  }
  await expect(page.getByTestId("shorts-export-free")).toHaveText(shortsCopy.export.free(10));
  await page.getByTestId("shorts-export-start").click();
  const confirm = page.getByTestId("shorts-export-confirm");
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: messages.export.lastFree.go }).click();
  const files: string[] = [];
  for (const n of [1, 2]) {
    const button = page.getByTestId("shorts-export-download");
    await expect(button).toHaveText(shortsCopy.export.download(n, 2), { timeout: patient(300_000) });
    const arriving = page.waitForEvent("download");
    await button.click();
    const file = path.join(scratch, `short-${String(n)}.mp4`);
    await (await arriving).saveAs(file);
    files.push(file);
  }
  await expect(page.getByTestId("shorts-export")).toHaveAttribute("data-phase", "done", { timeout: patient(300_000) });
  for (const [i, k] of exported.entries()) {
    const row = rows[k];
    const map = row === undefined ? undefined : prepared.get(row.clipId)?.timeMap;
    expect(map, `short ${String(k)}'s map`).toBeDefined();
    if (row !== undefined && map !== undefined) {
      expectShortExport(files[i] ?? "", map, row.spec.assembly, `batch-${String(k)}`);
    }
  }

  // Opening equality (D-585, A-8): the stitched short opened gives its prepared plan, map and program sound exactly.
  const opened = rows[STITCHED[0]];
  expect(opened).toBeDefined();
  if (opened === undefined) {
    return;
  }
  const before = (await snapshotsOf(page, opened.clipId)).length;
  await cards(page).nth(STITCHED[0]).getByTestId("short-open").click();
  await expect.poll(async () => (await snapshotsOf(page, opened.clipId)).length, { timeout: patient(120_000) }).toBeGreaterThan(before);
  // Every time it was ready (prepared, opened by the batch, opened now), it was the same short.
  for (const snapshot of await snapshotsOf(page, opened.clipId)) {
    expect(snapshot).toEqual(prepared.get(opened.clipId));
  }

  // A part removed: the map shorter by it, and the export at the shorter duration.
  const whole = await timeMapOf(page);
  await page.getByRole("tab", { name: messages.cuts.title, exact: true }).click();
  await page.getByTestId("part-remove").first().click();
  await expect.poll(async () => outDurationMs(await timeMapOf(page)), { timeout: 30_000 }).toBeLessThan(outDurationMs(whole));
  const shorter = await timeMapOf(page);
  const partFile = path.join(scratch, "short-part-removed.mp4");
  await exportTo(page, partFile);
  expectShortExport(partFile, shorter, opened.spec.assembly, "part-removed");

  // Back to the list; a reload with no file in hand: the list comes back and a short still opens, as prepared.
  await page.getByTestId("shorts-back").click();
  await expect(shortsPage(page)).toHaveAttribute("data-status", "shorts_ready", { timeout: 60_000 });
  await page.reload();
  await expect(shortsPage(page)).toHaveAttribute("data-status", "shorts_ready", { timeout: 60_000 });
  await expect(page.getByTestId("source-awaiting-file")).toHaveCount(0);
  const other = rows[1];
  expect(other).toBeDefined();
  if (other === undefined) {
    return;
  }
  await cards(page).nth(1).getByTestId("short-open").click();
  await expect.poll(async () => (await snapshotsOf(page, other.clipId)).length, { timeout: patient(120_000) }).toBeGreaterThan(0);
  expect((await snapshotsOf(page, other.clipId))[0]).toEqual(prepared.get(other.clipId));
});

test("/shorts down: the rules' list, every card marked Picked without AI", async ({ page }) => {
  test.setTimeout(LIST_TIMEOUT_MS);
  const api = await openLong(page, { ...signedInCloud(), shorts: { failure: { status: 503, code: "unavailable" } } });
  await start(page);
  await expect(shortsPage(page)).toBeVisible({ timeout: LIST_TIMEOUT_MS });
  await expect(cards(page).first()).toBeVisible({ timeout: LIST_TIMEOUT_MS });
  const count = await cards(page).count();
  await expect(page.getByTestId("short-rules")).toHaveCount(count);
  await expect(page.getByTestId("short-rules").first()).toHaveText(shortsCopy.card.rules);
  expect(api.shortsSources.length).toBeGreaterThanOrEqual(1);
});

test("the AI switch off: no /shorts request reaches the fake (D-595), and the rules' list", async ({ page }) => {
  test.setTimeout(LIST_TIMEOUT_MS);
  const api = await openLong(page, { ...signedInCloud(), shorts: { response: SHORTS_12MIN } });
  await page.goto("/settings");
  const toggle = page.getByTestId("ai-plan-switch");
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await page.goto("/app/long");
  await expect(page.getByTestId("drop-zone")).toBeVisible({ timeout: 30_000 });
  // The gate says so before the work (D-595, P266), and no allowance is read.
  await dropFile(page, LONG);
  await expect(page.getByTestId("source-gate")).toHaveAttribute("data-reason", "ready", { timeout: 60_000 });
  await expect(page.getByTestId("source-allowance")).toHaveText(shortsCopy.gate.switchOff);
  await page.getByTestId("source-start").click();
  await expect(cards(page).first()).toBeVisible({ timeout: LIST_TIMEOUT_MS });
  await expect(page.getByTestId("short-rules")).toHaveCount(await cards(page).count());
  expect(api.shortsSources).toEqual([]);
});

test("an Opus long source (long_12min_opus.mp4) reaches the list", async ({ page }) => {
  test.setTimeout(LIST_TIMEOUT_MS);
  await openLong(page, { ...signedInCloud(), shorts: { response: SHORTS_12MIN } });
  await start(page, LONG_OPUS);
  await expectList(page, SHORTS_12MIN_DRAFTS.length);
  expect(await cards(page).locator("h3").allInnerTexts()).toEqual(SHORTS_12MIN_DRAFTS.map((d) => d.title));
});
