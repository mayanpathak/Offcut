// The device benchmark (TS §30): how long this machine takes for each stage
// of a clip. One run to warm up, then BENCH_RUNS (ten unless told) that are measured: each opens a
// page, drops the clip, waits for the preview, exports with a Creator token
// and waits for the download. The times are the app's own, read from the
// analytics events its fake API receives.
//
// It runs as the Playwright project `bench`, headed, against `vite preview`
// of a build made with the test key:
//
//   BENCH_DEVICE=<name> [BENCH_CLIP=reference|portrait|v3testclip] [BENCH_RUNS=<n>] pnpm bench:device
//
// V6.8 (v6.8implementation §7, G-13): with BENCH_BROLL=4 each run exports the clip with four B-rolls
// of the person's own, on the layers build (`pnpm build:e2e:layers`, served at 4181):
//
//   BENCH_DEVICE=<name> BENCH_BROLL=4 [BENCH_CLIP=...] [BENCH_RUNS=<n>] pnpm bench:device
//
// and writes bench/results/<name>-<yyyy-mm-dd>-<clip>-broll4.json.
//
// and writes bench/results/<name>-<yyyy-mm-dd>-<clip>.json, so that two clips
// can be benched on one day (v3implementation §19.19). The file holds numbers
// and words from fixed lists: nothing that was said in the clip, and no path.

import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { renameSync } from "node:fs";
import path from "node:path";

import { type BrowserContext, expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { messages } from "../web/src/copy/messages";
import { installFakeApi, mintEntitlementToken, seedEntitlement } from "../web/tests-e2e/helpers/fake-api";
import { dropClip, ensureModelCached, genFixture, referenceClip, routeAssets, sourceDurationMs, v3TestClip } from "../web/tests-e2e/helpers/fixtures";
import { readIndexedDb } from "../web/tests-e2e/helpers/fixtures";

declare global {
  interface Window {
    /** The largest reading of the page's memory so far, in bytes; `null` until one has come. */
    benchPeakBytes?: number | null;
  }
  interface Performance {
    // Chrome's, on a page that is cross-origin isolated. Not in the TypeScript library.
    measureUserAgentSpecificMemory?: () => Promise<{ bytes: number }>;
  }
}

/** How many runs are measured (v5implementation D-200). */
const RUNS = Number(process.env.BENCH_RUNS ?? "10");
if (!Number.isInteger(RUNS) || RUNS < 1) {
  throw new Error("BENCH_RUNS must be a whole number from 1");
}
/** G-13 (V6.8): four B-rolls in every run, on the layers build. */
const BROLL = process.env.BENCH_BROLL === "4";
if (BROLL) {
  test.use({ baseURL: "http://localhost:4181" });
}
/**
 * Where the four stand: six words from each of these shares of the clip's words, each the portrait fixture from its own
 * second. A B-roll added through the hook has no item in the box, so the page cannot say whether each was placed: the
 * bench times the export and does not check them (plan 7's reading of record, P413, read the feed itself).
 */
const BROLL_AT = [0.15, 0.35, 0.55, 0.75] as const;
const BROLL_WORDS = 6;
// V3 cleans the voice before the recognizer hears it (v3implementation D-91).
const STAGES = ["probe_audio", "audio_chain", "asr", "detect_scene", "render_encode", "mux"] as const;
type Stage = (typeof STAGES)[number];

/**
 * The clips `BENCH_CLIP` may name: the file, and the name the result gives
 * it, a fixture's and never a path. Each is looked up only when chosen.
 */
const CLIPS = {
  // The D-64 clip, as V2 benched it.
  reference: () => {
    const file = referenceClip();
    return { file, name: path.basename(file) };
  },
  portrait: () => ({ file: genFixture("speech/speech_60s_portrait.mp4"), name: "speech/speech_60s_portrait.mp4" }),
  v3testclip: () => {
    const file = v3TestClip();
    if (file === null) {
      throw new Error("BENCH_CLIP=v3testclip needs testclips/v3testclip.mp4, which is on D1 only");
    }
    return { file, name: "v3testclip.mp4" };
  },
} satisfies Record<string, () => { file: string; name: string }>;
type ClipKey = keyof typeof CLIPS;

/** How often the page's memory is read (v2implementation §23.10). */
const MEMORY_SAMPLE_MS = 2_000;
const READY_TIMEOUT_MS = 300_000;
const EXPORT_TIMEOUT_MS = 300_000;
/** Analytics sends what it has every 10 s. */
const FLUSH_WAIT_MS = 30_000;
/** A run is a pipeline and an export; the warm-up and the measured ones, with room for a slow machine. */
const BENCH_TIMEOUT_MS = (RUNS + 1) * 11 * 60_000;

const ROOT = path.resolve(import.meta.dirname, "..");

type Run = { stages: Record<Stage, number>; totalMs: number; asrBackend: string; peakBytes: number | null };
type Series = { ms: number[]; median: number; p90: number };

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length / 2;
  const upper = sorted[Math.floor(middle)] ?? 0;
  return sorted.length % 2 === 1 ? upper : ((sorted[middle - 1] ?? 0) + upper) / 2;
}

