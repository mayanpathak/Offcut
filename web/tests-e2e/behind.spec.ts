// V6.11 (P603; v6.11implementation §12, §15.4): the opening title behind the person as a person uses it, from end to end.
// Project `media-room`, on dist-room/ (every flag, `new_background` and `words_behind` on), real workers, a real graphics
// chip, the fake API, on a development machine only. The cutter is the stand-in of the test builds: an ellipse where a
// drawn figure stands. Nobody's face is in it. Three walks:
//
//   the own room: the switch, the file it gives, off and on, the start changed and put behind again, a damaged file, a
//   device that refuses, the progress bar in the way, a cancel, and Free: a file with the title in front;
//   a new background: by itself, off for the next wall too, each room its own title, "Delete the new background";
//   Free: one still, by the first press.
//
// What is hidden is read off the exported file: where the figure stands in the title's rows, the picture is the figure's
// colour, and beside it there are letters. In front is today's title: the same rows as in the file made before the switch.

import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { backgroundExport, backgroundFailed, titleBehind } from "../src/copy/background";
import { messages } from "../src/copy/messages";
import { appliedOf, exportTo, restoreOne } from "./helpers/cuts";
import { installFakeApi, mintEntitlementToken } from "./helpers/fake-api";
import { ensureModelCached, expectTestBuild, genFixture, openTab, opfsList, patient, routeAssets } from "./helpers/fixtures";
import { pickFile } from "./helpers/long-windows";
import { PLAN_ANSWER, signedInPlan } from "./helpers/plan-fixtures";

type Rgb = [number, number, number];
/** The recording: its size, its flat wall, and the stand-in's own magenta for the figure: a slim one, with a wall over it. */
const W = 1280;
const H = 720;
const WALL: Rgb = [42, 90, 60];
const FIGURE: Rgb = [230, 30, 200];
const BODY = { x: 640, y: 520, rx: 92, ry: 260 };
const TITLE = "Stop scrolling right now";

test.use({ actionTimeout: 30_000 });

let scratch = "";
const made = (name: string): string => path.join(scratch, name);

// A second and a half passes before the first word: the lead is cut away, and one test puts it back.
test.beforeAll(() => {
  test.setTimeout(120_000);
  scratch = mkdtempSync(path.join(tmpdir(), "offcut-behind-"));
  const picture = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const inside = ((x - BODY.x) / BODY.rx) ** 2 + ((y - BODY.y) / BODY.ry) ** 2 <= 1;
      picture.set(inside ? FIGURE : WALL, (y * W + x) * 3);
    }
  }
  writeFileSync(made("figure.rgb"), picture);
  const input = ["-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${String(W)}x${String(H)}`, "-r", "30", "-stream_loop", "-1", "-i", made("figure.rgb"), "-i", genFixture("speech/speech_60s_portrait.mp4")];
  const video = ["-map", "0:v", "-map", "1:a", "-shortest", "-vf", "scale=out_color_matrix=bt709:out_range=tv", "-c:v", "libx264", "-crf", "8", "-g", "30", "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv"];
  execFileSync("ffmpeg", ["-nostdin", "-v", "error", ...input, ...video, "-af", "adelay=1500:all=1", "-c:a", "aac", "-t", "20", "-movflags", "+faststart", made("figure.mp4")]);
});
test.afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

type Titles = { own?: { on: boolean; path: string }; background?: { on: boolean } };
type Room = { background?: { on: boolean }; titles?: Titles };
type Hooks = {
  roomNow(id: string): Promise<Room | undefined>;
  titleState(refuse?: boolean): Promise<string>;
  setPlan(token: string): Promise<void>;
};
type WithHooks = { __offcutDev: Hooks; __titles: number };

