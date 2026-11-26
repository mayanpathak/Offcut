// V6.4 (v6.4implementation D-565, D-566, §7.2, P245; P246 adds the rest):
// Opus beyond import, through the real media worker on the flags build.
// A part copied by `remux_range` from yt-dlp's structure, and a region of it
// from 30 s, sound where the AAC twin's do (TE-33's part measurement,
// repeated on `remux_range`'s own output); `pcm16` resumed from 30 s on the
// source does too; and a 12-minute Opus source's `pcm16` has its exact
// length and the AAC version's level within 1 dB. The clicks fixtures hold
// a 1 ms click every 47,856 samples at 48 kHz; each click is found by a
// matched filter on its 1 ms. Project `media-flags`, on a development
// machine (no @no-gpu case).
//
// P246 (§14.3): end to end on the flags build. The AAC twin
// (`speech_60s_portrait.mp4`), then both Opus structures (ffmpeg's and
// yt-dlp's), each dropped, processed, exported and put through the 11 checks
// against its own kept spans; lip-sync: each Opus export's sound against the
// AAC twin's export at the same recording times (through each clip's map),
// cross-correlated, within 5 ms. `rej_opus_surround.mp4` is refused here;
// on `dist/` (the flag off) `speech_60s_opus.mp4` is refused with
// `REJECT_AUDIO_CODEC`'s words of today (AQ-1).

import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { messages } from "../src/copy/messages";
import type { RejectReason, TimeMap } from "../src/gen/domain";
import { exportTo, keptSpans, outDurationMs, programAt, referenceOf, timeMapOf } from "./helpers/cuts";
import { installFakeApi } from "./helpers/fake-api";
import { dropClip, expectAllChecks, genFixture, patient, rejectCodeOf, routeAssets, verifyMp4 } from "./helpers/fixtures";
import { openClipSignedIn } from "./helpers/long-windows";

const OPUS_WEBM = genFixture("speech/opus_clicks_webm_remux.mp4");
const OPUS_FFMPEG = genFixture("speech/opus_clicks.mp4");
const AAC = genFixture("speech/aac_clicks.mp4");
const LONG_OPUS = genFixture("long_12min_opus.mp4");
const LONG_AAC = genFixture("long_12min.mp4");

/** ±1 ms at 48 kHz (TE-33's pass line). */
const LINE_48 = 48;
/** The same at 16 kHz. */
const LINE_16 = 16;

type Hooks = {
  partSound(file: File, span: { start: number; end: number }, handle: number, reads: { fromMs: number; toMs: number }[]): Promise<{ startsAt: number; pcm48: Float32Array[] }>;
  sourcePcm16(file: File, fromSeconds: number): Promise<{ pcm16: Float32Array; levelP95: number; durationMs: number }>;
};

/** Click k's position in samples, from source sample `origin` on, keyed by k; at `rate`. */
type Clicks = Record<number, number>;

async function openApp(page: Page): Promise<void> {
  await installFakeApi(page);
  await page.goto("/app");
  await expect(page.getByTestId("drop-zone")).toBeVisible({ timeout: 60_000 });
  await page.waitForFunction(() => "__offcutDev" in window);
}

/** Serves `fixture` to the page at a fresh address and returns it. */
async function served(page: Page, fixture: string): Promise<string> {
  const address = `/e2e-fixture/${randomUUID()}`;
  await page.route(`**${address}`, (route) => route.fulfill({ path: fixture, contentType: "video/mp4" }));
  return address;
}

/**
 * The fixture's part over 20-40 s copied by `remux_range` and read back
 * whole and from 30 s by `partAudio` (48 kHz), the clicks of each found in the page.
 */