/** The value that nine in ten are at or under: the nearest rank. */
function p90(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.ceil(sorted.length * 0.9) - 1] ?? 0;
}

const series = (ms: number[]): Series => ({ ms, median: median(ms), p90: p90(ms) });

function propsOf(event: unknown): Record<string, unknown> {
  if (typeof event === "object" && event !== null && "props" in event && typeof event.props === "object" && event.props !== null) {
    return { ...event.props };
  }
  return {};
}

/** G-13: four B-rolls of the person's own over the open clip, through the development hook, then its preview again. */
async function fourBrolls(page: Page): Promise<void> {
  const file = genFixture("speech/speech_60s_portrait.mp4");
  await page.route("**/bench-broll.mp4", (route) => route.fulfill({ path: file, contentType: "video/mp4" }));
  const clipId = await page.evaluate(() => (window as unknown as { __offcutDev: { readySnapshots(): { clipId: string }[] } }).__offcutDev.readySnapshots().at(-1)?.clipId ?? "");
  const stored = (await readIndexedDb(page, "transcripts", clipId)) as { value: { transcript: { words: unknown[] } } } | undefined;
  const count = stored?.value.transcript.words.length ?? 0;
  if (count < 40) {
    throw new Error("G-13 needs a clip of at least 40 words");
  }
  for (const [nth, share] of BROLL_AT.entries()) {
    const start = Math.floor(count * share);
    await page.evaluate(
      async ({ start, end, from }) => {
        const blob = new Blob([await (await fetch("/bench-broll.mp4")).arrayBuffer()], { type: "video/mp4" });
        await (window as unknown as { __offcutDev: { addBroll(...p: unknown[]): Promise<unknown> } }).__offcutDev.addBroll(blob, { start, end }, "cover", from);
      },
      { start, end: start + BROLL_WORDS, from: (nth + 1) * 1_000 },
    );
  }
  await expect(page.getByRole("button", { name: messages.preview.play, exact: true })).toBeEnabled({ timeout: READY_TIMEOUT_MS });
}

function wholeNumber(value: unknown, what: string): number {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw new Error(`${what} is not a whole number`);
  }
  return value;
}

