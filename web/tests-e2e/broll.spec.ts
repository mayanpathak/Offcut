// V6.8 (P400; v6.8implementation §1.4, §12, §15.5, D-854, D-861): B-roll by
// hand, from end to end, on shorts made from a long video as a person makes
// them. Project `media-layers`, on dist-layers/ (every flag on), real workers,
// the fake API, on a development machine only.
//
// One walk, taken three times, each on a short of its own: with the mouse,
// with the keyboard alone, and at 360 px wide. A clip is added in the picker
// and placed on a word; it is seen in the preview; it is switched off and on,
// undone and redone; the page is loaded again; the short is exported and its
// frames are read; the clip is deleted: the speaker is back, the kept export
// is gone, and the next export says so and is not kept.
//
// Then the AI's (P407, D-880): with a named clip of the person's in the box,
// "Regenerate plan" gets a recorded answer that places that clip, at once; on
// another short it suggests a search: the click is the person's search, a clip is
// chosen from it, undone and redone, and the short is exported with it.
//
// Then a stock clip (P403, §10), against a stand-in for Pixabay: nothing is
// asked before Enter, a download that is cut off or stopped leaves nothing, the
// words of a search go nowhere but to our own search.
//
// The clip is made here by ffmpeg: green for 3 s, then magenta. It is started
// at 3 s, so one green frame anywhere means a wrong start, and a magenta frame
// can be nothing but the clip.

import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { expect, type Locator, type Page, test } from "@playwright/test";

import { broll } from "../src/copy/broll";
import { messages } from "../src/copy/messages";
import type { Broll } from "../src/gen/domain";
import { DB_NAME } from "../src/persistence/schema";
import { ASK_BROLL } from "../src/usecases/broll-ask";
import { exportTo } from "./helpers/cuts";
import { asksForMusic, FAKE_MUSIC_ANSWER } from "./helpers/fake-api";
import { dropFile, genFixture, opfsList, patient, pngPixels, previewAt, readIndexedDb, sendQueuedAnalytics } from "./helpers/fixtures";
import { openLong, signedInCloud } from "./helpers/long-windows";
import { LOOK_PLAN_ANSWER } from "./helpers/plan-fixtures";
import { storedShorts } from "./helpers/shorts";
import { visionOff } from "./helpers/vision";

const LIST_TIMEOUT_MS = patient(600_000);
const STEP_TIMEOUT_MS = patient(20_000);
/** Where in the clip it is started: its first magenta frame. */
const START_MS = 3_000;
const FRAME_MS = 1_000 / 30;
/** Tab stops a person may pass before one is called unreachable. */
const TAB_STOPS = 150;

/** Three shorts of distinct passages (`long-shorts-resume.spec.ts` has the same): one for each walk. */
const SHORTS = {
  plan: {
    format: 1,
    source: { kind: "model", provider: "deepseek", model: "deepseek-chat" },
    shorts: [
      { title: "The first thing I learned", style: "story", why: "a", from: 0, join: 3, to: 6 },
      { title: "Why it took so long", style: "listicle", why: "b", from: 22, join: 24, to: 26 },
      { title: "What changed at the end", style: "explainer", why: "c", from: 42, join: 45, to: 48 },
    ].map(({ from, join, to, ...short }) => ({
      ...short,
      parts: [
        { sentences: { start: from, end: join }, role: "hook" },
        { sentences: { start: join, end: to }, role: "payoff" },
      ],
    })),
  },
  long_videos_remaining: null,
};

const scratch = mkdtempSync(path.join(tmpdir(), "offcut-broll-"));
const CLIP = path.join(scratch, "clip.mp4");
/** The same film saved in pieces, as Pixabay's newer clips are (QT1, D-885): what its file host answers here. */
const STOCK_CLIP = path.join(scratch, "in-pieces.mp4");
const PICTURE = path.join(scratch, "clip.jpg");

/** Pixabay's file host, as `net/stock.ts` names it. */
const STOCK_AT = "https://cdn.pixabay.com/";
const MARKER = "zebrawort at night";
const stockClip = (id: number): object => ({
  id, duration_ms: 9_000, width: 1280, height: 720, bytes: statSync(STOCK_CLIP).size, thumb_url: `${STOCK_AT}${String(id)}.jpg`, video_url: `${STOCK_AT}${String(id)}.mp4`,
});

