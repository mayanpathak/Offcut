// V6.11 (P595; v6.11implementation §12, §15.4, §15.5): the new background as a person uses it, from end to end. Project
// `media-room`, on dist-room/ (every flag, `new_background` and `words_behind` on), real workers, a real graphics chip,
// the fake API, on a development machine only. The cutter is the stand-in of the test builds: an ellipse where a drawn
// figure stands. So the panel, the job, the files, the record, the preview and the export are the product's own, and
// nobody's face is in it. Each case is one walk on one page:
//
//   one video: a cancel, "Apply", the export; the own room and back; another wall without a second cut; a file that is
//   gone; and the figure stands where the record says it stands;
//   the plan ends: the export holds the own room, and the new one is there again with the plan;
//   a colour chart: the person's colours are the recording's, a little brighter, as the recipe says;
//   with a title, words in colour, a card, a B-roll, an end card, "Regenerate" and a cut put back;
//   the list of shorts: Back in the middle, a second tab, a reload.
//
// The walls and the figure are flat colours that nothing else in a picture has.

import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { backgroundDone, backgroundExport, backgroundFailed, backgroundRun } from "../src/copy/background";
import { messages } from "../src/copy/messages";
import { appliedOf, exportTo, frameCount, framesFor, outDurationMs, restoreOne, timeMapOf } from "./helpers/cuts";
import { installFakeApi, mintEntitlementToken } from "./helpers/fake-api";
import { dropFile, ensureModelCached, expectTestBuild, genFixture, openTab, opfsList, patient, routeAssets } from "./helpers/fixtures";
import { openClipSignedIn, openLong, pickFile, signedInCloud } from "./helpers/long-windows";
import { PLAN_ANSWER, signedInPlan } from "./helpers/plan-fixtures";
import { SHORTS_12MIN, storedShorts } from "./helpers/shorts";
import { opfsFile, visionOff } from "./helpers/vision";

type Rgb = [number, number, number];
/** The recording: its size, its flat wall, and the stand-in's own magenta for the figure, an ellipse. */
const W = 1280;
const H = 720;
const OWN_WALL: Rgb = [42, 90, 180];
const FIGURE: Rgb = [230, 30, 200];
const BODY = { x: 640, y: 430, rx: 220, ry: 290 };
/** The baked picture; its middle column is the short's. */
const BAKED = { w: 1088, h: 1920 };

/** The colour chart: 6 x 6 fields, the middle of each well inside the figure, none so bright that the recipe rolls it off. */
const CHART = { n: 6, x: 460, y: 230, w: 60, h: 60 };
const LEVELS = [0, 40, 80, 120, 160, 200];
const field = (i: number, j: number): Rgb => [LEVELS[i] ?? 0, LEVELS[j] ?? 0, LEVELS[(i * 2 + j) % 6] ?? 0];

// A press that finds nothing to press says so soon.
test.use({ actionTimeout: 30_000 });

let scratch = "";
const made = (name: string): string => path.join(scratch, name);

const inBody = (x: number, y: number, grow = 0): boolean => ((x - BODY.x) / (BODY.rx + grow)) ** 2 + ((y - BODY.y) / (BODY.ry + grow)) ** 2 <= 1;

/** A still recording: `color` of each pixel, with the sound of a fixture. */
function record(name: string, sound: string, color: (x: number, y: number) => Rgb): void {
  const picture = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      picture.set(color(x, y), (y * W + x) * 3);
    }
  }
  const raw = made(`${name}.rgb`);
  writeFileSync(raw, picture);
  const input = ["-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${String(W)}x${String(H)}`, "-r", "30", "-stream_loop", "-1", "-i", raw, "-i", genFixture(sound)];
  const bt709 = ["-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv"];
  const video = ["-map", "0:v", "-map", "1:a", "-shortest", "-vf", "scale=out_color_matrix=bt709:out_range=tv", "-c:v", "libx264", "-crf", "8", "-g", "30", "-pix_fmt", "yuv420p", ...bt709];
  execFileSync("ffmpeg", ["-nostdin", "-v", "error", ...input, ...video, "-c:a", "aac", "-movflags", "+faststart", made(name)]);
}