/** One clip, from the drop to the downloaded file, in a new page of `context`. */
async function oneRun(context: BrowserContext, clip: string): Promise<Run> {
  const page = await context.newPage();
  try {
    await page.addInitScript((everyMs) => {
      window.benchPeakBytes = null;
      const measure = performance.measureUserAgentSpecificMemory?.bind(performance);
      if (measure === undefined) {
        return;
      }
      setInterval(() => {
        // A reading arrives when the browser next collects garbage, which may be seconds later.
        void measure().then(
          (reading) => {
            window.benchPeakBytes = Math.max(window.benchPeakBytes ?? 0, reading.bytes);
          },
          () => undefined,
        );
      }, everyMs);
    }, MEMORY_SAMPLE_MS);
    const api = await installFakeApi(page);
    await routeAssets(page);
    await page.goto("/app");
    await expect(page.getByTestId("drop-zone")).toBeVisible({ timeout: 30_000 });

    await dropClip(page, clip);
    await expect(page.getByTestId("preview-canvas")).toBeVisible({ timeout: READY_TIMEOUT_MS });
    if (BROLL) {
      await fourBrolls(page);
    }
    await seedEntitlement(page, mintEntitlementToken());
    const arriving = page.waitForEvent("download", { timeout: EXPORT_TIMEOUT_MS });
    await page.getByRole("button", { name: messages.export.button, exact: true }).click();
    const download = await arriving;
    // The file is not what is measured: it is let go as soon as it is whole.
    await download.path();
    await download.delete();
    await expect.poll(() => api.eventsOf("export_done").length, { timeout: FLUSH_WAIT_MS }).toBe(1);

    const stages = {} as Record<Stage, number>;
    let asrBackend = "unknown";
    for (const event of api.eventsOf("stage_timing")) {
      const props = propsOf(event);
      const stage = STAGES.find((name) => name === props.stage);
      if (stage !== undefined) {
        stages[stage] = wholeNumber(props.duration_ms, `stage_timing.${stage}`);
      }
      if (stage === "asr" && typeof props.asr_backend === "string") {
        asrBackend = props.asr_backend;
      }
    }
    for (const stage of STAGES) {
      wholeNumber(stages[stage], `the time of ${stage}`);
    }
    const pipelineMs = wholeNumber(propsOf(api.eventsOf("pipeline_done")[0]).total_ms, "pipeline_done.total_ms");
    const exportMs = wholeNumber(propsOf(api.eventsOf("export_done")[0]).total_ms, "export_done.total_ms");
    const peakBytes = await page.evaluate(() => window.benchPeakBytes ?? null);
    return { stages, totalMs: pipelineMs + exportMs, asrBackend, peakBytes };
  } finally {
    await page.close();
  }
}

test(`device bench: one warm-up, then ${String(RUNS)} measured runs of the clip BENCH_CLIP names`, async ({ context, browser }) => {
  test.setTimeout(BENCH_TIMEOUT_MS);
  const device = process.env.BENCH_DEVICE;
  if (device === undefined || !/^[a-z0-9]+$/.test(device)) {
    throw new Error("BENCH_DEVICE names the machine in lower-case letters and digits, as in BENCH_DEVICE=d1");
  }
  const clipKey = process.env.BENCH_CLIP ?? "reference";
  const chosen: ClipKey | undefined = Object.keys(CLIPS).find((key): key is ClipKey => key === clipKey);
  if (chosen === undefined) {
    throw new Error(`BENCH_CLIP is one of ${Object.keys(CLIPS).join(", ")} (reference when unset)`);
  }
  const clip = CLIPS[chosen]();
  await ensureModelCached(context);

  // The first run of a browser is slower than the ones after it, and is kept out of the numbers.
  await oneRun(context, clip.file);
  const runs: Run[] = [];
  for (let index = 0; index < RUNS; index += 1) {
    runs.push(await oneRun(context, clip.file));
  }

  const peaks = runs.map((run) => run.peakBytes).filter((bytes) => bytes !== null);
  const now = new Date();
  const date = `${String(now.getFullYear())}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const result = {
    device,
    date,
    commit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim(),
    chrome: browser.version(),
    clip: clip.name,
    clip_duration_ms: sourceDurationMs(clip.file),
    asr_backend: runs[0]?.asrBackend ?? "unknown",
    runs: runs.length,
    stages: Object.fromEntries(STAGES.map((stage) => [stage, series(runs.map((run) => run.stages[stage]))])),
    total: series(runs.map((run) => run.totalMs)),
    peak_memory_bytes: peaks.length === 0 ? null : Math.max(...peaks),
  };
  if (BROLL) {
    Object.assign(result, { broll: BROLL_AT.length });
  }
  const file = path.join(ROOT, "bench/results", `${device}-${date}-${chosen}.json`);
  writeFileSync(file, `${JSON.stringify(result, null, 2)}\n`);
  if (BROLL) {
    renameSync(file, file.replace(/\.json$/u, "-broll4.json"));
  }
  process.stdout.write(`      wrote ${path.relative(ROOT, file)}: total median ${String(result.total.median)} ms, p90 ${String(result.total.p90)} ms\n`);
  // Every measured run used the same backend: a mix would make the medians mean nothing.
  expect(new Set(runs.map((run) => run.asrBackend)).size).toBe(1);
});