test.beforeAll(() => {
  const colour = (name: string, seconds: number): string[] => ["-f", "lavfi", "-i", `color=c=${name}:s=1280x720:r=30:d=${String(seconds)}`];
  execFileSync("ffmpeg", [
    "-v", "error", "-nostdin", "-y", ...colour("0x00c000", START_MS / 1_000), ...colour("magenta", 6),
    "-filter_complex", "concat=n=2:v=1:a=0", "-c:v", "libx264", "-pix_fmt", "yuv420p", CLIP,
  ]);
  execFileSync("ffmpeg", ["-v", "error", "-nostdin", "-y", "-i", CLIP, "-c", "copy", "-movflags", "frag_keyframe+empty_moov+default_base_moof", STOCK_CLIP]);
  execFileSync("ffmpeg", ["-v", "error", "-nostdin", "-y", "-i", CLIP, "-frames:v", "1", "-vf", "scale=320:-2", PICTURE]);
});
test.afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

type Colour = "clip" | "early" | "other";
/** What a mean colour is: the clip where it should be, the part before its start, or anything else. */
function colourOf(r: number, g: number, b: number): Colour {
  if (r > 170 && g < 90 && b > 170) {
    return "clip";
  }
  // Near the clip's own green only: the recording has a coloured stripe that moves past, and it is brighter.
  return r < 60 && g > 150 && g < 225 && b < 60 ? "early" : "other";
}

/** A patch at the left, above the captions and below a title: x, y, width and height as fractions of the frame. */
const PATCH = [0.04, 0.35, 0.1, 0.1] as const;

/** What the preview shows there. */
async function previewShows(page: Page): Promise<Colour> {
  const { width, height, channels, data } = pngPixels(await page.getByTestId("preview-canvas").screenshot());
  const sum = [0, 0, 0];
  let count = 0;
  for (let y = Math.floor(PATCH[1] * height); y < (PATCH[1] + PATCH[3]) * height; y += 1) {
    for (let x = Math.floor(PATCH[0] * width); x < (PATCH[0] + PATCH[2]) * width; x += 1) {
      for (const c of [0, 1, 2]) {
        sum[c] = (sum[c] ?? 0) + (data[(y * width + x) * channels + c] ?? 0);
      }
      count += 1;
    }
  }
  const [r = 0, g = 0, b = 0] = sum.map((s) => s / count);
  return colourOf(r, g, b);
}

/** What every frame of an export shows there. */
function exportShows(file: string): Colour[] {
  const [x, y, w, h] = PATCH;
  const filter = `crop=iw*${String(w)}:ih*${String(h)}:iw*${String(x)}:ih*${String(y)},scale=1:1:flags=area,format=rgb24`;
  const raw = execFileSync("ffmpeg", ["-v", "error", "-nostdin", "-i", file, "-vf", filter, "-f", "rawvideo", "-"], { maxBuffer: 1 << 26 });
  return Array.from({ length: raw.length / 3 }, (_, i) => colourOf(raw[i * 3] ?? 0, raw[i * 3 + 1] ?? 0, raw[i * 3 + 2] ?? 0));
}

/** The kept exports, counted. */
function keptExports(page: Page): Promise<number> {
  return page.evaluate(
    (name) =>
      new Promise<number>((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onerror = () => reject(new Error("no database"));
        open.onsuccess = () => {
          const count = open.result.transaction("renderCache").objectStore("renderCache").count();
          count.onsuccess = () => {
            open.result.close();
            resolve(count.result);
          };
        };
      }),
    DB_NAME,
  );
}

/** The B-rolls of short `nth` as they are stored. */
async function storedBrolls(page: Page, nth: number): Promise<readonly Broll[]> {
  const clipId = (await storedShorts(page))[nth]?.clipId ?? "";
  const record = (await readIndexedDb(page, "edits", clipId)) as { value: { editState: { broll?: Broll[] } } } | undefined;
  return record?.value.editState.broll ?? [];
}

/** The words of short `nth` as the page planned on them: when each starts and ends, on the short's own clock. */
async function storedWords(page: Page, nth: number): Promise<readonly { start_ms: number; end_ms: number }[]> {
  const clipId = (await storedShorts(page))[nth]?.clipId ?? "";
  const record = (await readIndexedDb(page, "transcripts", clipId)) as { value: { transcript: { words: { start_ms: number; end_ms: number }[] } } } | undefined;
  return record?.value.transcript.words ?? [];
}