async function partClicks(page: Page, fixture: string): Promise<{ startsAt: number; whole: Clicks; region: Clicks }> {
  const url = await served(page, fixture);
  return page.evaluate(async (address) => {
    const find = (mono: Float32Array, origin: number, period: number, width: number): Record<number, number> => {
      const reach = Math.round(period / 100);
      const found: Record<number, number> = {};
      for (let k = Math.ceil((origin + reach) / period); ; k += 1) {
        const expected = k * period - origin;
        if (expected + reach + width >= mono.length) {
          return found;
        }
        let sum = 0;
        for (let i = expected - reach; i < expected - reach + width; i += 1) {
          sum += mono[i] ?? 0;
        }
        let best = sum;
        let at = expected - reach;
        for (let i = expected - reach + 1; i <= expected + reach; i += 1) {
          sum += (mono[i + width - 1] ?? 0) - (mono[i - 1] ?? 0);
          if (sum > best) {
            best = sum;
            at = i;
          }
        }
        found[k] = at - expected;
      }
    };
    const blob = await (await fetch(address)).blob();
    const file = new File([blob], "source.mp4", { type: "video/mp4" });
    const hooks = (window as unknown as { __offcutDev: Hooks }).__offcutDev;
    const got = await hooks.partSound(file, { start: 20_000, end: 40_000 }, 0, [
      { fromMs: 20_000, toMs: 40_000 },
      { fromMs: 30_000, toMs: 40_000 },
    ]);
    const [whole, region] = got.pcm48;
    if (whole === undefined || region === undefined) {
      throw new Error("partSound gave fewer reads than asked");
    }
    return { startsAt: got.startsAt, whole: find(whole, 20 * 48_000, 47_856, 48), region: find(region, 30 * 48_000, 47_856, 48) };
  }, url);
}

/** `pcm16.f32` of the fixture written from 30 s on, its clicks after 30 s found in the page (16 kHz). */
async function pcm16Clicks(page: Page, fixture: string): Promise<Clicks> {
  const url = await served(page, fixture);
  return page.evaluate(async (address) => {
    const blob = await (await fetch(address)).blob();
    const file = new File([blob], "source.mp4", { type: "video/mp4" });
    const hooks = (window as unknown as { __offcutDev: Hooks }).__offcutDev;
    const { pcm16 } = await hooks.sourcePcm16(file, 30);
    // 47,856 samples at 48 kHz are 15,952 at 16 kHz; the click is 16 samples long there.
    const period = 15_952;
    const width = 16;
    const reach = Math.round(period / 100);
    const found: Record<number, number> = {};
    for (let k = Math.ceil((30 * 16_000 + reach) / period); k * period + reach + width < pcm16.length; k += 1) {
      const expected = k * period;
      let sum = 0;
      for (let i = expected - reach; i < expected - reach + width; i += 1) {
        sum += pcm16[i] ?? 0;
      }
      let best = sum;
      let at = expected - reach;
      for (let i = expected - reach + 1; i <= expected + reach; i += 1) {
        sum += (pcm16[i + width - 1] ?? 0) - (pcm16[i - 1] ?? 0);
        if (sum > best) {
          best = sum;
          at = i;
        }
      }
      found[k] = at - expected;
    }
    return found;
  }, url);
}

/** Each Opus click's offset from the AAC twin's, in samples; every click of either must be in both. */
function offsets(opus: Clicks, aac: Clicks): number[] {
  expect(Object.keys(opus).sort()).toEqual(Object.keys(aac).sort());
  return Object.entries(opus).map(([k, at]) => at - (aac[Number(k)] ?? Number.NaN));
}

