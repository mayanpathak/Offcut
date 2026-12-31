// App (docs/app §9.4, M5; P502): B-roll on a phone, by the finger at 360 px: added at the moment that is watched, timed,
// refused, changed, removed, and seen in the finished file. The two clips are made here by ffmpeg, each of one colour that
// the recording does not have, so a frame of that colour can be nothing but the clip. Pixabay is a stand-in.

import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import path from "node:path";

import { expect as soon, type Locator, type Page } from "@playwright/test";

import { broll } from "../../src/copy/broll";
import { phoneWords } from "../../src/copy/phone-words";
import { tab } from "./phone-controls";

const expect = soon.configure({ timeout: 20_000 });
const id = (page: Page, name: string): Locator => page.getByTestId(name);

/** Pixabay's file host, as `net/stock.ts` names it. */
const STOCK_AT = "https://cdn.pixabay.com/";
const FPS = 30;

export type BrollClips = { stock: string; own: string; picture: string };

/** Magenta is the stock clip, blue the person's own. */
export function makeClips(folder: string): BrollClips {
  const clips = { stock: path.join(folder, "stock.mp4"), own: path.join(folder, "own.mp4"), picture: path.join(folder, "stock.jpg") };
  const make = (colour: string, seconds: number, out: string): void => {
    execFileSync("ffmpeg", ["-v", "error", "-nostdin", "-y", "-f", "lavfi", "-i", `color=c=${colour}:s=1280x720:r=${String(FPS)}:d=${String(seconds)}`, "-c:v", "libx264", "-pix_fmt", "yuv420p", out]);
  };
  make("magenta", 9, clips.stock);
  make("0x0000ff", 8, clips.own);
  execFileSync("ffmpeg", ["-v", "error", "-nostdin", "-y", "-i", clips.stock, "-frames:v", "1", "-vf", "scale=320:-2", clips.picture]);
  return clips;
}

/** Answers what was searched for, as it came to our own server. */
export async function standInForStock(page: Page, clips: BrollClips): Promise<string[]> {
  const asked: string[] = [];
  await page.route("**/api/v1/broll/search", (route) => {
    asked.push(route.request().postData() ?? "");
    const results = [1, 2, 3].map((n) => ({
      id: n, duration_ms: 9_000, width: 1280, height: 720, bytes: statSync(clips.stock).size, thumb_url: `${STOCK_AT}${String(n)}.jpg`, video_url: `${STOCK_AT}${String(n)}.mp4`,
    }));
    return route.fulfill({ json: { results } });
  });
  await page.route(`${STOCK_AT}**`, (route) => {
    const still = route.request().url().endsWith(".jpg");
    return route.fulfill({
      headers: { "Access-Control-Allow-Origin": "*", "Cross-Origin-Resource-Policy": "cross-origin" },
      contentType: still ? "image/jpeg" : "video/mp4",
      body: readFileSync(still ? clips.picture : clips.stock),
    });
  });
  return asked;
}

const rows = (page: Page): Locator => id(page, "broll-row");
/** "0:12 to 0:16" of each row, from the top. */
const times = (page: Page): Promise<string[]> => id(page, "broll-when").allTextContents();

/** Steps one end of the words by `n`, or as far as it goes. */
async function steps(page: Page, which: "start-earlier" | "start-later" | "end-earlier" | "end-later", n: number): Promise<void> {
  const arrow = id(page, `broll-${which}`);
  // At the end it goes no farther, and may have just got there while the finger came down.
  for (let i = 0; i < n && (await arrow.isEnabled()); i += 1) {
    if (!(await arrow.tap({ timeout: 2_000 }).then(() => true, () => false))) break;
  }
}

const place = async (page: Page): Promise<number> => Number(await id(page, "preview-scrub").getAttribute("aria-valuenow"));