/** Words from the first that starts at `fromMs` on, until they last `lastMs`: `[start, end)`, as a plan's `broll` row names them. */
function wordsFrom(words: readonly { start_ms: number; end_ms: number }[], fromMs: number, lastMs: number): [number, number] {
  const start = words.findIndex((one) => one.start_ms >= fromMs);
  let end = start;
  while (end < words.length - 1 && (words[end]?.end_ms ?? 0) - (words[start]?.start_ms ?? 0) < lastMs) {
    end += 1;
  }
  return [start, end + 1];
}

/** How a person gets at the page: every step of the walk goes through one of these. */
type Hand = {
  press: (page: Page, what: Locator) => Promise<void>;
  tab: (page: Page, name: string) => Promise<void>;
  wordMenu: (page: Page, word: number) => Promise<void>;
  menuItem: (page: Page, name: string) => Promise<void>;
  files: (page: Page, file: string) => Promise<void>;
  start: (page: Page, ms: number) => Promise<void>;
  undo: (page: Page) => Promise<void>;
  redo: (page: Page) => Promise<void>;
};

const word = (page: Page, i: number): Locator => page.getByTestId("caption-editor").locator(`button[data-word="${String(i)}"]`);

const mouse: Hand = {
  press: (_, what) => what.click(),
  tab: (page, name) => page.getByRole("tab", { name, exact: true }).click(),
  wordMenu: async (page, i) => {
    await word(page, i).scrollIntoViewIfNeeded();
    await word(page, i).hover();
    await page.getByRole("button", { name: messages.captions.wordMenu }).click();
  },
  menuItem: (page, name) => page.getByRole("menuitem", { name }).click(),
  files: (page, file) => page.getByTestId("asset-files").setInputFiles(file),
  start: (page, ms) => page.getByTestId("broll-start").fill(String(ms)),
  undo: (page) => page.getByTestId("undo").click(),
  redo: (page) => page.getByTestId("redo").click(),
};

const focused = (what: Locator): Promise<boolean> => what.evaluate((element) => element === document.activeElement || element.contains(document.activeElement));
/** Tab, and nothing else, until `what` has the focus. */
async function tabTo(page: Page, what: Locator): Promise<void> {
  await expect(what).toBeVisible();
  for (let i = 0; i < TAB_STOPS; i += 1) {
    if (await focused(what)) {
      return;
    }
    await page.keyboard.press("Tab");
  }
  throw new Error(`not reached by Tab: ${String(what)}`);
}

const keyboard: Hand = {
  press: async (page, what) => {
    await tabTo(page, what);
    await page.keyboard.press("Enter");
  },
  tab: async (page, name) => {
    const wanted = page.getByRole("tab", { name, exact: true });
    await tabTo(page, page.getByRole("tablist"));
    // The arrows go along the tabs, Enter opens one.
    for (let i = 0; i < 6 && !(await focused(wanted)); i += 1) {
      await page.keyboard.press("ArrowRight");
    }
    await page.keyboard.press("Enter");
    await expect(wanted).toHaveAttribute("aria-selected", "true");
  },
  wordMenu: async (page, i) => {
    await tabTo(page, page.getByTestId("caption-editor").locator("button[data-word]").first());
    for (let k = 0; k < i; k += 1) {
      await page.keyboard.press("ArrowRight");
    }
    await expect(word(page, i)).toBeFocused();
    await page.keyboard.press("Shift+F10");
  },
  menuItem: async (page, name) => {
    const item = page.getByRole("menuitem", { name });
    for (let i = 0; i < 4 && !(await focused(item)); i += 1) {
      await page.keyboard.press("ArrowDown");
    }
    await expect(item).toBeFocused();
    await page.keyboard.press("Enter");
  },
  files: async (page, file) => {
    const choosing = page.waitForEvent("filechooser");
    await keyboard.press(page, page.getByTestId("asset-add"));
    await (await choosing).setFiles(file);
  },
  start: async (page, ms) => {
    const slider = page.getByTestId("broll-start");
    await tabTo(page, slider);
    // A tenth of a second a step.
    for (let at = 0; at < ms; at += 100) {
      await page.keyboard.press("ArrowRight");
    }
    await expect(slider).toHaveValue(String(ms));
  },
  undo: (page) => page.keyboard.press("Control+z"),
  redo: (page) => page.keyboard.press("Control+Shift+z"),
};

