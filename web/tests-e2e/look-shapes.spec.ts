// V6.6b (P325; v6.6bimplementation §8, D-683, D-684; Milestone M9): the shape
// frame and the transition in the browser, and the long path with the look.
// Project `media-look`, a development machine only: the flag-on build
// (dist-look/, port 4177), real workers, the fake API.
//
//  1. The shape frame (P322, P323): over its words the frame's list starts
//     with the soft fill, then the speaker's video under a mask, in a square
//     86% of the frame's width centred at 40% of its height once it has come
//     in; before its words, after them, and switched off in the list, the
//     frame is the plain one.
//  2. The transition (P324): as its word starts one path covers the whole
//     frame, drawn last; 100 ms either side it is still on its way; 280 ms
//     either side there is none; switched off, none at all. QT10: its shape
//     is not the one the plan names (the fake's is always the diagonal) but
//     the one the second its word starts in gives (`validate_wipes.rs`), and
//     on its way in and out it is that shape, by the edges it touches.
//     The page plans on the words as the voice has them (`heard_words`, V6.3)
//     and stores the recogniser's, so each time is found on the scene, within
//     half a second of the stored word's.
//  3. One export with both passes the verifier's 11 checks against the clip's
//     kept spans (the end card switched off, so the short is its own length).
//  4. One long video through `/app/long` (the fake transcription, the fake
//     Director's six shorts, `/plan` answering a catalog-4 request with a
//     transition and a shape frame): every short is ready with a plan of
//     catalog 4 holding both, asked for at catalog 4, and its poster draws;
//     and (P324a) every short's edit starts with the Enhance settings and the
//     look, so an opened short has the reveal on its first frame and the
//     transition in its list.

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { type BrowserContext, expect, type Page, test } from "@playwright/test";

import { messages } from "../src/copy/messages";
import type { TimeMap } from "../src/gen/domain";
import { DB_NAME } from "../src/persistence/schema";
import { exportTo, frameCount, framesFor, keptSpans, outDurationMs, programAt, referenceOf, timeMapOf } from "./helpers/cuts";
import { dropFile, expectAllChecks, genFixture, opfsList, patient, readIndexedDb, verifyMp4 } from "./helpers/fixtures";
import { openClipSignedIn, openLong, signedInCloud } from "./helpers/long-windows";
import { LOOK_PLAN_ANSWER, PLAN_ANSWER } from "./helpers/plan-fixtures";
import { expectPosters, readySnapshots, SHORTS_12MIN } from "./helpers/shorts";
import { opfsFile, postersSettled, shortRows, storedPath } from "./helpers/vision";

const CLIP = genFixture("speech/speech_60s_portrait.mp4");
const LONG = genFixture("long_12min.mp4");

/** `SHAPE_WIDTH`, `SHAPE_CENTRE_Y`, `SHAPE_IN_MS` (`events/shape_frame.rs`); the wipe's whole time either side of its word (`events/transition.rs`). */
const SHAPE_WIDTH = 0.86;
const SHAPE_CENTRE_Y = 0.4;
const SHAPE_IN_MS = 200;
const WIPE_GONE_MS = 280;
/** Output frames a second (`OUTPUT_FPS`): the preview's list is the one of the frame that holds a time. */
const FPS = 30;
/** How far a word as the voice has it may lie from the recogniser's (`heard.rs`: 0.3 s and more on-device). */
const HEARD_WITHIN_MS = 500;
const LIST_TIMEOUT_MS = patient(900_000);

/** The dev hooks this spec reads (`web/src/ui/dev-hooks.ts`). */
type Hooks = {
  flags(): { finished_look: boolean };
  frameList(at: number): Promise<unknown>;
};

type Cmd = Record<string, Record<string, unknown> | undefined>;
type List = { cmds: Cmd[] };
type Box = { x: number; y: number; w: number; h: number };
type Item = { kind: string; anchors: { start: number; end: number }; params: { params: Record<string, unknown> } };

async function frameList(page: Page, at: number): Promise<List> {
  const list = await page.evaluate((t) => (window as unknown as { __offcutDev: Hooks }).__offcutDev.frameList(t), at);
  if (list === null) {
    throw new Error(`no display list at ${String(at)} ms`);
  }
  return list as List;
}