/** The video taken to a share of its length, with one tap on its bar, and there. */
async function goTo(page: Page, share: number): Promise<void> {
  const bar = id(page, "preview-scrub");
  await expect(bar).not.toHaveAttribute("aria-disabled", "true");
  const box = await bar.boundingBox();
  if (box === null) throw new Error("no bar under the video");
  await page.touchscreen.tap(box.x + box.width * share, box.y + box.height / 2);
  const length = Number(await bar.getAttribute("aria-valuemax"));
  await expect.poll(() => place(page)).toBeGreaterThan(length * (share - 0.05));
}

/** The button while the video plays: it stops, and the picker is open for what is being said. */
export async function addStockWhileWatching(page: Page, asked: readonly string[]): Promise<void> {
  await goTo(page, 0.3);
  await id(page, "play").tap();
  await expect(id(page, "play")).toHaveAccessibleName("Pause");
  const from = await place(page);
  await expect.poll(() => place(page), { timeout: 60_000 }).toBeGreaterThan(from + 500);
  await id(page, "broll-button").tap();
  await expect(id(page, "broll-picker")).toBeVisible();
  await expect(id(page, "play")).toHaveAttribute("aria-label", "Play");
  await id(page, "broll-choice-stock").tap();
  expect(asked, "nothing is asked before Search").toEqual([]);
  await id(page, "stock-words").fill("a city at night");
  await id(page, "stock-search").tap();
  await expect(id(page, "stock-result")).toHaveCount(3);
  expect(asked).toHaveLength(1);
  await id(page, "stock-result").nth(1).tap();
  await expect(id(page, "broll-timing")).toBeVisible({ timeout: 60_000 });
  await expect(id(page, "broll-refused")).toHaveCount(0);
  await id(page, "broll-add").tap();
  await expect(id(page, "broll-picker")).toHaveCount(0);
  await tab(page, "visuals");
  await expect(rows(page)).toHaveCount(1);
  await expect.poll(() => times(page)).toEqual([expect.stringMatching(/^\d:\d\d to \d:\d\d$/)]);
}

/** Longer by some words; then onto words it may not have: the reason stands in the sheet, and Undo is what it was. */
export async function timeIt(page: Page): Promise<void> {
  const added = await times(page);
  await id(page, "broll-times").tap();
  await expect(id(page, "broll-edit")).toBeVisible();
  const word = await id(page, "broll-start-word").innerText();
  await steps(page, "start-later", 2);
  await steps(page, "end-later", 5);
  await expect(id(page, "broll-start-word")).not.toHaveText(word);
  await id(page, "broll-edit-done").tap();
  await expect(id(page, "broll-edit")).toHaveCount(0);
  await expect.poll(() => times(page)).not.toEqual(added);
  const timed = await times(page);

  await id(page, "broll-times").tap();
  // The video's first word alone: a longer range that begins there is shown from the earliest place there is.
  await steps(page, "start-earlier", 200);
  await steps(page, "end-earlier", 200);
  await id(page, "broll-edit-done").tap();
  const why = id(page, "broll-edit").getByTestId("broll-refused");
  await expect(why).toBeVisible();
  expect([broll.noRoom.too_early, broll.noRoom.too_short]).toContain(await why.innerText());
  await page.goBack();
  await expect(id(page, "broll-edit")).toHaveCount(0);
  expect(await times(page), "a refused time changes nothing").toEqual(timed);
  // One step back is the change before the refusal: the refusal left no empty one.
  await id(page, "undo").tap();
  await expect.poll(() => times(page)).toEqual(added);
  await id(page, "redo").tap();
  await expect.poll(() => times(page)).toEqual(timed);
}