test.beforeAll(() => {
  test.setTimeout(120_000);
  scratch = mkdtempSync(path.join(tmpdir(), "offcut-background-"));
  const figure = (x: number, y: number): Rgb => (inBody(x, y) ? FIGURE : OWN_WALL);
  record("figure.mp4", "speech/speech_20s_noevents.mp4", figure);
  record("figure-60.mp4", "speech/speech_60s_portrait.mp4", figure);
  const { n, x: x0, y: y0, w, h } = CHART;
  record("chart.mp4", "speech/speech_20s_noevents.mp4", (x, y) => {
    const i = Math.floor((x - x0) / w);
    const j = Math.floor((y - y0) / h);
    if (i >= 0 && i < n && j >= 0 && j < n) {
      return field(i, j);
    }
    // The rim is the stand-in's colour, so that it finds the whole ellipse; the rest of the figure is grey.
    return inBody(x, y, -6) ? [120, 120, 120] : inBody(x, y) ? FIGURE : OWN_WALL;
  });
});
test.afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

type Background = { id: string; on: boolean; wall: { kind: string; name?: string }; place: { s: number; cx: number; foot: number }; partFiles: { path: string }[] };
type Room = { background?: Background; cuts?: Record<string, unknown> };
type Ask = { job: string; isKept: boolean };
type Hooks = {
  roomNow(id: string): Promise<Room | undefined>;
  roomShown(): { shown: { background: object | null; owed?: string } | null };
  setPlan(token: string): Promise<void>;
  addBroll(file: Blob, words: { start: number; end: number }, fit?: string): Promise<unknown>;
};
type WithHooks = { __offcutDev: Hooks; __asks: Ask[] };

/**
 * The stand-in for the cutter in every job the page starts, and what the page asked for. Nothing else is changed: the
 * message is the one the product sends.
 */
async function standIn(page: Page): Promise<string[]> {
  const models: string[] = [];
  page.context().on("request", (request) => {
    if (request.url().includes("/cutout")) {
      models.push(request.url());
    }
  });
  await page.addInitScript(() => {
    const asks: Ask[] = [];
    (window as unknown as WithHooks).__asks = asks;
    type Post = (this: Worker, message: unknown, ...rest: unknown[]) => void;
    // eslint-disable-next-line @typescript-eslint/unbound-method -- called with its own worker below
    const post = Worker.prototype.postMessage as Post;
    Worker.prototype.postMessage = function (this: Worker, message: unknown, ...rest: unknown[]) {
      const said = message as { type?: string; ask?: { job: string; tool?: object; cut?: unknown } } | null;
      if (said?.type === "ask" && said.ask?.tool !== undefined) {
        asks.push({ job: said.ask.job, isKept: said.ask.cut !== undefined });
        post.call(this, { ...said, ask: { ...said.ask, tool: { ...said.ask.tool, fake: true } } }, ...rest);
        return;
      }
      post.call(this, message, ...rest);
    } as typeof Worker.prototype.postMessage;
  });
  return models;
}
const asksOf = (page: Page): Promise<Ask[]> => page.evaluate(() => (window as unknown as WithHooks).__asks.filter((ask) => ask.job === "apply"));

const onlyClip = async (page: Page): Promise<string> => (await opfsList(page, "clips"))[0] ?? "";
const roomOf = (page: Page, id: string): Promise<Room | undefined> => page.evaluate((id) => (window as unknown as WithHooks).__offcutDev.roomNow(id), id);
const showsNew = (page: Page): Promise<boolean> =>
  page.evaluate(() => {
    const { shown } = (window as unknown as WithHooks).__offcutDev.roomShown();
    return shown !== null && shown.background !== null && shown.owed === undefined;
  });
