// V6.6b (P321; v6.6bimplementation §10, §11, §8; Milestones M6 to M8): the
// short's furniture and B's cards in the browser. Project `media-look`, a
// development machine only: the flag-on build (dist-look/, port 4177), real
// workers, the fake API. The reference clip gets the fake's catalog-4 plan
// (`fixtures/plans/look-a01.json`), which holds an end card and one card of each
// of P317 to P320's kinds.
//
//  1. The reveal (P312): the first frame's list has the `Frost` and the zoom
//     (its video's source rectangle smaller than at `REVEAL_MS`); the frame at
//     `REVEAL_MS` has neither; with Motion off the first frame has neither.
//  2. The progress bar (P313): the Style tab's switch draws it (two rounded
//     rectangles more in the same frame's list, on one line, the played part
//     no longer than the track, the same at every frame) and removes it,
//     within the 150 ms budget by the page's own measure, and stores it in
//     the edit's look.
//  3. The cards of P317 to P320 show in the preview at their times.
//  4. The end card (P316): the map ends in its 2,500 ms hold; the export is
//     `ceil((program + 2,500) × 30 / 1000)` frames, passes the verifier's 11
//     checks against the clip's kept spans with the last frame held, and its
//     last 75 frames are the same picture under the card (§11): every list of
//     the hold draws the same picture first, every list from the card's
//     entrance (`CARD_IN_MS`) on is one list, and the frames from then on are
//     one picture; switched off in the list, the map has no hold and the
//     export has the short's own frame count.
//  5. The progress bar is remembered: the next clip starts with it on.

import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { type BrowserContext, expect, type Page, test } from "@playwright/test";

import { messages } from "../src/copy/messages";
import type { EventKind, TimeMap } from "../src/gen/domain";
import { exportTo, frameCount, framesFor, keptSpans, outDurationMs, programAt, timeMapOf } from "./helpers/cuts";
import { dropClip, expectAllChecks, genFixture, opfsList, patient, readIndexedDb, verifyMp4 } from "./helpers/fixtures";
import { openClipSignedIn } from "./helpers/long-windows";
import { LOOK_PLAN_ANSWER, PLAN_ANSWER } from "./helpers/plan-fixtures";
import { storedPath } from "./helpers/vision";

const CLIP = genFixture("speech/speech_60s_portrait.mp4");

/** The reveal's length (`REVEAL_MS`), the end card's hold (D-685), the edit budget (D-488). */
const REVEAL_MS = 500;
const HOLD_MS = 2_500;
const EDIT_BUDGET_MS = 150;
/** The hold's frames; the card's entrance over the held picture (`CARD_IN_MS`), its first 5 frames; how close each frame after it is to the last (luma PSNR at a quarter size). */
const HOLD_FRAMES = 75;
const ENTRANCE_MS = 160;
const ENTRANCE_FRAMES = Math.ceil((ENTRANCE_MS * 30) / 1000);
const STILL_PSNR_DB = 45;

type Card = "definition_card" | "step_tracker" | "timeline" | "checklist";

/** Each card kind of B in the fake's plan, and a text only its card draws. */
const CARDS: readonly { kind: Card; text: string }[] = [
  { kind: "definition_card", text: "Editing" },
  { kind: "step_tracker", text: "A rough cut" },
  { kind: "timeline", text: "Now: every week" },
  { kind: "checklist", text: "Caption checked" },
];

/** The dev hooks this spec reads (`web/src/ui/dev-hooks.ts`). */
type Hooks = {
  flags(): { finished_look: boolean };
  frameList(at: number): Promise<unknown>;
};

type Cmd = Record<string, Record<string, unknown> | undefined>;
type List = { cmds: Cmd[] };
type Box = { x: number; y: number; w: number; h: number };

async function frameList(page: Page, at: number): Promise<List> {
  const list = await page.evaluate((t) => (window as unknown as { __offcutDev: Hooks }).__offcutDev.frameList(t), at);
  if (list === null) {
    throw new Error(`no display list at ${String(at)} ms`);
  }
  return list as List;
}