/** From a word's own sheet, left once and opened again: a file of the person's. */
export async function addOwnFromWord(page: Page, n: number, file: string): Promise<void> {
  await tab(page, "captions");
  const open = async (): Promise<void> => {
    await page.locator(`[data-word="${String(n)}"]`).first().tap();
    await id(page, "word-broll").tap();
    await expect(id(page, "broll-picker")).toBeVisible();
  };
  await open();
  // Android's back closes the picker, and nothing under it.
  await page.goBack();
  await expect(id(page, "broll-picker")).toHaveCount(0);
  await expect(id(page, "editor")).toBeVisible();
  await expect(rows(page).or(id(page, "caption-editor")).first()).toBeVisible();
  await open();
  await id(page, "broll-choice-own").tap();
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), id(page, "asset-add").tap()]);
  await chooser.setFiles(file);
  await expect(id(page, "broll-timing")).toBeVisible({ timeout: 60_000 });
  await id(page, "broll-add").tap();
  await expect(id(page, "broll-picker")).toHaveCount(0);
  await tab(page, "visuals");
  await expect(rows(page)).toHaveCount(2);
}

/** The person's own one: "Change" leads to the picker's second step and back; "Remove" takes the row away, and Undo would bring it back. */
export async function changeAndRemove(page: Page): Promise<void> {
  const own = rows(page).filter({ hasNotText: broll.fromPixabay });
  await own.getByTestId("broll-times").tap();
  await id(page, "broll-edit-change").tap();
  await expect(id(page, "broll-picker")).toBeVisible();
  await expect(id(page, "broll-edit")).toHaveCount(0);
  await id(page, "broll-add").tap();
  await expect(id(page, "broll-picker")).toHaveCount(0);
  await expect(rows(page)).toHaveCount(2);
  await own.getByTestId("broll-times").tap();
  await id(page, "broll-edit-remove").tap();
  await expect(id(page, "broll-edit")).toHaveCount(0);
  await expect(own).toHaveCount(0);
  await expect(rows(page)).toHaveCount(1);
}

/** On the end card nothing is being said: a message, and no picker. */
export async function onTheEndCard(page: Page): Promise<void> {
  await tab(page, "captions");
  await goTo(page, 0.995);
  await id(page, "broll-button").tap();
  await expect(id(page, "toasts")).toContainText(phoneWords.broll.endCard);
  await expect(id(page, "broll-picker")).toHaveCount(0);
}

/** A patch at the left, above the captions and below a title: x, y, width and height as fractions of the frame. */
const PATCH = [0.04, 0.35, 0.1, 0.1] as const;

/** What every frame of the finished file shows there. */
export function framesOf(file: string): ("stock" | "own" | "other")[] {
  const [x, y, w, h] = PATCH;
  const filter = `crop=iw*${String(w)}:ih*${String(h)}:iw*${String(x)}:ih*${String(y)},scale=1:1:flags=area,format=rgb24`;
  const raw = execFileSync("ffmpeg", ["-v", "error", "-nostdin", "-i", file, "-vf", filter, "-f", "rawvideo", "-"], { maxBuffer: 1 << 26 });
  return Array.from({ length: raw.length / 3 }, (_, i) => {
    const [r = 0, g = 0, b = 0] = [raw[i * 3], raw[i * 3 + 1], raw[i * 3 + 2]];
    if (r > 170 && g < 90 && b > 170) return "stock";
    return r < 70 && g < 70 && b > 170 ? "own" : "other";
  });
}

/** The B-roll stands in the file where its row says, in one piece, with the speaker before and after it. */
export function standsWhere(file: string, said: string): void {
  const frames = framesOf(file);
  const [from = 0, to = 0] = said.split(" to ").map((one) => { const [m = 0, s = 0] = one.split(":").map(Number); return m * 60 + s; });
  const first = frames.indexOf("stock");
  const last = frames.lastIndexOf("stock");
  expect(first, "the speaker before it").toBeGreaterThan(0);
  expect(frames.length, "and after it").toBeGreaterThan(last + 1);
  expect(frames.slice(first, last + 1).every((one) => one === "stock"), "no hole in it").toBe(true);
  expect(Math.floor(first / FPS), "it starts where its row says").toBe(from);
  expect(Math.abs(last / FPS - to), "and ends there").toBeLessThanOrEqual(1.1);
  expect(frames, "the removed one is not in it").not.toContain("own");
}