/** The stand-in for the cutter in every job the page starts, and how many of them cut a title out. */
async function standIn(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const count = window as unknown as { __titles: number };
    count.__titles = 0;
    type Post = (this: Worker, message: unknown, ...rest: unknown[]) => void;
    // eslint-disable-next-line @typescript-eslint/unbound-method -- called with its own worker below
    const post = Worker.prototype.postMessage as Post;
    Worker.prototype.postMessage = function (this: Worker, message: unknown, ...rest: unknown[]) {
      const said = message as { type?: string; ask?: { job: string; tool?: object } } | null;
      if (said?.type === "ask" && said.ask?.tool !== undefined) {
        count.__titles += said.ask.job === "title" ? 1 : 0;
        post.call(this, { ...said, ask: { ...said.ask, tool: { ...said.ask.tool, fake: true } } }, ...rest);
        return;
      }
      post.call(this, message, ...rest);
    } as typeof Worker.prototype.postMessage;
  });
}
const cutOuts = (page: Page): Promise<number> => page.evaluate(() => (window as unknown as WithHooks).__titles);
const state = (page: Page, refuse = false): Promise<string> => page.evaluate((refuse) => (window as unknown as WithHooks).__offcutDev.titleState(refuse), refuse);
const room = (page: Page, id: string): Promise<Room | undefined> => page.evaluate((id) => (window as unknown as WithHooks).__offcutDev.roomNow(id), id);
const on = async (page: Page, id: string) => {
  const { own, background } = (await room(page, id))?.titles ?? {};
  return { own: own?.on, background: background?.on };
};

async function ready(page: Page): Promise<void> {
  await expect(page.getByTestId("preview-canvas")).toBeVisible({ timeout: patient(120_000) });
  await expect(page.getByRole("button", { name: messages.preview.play, exact: true })).toBeEnabled({ timeout: 60_000 });
}

/** The figure's video on the page, with a plan that gives it an opening title. The clip's id. */
async function opened(page: Page): Promise<string> {
  await standIn(page);
  const response = { ...PLAN_ANSWER, plan: { ...PLAN_ANSWER.plan, items: [], chapters: [], extras: { ...PLAN_ANSWER.plan.extras, hook: TITLE } } };
  await page.setViewportSize({ width: 1280, height: 860 });
  await ensureModelCached(page.context());
  await installFakeApi(page, { ...signedInPlan({ response, lookResponse: response }), session: { plan: "creator" } });
  await routeAssets(page);
  await page.goto("/app");
  await expect(page.getByTestId("drop-zone")).toBeVisible({ timeout: 30_000 });
  await expectTestBuild(page);
  await pickFile(page, made("figure.mp4"));
  await ready(page);
  await openTab(page, "Visuals");
  await expect(inVisuals(page)).toBeVisible({ timeout: 30_000 });
  return (await opfsList(page, "clips"))[0] ?? "";
}
const inVisuals = (page: Page) => page.getByTestId("title-behind-visuals");
const inPanel = (page: Page) => page.getByTestId("title-behind-background");
const why = (page: Page) => page.getByTestId("title-why");

/** The run that was just begun, waited for until the editor is there again. */
async function cutOut(page: Page): Promise<void> {
  await expect(page.getByTestId("title-cancel")).toBeVisible();
  await expect(page.getByTestId("title-cancel")).toHaveCount(0, { timeout: patient(120_000) });
  await ready(page);
}

/** The title's rows of a file at 1.2 s, as a small picture. */
const [WIDE, TALL] = [270, 480];
const ROWS = { from: 60, to: 300 };
/** Every export here is made anew: a good file of the same short is kept, and would be handed out again. */
const forgetExports = (page: Page): Promise<void> =>
  page.evaluate(
    () =>
      new Promise<void>((done, failed) => {
        const open = indexedDB.open("offcut");
        open.onerror = () => {
          failed(new Error("no database"));
        };
        open.onsuccess = () => {
          const change = open.result.transaction("renderCache", "readwrite");
          change.objectStore("renderCache").clear();
          change.oncomplete = () => {
            open.result.close();
            done();
          };
        };
      }),
  );
