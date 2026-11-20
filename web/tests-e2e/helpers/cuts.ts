// V6.3 (P238): what the cut and stitched specs share. The page's map and cuts
// through the test build's hooks; an export saved outside the report; its
// frames counted and its white frames found with ffmpeg; and the reference the
// verifier's check 8 compares with: the source's kept spans, end to end, cut
// and joined by ffmpeg alone, with no tag of its own (check 11).

import { execFileSync } from "node:child_process";

import { expect, type Page } from "@playwright/test";

import { messages } from "../../src/copy/messages";
import type { AppliedCut } from "../../src/wasm/load-render";
import type { CutKey, TimeMap } from "../../src/gen/domain";
import { patient } from "./fixtures";

/** One frame at the export's 30 fps, in milliseconds. */
export const FRAME_MS = 1000 / 30;

/** The hooks these specs read (`web/src/ui/dev-hooks.ts`). */
type Hooks = {
  timeMap(): TimeMap | null;
  appliedCuts(): AppliedCut[];
  restoreCut(key: CutKey): Promise<void>;
  restoreAllCuts(): Promise<void>;
  makeShort(parts: { src: Spanned; role: string }[]): Promise<string>;
};

/** A source span of the recording (or of a short's own clock), in milliseconds. */
export type Spanned = { start: number; end: number };

export async function timeMapOf(page: Page): Promise<TimeMap> {
  const map = await page.evaluate(() => (window as unknown as { __offcutDev: Hooks }).__offcutDev.timeMap());
  if (map === null) {
    throw new Error("the clip has no time map yet");
  }
  return map;
}

export function appliedOf(page: Page): Promise<AppliedCut[]> {
  return page.evaluate(() => (window as unknown as { __offcutDev: Hooks }).__offcutDev.appliedCuts());
}

/** One cut restored as "Keep this" does, and the map built again without it. */
export async function restoreOne(page: Page, cut: AppliedCut): Promise<void> {
  await page.evaluate((key) => (window as unknown as { __offcutDev: Hooks }).__offcutDev.restoreCut(key), cut.key);
  await expect.poll(async () => (await appliedOf(page)).map((c) => c.key), { timeout: 30_000 }).not.toContain(cut.key);
}

/** Every cut restored, as one review change; resolves once the map has none. */
export async function restoreAll(page: Page): Promise<void> {
  await page.evaluate(() => (window as unknown as { __offcutDev: Hooks }).__offcutDev.restoreAllCuts());
  await expect.poll(async () => (await appliedOf(page)).length, { timeout: 30_000 }).toBe(0);
}

/** The clip on screen made into a short of `parts`; resolves with its id once it is ready. */
export async function makeShortOf(page: Page, parts: Spanned[]): Promise<string> {
  const shaped = parts.map((p) => ({ src: { start: p.start, end: p.end }, role: "body" }));
  const id = await page.evaluate((list) => (window as unknown as { __offcutDev: Hooks }).__offcutDev.makeShort(list), shaped);
  await expect(page.getByRole("button", { name: messages.preview.play, exact: true })).toBeEnabled({ timeout: patient(120_000) });
  return id;
}

/** How long the map's program plays: its source spans and holds end to end (`TimeMap::out_duration`). */
export function outDurationMs(map: TimeMap): number {
  return map.segments.reduce((sum, s) => sum + (s.kind === "source" ? s.src.end - s.src.start : s.dur), 0);
}

/** The recording's spans the map plays, in order (a hold adds none). */
export function keptSpans(map: TimeMap): Spanned[] {
  return map.segments.flatMap((s) => (s.kind === "source" ? [{ start: s.src.start, end: s.src.end }] : []));
}

/** Where recording time `t` plays in the program, or `null` when a cut removed it. */
export function programAt(map: TimeMap, t: number): number | null {
  let at = 0;
  for (const s of map.segments) {
    if (s.kind === "hold") {
      at += s.dur;
    } else if (t >= s.src.start && t < s.src.end) {
      return at + (t - s.src.start);
    } else {
      at += s.src.end - s.src.start;
    }
  }
  return null;
}

