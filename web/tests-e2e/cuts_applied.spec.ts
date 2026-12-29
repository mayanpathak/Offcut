// V6.3 (P238, TS §44 and INV-5): a cut clip exports as long as its map says.
// The pause fixture on the flags build (`cuts` on, no AI plan: DC-21's rules
// cuts) exports `ceil(out_duration × 30 / 1000)` frames, within one frame of
// `out_duration`; the verifier's checks 3, 5 and 8 pass against the map, with
// check 8 comparing the sound and the white frames to the recording's kept
// spans joined by ffmpeg; restoring one cut makes the next export longer by
// exactly its span. A second case asks the fake `/plan` for cuts (prompt v3,
// F-8 A): the model's `Words` cut is applied once the filler switch is on
// (§8: `Words` cuts only with it), and restorable. Project
// `media-flags`, on a development machine (no @no-gpu case).

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { expect, type Page, test } from "@playwright/test";

import type { PlanRequest } from "../src/gen/api";
import {
  appliedOf,
  exportTo,
  FRAME_MS,
  frameCount,
  framesFor,
  keptSpans,
  outDurationMs,
  programAt,
  referenceOf,
  restoreOne,
  timeMapOf,
  videoMs,
  whiteFrames,
} from "./helpers/cuts";
import { installFakeApi } from "./helpers/fake-api";
import { messages } from "../src/copy/messages";
import { dropClip, ensureModelCached, expectTestBuild, genFixture, openTab, patient, routeAssets, sendQueuedAnalytics, type Verdict, verifyMp4 } from "./helpers/fixtures";
import { openClipSignedIn } from "./helpers/long-windows";
import { MODEL_WORDS_CUT, signedInPlan, withCutsAnswer } from "./helpers/plan-fixtures";

const PAUSE = genFixture("speech/speech_20s_long_pause.mp4");
const PORTRAIT = genFixture("speech/speech_60s_portrait.mp4");
/** The pause fixture's own white frames, in the recording (frames 60 and 450 at 30 fps). */
const PAUSE_WHITE_MS = [2_000, 15_000];

const scratch = mkdtempSync(path.join(tmpdir(), "offcut-cuts-"));
test.afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

/** Checks 3 (frames), 5 (length) and 8 (sound and white frames against the reference) passed, and 8 was measured. */
function expectChecks358(verdict: Verdict): void {
  for (const check of [3, 5, 8]) {
    expect(verdict.output, verdict.output).toContain(`PASS ${String(check)}`);
    expect(verdict.output, verdict.output).not.toContain(`FAIL ${String(check)}`);
  }
  expect(verdict.output).not.toMatch(/INFO 8: no --source/);
  expect(verdict.output).toMatch(/INFO 8: \d+ flashes compared/);
}

/** Exports the clip on `page` as `name`, checks it against the clip's map now, and gives the map's length and the frames. */
async function exportAgainstMap(page: Page, name: string): Promise<{ outMs: number; frames: number }> {
  const map = await timeMapOf(page);
  const outMs = outDurationMs(map);
  const file = path.join(scratch, `${name}.mp4`);
  await exportTo(page, file);
  const frames = frameCount(file);
  expect(frames, "INV-5: ceil(out_duration × 30 / 1000) frames").toBe(framesFor(outMs));
  expect(Math.abs(videoMs(file) - outMs), "within one frame of out_duration").toBeLessThanOrEqual(FRAME_MS);
  // The recording's own white frames, where the map plays them, one frame either way.
  const expected = PAUSE_WHITE_MS.map((t) => programAt(map, t))
    .filter((at): at is number => at !== null)
    .map((at) => Math.round(at / FRAME_MS));
  const found = whiteFrames(file);
  expect(found.length, `white frames ${found.join(", ")}, expected ${expected.join(", ")}`).toBe(expected.length);
  found.forEach((frame, i) => {
    expect(Math.abs(frame - (expected[i] ?? Number.NaN)), `white frame ${String(i)}`).toBeLessThanOrEqual(1);
  });
  const reference = path.join(scratch, `${name}-reference.mp4`);
  referenceOf(PAUSE, keptSpans(map), reference);
  expectChecks358(verifyMp4(file, "creator", outMs, reference));
  return { outMs, frames };
}