test.describe("Opus beyond import (P245)", () => {
  test.beforeEach(async ({ page }) => {
    await openApp(page);
  });

  test("a remux_range part over 20-40 s and a region of it from 30 s sound where the AAC twin's do, on both Opus structures", async ({ page }) => {
    const aac = await partClicks(page, AAC);
    expect(Object.keys(aac.whole)).toHaveLength(20);
    expect(Object.keys(aac.region)).toHaveLength(10);
    for (const fixture of [OPUS_WEBM, OPUS_FFMPEG]) {
      const opus = await partClicks(page, fixture);
      // The same sync sample starts both parts (the twins share their video).
      expect(opus.startsAt).toBe(aac.startsAt);
      for (const [name, got] of [
        ["part", offsets(opus.whole, aac.whole)],
        ["region from 30 s", offsets(opus.region, aac.region)],
      ] as const) {
        const worst = Math.max(...got.map(Math.abs));
        // TE-33's part measurement on `remux_range`'s own output (P245 records it).
        process.stdout.write(`      ${path.basename(fixture)} ${name}: offsets ${String(Math.min(...got))}..${String(Math.max(...got))} samples at 48 kHz (n ${String(got.length)})
`);
        expect(worst, `${fixture}, ${name}: ${JSON.stringify(got)}`).toBeLessThanOrEqual(LINE_48);
      }
    }
  });

  test("pcm16 written from 30 s on the source sounds where the AAC twin's does", async ({ page }) => {
    const aac = await pcm16Clicks(page, AAC);
    expect(Object.keys(aac).length).toBeGreaterThanOrEqual(29);
    const opus = await pcm16Clicks(page, OPUS_WEBM);
    const got = offsets(opus, aac);
    process.stdout.write(`      pcm16 from 30 s: offsets ${String(Math.min(...got))}..${String(Math.max(...got))} samples at 16 kHz (n ${String(got.length)})
`);
    expect(Math.max(...got.map(Math.abs)), JSON.stringify(got)).toBeLessThanOrEqual(LINE_16);
  });

  test("a 12-minute Opus source's pcm16 has its exact length and the AAC version's level within 1 dB", async ({ page }) => {
    test.setTimeout(300_000);
    const measure = async (fixture: string) => {
      const url = await served(page, fixture);
      return page.evaluate(async (address) => {
        const blob = await (await fetch(address)).blob();
        const file = new File([blob], "source.mp4", { type: "video/mp4" });
        const hooks = (window as unknown as { __offcutDev: Hooks }).__offcutDev;
        const { pcm16, levelP95, durationMs } = await hooks.sourcePcm16(file, 0);
        return { samples: pcm16.length, levelP95, durationMs };
      }, url);
    };
    const opus = await measure(LONG_OPUS);
    const aac = await measure(LONG_AAC);
    process.stdout.write(
      `      pcm16 12 min: Opus ${String(opus.samples)} samples (${String(opus.durationMs)} ms), level p95 ${String(opus.levelP95)} dBFS; AAC ${String(aac.samples)} (${String(aac.durationMs)} ms), ${String(aac.levelP95)} dBFS
`,
    );
    expect(opus.samples).toBe(Math.round(opus.durationMs * 16));
    expect(aac.samples).toBe(Math.round(aac.durationMs * 16));
    expect(Math.abs(opus.levelP95 - aac.levelP95), `${String(opus.levelP95)} vs ${String(aac.levelP95)} dBFS`).toBeLessThanOrEqual(1);
  });
});

// --- P246: end to end -----------------------------------------------------------

const AAC_TWIN = genFixture("speech/speech_60s_portrait.mp4");
const OPUS_60 = genFixture("speech/speech_60s_opus.mp4");
const OPUS_60_WEBM = genFixture("speech/speech_60s_opus_webm_remux.mp4");
const SURROUND = genFixture("rej_opus_surround.mp4");
/** `dist/` (the flag off), served beside `dist-flags/` by playwright.config.ts (its PREVIEW_URL). */
const DIST_URL = "http://localhost:4173";
/** The plan's lip-sync line (§14.3). */
const SYNC_LINE_MS = 5;
/** How far either way the lip-sync search looks: 20 ms at 48 kHz. */
const SYNC_REACH = 960;
/** Each lip-sync window: 3 s of the recording, inside a kept span of both maps. */
const SYNC_WINDOW_MS = 3_000;
/** The recording times whose windows are compared, where both maps keep them whole. */
const SYNC_CENTRES_MS = [10_000, 20_000, 30_000, 40_000, 50_000];
/** At least this many windows are compared. */
const SYNC_WINDOWS_MIN = 3;
/** `REJECT_AUDIO_CODEC`'s words today (AQ-1: they change in the release that turns `opus_audio` on). */
const AUDIO_CODEC_TODAY = {
  title: "This audio format is not supported",
  body: "Offcut reads AAC audio, and this file uses another format.",
  action: "Export the clip with AAC audio, then drop it again.",
};