/** The time of the first frame within `HEARD_WITHIN_MS` of `near` whose list passes `test`, or `null`. */
async function firstFrame(page: Page, near: number, test: (list: List) => boolean): Promise<number | null> {
  const first = Math.max(0, Math.ceil(((near - HEARD_WITHIN_MS) * FPS) / 1000));
  const last = Math.floor(((near + HEARD_WITHIN_MS) * FPS) / 1000);
  for (let n = first; n <= last; n += 1) {
    const t = Math.ceil((n * 1000) / FPS);
    if (test(await frameList(page, t))) {
      return t;
    }
  }
  return null;
}

const namesOf = (list: List): string[] => list.cmds.map((cmd) => Object.keys(cmd)[0] ?? "");
/** The list's one video. */
const videoOf = (list: List): { dst: Box; mask: unknown } => list.cmds.find((cmd) => cmd.Video !== undefined)?.Video as { dst: Box; mask: unknown };
const masked = (list: List): boolean => Array.isArray(videoOf(list).mask);

/** The numbers of a path, in order: each point's x then its y, whatever its elements are named. */
const numbersOf = (path: unknown): number[] => (JSON.stringify(path ?? null).match(/-?\d+(?:\.\d+)?(?:e-?\d+)?/g) ?? []).map(Number);

/** Whether `path` reaches every edge of `canvas`. */
function reaches(path: unknown, canvas: Box): boolean {
  const numbers = numbersOf(path);
  const xs = numbers.filter((_, i) => i % 2 === 0);
  const ys = numbers.filter((_, i) => i % 2 === 1);
  return Math.min(...xs) <= canvas.x + 0.5 && Math.max(...xs) >= canvas.x + canvas.w - 0.5 && Math.min(...ys) <= canvas.y + 0.5 && Math.max(...ys) >= canvas.y + canvas.h - 0.5;
}

/** The edges of `canvas` that `path` touches, of "LTRB" (left, top, right, bottom), in that order. */
function edgesOf(path: unknown, canvas: Box): string {
  const numbers = numbersOf(path);
  const xs = numbers.filter((_, i) => i % 2 === 0);
  const ys = numbers.filter((_, i) => i % 2 === 1);
  const touched = [Math.min(...xs) <= canvas.x + 0.5, Math.min(...ys) <= canvas.y + 0.5, Math.max(...xs) >= canvas.x + canvas.w - 0.5, Math.max(...ys) >= canvas.y + canvas.h - 0.5];
  return ["L", "T", "R", "B"].filter((_, i) => touched[i]).join("");
}

/**
 * QT10: the five shapes in the order they are taken in (`TransitionId::ALL`), each with the edges it touches 100 ms
 * before the frame is covered and 100 ms after, and how many numbers its path then has (`events/transition.rs`):
 * the circle grows from the middle and leaves as the frame with a hole; the diagonal comes from the top left corner
 * and leaves by the bottom right; the slide rises from the bottom and leaves by the top; six blinds fill from their
 * tops and leave downwards; the shutter's halves come from the sides and part up and down.
 */
const WIPES = [
  { kind: "circle_wipe", coming: "", going: "LTRB", numbers: 34 },
  { kind: "diagonal_wipe", coming: "LT", going: "LTRB", numbers: 10 },
  { kind: "slide_wipe", coming: "LRB", going: "LTR", numbers: 8 },
  { kind: "blinds_wipe", coming: "LTR", going: "LRB", numbers: 48 },
  { kind: "shutter_wipe", coming: "LTRB", going: "LTRB", numbers: 16 },
] as const;

/** The frame's last command when it is a filled path: where a wipe is drawn (a Creator's export has no watermark over it). */
const lastPath = (list: List): { path: unknown; color: unknown } | undefined => list.cmds.at(-1)?.FillPath as { path: unknown; color: unknown } | undefined;
/** The four corners of `canvas` and nothing else: the wipe while it covers the frame. */
const isCanvas = (path: unknown, canvas: Box): boolean => numbersOf(path).length === 8 && reaches(path, canvas);

/** The words of the clip's stored transcript, with their times on the recording. */
async function storedWords(page: Page, clipId: string): Promise<{ start_ms: number; end_ms: number }[]> {
  const record = (await readIndexedDb(page, "transcripts", clipId)) as { value?: Record<string, unknown> } | undefined;
  const value = record?.value ?? {};
  const holder = "words" in value ? value : ((Object.values(value).find((member) => typeof member === "object" && member !== null && "words" in member) as Record<string, unknown> | undefined) ?? {});
  const words = holder.words;
  if (!Array.isArray(words) || words.length === 0) {
    throw new Error("the clip has no stored transcript");
  }
  return words as { start_ms: number; end_ms: number }[];
}