test("the pause fixture, cut: out_duration's frames; checks 3, 5, 8; a restored cut adds its span", async ({ page }) => {
  test.setTimeout(patient(900_000));
  await openClipSignedIn(page, PAUSE, { plan: "creator" });
  const applied = await appliedOf(page);
  expect(applied.length, "the rules cut the long pause").toBeGreaterThan(0);
  const cut = await exportAgainstMap(page, "cut");

  // One cut restored, as "Keep this" does: the map is longer by its span, and so the export.
  const [restored] = applied;
  if (restored === undefined) {
    throw new Error("no cut to restore");
  }
  const span = restored.removed.end - restored.removed.start;
  await restoreOne(page, restored);
  const after = await exportAgainstMap(page, "restored");
  expect(after.outMs - cut.outMs, `restoring ${restored.key} adds its ${String(span)} ms`).toBe(span);
  expect(after.frames - cut.frames, "the frames it adds").toBe(framesFor(after.outMs) - framesFor(cut.outMs));
});

test("prompt v3: a request that asks for cuts gets the model's Words cut, applied and restorable", async ({ page }) => {
  test.setTimeout(patient(600_000));
  await page.setViewportSize({ width: 1280, height: 800 });
  await ensureModelCached(page.context());
  const options = signedInPlan();
  const api = await installFakeApi(page, { ...options, plan: { response: withCutsAnswer(), cutsResponse: withCutsAnswer() } });
  await routeAssets(page);
  await page.goto("/app");
  await expect(page.getByTestId("drop-zone")).toBeVisible({ timeout: 30_000 });
  await expectTestBuild(page);
  await dropClip(page, PORTRAIT);
  await expect(page.getByTestId("preview-canvas")).toBeVisible({ timeout: patient(240_000) });

  // The flags build asks for cuts (F-8 A: only through the request's field).
  const asked = api.requests.filter((r) => r.path === "/plan").map((r) => r.body as PlanRequest);
  expect(asked).toHaveLength(1);
  expect(asked[0]?.cuts).toBe(true);

  // The model's plan kept its cut: V-7 dropped nothing (`plan_result` counts the drops by reason).
  await sendQueuedAnalytics(page);
  const result = api.eventsOf("plan_result").at(-1) as { props: { outcome: string; dropped_by_reason: Record<string, number> } } | undefined;
  expect(result?.props.outcome, JSON.stringify(result)).toBe("ok");
  expect(result?.props.dropped_by_reason, JSON.stringify(result)).toEqual({});
  // A `Words` cut applies only with the filler switch on (§8), which a new clip starts with (App D-1257):
  // it is there without a click, leaves when the switch goes off, and is back when it is on again.
  const kinds = async () => (await appliedOf(page)).map((c) => c.kind);
  await expect.poll(kinds, { timeout: 30_000 }).toContain("words");
  await openTab(page, messages.cuts.title);
  const fillers = page.getByRole("switch", { name: messages.cuts.fillers });
  await expect(fillers).toHaveAttribute("aria-checked", "true");
  await fillers.click();
  await expect.poll(kinds, { timeout: 30_000 }).not.toContain("words");
  await fillers.click();
  await expect.poll(kinds, { timeout: 30_000 }).toContain("words");
  const applied = await appliedOf(page);
  const words = applied.find((c) => c.kind === "words");
  expect(words, `the false start is cut: ${JSON.stringify(applied)}`).toBeDefined();
  if (words === undefined) {
    return;
  }
  // Removed: "There are" (words 73 and 74), between two pauses.
  expect(words.key).toBe(`words:${String(MODEL_WORDS_CUT.start)}`);
  const before = outDurationMs(await timeMapOf(page));
  await restoreOne(page, words);
  // As read (P238): the map grows by the span the cut reports, to the millisecond
  // (966 reported, 967 restored on D1: the frame grid's rounding; within a frame).
  const grown = outDurationMs(await timeMapOf(page)) - before;
  expect(Math.abs(grown - (words.removed.end - words.removed.start)), `grew ${String(grown)} ms`).toBeLessThanOrEqual(1);
});