type Exported = { file: string; map: TimeMap };

/** The export's sound, mono at 48 kHz, as ffmpeg decodes it. */
function exportPcm(file: string): Float32Array {
  const out = execFileSync("ffmpeg", ["-v", "error", "-nostdin", "-i", file, "-map", "0:a:0", "-ac", "1", "-ar", "48000", "-f", "f32le", "-"], {
    maxBuffer: 64 * 1024 * 1024,
  });
  return new Float32Array(out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength - (out.byteLength % 4)));
}

/**
 * Where `theirs` (from sample `at`) lies against `ours` (from sample `from`),
 * over `n` samples: the lag of the highest normalised correlation, with a
 * parabola's fraction, in samples; and that correlation.
 */
function lagOf(ours: Float32Array, from: number, theirs: Float32Array, at: number, n: number): { lag: number; fit: number } {
  let oo = 0;
  for (let i = 0; i < n; i += 1) {
    oo += (ours[from + i] ?? 0) ** 2;
  }
  const scores: number[] = [];
  for (let lag = -SYNC_REACH; lag <= SYNC_REACH; lag += 1) {
    let ot = 0;
    let tt = 0;
    for (let i = 0; i < n; i += 1) {
      const t = theirs[at + lag + i] ?? 0;
      ot += (ours[from + i] ?? 0) * t;
      tt += t * t;
    }
    scores.push(oo > 0 && tt > 0 ? ot / Math.sqrt(oo * tt) : 0);
  }
  const best = scores.indexOf(Math.max(...scores));
  const [before, peak, after] = [scores[best - 1], scores[best] ?? 0, scores[best + 1]];
  let fraction = 0;
  if (before !== undefined && after !== undefined && before - 2 * peak + after < 0) {
    fraction = (before - after) / (2 * (before - 2 * peak + after));
  }
  return { lag: best - SYNC_REACH + fraction, fit: peak };
}

/** Each compared window's offset of `theirs` against the AAC twin's export, in ms, at the same recording times. */
function lipSync(twin: Exported, theirs: Exported): { centre: number; ms: number; fit: number }[] {
  const ours = exportPcm(twin.file);
  const other = exportPcm(theirs.file);
  const found: { centre: number; ms: number; fit: number }[] = [];
  for (const centre of SYNC_CENTRES_MS) {
    const [start, end] = [centre - SYNC_WINDOW_MS / 2, centre + SYNC_WINDOW_MS / 2];
    const whole = (map: TimeMap): number | null => {
      const [a, b] = [programAt(map, start), programAt(map, end - 1)];
      return a !== null && b !== null && b - a === SYNC_WINDOW_MS - 1 ? a : null;
    };
    const [a, b] = [whole(twin.map), whole(theirs.map)];
    if (a === null || b === null) {
      continue;
    }
    const { lag, fit } = lagOf(ours, Math.round(a * 48), other, Math.round(b * 48), SYNC_WINDOW_MS * 48);
    found.push({ centre, ms: lag / 48, fit });
  }
  return found;
}

/** The page shows `code`'s refusal with `words`. */
async function expectRefusedWith(page: Page, code: RejectReason, words: { title: string; body: string; action: string }): Promise<void> {
  const panel = page.getByTestId("clip-rejected");
  await expect(panel).toBeVisible({ timeout: 60_000 });
  expect(await rejectCodeOf(page)).toBe(code);
  await expect(panel.getByRole("heading")).toHaveText(words.title);
  await expect(panel).toContainText(words.body);
  await expect(panel).toContainText(words.action);
}