/** The program times where one source span ends and the next begins: the joins. */
export function joinsOf(map: TimeMap): number[] {
  const joins: number[] = [];
  let at = 0;
  map.segments.forEach((s, i) => {
    at += s.kind === "source" ? s.src.end - s.src.start : s.dur;
    if (i < map.segments.length - 1) {
      joins.push(at);
    }
  });
  return joins;
}

/** The frames an export of `ms` has (INV-5): `ceil(ms × 30 / 1000)`. */
export function framesFor(ms: number): number {
  return Math.ceil((ms * 30) / 1000 - 1e-9);
}

/** The video frames of `file`, counted by decoding. */
export function frameCount(file: string): number {
  const out = execFileSync("ffprobe", ["-v", "error", "-count_frames", "-select_streams", "v:0", "-show_entries", "stream=nb_read_frames", "-of", "csv=p=0", file], {
    encoding: "utf8",
  });
  return Number(out.trim());
}

/** The video's length in milliseconds, as the container says. */
export function videoMs(file: string): number {
  const out = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=duration", "-of", "csv=p=0", file], { encoding: "utf8" });
  return Number(out.trim()) * 1000;
}

/** The verifier's flash rule (`verify_mp4.py`): mean of 16 × 16 at least 225, and the first frame of each run. */
const WHITE_MEAN = 225;

/** The index of the first frame of each run of white frames in `file`. */
export function whiteFrames(file: string): number[] {
  const raw = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-vf", "scale=16:16:flags=area,format=gray", "-f", "rawvideo", "-"], { maxBuffer: 1 << 28 });
  const side = 16 * 16;
  const found: number[] = [];
  let before = false;
  for (let frame = 0; frame * side < raw.length; frame += 1) {
    let sum = 0;
    for (let p = 0; p < side; p += 1) {
      sum += raw[frame * side + p] ?? 0;
    }
    const white = sum / side >= WHITE_MEAN;
    if (white && !before) {
      found.push(frame);
    }
    before = white;
  }
  return found;
}

/**
 * The reference for check 8: `spans` of `source` (milliseconds), each cut out
 * and joined in order, at 30 fps, AAC at 48 kHz, with no tag of its own.
 */
export function referenceOf(source: string, spans: Spanned[], out: string): void {
  const parts = spans.map((s, i) => {
    const [a, b] = [(s.start / 1000).toFixed(3), (s.end / 1000).toFixed(3)];
    return `[0:v]trim=start=${a}:end=${b},setpts=PTS-STARTPTS,fps=30[v${String(i)}];[0:a]atrim=start=${a}:end=${b},asetpts=PTS-STARTPTS[a${String(i)}]`;
  });
  const inputs = spans.map((_, i) => `[v${String(i)}][a${String(i)}]`).join("");
  const graph = `${parts.join(";")};${inputs}concat=n=${String(spans.length)}:v=1:a=1[v][a]`;
  execFileSync(
    "ffmpeg",
    [
      "-v", "error", "-y", "-i", source, "-filter_complex", graph, "-map", "[v]", "-map", "[a]",
      "-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "aac", "-ar", "48000", "-ac", "2",
      "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:v", "+bitexact", "-flags:a", "+bitexact", out,
    ],
    { stdio: "ignore" },
  );
}

/** Presses Export and saves the file the browser is handed to `file`. */
export async function exportTo(page: Page, file: string): Promise<void> {
  const outcome = page.getByTestId("export-outcome");
  if ((await outcome.count()) > 0) {
    await outcome.getByRole("button", { name: messages.export.summary.close, exact: true }).click();
  }
  const arriving = page.waitForEvent("download", { timeout: patient(240_000) });
  await page.getByRole("button", { name: messages.export.button, exact: true }).click();
  await (await arriving).saveAs(file);
  await expect(page.getByTestId("export-done")).toHaveText(messages.export.done, { timeout: 30_000 });
}
