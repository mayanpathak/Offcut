// V6.6b (QT21, known issue 3; the founder's Q6): "Faster: 720p" in the browser.
// Project `media-look`, a development machine only: the flag-on build
// (dist-look/, port 4177), real workers, the fake API, a Creator token.
//
// One short exported both ways, 1080p by Export and 720p by the second choice:
// the 720p file is 720 x 1280 and named "-720p"; it has the 1080p file's frame
// count; the verifier passes every check on it as a Creator export but its size
// (check 2, whose one fault is the size), so no watermark is in it (check 9);
// and each export's time is written out, the speed of the two (D1).

import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { type BrowserContext, expect, type Page, test } from "@playwright/test";

import { fasterCopy } from "../src/copy/look";
import { messages } from "../src/copy/messages";
import { exportTo, frameCount, outDurationMs, timeMapOf } from "./helpers/cuts";
import { genFixture, patient, verifyMp4 } from "./helpers/fixtures";
import { openClipSignedIn } from "./helpers/long-windows";

const CLIP = genFixture("speech/speech_60s_portrait.mp4");
/** The verifier's checks (TS §27.2); 2 is the size's. */
const VERIFIER_CHECKS = 11;

/** The video's width and height, as ffprobe reads them. */
function sizeOf(file: string): [number, number] {
  const out = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", file], { encoding: "utf8" });
  const [w, h] = out.trim().split(",").map(Number);
  return [w ?? 0, h ?? 0];
}

/** "Faster: 720p" clicked, its download saved to `file`; its name and the time the export took. */
async function exportFaster(page: Page, file: string): Promise<{ name: string; ms: number }> {
  const outcome = page.getByTestId("export-outcome");
  if ((await outcome.count()) > 0) {
    await outcome.getByRole("button", { name: messages.export.summary.close, exact: true }).click();
  }
  const arriving = page.waitForEvent("download", { timeout: patient(240_000) });
  const started = Date.now();
  await page.getByTestId("export-faster").click();
  const download = await arriving;
  const ms = Date.now() - started;
  await download.saveAs(file);
  await expect(page.getByTestId("export-done")).toHaveText(messages.export.done, { timeout: 30_000 });
  return { name: download.suggestedFilename(), ms };
}

test.describe.serial("\"Faster: 720p\" on dist-look", () => {
  test.setTimeout(patient(900_000));

  const scratch = mkdtempSync(path.join(tmpdir(), "offcut-look-720-"));
  let context: BrowserContext;
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    context = await browser.newContext({ acceptDownloads: true });
    page = await context.newPage();
    await openClipSignedIn(page, CLIP, { plan: "creator" });
  });

  test.afterAll(async () => {
    await context.close();
    rmSync(scratch, { recursive: true, force: true });
  });

  test("a Creator's 720p export: 720 x 1280, named -720p, the 1080p file's frames, no watermark", async () => {
    await expect(page.getByTestId("export-faster")).toHaveText(fasterCopy.button);
    const programMs = outDurationMs(await timeMapOf(page));

    const full = path.join(scratch, "full.mp4");
    const fullStarted = Date.now();
    await exportTo(page, full);
    const fullMs = Date.now() - fullStarted;
    expect(sizeOf(full), "Export stays 1080p").toEqual([1080, 1920]);

    const fast = path.join(scratch, "fast.mp4");
    const { name, ms } = await exportFaster(page, fast);
    expect(name).toMatch(/^offcut-\d{8}-\d{4}-720p\.mp4$/);
    expect(sizeOf(fast)).toEqual([720, 1280]);
    expect(frameCount(fast), "the same short").toBe(frameCount(full));

    const verdict = verifyMp4(fast, "creator", programMs);
    for (let check = 1; check <= VERIFIER_CHECKS; check += 1) {
      if (check !== 2) {
        expect(verdict.output, `check ${String(check)}`).toContain(`PASS ${String(check)}`);
      }
    }
    const failed = verdict.output
      .split("\n")
      .map((line) => line.trimEnd())
      .filter((line) => line.startsWith("FAIL"));
    expect(failed, verdict.output).toHaveLength(1);
    expect(failed[0], "check 2's one fault is the size").toMatch(/^FAIL 2\b.*the size is 720x1280, expected 1080x1920 for creator$/);
    expect(failed[0]).not.toContain(";");
    process.stdout.write(`      look-export-720: 1080p export ${String(fullMs)} ms, 720p export ${String(ms)} ms, ${String(programMs)} ms of program\n`);
  });
});