test.describe("Opus end to end (P246)", () => {
  test.describe.configure({ mode: "serial" });

  const scratch = mkdtempSync(path.join(tmpdir(), "offcut-opus-"));
  const exported = new Map<string, Exported>();
  test.afterAll(() => {
    rmSync(scratch, { recursive: true, force: true });
  });

  /** `fixture` processed on the flags build, exported, and put through the 11 checks against its kept spans. */
  async function exportChecked(page: Page, fixture: string): Promise<Exported> {
    await openClipSignedIn(page, fixture, { plan: "creator" });
    const map = await timeMapOf(page);
    const name = path.basename(fixture, ".mp4");
    const file = path.join(scratch, `${name}.mp4`);
    await exportTo(page, file);
    const reference = path.join(scratch, `${name}-reference.mp4`);
    referenceOf(fixture, keptSpans(map), reference);
    const verdict = verifyMp4(file, "creator", outDurationMs(map), reference);
    const sync = verdict.output.match(/INFO 8: window at [^\n]*/g) ?? [];
    process.stdout.write(`      ${name}: ${String(outDurationMs(map))} ms out, ${String(keptSpans(map).length)} kept span(s); ${sync.join("; ")}\n`);
    expectAllChecks(verdict);
    return { file, map };
  }

  test("the AAC twin: ready, exported, the 11 checks", async ({ page }) => {
    test.setTimeout(patient(600_000));
    exported.set("aac", await exportChecked(page, AAC_TWIN));
  });

  for (const [label, fixture] of [
    ["ffmpeg's structure", OPUS_60],
    ["yt-dlp's structure", OPUS_60_WEBM],
  ] as const) {
    test(`Opus, ${label}: ready, exported, the 11 checks, and in sync with the AAC twin's export within 5 ms`, async ({ page }) => {
      test.setTimeout(patient(600_000));
      const twin = exported.get("aac");
      if (twin === undefined) {
        throw new Error("the AAC twin's export is missing");
      }
      const opus = await exportChecked(page, fixture);
      const sync = lipSync(twin, opus);
      const line = sync.map((w) => `${String(w.centre / 1000)} s ${w.ms.toFixed(2)} ms (r ${w.fit.toFixed(2)})`).join(", ");
      process.stdout.write(`      ${path.basename(fixture)} lip-sync vs the AAC twin: ${line}\n`);
      expect(sync.length, "windows kept whole by both maps").toBeGreaterThanOrEqual(SYNC_WINDOWS_MIN);
      for (const w of sync) {
        expect(Math.abs(w.ms), `${String(w.centre)} ms: ${JSON.stringify(sync)}`).toBeLessThanOrEqual(SYNC_LINE_MS);
      }
    });
  }
});

test("rej_opus_surround.mp4 (six channels, family 1) is refused on the flags build", async ({ page }) => {
  await installFakeApi(page);
  await routeAssets(page);
  await page.goto("/app");
  await expect(page.getByTestId("drop-zone")).toBeVisible({ timeout: 30_000 });
  await dropClip(page, SURROUND);
  await expectRefusedWith(page, "REJECT_AUDIO_CODEC", messages.rejections.REJECT_AUDIO_CODEC);
});

test("on dist/ (opus_audio off) speech_60s_opus.mp4 is refused with REJECT_AUDIO_CODEC's words of today", async ({ page }, testInfo) => {
  test.skip(testInfo.config.metadata.deployed === true, "dist/ is served beside dist-flags/ only locally");
  await installFakeApi(page);
  await routeAssets(page);
  await page.goto(`${DIST_URL}/app`);
  await expect(page.getByTestId("drop-zone")).toBeVisible({ timeout: 30_000 });
  await dropClip(page, OPUS_60);
  expect(messages.rejections.REJECT_AUDIO_CODEC).toEqual(AUDIO_CODEC_TODAY);
  await expectRefusedWith(page, "REJECT_AUDIO_CODEC", AUDIO_CODEC_TODAY);
});