const setPlan = (page: Page, plan: "free" | "creator"): Promise<void> =>
  page.evaluate((token) => (window as unknown as WithHooks).__offcutDev.setPlan(token), mintEntitlementToken({ plan }));
/** The recording as it lies on the device. */
const originalOf = async (page: Page, id: string): Promise<string> => ((await opfsFile(page, `clips/${id}/source`))?.bytes ?? Buffer.alloc(0)).toString("base64");

const run = (page: Page) => page.getByTestId("background-run");
const apply = (page: Page) => page.getByTestId("background-apply");
const status = (page: Page) => page.getByTestId("background-done").getByRole("status");

async function ready(page: Page): Promise<void> {
  await expect(page.getByTestId("preview-canvas")).toBeVisible({ timeout: patient(120_000) });
  await expect(page.getByRole("button", { name: messages.preview.play, exact: true })).toBeEnabled({ timeout: 60_000 });
}

/** The Style tab with a still picture of `wall`, so that "Apply" can be pressed. */
async function still(page: Page, wall: "shelf" | "bright"): Promise<void> {
  await openTab(page, "Style");
  const change = page.getByTestId("background-change");
  if (await change.isVisible()) {
    await change.click();
  }
  const tile = page.getByTestId(`background-wall-${wall}`);
  await tile.click();
  await expect(tile).toHaveAttribute("aria-pressed", "true");
  const show = page.getByTestId("background-show");
  await expect(show.or(page.getByTestId("background-still"))).toBeVisible();
  if (await show.isVisible()) {
    await show.click();
  }
  await expect(page.getByTestId("background-still")).toBeVisible({ timeout: 60_000 });
  await expect(apply(page)).toBeEnabled({ timeout: 60_000 });
}

/** "Apply", waited for until the editor is there again: at most `ms`. */
async function applied(page: Page, ms = 180_000): Promise<void> {
  await apply(page).click();
  await expect(run(page)).toBeVisible();
  await expect(run(page)).toHaveCount(0, { timeout: patient(ms) });
  await ready(page);
}

