// App (docs/app P515 to P518; §8.5a, D-1041): a recording of two minutes that stays one video, as a person walks it: the
// question, the work, the editor that opens by itself, back to Home, and the page loaded again. The answers are recorded; the
// work is real.

import { execFileSync } from "node:child_process";
import path from "node:path";

import { expect as soon, type Page } from "@playwright/test";

import { phoneWords } from "../../src/copy/phone-words";
import { installFakeApi } from "./fake-api";
import { patient, routeAssets } from "./fixtures";
import { signedInCloud, windowAnswer } from "./long-windows";
import { type Holds, LONG_VIDEO } from "./phone-long";

const expect = soon.configure({ timeout: 20_000 });
const TWO_MINUTES_MS = 120_000;
const words = phoneWords.oneVideo;

/** `looks`: called with a name where a person would look at the screen. */
export async function walkOneVideo(page: Page, folder: string, holds: Holds, looks: (name: string) => Promise<void>): Promise<void> {
  const file = path.join(folder, "two-minutes.mp4");
  execFileSync("ffmpeg", ["-y", "-v", "error", "-nostdin", "-i", LONG_VIDEO, "-t", String(TWO_MINUTES_MS / 1000), "-c", "copy", file]);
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