const namesOf = (list: List): string[] => list.cmds.map((cmd) => Object.keys(cmd)[0] ?? "");
const textsOf = (list: List): string[] => list.cmds.flatMap((cmd) => (cmd.GlyphRun === undefined ? [] : [String(cmd.GlyphRun.text)]));
/** The source rectangle of the list's first video. */
const videoSrc = (list: List): unknown => list.cmds.find((cmd) => cmd.Video !== undefined)?.Video?.src;
/** The filled rectangles of `on` that `off` lacks, in `on`'s order (the list is in the preview's own pixels, so the bar is found by what the switch adds). */
function addedRects(on: List, off: List): Box[] {
  const left = off.cmds.flatMap((cmd) => (cmd.FillRect === undefined ? [] : [JSON.stringify(cmd.FillRect)]));
  return on.cmds.flatMap((cmd) => {
    if (cmd.FillRect === undefined) {
      return [];
    }
    const key = JSON.stringify(cmd.FillRect);
    const i = left.indexOf(key);
    if (i >= 0) {
      left.splice(i, 1);
      return [];
    }
    return [cmd.FillRect.rect as Box];
  });
}

/** The track's rectangle, if `list` draws it. */
const hasRect = (list: List, rect: Box): boolean => list.cmds.some((cmd) => JSON.stringify(cmd.FillRect?.rect) === JSON.stringify(rect));

/** The words of the clip's stored transcript, with their times on the recording. */
async function storedWords(page: Page, clipId: string): Promise<{ start_ms: number }[]> {
  const record = (await readIndexedDb(page, "transcripts", clipId)) as { value?: Record<string, unknown> } | undefined;
  const value = record?.value ?? {};
  const holder = "words" in value ? value : ((Object.values(value).find((member) => typeof member === "object" && member !== null && "words" in member) as Record<string, unknown> | undefined) ?? {});
  const words = holder.words;
  if (!Array.isArray(words) || words.length === 0) {
    throw new Error("the clip has no stored transcript");
  }
  return words as { start_ms: number }[];
}