/** One picture of a file, of its own size. */
function frameOf(file: string, seconds: number): Buffer {
  return execFileSync("ffmpeg", ["-nostdin", "-v", "error", "-ss", String(seconds), "-i", file, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { maxBuffer: 16 * 1024 * 1024 });
}
/** The middle value of a square of `size` whose corner is `x`, `y`. */
function colorAt(picture: Buffer, width: number, x: number, y: number, size: number): Rgb {
  const middle = [0, 1, 2].map((c) => {
    const all: number[] = [];
    for (let j = y; j < y + size; j += 1) {
      for (let i = x; i < x + size; i += 1) {
        all.push(picture[(j * width + i) * 3 + c] ?? 0);
      }
    }
    return all.sort((a, b) => a - b)[all.length >> 1] ?? 0;
  });
  return middle as Rgb;
}
const apart = (a: Rgb, b: Rgb): number => Math.max(...a.map((value, i) => Math.abs(value - (b[i] ?? 0))));

/** Which room an export shows, at its start, its middle and near its end: both upper corners, where nothing else is drawn. */
function roomsIn(file: string, at: readonly number[] = [0.5, 2.5, 5]): string[] {
  return at.map((seconds) => {
    const picture = frameOf(file, seconds);
    const corners = [colorAt(picture, 1080, 8, 24, 24), colorAt(picture, 1080, 1080 - 32, 24, 24)];
    const far = corners.map((color) => apart(color, OWN_WALL));
    return far.every((d) => d <= 14) ? "own" : far.every((d) => d >= 40) ? "new" : `between: ${JSON.stringify(corners)}`;
  });
}
const OWN = ["own", "own", "own"];
const NEW = ["new", "new", "new"];

const SLICE = 4 * 1024 * 1024;
/** The first baked file, as a file of this computer. */
async function bakedFile(page: Page, id: string, name: string): Promise<{ file: string; place: Background["place"] }> {
  const background = (await roomOf(page, id))?.background;
  // In slices: a baked file is some 2 MB for each second, too much for one answer of the page.
  const slices: Buffer[] = [];
  for (let at = 0; ; at += SLICE) {
    const slice = await page.evaluate(
      async ([file, at, size]) => {
        const parts = file.split("/");
        let dir = await navigator.storage.getDirectory();
        for (const part of parts.slice(0, -1)) {
          dir = await dir.getDirectoryHandle(part);
        }
        const whole = await (await dir.getFileHandle(parts[parts.length - 1] ?? "")).getFile();
        const reader = new FileReader();
        return new Promise<string>((resolve) => {
          reader.onload = () => resolve((reader.result as string).split(",")[1] ?? "");
          reader.readAsDataURL(whole.slice(at, at + size));
        });
      },
      [background?.partFiles[0]?.path ?? "", at, SLICE] as const,
    );
    if (slice === "") {
      break;
    }
    slices.push(Buffer.from(slice, "base64"));
  }
  writeFileSync(made(name), Buffer.concat(slices));
  return { file: made(name), place: background?.place ?? { s: 0, cx: 0, foot: 0 } };
}

test("one video: a cancel, the new room in the file, the own room and back, another wall, a file that is gone", async ({ page }) => {
  test.setTimeout(patient(300_000));
  const models = await standIn(page);
  await openClipSignedIn(page, made("figure.mp4"), { plan: "creator", picked: true });
  await ready(page);
  const id = await onlyClip(page);
  const original = await originalOf(page, id);
  expect(original.length).toBeGreaterThan(1000);

  // A cancel leaves the short as it was, and no file.
  await still(page, "shelf");
  await apply(page).click();
  await page.getByTestId("background-cancel").click();
  await expect(run(page)).toHaveCount(0, { timeout: 30_000 });
  await ready(page);
  expect(await roomOf(page, id)).toBeUndefined();
  expect(await opfsList(page, `clips/${id}/room`)).toEqual([]);
  expect(await showsNew(page)).toBe(false);

  // The whole of it: the export has the new room, in every picture that was looked at, and as many pictures as today.
  await still(page, "shelf");
  await applied(page);
  await expect(status(page)).toHaveText(backgroundDone.done);
  expect(await showsNew(page)).toBe(true);
  await exportTo(page, made("shelf.mp4"));
  expect(roomsIn(made("shelf.mp4"))).toEqual(NEW);
  expect(frameCount(made("shelf.mp4"))).toBe(framesFor(outDurationMs(await timeMapOf(page))));
  await expect(page.getByTestId("background-export-note")).toHaveText(backgroundExport.label);

  // The figure stands where the record says, whole, and nothing of the own wall is left around it.
  const { file, place } = await bakedFile(page, id, "shelf-0.mp4");
  const picture = frameOf(file, 1);
  const box = { x0: BAKED.w, y0: BAKED.h, x1: 0, y1: 0 };
  let ownWall = 0;
  for (let y = 0; y < BAKED.h; y += 1) {
    for (let x = 0; x < BAKED.w; x += 1) {
      const at = (y * BAKED.w + x) * 3;
      const [r = 0, g = 0, b = 0] = picture.subarray(at, at + 3);
      if (r > 170 && g < 110 && b > 140) {
        box.x0 = Math.min(box.x0, x);
        box.x1 = Math.max(box.x1, x);
        box.y0 = Math.min(box.y0, y);
        box.y1 = Math.max(box.y1, y);
      }
      ownWall += apart([r, g, b], OWN_WALL) < 30 ? 1 : 0;
    }
  }
  const across = (x: number): number => BAKED.w / 2 + (x - place.cx) * place.s;
  const down = (y: number): number => BAKED.h - (place.foot - y) * place.s;
  const near = (is: number, want: number, high: number): void => {
    expect(Math.abs(is - Math.min(Math.max(want, 0), high))).toBeLessThanOrEqual(10);
  };
  near(box.x0, across(BODY.x - BODY.rx), BAKED.w - 1);
  near(box.x1, across(BODY.x + BODY.rx), BAKED.w - 1);
  near(box.y0, down(BODY.y - BODY.ry), BAKED.h - 1);
  near(box.y1, down(BODY.y + BODY.ry), BAKED.h - 1);
  expect(ownWall).toBeLessThan(200);

  // The own room by one press, in the file too, and the new one again without a job.
  await page.getByTestId("background-own-room").click();
  await expect(status(page)).toHaveText(backgroundDone.ownRoomBack);
  await ready(page);
  await exportTo(page, made("own.mp4"));
  expect(roomsIn(made("own.mp4"))).toEqual(OWN);
  await page.getByTestId("background-use-new").click();
  await expect(page.getByTestId("background-own-room")).toBeVisible({ timeout: 30_000 });
  await ready(page);
  expect(await showsNew(page)).toBe(true);

  // Another wall: the kept cut is used, so nobody is cut out twice; the first room's files go.
  const before = (await roomOf(page, id))?.background?.id;
  await still(page, "bright");
  await applied(page);
  const now = await roomOf(page, id);
  expect(now?.background?.wall).toEqual({ kind: "ready", name: "bright" });
  expect(now?.background?.id).not.toBe(before);
  expect(await asksOf(page)).toEqual([
    { job: "apply", isKept: false },
    { job: "apply", isKept: false },
    { job: "apply", isKept: true },
  ]);
  await expect.poll(async () => (await opfsList(page, `clips/${id}/room`)).filter((name) => name === before)).toEqual([]);

  // Its file is gone: the own room, one sentence, and the export goes on.
  await page.getByTestId("background-own-room").click();
  await expect(page.getByTestId("background-use-new")).toBeVisible({ timeout: 30_000 });
  await ready(page);
  await page.evaluate(async (file) => {
    const at = file.split("/");
    let folder = await navigator.storage.getDirectory();
    for (const step of at.slice(0, -1)) {
      folder = await folder.getDirectoryHandle(step);
    }
    await folder.removeEntry(at.at(-1) ?? "");
  }, now?.background?.partFiles[0]?.path ?? "");
  await page.getByTestId("background-use-new").click();
  await expect(status(page)).toHaveText(backgroundFailed.gone, { timeout: 30_000 });
  await ready(page);
  await exportTo(page, made("gone.mp4"));
  expect(roomsIn(made("gone.mp4"))).toEqual(OWN);

  // The recording was never written, and the real cutter's files were never asked for.
  expect((await originalOf(page, id)) === original).toBe(true);
  expect(models).toEqual([]);
});

test("the plan ends: a baked video is exported with the own room; with the plan the new one is back", async ({ page }) => {
  test.setTimeout(patient(240_000));
  await standIn(page);
  const api = await openClipSignedIn(page, made("figure.mp4"), { plan: "creator", picked: true });
  await ready(page);
  const id = await onlyClip(page);
  await still(page, "shelf");
  await applied(page);
  await exportTo(page, made("creator.mp4"));
  expect(roomsIn(made("creator.mp4"))).toEqual(NEW);

  api.account.session = { plan: "free" };
  await setPlan(page, "free");
  await exportTo(page, made("free.mp4"));
  expect(roomsIn(made("free.mp4"))).toEqual(OWN);
  await expect(page.getByTestId("background-export-note")).toHaveText(backgroundExport.free);
  // The files are kept: it is the plan that ended.
  expect((await roomOf(page, id))?.background?.on).toBe(true);

  api.account.session = { plan: "creator" };
  await setPlan(page, "creator");
  await exportTo(page, made("again.mp4"));
  expect(roomsIn(made("again.mp4"))).toEqual(NEW);
});

test("the colour chart: the person keeps the recording's colours, as much brighter as the recipe says", async ({ page }) => {
  test.setTimeout(patient(180_000));
  await standIn(page);
  // Without the pass that follows faces: it takes a chart for what it is, a screen, and the panel then refuses it.
  await openClipSignedIn(page, made("chart.mp4"), { plan: "creator", picked: true, before: visionOff });
  await ready(page);
  await still(page, "shelf");
  await applied(page);
  const { file, place } = await bakedFile(page, await onlyClip(page), "chart-0.mp4");
  const from = frameOf(made("chart.mp4"), 2);
  const to = frameOf(file, 2);
  const off: string[] = [];
  let looked = 0;
  for (let i = 0; i < CHART.n; i += 1) {
    for (let j = 0; j < CHART.n; j += 1) {
      const x = CHART.x + (i + 0.5) * CHART.w;
      const y = CHART.y + (j + 0.5) * CHART.h;
      const there = { x: Math.round(BAKED.w / 2 + (x - place.cx) * place.s) - 10, y: Math.round(BAKED.h - (place.foot - y) * place.s) - 10 };
      if (there.x < 0 || there.x > BAKED.w - 20 || there.y < 0 || there.y > BAKED.h - 20) {
        continue;
      }
      looked += 1;
      const own = colorAt(from, W, x - 5, y - 5, 10);
      const want = own.map((value) => 255 * (1.18 * (value / 255) ** 2.2) ** (1 / 2.2)) as Rgb;
      const is = colorAt(to, BAKED.w, there.x, there.y, 20);
      if (apart(is, want) > 4) {
        off.push(`${String(i)},${String(j)}: ${own.join(" ")} became ${is.join(" ")}, not ${want.map(Math.round).join(" ")}`);
      }
    }
  }
  expect(looked).toBeGreaterThanOrEqual(24);
  expect(off).toEqual([]);
});

test("with everything else in the editor: titles, words, cards, a B-roll, an end card, a new plan, a cut put back", async ({ page }) => {
  test.setTimeout(patient(720_000));
  await standIn(page);
  const words = PLAN_ANSWER.plan.items.reduce((most, item) => Math.max(most, item.anchors.end), 0);
  const card = { id: "90", kind: "end_card", anchors: { start: 0, end: words }, params: { kind: "end_card", params: { cta: "Follow for more" } }, confidence: null };
  const response = { ...PLAN_ANSWER, plan: { ...PLAN_ANSWER.plan, items: [...PLAN_ANSWER.plan.items, card] } };
  await page.setViewportSize({ width: 1280, height: 860 });
  await ensureModelCached(page.context());
  const api = await installFakeApi(page, { ...signedInPlan({ response, lookResponse: response }), session: { plan: "creator" } });
  await routeAssets(page);
  await page.goto("/app");
  await expect(page.getByTestId("drop-zone")).toBeVisible({ timeout: 30_000 });
  await expectTestBuild(page);
  await pickFile(page, made("figure-60.mp4"));
  await ready(page);
  const kinds = async (): Promise<(string | null)[]> => {
    await openTab(page, "Visuals");
    return page.getByTestId("plan-items").locator("li[data-kind]").evaluateAll((rows) => rows.map((row) => row.getAttribute("data-kind")));
  };
  await expect.poll(async () => (await kinds()).length, { timeout: 30_000 }).toBeGreaterThan(2);
  const items = await kinds();
  await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1920;
    const draw = canvas.getContext("2d");
    if (draw !== null) {
      draw.fillStyle = "#10a040";
      draw.fillRect(0, 0, 1080, 1920);
    }
    const file = await new Promise<Blob | null>((done) => {
      canvas.toBlob(done, "image/png");
    });
    await (window as unknown as WithHooks).__offcutDev.addBroll(file ?? new Blob(), { start: 40, end: 48 }, "cover");
  });
  const map = JSON.stringify(await timeMapOf(page));

  await still(page, "shelf");
  // A minute of recording: 2 to 4 minutes on a computer that has other work.
  await applied(page, 360_000);
  // The same words at the same times, and the same list.
  expect(JSON.stringify(await timeMapOf(page))).toBe(map);
  expect(await kinds()).toEqual(items);
  await exportTo(page, made("all.mp4"));
  const ms = outDurationMs(await timeMapOf(page));
  expect(frameCount(made("all.mp4"))).toBe(framesFor(ms));
  // From the start to the end the room is the new one, or a picture over the whole of it.
  const all = roomsIn(made("all.mp4"), Array.from({ length: 12 }, (_, i) => ((i + 0.5) * ms) / 12_000));
  expect(all).toEqual(all.map(() => "new"));

  // The plan again: asked with nothing of the room, and the room stays.
  const plans = () => api.requests.filter((request) => request.path === "/plan");
  const asked = plans().length;
  await openTab(page, "Visuals");
  await page.getByTestId("regenerate-plan").click();
  await expect.poll(() => plans().length, { timeout: 30_000 }).toBeGreaterThan(asked);
  await page.waitForTimeout(3_000);
  const keys = JSON.stringify(plans().at(-1)?.body, (key, value: unknown) => (key === "text" ? "" : value));
  expect(keys).not.toMatch(/room|background|wall/u);
  expect(await showsNew(page)).toBe(true);

  // A cut put back: the longer short has the new room in every picture, the ones that were cut out too.
  const [cut] = await appliedOf(page);
  expect(cut).toBeDefined();
  if (cut !== undefined) {
    const was = outDurationMs(await timeMapOf(page));
    await restoreOne(page, cut);
    const longer = outDurationMs(await timeMapOf(page));
    expect(longer).toBeGreaterThan(was);
    await exportTo(page, made("restored.mp4"));
    expect(frameCount(made("restored.mp4"))).toBe(framesFor(longer));
    expect(roomsIn(made("restored.mp4"))).toEqual(NEW);
  }
});