/** The record under `key` in `store` of the page's database, or `undefined`. */
function stored(page: Page, store: string, key: string): Promise<unknown> {
  return page.evaluate(
    ({ name, store, key }) =>
      new Promise<unknown>((resolve) => {
        const open = indexedDB.open(name);
        open.onerror = () => resolve(undefined);
        open.onsuccess = () => {
          const db = open.result;
          if (!db.objectStoreNames.contains(store)) {
            db.close();
            resolve(undefined);
            return;
          }
          const read = db.transaction(store).objectStore(store).get(key);
          read.onsuccess = () => {
            db.close();
            resolve(read.result);
          };
          read.onerror = () => {
            db.close();
            resolve(undefined);
          };
        };
      }),
    { name: DB_NAME, store, key },
  );
}

/** The switch of the plan's one item of `kind` in the Visuals list. */
const switchOf = (page: Page, kind: string) => page.getByTestId("plan-items").locator(`li[data-kind="${kind}"]`).getByRole("switch");

const itemOf = (kind: string): Item => {
  const item = (LOOK_PLAN_ANSWER.plan.items as unknown as Item[]).find((one) => one.kind === kind);
  if (item === undefined) {
    throw new Error(`the fake's plan has no ${kind}`);
  }
  return item;
};

test.describe.serial("the shape frame and the transition on dist-look", () => {
  test.setTimeout(patient(900_000));

  const scratch = mkdtempSync(path.join(tmpdir(), "offcut-look-shapes-"));
  let context: BrowserContext;
  let page: Page;
  let map: TimeMap;
  /** The shape frame in the program: its first frame, and the first frame after it. */
  let shape: { from: number; until: number };
  /** The program time of the first frame the transition covers. */
  let wipeAt: number;
  /** The second of the recording the transition's stored word starts in, and the next nearest: the plan's word (`heard_words`) starts within half a second of it. */
  let wipeSeconds: number[];
  /** The whole frame, as the preview draws it: a plain frame's video. */
  let canvas: Box;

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
    await expect.poll(async () => (await timeMapOf(page)).segments.at(-1)?.kind, { timeout: 120_000 }).toBe("hold");
    map = await timeMapOf(page);
    const [clipId] = await opfsList(page, "clips");
    const words = await storedWords(page, clipId ?? "");
    const framed = itemOf("shape_frame");
    const [first, last] = [words[framed.anchors.start], words[framed.anchors.end - 1]];
    const [said, over] = [programAt(map, first?.start_ms ?? -1), programAt(map, (last?.end_ms ?? 0) - 1)];
    expect(said, "the shape frame's first word plays").not.toBeNull();
    expect(over, "the shape frame's last word plays").not.toBeNull();
    const from = await firstFrame(page, said ?? 0, masked);
    expect(from, "the frame goes into its shape within half a second of its first word").not.toBeNull();
    const until = await firstFrame(page, Math.max(over ?? 0, (from ?? 0) + HEARD_WITHIN_MS), (list) => !masked(list));
    expect(until, "and is plain again within half a second of its last word").not.toBeNull();
    shape = { from: from ?? 0, until: until ?? 0 };
    // The whole frame: where a plain frame's video is drawn.
    canvas = videoOf(await frameList(page, shape.from - 200)).dst;
    const word = words[Number(itemOf("transition").params.params.at)];
    const heard = word?.start_ms ?? 0;
    wipeSeconds = [Math.floor(heard / 1000), Math.floor((heard + (heard % 1000 < 500 ? -500 : 500)) / 1000)];
    const starts = programAt(map, word?.start_ms ?? -1);
    expect(starts, "the transition's word plays").not.toBeNull();
    const covered = await firstFrame(page, starts ?? 0, (list) => isCanvas(lastPath(list)?.path, canvas));
    expect(covered, "the wipe covers the frame within half a second of its word").not.toBeNull();
    wipeAt = covered ?? 0;
    await page.getByRole("tab", { name: messages.panel.visuals }).click();
    await expect(switchOf(page, "shape_frame")).toHaveAttribute("aria-checked", "true");
    await expect(switchOf(page, "transition")).toHaveAttribute("aria-checked", "true");
  });

  test.afterAll(async () => {
    await context.close();
    rmSync(scratch, { recursive: true, force: true });
  });

  test("the shape frame: over its words the soft fill and the speaker under a mask; before, after and switched off, the plain frame", async () => {
    expect(shape.until - shape.from, "long enough to come in, rest and go out").toBeGreaterThan(3 * SHAPE_IN_MS);
    const before = await frameList(page, shape.from - 200);
    expect(namesOf(before)[0], "a plain frame starts with its video").toBe("Video");
    expect(namesOf(before)).not.toContain("Backdrop");
    expect(masked(before)).toBe(false);
    expect(videoOf(before).dst).toEqual(canvas);

    // At rest: the fill first, then the one video, masked, in its square.
    const rest = await frameList(page, shape.from + SHAPE_IN_MS + 100);
    expect(namesOf(rest).slice(0, 2)).toEqual(["Backdrop", "Video"]);
    expect(namesOf(rest).filter((name) => name === "Video")).toHaveLength(1);
    expect(masked(rest)).toBe(true);
    const place = videoOf(rest).dst;
    expect(Math.abs(place.w - place.h), "a square").toBeLessThanOrEqual(1);
    expect(place.w / canvas.w).toBeGreaterThan(SHAPE_WIDTH - 0.01);
    expect(place.w / canvas.w).toBeLessThan(SHAPE_WIDTH + 0.01);
    expect(Math.abs(place.x + place.w / 2 - (canvas.x + canvas.w / 2)), "centred across").toBeLessThanOrEqual(1);
    expect(Math.abs(place.y + place.h / 2 - (canvas.y + canvas.h * SHAPE_CENTRE_Y)), "centred at 40% of the height").toBeLessThanOrEqual(1.5);
    // The same picture, soft, is the fill; and the rest of the frame is drawn over the two as on any frame.
    expect(rest.cmds.length).toBeGreaterThan(2);

    // On its way in the place is between the whole frame and the square; on its way out too.
    const entering = videoOf(await frameList(page, shape.from + SHAPE_IN_MS / 2)).dst;
    expect(entering.w).toBeGreaterThan(place.w);
    expect(entering.w).toBeLessThan(canvas.w);
    const leaving = await frameList(page, shape.until - SHAPE_IN_MS / 2);
    expect(masked(leaving)).toBe(true);
    expect(videoOf(leaving).dst.w).toBeGreaterThan(place.w);

    // After its words the frame is plain again.
    const after = await frameList(page, shape.until + 200);
    expect(namesOf(after)[0]).toBe("Video");
    expect(masked(after)).toBe(false);
    expect(videoOf(after).dst).toEqual(canvas);

    // Switched off in the list: the plain frame at the same instant; on again: the shape.
    const at = shape.from + SHAPE_IN_MS + 100;
    await switchOf(page, "shape_frame").click();
    await expect(switchOf(page, "shape_frame")).toHaveAttribute("aria-checked", "false");
    await expect.poll(async () => namesOf(await frameList(page, at))[0], { timeout: 30_000 }).toBe("Video");
    expect(masked(await frameList(page, at))).toBe(false);
    await switchOf(page, "shape_frame").click();
    await expect(switchOf(page, "shape_frame")).toHaveAttribute("aria-checked", "true");
    await expect.poll(async () => JSON.stringify(await frameList(page, at)), { timeout: 30_000 }).toBe(JSON.stringify(rest));
    process.stdout.write(`      look-shapes: the shape frame ${String(shape.from)} to ${String(shape.until)} ms; at rest ${JSON.stringify(place)} of ${JSON.stringify(canvas)}\n`);
  });

  test("the transition: one path covers the frame as its word starts, and 280 ms either side there is none", async () => {
    const covered = await frameList(page, wipeAt);
    const wipe = lastPath(covered);
    expect(wipe, "the wipe is the frame's last command").toBeDefined();
    expect(isCanvas(wipe?.path, canvas), "the whole frame, and nothing else").toBe(true);
    // The list under it is the frame's own: without its last command it is the frame with the item off (below).
    const under = covered.cmds.slice(0, -1);

    // 100 ms before it is on its way in, 100 ms after on its way out: the same colour, and not the whole frame.
    const coming = lastPath(await frameList(page, wipeAt - 100));
    expect(coming?.color, "the same colour on its way in").toEqual(wipe?.color);
    expect(isCanvas(coming?.path, canvas)).toBe(false);
    const going = lastPath(await frameList(page, wipeAt + 100));
    expect(going?.color, "the same colour on its way out").toEqual(wipe?.color);
    expect(isCanvas(going?.path, canvas)).toBe(false);
    // QT10: which of the five shapes it is, by the edges it touches coming and going; one shape and only one.
    const drawn = WIPES.filter((one) => one.coming === edgesOf(coming?.path, canvas) && one.going === edgesOf(going?.path, canvas) && one.numbers === numbersOf(going?.path).length);
    expect(drawn, `coming ${edgesOf(coming?.path, canvas)}, going ${edgesOf(going?.path, canvas)} with ${String(numbersOf(going?.path).length)} numbers`).toHaveLength(1);
    // The answer names the diagonal (below); the shape drawn is the one its word's second gives, in the order of
    // the five, and the stored plan names the shape drawn.
    const ruled = wipeSeconds.map((second) => WIPES[second % WIPES.length]?.kind);
    expect(ruled, `the word starts in second ${String(wipeSeconds[0])} of the recording`).toContain(drawn[0]?.kind);
    expect(itemOf("transition").params.params.kind).toBe(drawn[0]?.kind);

    // 280 ms either side: no path of the wipe's colour is the last command.
    for (const t of [wipeAt - WIPE_GONE_MS, wipeAt + WIPE_GONE_MS]) {
      expect(JSON.stringify(lastPath(await frameList(page, t))?.color), `no wipe at ${String(t)} ms`).not.toBe(JSON.stringify(wipe?.color));
    }

    // Switched off: the frame at its word's start is the list that was under it; on again: covered.
    await switchOf(page, "transition").click();
    await expect(switchOf(page, "transition")).toHaveAttribute("aria-checked", "false");
    await expect.poll(async () => JSON.stringify((await frameList(page, wipeAt)).cmds), { timeout: 30_000 }).toBe(JSON.stringify(under));
    await switchOf(page, "transition").click();
    await expect(switchOf(page, "transition")).toHaveAttribute("aria-checked", "true");
    await expect.poll(async () => JSON.stringify(await frameList(page, wipeAt)), { timeout: 30_000 }).toBe(JSON.stringify(covered));
    process.stdout.write(`      look-shapes: the wipe at ${String(wipeAt)} ms, colour ${JSON.stringify(wipe?.color)}, drawn as ${String(drawn[0]?.kind)} (second ${String(wipeSeconds[0])})\n`);
  });

  test("one export with the shape frame and the transition passes the verifier's 11 checks", async () => {
    // The end card off: the map has no hold, and the reference is the clip's kept spans.
    const end = switchOf(page, "end_card");
    await end.click();
    await expect(end).toHaveAttribute("aria-checked", "false");
    await expect.poll(async () => (await timeMapOf(page)).segments.at(-1)?.kind, { timeout: 60_000 }).toBe("source");
    const now = await timeMapOf(page);
    await expect(switchOf(page, "shape_frame")).toHaveAttribute("aria-checked", "true");
    await expect(switchOf(page, "transition")).toHaveAttribute("aria-checked", "true");
    // The cuts are the same, so both are where they were.
    expect(masked(await frameList(page, shape.from + SHAPE_IN_MS + 100))).toBe(true);
    expect(isCanvas(lastPath(await frameList(page, wipeAt))?.path, canvas)).toBe(true);

    const file = path.join(scratch, "shapes.mp4");
    await exportTo(page, file);
    expect(frameCount(file)).toBe(framesFor(outDurationMs(now)));
    const reference = path.join(scratch, "shapes-reference.mp4");
    referenceOf(CLIP, keptSpans(now), reference);
    const verdict = verifyMp4(file, "creator", outDurationMs(now), reference);
    process.stdout.write(`      look-shapes: ${String(outDurationMs(now))} ms out; ${(verdict.output.match(/INFO 8:[^\n]*/g) ?? []).join("; ")}\n`);
    expectAllChecks(verdict);
  });
});