type Shown = { over: number; beside: number; picture: Buffer };
async function exported(page: Page, name: string): Promise<Shown> {
  await forgetExports(page);
  await exportTo(page, made(name));
  const scale = `scale=${String(WIDE)}:${String(TALL)}`;
  const picture = execFileSync("ffmpeg", ["-nostdin", "-v", "error", "-ss", "1.2", "-i", made(name), "-frames:v", "1", "-vf", scale, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { maxBuffer: 16 * 1024 * 1024 });
  const shown = { over: 0, beside: 0, picture: picture.subarray(ROWS.from * WIDE * 3, ROWS.to * WIDE * 3) };
  // How much of it is letters: over the figure's middle, from its head down, and elsewhere.
  for (let y = ROWS.from; y < ROWS.to; y += 1) {
    for (let x = 6; x < WIDE - 24; x += 1) {
      const [r = 0, g = 0, b = 0] = picture.subarray((y * WIDE + x) * 3, (y * WIDE + x) * 3 + 3);
      if (r > 200 && g > 170 && (b > 200 || b < 90)) {
        shown[Math.abs(x - WIDE / 2) < 20 && y > 190 ? "over" : "beside"] += 1;
      }
    }
  }
  return shown;
}
/** How far two of them are apart, of 255, on average. */
const apart = (a: Shown, b: Shown): number => a.picture.reduce((sum, value, at) => sum + Math.abs(value - (b.picture[at] ?? 0)), 0) / a.picture.length;
const toast = (page: Page, words: string) => expect(page.getByTestId("toasts")).toContainText(words);

test("the own room: the switch, a changed start, faults, Free", async ({ page }) => {
  test.setTimeout(patient(600_000));
  const id = await opened(page);
  const knob = inVisuals(page).getByRole("switch");
  await expect(knob).toHaveAttribute("aria-checked", "false");
  await expect(page.getByTestId("title-once")).toContainText(titleBehind.once);
  expect([await state(page), await cutOuts(page)]).toEqual(["not_asked", 0]);

  // A cancel: nothing is kept.
  await knob.click();
  await page.getByTestId("title-cancel").click();
  await expect(page.getByTestId("title-cancel")).toHaveCount(0, { timeout: patient(30_000) });
  await ready(page);
  await expect(knob).toHaveAttribute("aria-checked", "false");
  expect(await on(page, id)).toEqual({ own: undefined, background: undefined });

  const today = await exported(page, "today.mp4");
  await openTab(page, "Visuals");

  // On: once cut out, behind the figure in the file.
  await knob.click();
  await cutOut(page);
  await expect(knob).toHaveAttribute("aria-checked", "true");
  expect(await state(page)).toBe("behind");
  const behind = await exported(page, "behind.mp4");
  expect(behind.beside).toBeGreaterThan(300);
  expect(behind.over).toBe(0);
  expect(apart(behind, today)).toBeGreaterThan(8);

  // Off and on: no second cut-out.
  const cuts = await cutOuts(page);
  await knob.click();
  await expect(knob).toHaveAttribute("aria-checked", "false");
  await expect.poll(() => state(page)).toBe("not_asked");
  await knob.click();
  await expect.poll(() => state(page)).toBe("behind");
  expect(await cutOuts(page)).toBe(cuts);

  // The progress bar runs where a title may stand, or it does not matter: it is never said to be the face's fault.
  await openTab(page, "Style");
  await page.getByTestId("progress-bar").click();
  await expect.poll(() => state(page)).toMatch(/^(behind|in_the_way)$/);
  await page.getByTestId("progress-bar").click();
  await expect.poll(() => state(page)).toBe("behind");

  // Its file is damaged: in front, said, and made anew.
  const file = (await room(page, id))?.titles?.own?.path ?? "";
  await page.evaluate(async (file) => {
    let dir = await navigator.storage.getDirectory();
    const steps = file.split("/");
    for (const step of steps.slice(0, -1)) {
      dir = await dir.getDirectoryHandle(step);
    }
    const to = await (await dir.getFileHandle(steps.at(-1) ?? "")).createWritable();
    await to.write(new Uint8Array(900));
    await to.close();
  }, file);
  await openTab(page, "Visuals");
  await knob.click();
  await expect.poll(() => state(page)).toBe("not_asked");
  await knob.click();
  await expect(why(page)).toHaveText(backgroundFailed.title);
  expect(await state(page)).toBe("unreadable");
  expect(apart(await exported(page, "damaged.mp4"), today)).toBeLessThan(1.5);
  await toast(page, backgroundFailed.title);
  await page.getByTestId("title-again").click();
  await cutOut(page);
  expect(await state(page)).toBe("behind");

  // The start of the short shows other seconds: put back what was cut away before the first word.
  const lead = (await appliedOf(page)).find((cut) => cut.removed.start === 0);
  if (lead === undefined || lead.removed.end < 1000) {
    throw new Error("the recording's lead was not cut away");
  }
  await restoreOne(page, lead);
  await openTab(page, "Visuals");
  await expect(why(page)).toHaveText(titleBehind.otherSeconds);
  await page.getByTestId("title-again").click();
  await cutOut(page);
  expect(await state(page)).toBe("behind");

  // The device refuses the pass from the next scene on.
  await state(page, true);
  await knob.click();
  await expect.poll(() => state(page)).toBe("not_asked");
  await knob.click();
  await expect(why(page)).toHaveText(titleBehind.refusedHere);
  expect(apart(await exported(page, "refused.mp4"), today)).toBeLessThan(1.5);
  await toast(page, backgroundFailed.title);

  // Free, with a title that stood behind on Creator: the file has it in front.
  await page.evaluate((token) => (window as unknown as WithHooks).__offcutDev.setPlan(token), mintEntitlementToken({ plan: "free" }));
  await expect(knob).toHaveCount(0);
  await expect(page.getByTestId("background-export-note")).toHaveText(backgroundExport.freeTitle);
  expect(apart(await exported(page, "free.mp4"), today)).toBeLessThan(3);
});

test("a new background: by itself, and each room its own", async ({ page }) => {
  test.setTimeout(patient(600_000));
  const id = await opened(page);
  const apply = async (wall: "shelf" | "bright"): Promise<void> => {
    await openTab(page, "Style");
    const change = page.getByTestId("background-change");
    if (await change.isVisible()) {
      await change.click();
    }
    await page.getByTestId(`background-wall-${wall}`).click();
    const show = page.getByTestId("background-show");
    await expect(show.or(page.getByTestId("background-still"))).toBeVisible();
    if (await show.isVisible()) {
      await show.click();
    }
    await expect(page.getByTestId("background-apply")).toBeEnabled({ timeout: 60_000 });
    await page.getByTestId("background-apply").click();
    await expect(page.getByTestId("background-run")).toBeVisible();
    await expect(page.getByTestId("background-run")).toHaveCount(0, { timeout: patient(180_000) });
    await ready(page);
  };
  await inVisuals(page).getByRole("switch").click();
  await cutOut(page);
  expect(await on(page, id)).toEqual({ own: true, background: undefined });

  await apply("shelf");
  expect(await on(page, id)).toEqual({ own: true, background: true });
  await expect(inPanel(page).getByRole("switch")).toHaveAttribute("aria-checked", "true");
  expect(await state(page)).toBe("behind");
  // Made with the background, not by a job of its own.
  expect(await cutOuts(page)).toBe(1);
  const over = await exported(page, "new.mp4");
  expect(over.beside).toBeGreaterThan(300);

  // Off, for the next wall too; and on again over that one, from its own cutouts.
  await inPanel(page).getByRole("switch").click();
  await expect.poll(async () => (await on(page, id)).background).toBe(false);
  await apply("bright");
  expect([await on(page, id), await state(page)]).toEqual([{ own: true, background: false }, "not_asked"]);
  await inPanel(page).getByRole("switch").click();
  await cutOut(page);
  expect([await on(page, id), await state(page), await cutOuts(page)]).toEqual([{ own: true, background: true }, "behind", 2]);

  // The own room has its own; the background deleted, it still has.
  await openTab(page, "Style");
  await page.getByTestId("background-own-room").click();
  await expect(page.getByTestId("background-use-new")).toBeVisible({ timeout: 60_000 });
  await ready(page);
  expect(await state(page)).toBe("behind");
  await page.getByTestId("background-delete").click();
  await expect(page.getByTestId("background-delete")).toHaveCount(0, { timeout: 30_000 });
  expect([await on(page, id), await state(page)]).toEqual([{ own: true, background: undefined }, "behind"]);
});

test("Free: the first press gives the still", async ({ page }) => {
  test.setTimeout(patient(300_000));
  const id = await opened(page);
  await page.evaluate((token) => (window as unknown as WithHooks).__offcutDev.setPlan(token), mintEntitlementToken({ plan: "free" }));
  await page.getByTestId("title-see").click();
  await expect(inVisuals(page).locator("canvas")).toBeVisible({ timeout: patient(120_000) });
  await expect(why(page)).toHaveCount(0);
  await expect(inVisuals(page)).toContainText(titleBehind.onFree);
  expect(await cutOuts(page)).toBe(1);
  // Kept, and switched off: nobody asked for it in their video.
  expect(await on(page, id)).toEqual({ own: false, background: undefined });
  await expect(page.getByTestId("background-export-note")).toHaveText(backgroundExport.freeTitle);
});