test("a short of a long video: Back in the middle, a second tab, a reload", async ({ page, context }) => {
  test.setTimeout(patient(420_000));
  await standIn(page);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await openLong(page, { ...signedInCloud(), session: { plan: "creator" }, shorts: { response: SHORTS_12MIN } });
  await visionOff(page);
  await dropFile(page, genFixture("long_12min.mp4"));
  await expect(page.getByTestId("source-gate")).toHaveAttribute("data-reason", "ready", { timeout: 60_000 });
  await page.getByTestId("source-start").click();
  const list = (at: Page): Promise<void> => expect(at.getByTestId("shorts-page")).toHaveAttribute("data-status", "shorts_ready", { timeout: patient(300_000) });
  await list(page);
  const id = (await storedShorts(page))[0]?.clipId ?? "";
  const open = async (at: Page): Promise<void> => {
    await at.getByTestId("short-card").first().getByTestId("short-open").click();
    await ready(at);
  };
  await open(page);

  // Back while it is made: the work ends, and the short is as it was.
  await still(page, "shelf");
  await apply(page).click();
  await expect(run(page)).toBeVisible();
  await page.goBack();
  await list(page);
  await expect.poll(async () => (await roomOf(page, id))?.background, { timeout: 30_000 }).toBeUndefined();
  await open(page);
  expect(await showsNew(page)).toBe(false);

  await still(page, "shelf");
  await apply(page).click();
  await expect(run(page)).toBeVisible();
  await expect(run(page)).toContainText(backgroundRun.making);
  // Another tab opens the list meanwhile: nothing of the work is swept away.
  const other = await context.newPage();
  await other.goto("/app/long");
  await expect(run(page)).toHaveCount(0, { timeout: patient(240_000) });
  await ready(page);
  await expect(status(page)).toHaveText(backgroundDone.done);
  await other.close();

  // After a reload it opens with the new room, and is exported with it.
  await page.goto("/app/long");
  await list(page);
  await open(page);
  expect(await showsNew(page)).toBe(true);
  expect((await roomOf(page, id))?.background?.partFiles.length).toBeGreaterThan(0);
  await exportTo(page, made("short.mp4"));
  expect(frameCount(made("short.mp4"))).toBe(framesFor(outDurationMs(await timeMapOf(page))));
  expect(errors).toEqual([]);
});