/** What `/plan` answers a short's catalog-4 request with: the fake's hook, a transition at word 8 and a shape frame over words 12 to 16. */
const LONG_LOOK_ANSWER = {
  ...LOOK_PLAN_ANSWER,
  plan: {
    ...LOOK_PLAN_ANSWER.plan,
    items: [
      ...(LOOK_PLAN_ANSWER.plan.items as unknown as Item[]).filter((item) => item.kind === "hook_title"),
      { id: "90", kind: "transition", anchors: { start: 8, end: 9 }, params: { kind: "transition", params: { at: 8, kind: "diagonal_wipe" } }, confidence: null },
      { id: "91", kind: "shape_frame", anchors: { start: 12, end: 17 }, params: { kind: "shape_frame", params: { shape: "rounded" } }, confidence: null },
    ],
  },
};

type StoredPlan = { value?: { plan?: { catalog?: number; items?: { kind: string }[] } } };
type StoredEdit = { value?: { editState?: { enhance?: unknown; look?: unknown } } };

test("a long video on dist-look ends with shorts whose plans are catalog 4, whose posters draw, and which start with the look", async ({ browser }) => {
  test.setTimeout(patient(1_500_000));
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    const bodies: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST" && new URL(request.url()).pathname.endsWith("/plan")) {
        bodies.push(request.postData() ?? "");
      }
    });
    await openLong(page, {
      ...signedInCloud(),
      session: { plan: "free", freeExportsRemaining: 10 },
      shorts: { response: SHORTS_12MIN, allowance: { long_videos_remaining: 1, this_source_granted: false } },
      plan: { response: PLAN_ANSWER, lookResponse: LONG_LOOK_ANSWER },
    });
    await dropFile(page, LONG);
    await expect(page.getByTestId("source-gate")).toHaveAttribute("data-reason", "ready", { timeout: 60_000 });
    await page.getByTestId("source-start").click();
    await expect(page.getByTestId("shorts-page")).toHaveAttribute("data-status", "shorts_ready", { timeout: LIST_TIMEOUT_MS });
    expect(await page.evaluate(() => (window as unknown as { __offcutDev: Hooks }).__offcutDev.flags().finished_look)).toBe(true);
    await postersSettled(page);

    const rows = await shortRows(page);
    expect(rows).toHaveLength(SHORTS_12MIN.plan.shorts.length);
    // Every short's plan was asked for at catalog 4, and is stored as answered: catalog 4, with both kinds.
    expect(bodies.length).toBeGreaterThanOrEqual(rows.length);
    for (const body of bodies) {
      expect((JSON.parse(body) as { catalog: number }).catalog).toBe(4);
    }
    for (const row of rows) {
      expect(row.state, `short ${String(row.shortId)}`).toBe("ready");
      const plan = ((await stored(page, "plans", row.clipId)) as StoredPlan | undefined)?.value?.plan;
      expect(plan?.catalog, `short ${String(row.shortId)}: its plan's catalog`).toBe(4);
      const kinds = (plan?.items ?? []).map((item) => item.kind);
      expect(kinds, `short ${String(row.shortId)}`).toEqual(expect.arrayContaining(["transition", "shape_frame"]));
      // P324a: it starts with the Enhance settings and the look, as a new clip does.
      const edit = ((await stored(page, "edits", row.clipId)) as StoredEdit | undefined)?.value?.editState;
      expect(edit?.enhance, `short ${String(row.shortId)}: its Enhance settings`).toEqual({ voice: "clean", motion: true });
      expect(edit?.look, `short ${String(row.shortId)}: its look`).toEqual({ progress_bar: false, reveal: true, glass: false });
      // Its poster is a file with a picture in it.
      expect(row.posterPath, `short ${String(row.shortId)}: a poster`).toBeDefined();
      const poster = await opfsFile(page, row.posterPath ?? "");
      expect(poster?.bytes.length ?? 0, `short ${String(row.shortId)}: its poster's bytes`).toBeGreaterThan(2_000);
      expect(poster?.bytes.subarray(0, 2).toString("hex"), "a JPEG").toBe("ffd8");
    }
    // Every card shows its poster.
    await expectPosters(page, rows.length);

    // The first short, opened: the reveal on its first frame, and the transition among its visuals.
    const first = rows[0];
    if (first === undefined) {
      throw new Error("no short");
    }
    const before = (await readySnapshots(page)).filter((s) => s.clipId === first.clipId).length;
    await page.locator(`[data-testid="short-card"][data-short="${String(first.shortId)}"]`).getByTestId("short-open").click();
    await expect.poll(async () => (await readySnapshots(page)).filter((s) => s.clipId === first.clipId).length, { timeout: patient(120_000) }).toBeGreaterThan(before);
    await expect(page.getByTestId("preview-canvas")).toBeVisible({ timeout: 60_000 });
    await expect.poll(async () => namesOf(await frameList(page, 0)).includes("Frost"), { timeout: 60_000 }).toBe(true);
    await page.getByRole("tab", { name: messages.panel.visuals }).click();
    await expect(switchOf(page, "transition")).toHaveAttribute("aria-checked", "true");
    const kinds = await page.getByTestId("plan-items").locator("li").evaluateAll((all) => all.map((li) => li.getAttribute("data-kind")));
    process.stdout.write(`      look-shapes: ${String(rows.length)} shorts, ${String(bodies.length)} plans asked at catalog 4; the opened short's visuals: ${JSON.stringify(kinds)}\n`);
  } finally {
    await context.close();
  }
});
