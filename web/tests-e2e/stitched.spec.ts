// V6.3 (P238, TS §44 acceptance, F-9): a short stitched from three parts of
// the markers fixture, out of source order, through `makeShort` (part files
// copied by `remux_range`, as `run-source-pipeline.ts` will copy them), is
// exported on the flags build and passes the verifier's 11 checks at the
// expected duration, check 8 against the same parts cut and joined by ffmpeg.
// Every white marker frame of the export comes from the source time it should
// (the fixture's frames at 5, 15, …, 55 s and the recording's own at 4.033 s);
// the captions run on across both joins. The idea of a frame whose origin is
// known by its look is the known-frame fixture approach (TS §53.4: ours is one
// uniform white frame of a real recording, found by its mean, not a drawn
// scene). Project `media-flags`, on a development machine (no @no-gpu case).

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { expect, test } from "@playwright/test";

import type { Transcript } from "../src/gen/domain";
import {
  exportTo,
  FRAME_MS,
  frameCount,
  framesFor,
  keptSpans,
  makeShortOf,
  outDurationMs,
  programAt,
  referenceOf,
  type Spanned,
  timeMapOf,
  whiteFrames,
} from "./helpers/cuts";
import { captionMirror, expectAllChecks, genFixture, patient, readIndexedDb, seekTo, verifyMp4 } from "./helpers/fixtures";
import { openClipSignedIn } from "./helpers/long-windows";

const MARKERS = genFixture("speech/speech_60s_markers.mp4");
/** Three parts out of source order (CP 2a's, accepted by the founder): 8 s, 8 s and 7 s. */
const PARTS: readonly Spanned[] = [
  { start: 40_000, end: 48_000 },
  { start: 8_000, end: 16_000 },
  { start: 24_000, end: 31_000 },
];
/** The fixture's white frames, in its own time: the recording's at 4.033 s, then the markers (D-531, §16.2). */
const SOURCE_WHITE_MS = [4_033, 5_000, 15_000, 25_000, 35_000, 45_000, 55_000];
/** How far either side of a join the captions are read. */
const AROUND_JOIN_MS = 300;

/** Where source time `t` plays on the short's own clock, or `null` when no part holds it. */
function shortAt(t: number): number | null {
  let at = 0;
  for (const part of PARTS) {
    if (t >= part.start && t < part.end) {
      return at + (t - part.start);
    }
    at += part.end - part.start;
  }
  return null;
}

/** The source spans that `spans` of the short's own clock come from, in play order. */
function sourceSpans(spans: Spanned[]): Spanned[] {
  const out: Spanned[] = [];
  for (const span of spans) {
    let at = 0;
    for (const part of PARTS) {
      const length = part.end - part.start;
      const [a, b] = [Math.max(span.start, at), Math.min(span.end, at + length)];
      if (a < b) {
        out.push({ start: part.start + (a - at), end: part.start + (b - at) });
      }
      at += length;
    }
  }
  return out;
}

const scratch = mkdtempSync(path.join(tmpdir(), "offcut-stitched-"));
test.afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

test("three parts out of order: checks 1-11 at the expected duration; each marker from its source time; captions across the joins", async ({ page }) => {
  test.setTimeout(patient(900_000));
  await openClipSignedIn(page, MARKERS, { plan: "creator" });
  const id = await makeShortOf(page, [...PARTS]);
  const map = await timeMapOf(page);
  const expectedMs = outDurationMs(map);
  // The short's own clock is its parts end to end; its map can only shorten it.
  expect(expectedMs).toBeLessThanOrEqual(PARTS.reduce((sum, p) => sum + p.end - p.start, 0));

  const file = path.join(scratch, "short.mp4");
  await exportTo(page, file);
  expect(frameCount(file)).toBe(framesFor(expectedMs));

  // Every white frame of the export is a marker of a part, where its source time plays.
  const expected = SOURCE_WHITE_MS.map((t) => shortAt(t))
    .map((t) => (t === null ? null : programAt(map, t)))
    .filter((at): at is number => at !== null)
    .map((at) => Math.round(at / FRAME_MS))
    .sort((a, b) => a - b);
  expect(expected.length, "the parts hold markers").toBeGreaterThanOrEqual(PARTS.length);
  const found = whiteFrames(file);
  expect(found.length, `white frames ${found.join(", ")}, expected ${expected.join(", ")}`).toBe(expected.length);
  found.forEach((frame, i) => {
    expect(Math.abs(frame - (expected[i] ?? Number.NaN)), `marker ${String(i)} at frame ${String(frame)}`).toBeLessThanOrEqual(1);
  });

  // All 11 checks, check 8 against the same source spans cut and joined by ffmpeg.
  const reference = path.join(scratch, "short-reference.mp4");
  referenceOf(MARKERS, sourceSpans(keptSpans(map)), reference);
  expectAllChecks(verifyMp4(file, "creator", expectedMs, reference), { flashes: expected.length });

  // The captions run on across each join between parts: the short's words are
  // in order, on its clock, and some are said on both sides of the join.
  const record = (await readIndexedDb(page, "transcripts", id)) as { value: { transcript: Transcript } } | undefined;
  const words = record?.value.transcript.words ?? [];
  expect(words.length).toBeGreaterThan(0);
  words.forEach((w, i) => {
    expect(w.start_ms, `word ${String(i)}`).toBeLessThanOrEqual(w.end_ms);
    expect(w.start_ms, `word ${String(i)} after the one before`).toBeGreaterThanOrEqual(words[i - 1]?.start_ms ?? 0);
  });
  let played = 0;
  const partJoins = PARTS.slice(0, -1).map((p) => (played += p.end - p.start));
  for (const join of partJoins) {
    expect(words.some((w) => w.end_ms <= join && w.end_ms > join - 1_000), `a word before ${String(join)}`).toBe(true);
    expect(words.some((w) => w.start_ms >= join && w.start_ms < join + 1_000), `a word after ${String(join)}`).toBe(true);
    const at = programAt(map, join);
    if (at === null) {
      continue;
    }
    for (const t of [at - AROUND_JOIN_MS, at + AROUND_JOIN_MS]) {
      await seekTo(page, t);
      await expect.poll(async () => (await captionMirror(page)).text, { message: `a caption at ${String(t)} ms`, timeout: 10_000 }).not.toBe("");
    }
  }
});