const row = (page: Page): Locator => page.getByTestId("broll-row");

async function openShort(page: Page, hand: Hand, nth: number): Promise<void> {
  await expect(page.getByTestId("shorts-page")).toHaveAttribute("data-status", "shorts_ready", { timeout: LIST_TIMEOUT_MS });
  await hand.press(page, page.getByTestId("short-card").nth(nth).getByTestId("short-open"));
  await expect(page.getByRole("button", { name: messages.preview.play, exact: true })).toBeEnabled({ timeout: 60_000 });
}

/** The walk. `seen`: the preview has a picture at this width (at 360 px the panel takes it all, as before V6.8). */
async function walk(page: Page, hand: Hand, nth: number, at: number, seen: boolean): Promise<void> {
  const shows = async (colour: "clip" | "speaker"): Promise<void> => {
    if (seen) {
      await expect.poll(() => previewShows(page), { message: `the preview shows the ${colour}`, timeout: 15_000 }).toBe(colour === "clip" ? "clip" : "other");
    }
  };
  await openShort(page, hand, nth);

  await test.step("a clip added, and placed on a word", async () => {
    // The editor keeps the tab of the short before it.
    await hand.tab(page, messages.panel.captions);
    await hand.wordMenu(page, at);
    await hand.menuItem(page, broll.here);
    const picker = page.getByTestId("broll-picker");
    await expect(picker).toBeVisible();
    await hand.files(page, CLIP);
    await expect(page.getByTestId("broll-part")).toHaveAttribute("data-shows", "clip", { timeout: 30_000 });
    await hand.start(page, START_MS);
    await hand.press(page, page.getByTestId("broll-add"));
    await expect(picker).toHaveCount(0);
    await expect(word(page, at), "the focus is back on the word").toBeFocused();
    await shows("clip");
  });

  await test.step("switched off and on, undone and redone", async () => {
    await hand.tab(page, messages.panel.visuals);
    await expect(row(page)).toHaveCount(1);
    await expect(row(page)).toHaveAttribute("data-shown", "true");
    const onOff = row(page).getByRole("switch");
    for (const step of [() => hand.press(page, onOff), () => hand.press(page, onOff), () => hand.undo(page), () => hand.redo(page)].entries()) {
      await step[1]();
      const on = step[0] % 2 === 1;
      await expect(onOff).toHaveAttribute("aria-checked", String(on));
      await expect(row(page)).toHaveAttribute("data-shown", String(on));
      await shows(on ? "clip" : "speaker");
    }
    await expect.poll(async () => (await storedBrolls(page, nth)).map(({ off }) => off ?? false), { timeout: 15_000 }).toEqual([false]);
  });

  let onShow = 0;
  await test.step("the page loaded again: it is still there", async () => {
    await page.reload();
    // The editor is at the short-video page's address: a person goes back to their list from there.
    await hand.press(page, page.getByRole("link", { name: messages.long.linkFromClip }));
    await openShort(page, hand, nth);
    await hand.tab(page, messages.panel.visuals);
    await expect(row(page)).toHaveAttribute("data-shown", "true");
    await hand.press(page, row(page).getByRole("button").first());
    await shows("clip");
    await expect.poll(() => previewAt(page)).toBeGreaterThan(0);
    onShow = Math.round((await previewAt(page)) / FRAME_MS);
  });

  await test.step("exported: one stretch of the clip, from its place, at its start; the speaker before and after", async () => {
    const file = path.join(scratch, `short-${String(nth)}.mp4`);
    await exportTo(page, file);
    const frames = exportShows(file);
    const first = frames.indexOf("clip");
    const last = frames.lastIndexOf("clip");
    // The row took the preview 40 ms into it, which is 1.2 frames: the frame on show is its first or its second.
    expect([onShow - 1, onShow], "it starts where the preview says").toContain(first);
    expect(last - first, "it is there for 0.8 s at least").toBeGreaterThanOrEqual(23);
    expect(frames.slice(first, last + 1).every((shown) => shown === "clip"), "no hole in it").toBe(true);
    expect(frames).not.toContain("early");
    expect(first, "the speaker before it").toBeGreaterThan(0);
    expect(frames.length, "and after it").toBeGreaterThan(last + 1);
    expect(await keptExports(page)).toBe(1);
    await hand.press(page, page.getByTestId("export-outcome").getByRole("button", { name: messages.export.summary.close, exact: true }));
  });

  await test.step("the clip deleted: the speaker is back, the kept export and the file are gone", async () => {
    await hand.press(page, row(page).getByTestId("broll-change"));
    await hand.press(page, page.getByTestId("broll-another"));
    await hand.press(page, page.getByTestId("asset-item").getByRole("button", { name: /^Delete/u }));
    await expect(page.getByTestId("asset-question")).toContainText(broll.box.used(1));
    await hand.press(page, page.getByTestId("asset-delete-used"));
    await expect(page.getByTestId("asset-item")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("broll-picker")).toHaveCount(0);
    await expect(page.getByTestId("broll-why")).toHaveText(broll.missing(1));
    await shows("speaker");
    expect(await keptExports(page)).toBe(0);
    await expect.poll(() => opfsList(page, "assets"), { timeout: 10_000 }).toEqual([]);
  });

  await test.step("exported without it: the speaker throughout, one line that says so, and nothing kept", async () => {
    const file = path.join(scratch, `short-${String(nth)}-missing.mp4`);
    await exportTo(page, file);
    await expect(page.getByTestId("toasts")).toContainText(broll.missing(1));
    expect(exportShows(file).every((shown) => shown === "other")).toBe(true);
    expect(await keptExports(page)).toBe(0);
  });
}

