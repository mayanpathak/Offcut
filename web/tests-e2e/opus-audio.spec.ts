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

import { randomUUID } from "node:crypto";
import path from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { installFakeApi } from "./helpers/fake-api";
import { genFixture } from "./helpers/fixtures";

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
