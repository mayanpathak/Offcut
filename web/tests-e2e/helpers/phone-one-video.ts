// App (docs/app P515 to P518; §8.5a, D-1041): a recording of two minutes that stays one video, as a person walks it: the
// question, the work, the editor that opens by itself, back to Home, and the page loaded again. The answers are recorded; the
// work is real. P525: three minutes (AP-28: the longest a phone is offered), whose plan comes in sections, with everything that can go wrong on the way, to the saved file.

import { execFileSync } from "node:child_process";
import path from "node:path";

import { expect as soon, type Page } from "@playwright/test";

import { phoneWords } from "../../src/copy/phone-words";
import { installFakeApi } from "./fake-api";
import { patient, routeAssets } from "./fixtures";
import { signedInCloud, windowAnswer } from "./long-windows";
import { type Holds, LONG_VIDEO } from "./phone-long";
import { LOOK_PLAN_ANSWER } from "./plan-fixtures";

const expect = soon.configure({ timeout: 20_000 });
const TWO_MINUTES_MS = 120_000;
const THREE_MINUTES_MS = 176_000;
const words = phoneWords.oneVideo;

/** The first `ms` of the 12-minute recording. */
function firstPart(folder: string, ms: number): string {
  const file = path.join(folder, `${String(ms / 1000)}s.mp4`);
  execFileSync("ffmpeg", ["-y", "-v", "error", "-nostdin", "-i", LONG_VIDEO, "-t", String(ms / 1000), "-c", "copy", file]);
  return file;
}

/** `looks`: called with a name where a person would look at the screen. */
export async function walkOneVideo(page: Page, folder: string, holds: Holds, looks: (name: string) => Promise<void>): Promise<void> {
  const file = firstPart(folder, TWO_MINUTES_MS);
  await page.addInitScript(() => {
    window.__offcutDev ??= { phoneSeed: { inApp: true } } as unknown as NonNullable<Window["__offcutDev"]>;
  });
  const cloud = signedInCloud();
  const api = await installFakeApi(page, { ...cloud, transcribe: { response: {}, windows: (index) => windowAnswer(index, TWO_MINUTES_MS) }, meter: { requests: { used: 3, limit: 100 } } });
  await routeAssets(page);
  await page.goto("/app");
  await page.getByTestId("choose-input").setInputFiles(file);
  await expect(page.getByTestId("phone-choice")).toBeVisible({ timeout: 30_000 });
  await holds("the choice");
  await looks("choice");
  await page.getByTestId("choose-one").tap();
  await expect(page.getByTestId("source-progress").or(page.getByTestId("one-video-work"))).toBeVisible();
  await expect(page.getByTestId("wish-card")).toBeHidden();

  // Home says what is made, and leads back to it.
  await page.goBack();
  await expect(page.getByTestId("home-card")).toContainText(words.making);
  await holds("Home while one video is made");
  await page.getByTestId("home-continue").tap();
  await expect(page.getByTestId("one-video-work")).toBeVisible({ timeout: patient(120_000) });
  await holds("one video at work");
  await looks("work");

  const opens = async (): Promise<void> => {
    await expect(page.getByTestId("editor")).toBeVisible({ timeout: patient(300_000) });
    await expect(page).toHaveURL(/\/app$/);
    // Longer than any short.
    await expect(page.getByTestId("editor").getByText(/^(1:3[1-9]|1:[45]\d|2:00)$/).first()).toBeVisible();
    await expect(page.getByTestId("shorts-back")).toHaveCount(0);
  };
  await opens();
  await holds("one video in the editor");
  await looks("editor");
  expect(api.requests.filter((r) => r.path === "/shorts")).toEqual([]);

  // Back is Home, and the video waits behind "Continue"; a page loaded again opens it once more, from what the phone kept.
  await page.goBack();
  await expect(page.getByTestId("phone-home")).toBeVisible();
  await page.getByTestId("home-continue").tap();
  await expect(page.getByTestId("editor")).toBeVisible();
  await page.goBack();
  await page.reload();
  await expect(page.getByTestId("home-card")).toContainText(phoneWords.home.ready, { timeout: 30_000 });
  await looks("home");
  await page.getByTestId("home-continue").tap();
  await opens();
}

/** A plan for whatever section is asked for: a word in every fifteen made larger, an emoji in every forty. No cuts of its own. */
function planFor(many: number): unknown {
  const items = Array.from({ length: Math.floor(many / 5) - 1 }, (_, n) => n * 5 + 6).flatMap<{ kind: string; params: object; at: number }>((at) =>
    at % 40 === 1 ? [{ kind: "emoji", params: { word: at, emoji: "rocket", place: "big" }, at }] : at % 15 === 1 ? [{ kind: "emphasis", params: { word: at, treatment: "colour", size: "normal" }, at }] : [],
  );
  return { ...LOOK_PLAN_ANSWER, plan: { ...LOOK_PLAN_ANSWER.plan, items: items.map(({ kind, params, at }, i) => ({ id: String(i + 1), kind, anchors: { start: at, end: at + 1 }, params: { kind, params }, confidence: null })) } };
}