/** The reference `verify_mp4.py` reads for a held map: the kept spans end to end, then the last frame held and silence for the hold. */
function heldReferenceOf(source: string, map: TimeMap, out: string): void {
  const spans = keptSpans(map);
  const hold = map.segments.reduce((sum, s) => sum + (s.kind === "hold" ? s.dur : 0), 0) / 1000;
  const parts = spans.map((s, i) => {
    const [a, b] = [(s.start / 1000).toFixed(3), (s.end / 1000).toFixed(3)];
    return `[0:v]trim=start=${a}:end=${b},setpts=PTS-STARTPTS,fps=30[v${String(i)}];[0:a]atrim=start=${a}:end=${b},asetpts=PTS-STARTPTS[a${String(i)}]`;
  });
  const inputs = spans.map((_, i) => `[v${String(i)}][a${String(i)}]`).join("");
  const graph = `${parts.join(";")};${inputs}concat=n=${String(spans.length)}:v=1:a=1[cv][ca];[cv]tpad=stop_mode=clone:stop_duration=${String(hold)}[v];[ca]apad=pad_dur=${String(hold)}[a]`;
  execFileSync("ffmpeg", ["-nostdin", "-v", "error", "-y", "-i", source, "-filter_complex", graph, "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "aac", "-ar", "48000", "-ac", "2", out]);
}

/** The least PSNR, in dB, of each of `file`'s last `count` frames against its last one: luma, at a quarter size. */
function stillTailPsnr(file: string, count: number): number {
  const [w, h] = [270, 480];
  const first = frameCount(file) - count;
  const raw = execFileSync("ffmpeg", ["-nostdin", "-v", "error", "-i", file, "-vf", `select=gte(n\\,${String(first)}),scale=${String(w)}:${String(h)}:flags=area,format=gray`, "-fps_mode", "passthrough", "-f", "rawvideo", "-"], {
    maxBuffer: 1 << 28,
  });
  const size = w * h;
  expect(raw.length, "the tail's frames").toBe(size * count);
  const last = raw.subarray(size * (count - 1));
  let least = Number.POSITIVE_INFINITY;
  for (let f = 0; f < count - 1; f += 1) {
    const frame = raw.subarray(size * f, size * (f + 1));
    let sum = 0;
    for (let i = 0; i < size; i += 1) {
      const d = (frame[i] ?? 0) - (last[i] ?? 0);
      sum += d * d;
    }
    const psnr = sum === 0 ? Number.POSITIVE_INFINITY : 10 * Math.log10((255 * 255) / (sum / size));
    least = Math.min(least, psnr);
  }
  return least;
}

async function lastMeasureMs(page: Page, name: string, count: number): Promise<number> {
  await expect.poll(() => page.evaluate((n) => performance.getEntriesByName(n).length, name), { timeout: 10_000 }).toBe(count);
  return page.evaluate((n) => performance.getEntriesByName(n).at(-1)?.duration ?? Number.NaN, name);
}

test.describe.serial("the furniture and B's cards on dist-look", () => {
  test.setTimeout(patient(1_200_000));

  const scratch = mkdtempSync(path.join(tmpdir(), "offcut-look-furniture-"));
  let context: BrowserContext;
  let page: Page;
  let map: TimeMap;
  /** Each card's time: the program time at which the last word of its item starts. */
  const at = new Map<EventKind, number>();
  /** The progress bar's track, as the first clip draws it. */
  let track: Box | undefined;

  test.beforeAll(async ({ browser }) => {
    context = await browser.newContext({ acceptDownloads: true });
    page = await context.newPage();
    await openClipSignedIn(page, CLIP, { plan: "creator", fakePlan: { response: PLAN_ANSWER, lookResponse: LOOK_PLAN_ANSWER } });
    // The vision pass is over and the scene on screen is built with what it stored.
    await expect
      .poll(
        async () => {
          const now = await storedPath(page);
          return now.stored !== null && (now.stored.outcome !== "partial" || now.stored.finished === true) && JSON.stringify(now.scene) === JSON.stringify(now.stored.keys);
        },
        { timeout: 120_000 },
      )
      .toBe(true);
    expect(await page.evaluate(() => (window as unknown as { __offcutDev: Hooks }).__offcutDev.flags().finished_look)).toBe(true);
    // The plan's end card holds the end: the map's last segment is its hold.
    await expect.poll(async () => (await timeMapOf(page)).segments.at(-1)?.kind, { timeout: 120_000 }).toBe("hold");
    map = await timeMapOf(page);
    const [clipId] = await opfsList(page, "clips");
    const words = await storedWords(page, clipId ?? "");
    for (const item of LOOK_PLAN_ANSWER.plan.items) {
      const last = words[item.anchors.end - 1];
      const when = last === undefined ? null : programAt(map, last.start_ms);
      if (CARDS.some((card) => card.kind === item.kind)) {
        expect(when, `${item.kind}: its last word plays in the program`).not.toBeNull();
        at.set(item.kind, when ?? 0);
      }
    }
    expect([...at.keys()].sort()).toEqual(CARDS.map((card) => card.kind).sort());
  });

  test.afterAll(async () => {
    await context.close();
    rmSync(scratch, { recursive: true, force: true });
  });

  test("the reveal: the first frame has the frost and the zoom, the frame at REVEAL_MS neither, and Motion off neither", async () => {
    const first = await frameList(page, 0);
    const rest = await frameList(page, REVEAL_MS);
    expect(namesOf(first)[0], "a Single frame starts with its video").toBe("Video");
    expect(namesOf(first), "the first frame's frost").toContain("Frost");
    expect(videoSrc(first), "the first frame's zoom").not.toEqual(videoSrc(rest));
    expect(namesOf(rest), "no frost at REVEAL_MS").not.toContain("Frost");

    await page.getByRole("tab", { name: messages.panel.style }).click();
    const motion = page.getByTestId("enhance-motion");
    await expect(motion).toHaveAttribute("aria-checked", "true");
    await motion.click();
    await expect(motion).toHaveAttribute("aria-checked", "false");
    await expect.poll(async () => namesOf(await frameList(page, 0)).includes("Frost"), { timeout: 30_000 }).toBe(false);
    const still = await frameList(page, 0);
    expect(videoSrc(still), "no zoom with Motion off").toEqual(videoSrc(await frameList(page, REVEAL_MS)));
    // Motion back on: the reveal again.
    await motion.click();
    await expect(motion).toHaveAttribute("aria-checked", "true");
    await expect.poll(async () => namesOf(await frameList(page, 0)).includes("Frost"), { timeout: 30_000 }).toBe(true);
  });

  test("the progress bar's switch draws it and removes it, within the budget, and the edit stores it", async () => {
    const [clipId] = await opfsList(page, "clips");
    const lookOf = async (): Promise<unknown> => ((await readIndexedDb(page, "edits", clipId ?? "")) as { value: { editState: { look?: unknown } } }).value.editState.look;
    const t = Math.floor(outDurationMs(map) / 2);
    const bar = page.getByTestId("progress-bar");
    await expect(bar).toHaveAttribute("aria-checked", "false");
    const without = await frameList(page, t);
    const early = await frameList(page, 1_000);

    await bar.click();
    await expect(bar).toHaveAttribute("aria-checked", "true");
    await expect.poll(async () => addedRects(await frameList(page, t), without).length, { timeout: 30_000 }).toBe(2);
    const onMs = await lastMeasureMs(page, "offcut:look:progress_bar", 1);
    expect(onMs).toBeLessThanOrEqual(patient(EDIT_BUDGET_MS));
    // One line: the played part starts where the track does, as high, and half way through it is about half of it.
    const [line, played] = addedRects(await frameList(page, t), without);
    expect(played?.x).toBe(line?.x);
    expect(played?.y).toBe(line?.y);
    expect(played?.h).toBe(line?.h);
    expect((played?.w ?? 0) / (line?.w ?? 1)).toBeGreaterThan(0.4);
    expect((played?.w ?? 0) / (line?.w ?? 1)).toBeLessThan(0.6);
    expect((line?.w ?? 0) / (line?.h ?? 1), "a thin line").toBeGreaterThan(50);
    // The same track at another frame, the played part shorter there.
    const [lineEarly, playedEarly] = addedRects(await frameList(page, 1_000), early);
    expect(lineEarly).toEqual(line);
    expect(playedEarly?.w ?? 0).toBeLessThan(played?.w ?? 0);
    track = line;
    await expect.poll(lookOf, { timeout: 30_000 }).toEqual({ progress_bar: true, reveal: true, glass: false });

    await bar.click();
    await expect(bar).toHaveAttribute("aria-checked", "false");
    await expect.poll(async () => JSON.stringify(await frameList(page, t)), { timeout: 30_000 }).toBe(JSON.stringify(without));
    const offMs = await lastMeasureMs(page, "offcut:look:progress_bar", 2);
    expect(offMs).toBeLessThanOrEqual(patient(EDIT_BUDGET_MS));
    await expect.poll(lookOf, { timeout: 30_000 }).toEqual({ progress_bar: false, reveal: true, glass: false });
    process.stdout.write(`      look-furniture: the bar's switch on ${onMs.toFixed(0)} ms, off ${offMs.toFixed(0)} ms\n`);
  });

  test("the cards of P317 to P320 show in the preview at their times", async () => {
    for (const card of CARDS) {
      // 300 ms after its last word starts: all of it is in (its last part's entrance is at most 140 ms), and it holds 1.5 s after the word.
      const when = (at.get(card.kind) ?? 0) + 300;
      expect(textsOf(await frameList(page, when)), `${card.kind} at ${String(when)} ms`).toContain(card.text);
    }
  });

  test("the end card: the export holds its last frame 2.5 s, and switched off the short is its own length", async () => {
    const programMs = outDurationMs(map);
    const held = path.join(scratch, "end-card.mp4");
    await exportTo(page, held);
    expect(frameCount(held), "the held export's frames").toBe(framesFor(programMs));
    const reference = path.join(scratch, "end-card-reference.mp4");
    heldReferenceOf(CLIP, map, reference);
    const verdict = verifyMp4(held, "creator", programMs, reference);
    expectAllChecks(verdict);
    // The hold's lists, a frame each: the same picture first in every one, one list from the card's entrance on.
    const from = programMs - HOLD_MS;
    const lists: List[] = [];
    for (let f = 0; f < HOLD_FRAMES; f += 1) {
      lists.push(await frameList(page, from + Math.floor((f * 1000) / 30)));
    }
    const picture = JSON.stringify(lists[0]?.cmds[0]);
    expect(Object.keys(lists[0]?.cmds[0] ?? {})[0], "the held picture is the video").toBe("Video");
    for (const [f, list] of lists.entries()) {
      expect(JSON.stringify(list.cmds[0]), `the picture under the card at frame ${String(f)} of the hold`).toBe(picture);
      if (f >= ENTRANCE_FRAMES) {
        expect(JSON.stringify(list), `one list from the entrance on, frame ${String(f)}`).toBe(JSON.stringify(lists.at(-1)));
      }
    }
    const tail = stillTailPsnr(held, HOLD_FRAMES - ENTRANCE_FRAMES);
    expect(tail, "the frames after the card's entrance are one picture").toBeGreaterThanOrEqual(STILL_PSNR_DB);
    process.stdout.write(`      look-furniture: end card ${String(programMs)} ms, ${String(framesFor(programMs))} frames; the tail's least PSNR ${tail.toFixed(1)} dB\n`);

    await page.getByRole("tab", { name: messages.panel.visuals }).click();
    const toggle = page.getByTestId("plan-items").locator('li[data-kind="end_card"]').getByRole("switch");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    await expect.poll(async () => (await timeMapOf(page)).segments.at(-1)?.kind, { timeout: 60_000 }).toBe("source");
    const offMs = outDurationMs(await timeMapOf(page));
    expect(offMs, "the short without its hold").toBe(programMs - HOLD_MS);
    const off = path.join(scratch, "end-card-off.mp4");
    await exportTo(page, off);
    expect(frameCount(off), "the short's own frames").toBe(framesFor(offMs));
  });

  test("the progress bar is remembered: the next clip starts with it on", async () => {
    await page.getByRole("tab", { name: messages.panel.style }).click();
    const bar = page.getByTestId("progress-bar");
    await bar.click();
    await expect(bar).toHaveAttribute("aria-checked", "true");
    await lastMeasureMs(page, "offcut:look:progress_bar", 3);

    await page.getByRole("button", { name: messages.editor.startOver, exact: true }).click();
    await expect(page.getByTestId("drop-zone")).toBeVisible({ timeout: 30_000 });
    await dropClip(page, CLIP);
    await expect(page.getByRole("button", { name: messages.preview.play, exact: true })).toBeEnabled({ timeout: patient(240_000) });
    await page.getByRole("tab", { name: messages.panel.style }).click();
    await expect(page.getByTestId("progress-bar")).toHaveAttribute("aria-checked", "true");
    const next = await timeMapOf(page);
    const line = track;
    if (line === undefined) {
      throw new Error("the first clip's track was not read");
    }
    await expect.poll(async () => hasRect(await frameList(page, Math.floor(outDurationMs(next) / 2)), line), { timeout: 60_000 }).toBe(true);
  });
});