test.describe("by hand, from end to end", () => {
  test.describe.configure({ mode: "serial" });
  let page: Page;
  const noise: string[] = [];

  test.beforeAll(async ({ browser }, info) => {
    test.setTimeout(LIST_TIMEOUT_MS);
    const { baseURL } = info.project.use;
    page = await (await browser.newContext(baseURL === undefined ? {} : { baseURL })).newPage();
    // A step that cannot be taken says so itself, long before the test is out of time.
    page.setDefaultTimeout(STEP_TIMEOUT_MS);
    page.on("pageerror", (error) => noise.push(error.message));
    await openLong(page, { ...signedInCloud(), session: { plan: "creator" }, shorts: { response: SHORTS } });
    await visionOff(page);
    await dropFile(page, genFixture("long_12min.mp4"));
    await expect(page.getByTestId("source-gate")).toHaveAttribute("data-reason", "ready", { timeout: 60_000 });
    await page.getByTestId("source-start").click();
    await expect(page.getByTestId("shorts-page")).toHaveAttribute("data-status", "shorts_ready", { timeout: LIST_TIMEOUT_MS });
    await expect(page.getByTestId("short-card")).toHaveCount(SHORTS.plan.shorts.length);
  });
  test.afterAll(async () => {
    await page.context().close();
  });
  test.afterEach(async () => {
    await page.setViewportSize({ width: 1280, height: 800 });
    // P411: a skipped case (the AI's part while it is off) opened no short, so there is none to leave.
    if (test.info().status === "skipped") return;
    await page.getByTestId("shorts-back").click();
    expect(noise).toEqual([]);
  });

  test("with the mouse", async () => {
    await walk(page, mouse, 0, 20, true);
  });

  test("with the keyboard alone", async () => {
    await walk(page, keyboard, 1, 20, true);
  });

  test("at 360 px wide", async () => {
    await page.setViewportSize({ width: 360, height: 800 });
    await walk(page, mouse, 2, 20, false);
  });

  // P407 (D-880, §12): before the stock case, which must stay last; the box is left empty, as that case finds it.
  test("the AI's own clip at once, and a suggestion: clicked, a clip chosen, undone, exported", async () => {
    // P408: TE-62 failed twice, so this release does not ask the AI (broll-ask.ts); this case is the AI's part.
    test.skip(!ASK_BROLL, "the AI's part is off in this release (TE-62, broll-ask.ts)");
    // Each short is under 24 s, so the AI has one for each (W-4): the clip on one, the suggestion on another.
    const [own, suggested] = [2, 1];
    const LABEL = "green then magenta";
    const SEARCH = "city night";
    const ownWords = await storedWords(page, own);
    const ideaWords = await storedWords(page, suggested);
    for (const words of [ownWords, ideaWords]) {
      expect(words.at(-1)?.end_ms ?? 0, "the short may have one of the AI's").toBeGreaterThanOrEqual(10_000);
    }
    /** What the recorded answer's `broll` is, short by short. */
    let answer: object[] = [{ words: wordsFrom(ownWords, 6_000, 1_500), clip: "a1" }];
    const bodies: string[] = [];
    await page.route("**/api/v1/plan", (route) => {
      const body = route.request().postData();
      bodies.push(body ?? "");
      const plan = { ...LOOK_PLAN_ANSWER.plan, items: LOOK_PLAN_ANSWER.plan.items.filter((item) => item.kind === "hook_title") };
      return route.fulfill({ json: { ...LOOK_PLAN_ANSWER, plan, broll: answer, ...(asksForMusic(body) && { music: FAKE_MUSIC_ANSWER }) } });
    });
    const asked: string[] = [];
    const listen = (request: { url: () => string }): void => {
      asked.push(request.url());
    };
    page.on("request", listen);
    await page.route("**/api/v1/broll/search", (route) => route.fulfill({ json: { results: [stockClip(1), stockClip(2)] } }));
    await page.route(`${STOCK_AT}**`, (route) =>
      route.fulfill({
        headers: { "access-control-allow-origin": "*" },
        ...(route.request().url().endsWith(".jpg") ? { contentType: "image/jpeg", body: readFileSync(PICTURE) } : { contentType: "video/mp4", body: readFileSync(STOCK_CLIP) }),
      }),
    );
    const toPixabay = (): string[] => asked.filter((url) => url.endsWith("/broll/search") || url.startsWith(STOCK_AT));
    const picker = page.getByTestId("broll-picker");
    const ideas = page.getByTestId("broll-idea");
    /** The walk's row, whose clip is gone, removed. */
    const noRows = async (): Promise<void> => {
      await mouse.tab(page, messages.panel.visuals);
      for (let left = await row(page).count(); left > 0; left -= 1) {
        await row(page).first().getByTestId("broll-remove").click();
      }
      await expect(row(page)).toHaveCount(0);
    };

    await openShort(page, mouse, own);
    await test.step("a clip of the person's, named, in the box", async () => {
      await noRows();
      await mouse.tab(page, messages.panel.captions);
      await mouse.wordMenu(page, 20);
      await mouse.menuItem(page, broll.here);
      await mouse.files(page, CLIP);
      await expect(page.getByTestId("broll-part")).toHaveAttribute("data-shows", "clip", { timeout: 30_000 });
      await page.getByTestId("broll-another").click();
      await page.getByTestId("asset-name").fill(LABEL);
      await page.keyboard.press("Escape");
      await expect(picker).toHaveCount(0);
    });

    await test.step("\"Regenerate plan\": the AI's clip is in the short at once, from its beginning", async () => {
      await mouse.tab(page, messages.panel.visuals);
      await page.getByTestId("regenerate-plan").click();
      await expect(row(page)).toHaveCount(1, { timeout: 30_000 });
      await expect(row(page)).toHaveAttribute("data-shown", "true");
      await expect(row(page)).toContainText(LABEL);
      // What was asked: the clip by its alias and its name, and stock.
      const sent = JSON.parse(bodies.at(-1) ?? "{}") as { broll?: unknown };
      expect(sent.broll).toEqual({ clips: [{ alias: "a1", kind: "video", label: LABEL }], stock: true });
      await row(page).getByRole("button").first().click();
      // The clip from its beginning (D-873): its first, green, seconds.
      await expect.poll(() => previewShows(page), { timeout: 15_000 }).toBe("early");
      // Its one is placed: no suggestion here.
      await expect(ideas).toHaveCount(0);
    });

    await page.getByTestId("shorts-back").click();
    await openShort(page, mouse, suggested);
    answer = [{ words: wordsFrom(ideaWords, (ideaWords.at(-1)?.end_ms ?? 0) - 6_000, 1_500), search: SEARCH }];

    await test.step("a suggestion: nothing goes to Pixabay before its click; then the Stock tab, searched", async () => {
      await noRows();
      await page.getByTestId("regenerate-plan").click();
      await expect(ideas).toHaveCount(1, { timeout: 30_000 });
      await expect(ideas).toContainText(broll.ideas.find);
      expect(toPixabay()).toEqual([]);
      // What the person sees, at both widths, kept with the run's output (P407: the suggestions look like the rows).
      for (const width of [1280, 360]) {
        await page.setViewportSize({ width, height: 800 });
        await ideas.scrollIntoViewIfNeeded();
        await page.screenshot({ path: test.info().outputPath(`ideas-${String(width)}.png`) });
      }
      await page.setViewportSize({ width: 1280, height: 800 });
      await ideas.getByTestId("broll-idea-find").click();
      await expect(picker).toBeVisible();
      await expect(picker.getByRole("tab", { name: broll.picker.stock })).toHaveAttribute("aria-selected", "true");
      await expect(picker.getByTestId("stock-words")).toHaveValue(SEARCH);
      const results = picker.getByTestId("stock-result");
      await expect(results).toHaveCount(2);
      expect(asked.filter((url) => url.endsWith("/broll/search"))).toHaveLength(1);
      await results.nth(1).click();
      await expect(page.getByTestId("broll-part")).toHaveAttribute("data-shows", "clip", { timeout: 30_000 });
      await mouse.start(page, START_MS);
      await page.getByTestId("broll-add").click();
      await expect(picker).toHaveCount(0);
      await mouse.tab(page, messages.panel.visuals);
      await expect(row(page)).toHaveCount(1);
      await expect(row(page)).toContainText(broll.fromPixabay);
      await expect(ideas).toHaveCount(0);
    });

    await test.step("undone, the suggestion is back; redone, gone", async () => {
      await mouse.undo(page);
      await expect(row(page)).toHaveCount(0);
      await expect(ideas).toHaveCount(1);
      await mouse.redo(page);
      await expect(row(page)).toHaveCount(1);
      await expect(ideas).toHaveCount(0);
    });

    await test.step("exported, with the clip chosen from the suggestion", async () => {
      const file = path.join(scratch, "suggested.mp4");
      await exportTo(page, file);
      const frames = exportShows(file);
      const chosen = frames.slice(frames.indexOf("clip"), frames.lastIndexOf("clip") + 1);
      expect(chosen.length, "it is there for 0.8 s at least").toBeGreaterThanOrEqual(24);
      expect(chosen.every((frame) => frame === "clip"), "no hole in it").toBe(true);
      expect(frames).not.toContain("early");
      await page.getByTestId("export-outcome").getByRole("button", { name: messages.export.summary.close, exact: true }).click();
    });

    await test.step("both clips deleted: the box is empty for the stock case", async () => {
      await row(page).getByTestId("broll-change").click();
      await page.getByTestId("broll-another").click();
      for (let left = 2; left > 0; left -= 1) {
        await page.getByTestId("asset-item").first().getByRole("button", { name: /^Delete/u }).click();
        await page.getByTestId("asset-delete-used").click();
        await expect(page.getByTestId("asset-item")).toHaveCount(left - 1);
      }
      await page.keyboard.press("Escape");
      await expect(picker).toHaveCount(0);
    });

    page.off("request", listen);
    await page.unroute("**/api/v1/plan");
    await page.unroute("**/api/v1/broll/search");
    await page.unroute(`${STOCK_AT}**`);
  });

  // P403 (plan §10, D-863 to D-867): last, for its clip stays in the box. Pixabay is a stand-in: the search's answer, and its file host.
  test("a stock clip: searched, cut off, stopped, chosen, placed and exported", async () => {
    const asked: { url: string; body: string }[] = [];
    page.on("request", (request) => asked.push({ url: request.url(), body: request.postData() ?? "" }));
    const atHost = (): string[] => asked.map(({ url }) => url).filter((url) => url.startsWith(STOCK_AT));
    const searches = (): string[] => asked.filter(({ url }) => url.endsWith("/broll/search")).map(({ body }) => body);
    let available = true;
    await page.route("**/api/v1/broll/search", (route) =>
      available ? route.fulfill({ json: { results: [stockClip(1), stockClip(2)] } }) : route.fulfill({ status: 503, json: { code: "internal" } }),
    );
    /** What the host does with the next video. */
    let video: "cut" | "hang" | "give" = "cut";
    await page.route(`${STOCK_AT}**`, (route) => {
      const headers = { "access-control-allow-origin": "*" };
      if (route.request().url().endsWith(".jpg")) {
        return route.fulfill({ headers, contentType: "image/jpeg", body: readFileSync(PICTURE) });
      }
      return video === "cut" ? route.abort("connectionreset") : video === "hang" ? undefined : route.fulfill({ headers, contentType: "video/mp4", body: readFileSync(STOCK_CLIP) });
    });

    // The first walk's short (these cases run in order): its row, whose clip is gone, is removed.
    await openShort(page, mouse, 0);
    await mouse.tab(page, messages.panel.visuals);
    await page.getByTestId("broll-remove").click();
    await expect(row(page)).toHaveCount(0);
    await mouse.tab(page, messages.panel.captions);
    await mouse.wordMenu(page, 20);
    await mouse.menuItem(page, broll.here);
    const picker = page.getByTestId("broll-picker");
    const line = picker.getByTestId("stock-line");
    const results = picker.getByTestId("stock-result");

    await test.step("nothing is asked before Enter", async () => {
      await picker.getByRole("tab", { name: broll.picker.stock }).click();
      const words = picker.getByTestId("stock-words");
      await expect(words).not.toHaveValue("");
      await words.fill(MARKER);
      await page.waitForTimeout(500);
      expect([searches(), atHost()]).toEqual([[], []]);
      await words.press("Enter");
      await expect(results).toHaveCount(2);
      expect(searches()).toEqual([JSON.stringify({ query: MARKER })]);
      await expect(picker.getByTestId("stock-from")).toHaveText(broll.fromPixabay);
      await expect.poll(() => results.locator("img").evaluateAll((all) => all.map((img) => (img as HTMLImageElement).naturalWidth))).toEqual([320, 320]);
      expect(atHost().every((url) => url.endsWith(".jpg"))).toBe(true);
    });

    await test.step("cut off, and stopped by the person: nothing is kept, and it can be chosen again", async () => {
      await results.first().click();
      await expect(picker.getByTestId("stock-problem")).toHaveText(broll.stock.failed.cut_off);
      video = "hang";
      await results.first().click();
      await expect(line).toContainText(broll.stock.getting);
      await picker.getByTestId("stock-cancel").click();
      await expect(line).toHaveText("");
      expect(await opfsList(page, "assets")).toEqual([]);
    });

    await test.step("chosen, placed and exported", async () => {
      video = "give";
      await results.nth(1).click();
      await expect(page.getByTestId("broll-part")).toHaveAttribute("data-shows", "clip", { timeout: 30_000 });
      await mouse.start(page, START_MS);
      await page.getByTestId("broll-add").click();
      await expect.poll(() => previewShows(page), { timeout: 15_000 }).toBe("clip");
      await mouse.tab(page, messages.panel.visuals);
      await expect(row(page)).toContainText(broll.fromPixabay);
      const file = path.join(scratch, "stock.mp4");
      await exportTo(page, file);
      const frames = exportShows(file);
      const shown = frames.slice(frames.indexOf("clip"), frames.lastIndexOf("clip") + 1);
      expect(shown.length).toBeGreaterThanOrEqual(24);
      expect(shown.every((frame) => frame === "clip")).toBe(true);
      await page.getByTestId("export-outcome").getByRole("button", { name: messages.export.summary.close, exact: true }).click();
    });

    await test.step("the search is not available: the person's own clips are still there", async () => {
      available = false;
      await page.getByTestId("broll-change").click();
      await page.getByTestId("broll-another").click();
      await picker.getByRole("tab", { name: broll.picker.stock }).click();
      await picker.getByTestId("stock-search").click();
      await expect(line).toHaveText(broll.stock.unavailable);
      await picker.getByRole("tab", { name: broll.picker.myClips }).click();
      await expect(page.getByTestId("asset-item")).toContainText(broll.fromPixabay);
      await expect(page.getByTestId("asset-name")).toHaveValue(MARKER);
      await page.keyboard.press("Escape");
    });

    // The words go to our search and nowhere else: to no event, to no address.
    await sendQueuedAnalytics(page);
    expect(asked.some(({ url }) => url.endsWith("/events"))).toBe(true);
    expect(asked.filter(({ url, body }) => `${decodeURIComponent(url)}${body}`.includes(MARKER) && !url.endsWith("/broll/search"))).toEqual([]);
  });
});