/** The Visuals' times, in seconds. */
const timesOf = async (page: Page): Promise<number[]> =>
  (await page.getByTestId("plan-items").innerText()).split("\n").filter((t) => /^\d+:\d\d$/.test(t)).map((t) => Number(t.split(":")[0]) * 60 + Number(t.split(":")[1]));

/** P525: three minutes. The first preparation fails; the AI has no plan for the middle section until a new one is asked for. The saved file is the answer. */
export async function walkThreeMinutes(page: Page, folder: string, holds: Holds, looks: (name: string) => Promise<void>): Promise<string> {
  const file = firstPart(folder, THREE_MINUTES_MS);
  await page.addInitScript(() => {
    window.__offcutDev ??= { phoneSeed: { inApp: true } } as unknown as NonNullable<Window["__offcutDev"]>;
    // The engine gets a list of parts it must refuse, once: the preparation fails for real, after the captions and the copy.
    const post = Reflect.get(Worker.prototype, "postMessage") as (this: Worker, message: unknown, rest?: unknown) => void;
    Worker.prototype.postMessage = function (this: Worker, message: unknown, rest?: unknown) {
      const asked = message as { method?: string; params?: { assembly?: object } };
      const breaks = asked.method === "rebaseTranscript" && document.documentElement.dataset.breaks === "once";
      if (breaks) delete document.documentElement.dataset.breaks;
      post.call(this, breaks ? { ...asked, params: { ...asked.params, assembly: { ...asked.params?.assembly, source_duration: 1 } } } : message, rest);
    };
  });
  const cloud = signedInCloud();
  const api = await installFakeApi(page, { ...cloud, transcribe: { response: {}, windows: (index) => windowAnswer(index, THREE_MINUTES_MS) }, meter: { requests: { used: 3, limit: 100 } } });
  // The second of the three sections gets an answer that is no plan, which is not asked again; every other request gets one.
  let asked = 0;
  await page.route("**/api/v1/plan", async (route) => {
    asked += 1;
    const { words: said } = route.request().postDataJSON() as { words: unknown[] };
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(asked === 2 ? {} : planFor(said.length)) });
  });
  await routeAssets(page);
  await page.goto("/app");
  await page.getByTestId("choose-input").setInputFiles(file);
  await expect(page.getByTestId("one-video-uses")).toHaveText(words.uses(3, 300), { timeout: 30_000 });
  await holds("the choice, three minutes");
  await page.evaluate(() => { document.documentElement.dataset.breaks = "once"; });
  await page.getByTestId("choose-one").tap();

  // A preparation that failed: said, still said in a page loaded again, and mended by "Try again".
  const failed = page.getByTestId("one-video-failed");
  await expect(failed).toContainText(words.failed, { timeout: patient(300_000) });
  await holds("one video that could not be prepared");
  await looks("failed");
  await page.reload();
  await expect(failed).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("one-video-again").tap();
  const editor = page.getByTestId("editor");
  await expect(editor).toBeVisible({ timeout: patient(300_000) });

  // The middle has no plan: said on every tab, and in a page loaded again.
  const missing = page.getByTestId("one-video-missing-go");
  expect(asked).toBe(3);
  await expect(missing).toContainText(words.missing);
  await holds("the AI did not reach a part");
  await looks("missing");
  await page.reload();
  await page.getByTestId("home-continue").tap();
  await expect(editor).toBeVisible({ timeout: patient(60_000) });
  await missing.tap();
  await expect(page.getByTestId("one-video-missing")).toHaveText(words.missing);
  const inTheMiddle = (all: number[]): number => all.filter((s) => s > 65 && s < 115).length;
  const before = await timesOf(page);
  expect([inTheMiddle(before), before.some((s) => s < 60), before.some((s) => s > 120)]).toEqual([0, true, true]);

  // A new plan says what it uses, comes whole, and the sentence goes.
  await page.getByTestId("regenerate-plan").tap();
  await expect(page.getByTestId("phone-ask")).toContainText(words.newPlanUses(3));
  await holds("a new plan of one video asks first");
  await page.getByTestId("ask-yes").tap();
  await expect(page.getByTestId("one-video-missing")).toHaveCount(0, { timeout: patient(60_000) });
  await expect(missing).toHaveCount(0);
  await expect.poll(async () => inTheMiddle(await timesOf(page)), { timeout: 30_000 }).toBeGreaterThan(0);
  expect(asked).toBe(6);
  await holds("the plan through all of it");

  // Exported as one: its time is said first, its screens call it a video, it is saved, and it counted once.
  await page.getByTestId("export").tap();
  await expect(page.getByTestId("phone-ask")).toContainText(/This takes about [67] minutes/);
  await holds("the export asks first");
  await page.getByTestId("ask-yes").tap();
  await expect(page.getByTestId("phone-export")).toContainText(words.exporting);
  await holds("one video exports");
  await expect(page.getByTestId("export-ready")).toHaveText(words.ready, { timeout: patient(600_000) });
  await holds("one video is ready");
  await looks("ready");
  expect(await page.locator("body").innerText()).not.toMatch(/\bshorts?\b/i);
  const [saved] = await Promise.all([page.waitForEvent("download"), page.getByTestId("export-save").tap()]);
  const out = path.join(folder, "saved.mp4");
  await saved.saveAs(out);
  expect(api.requests.filter((r) => r.path === "/usage/receipts")).toHaveLength(1);
  return out;
}
