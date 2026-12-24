// V6.9 (P442; v6.9implementation §1.4, §12, §15.5, D-912, D-923, D-935, AB-3,
// AB-20): the control over which shorts a long video gives, as a person meets
// it. Project `media-control`, on dist-control/ (every flag and
// `shorts_control` on), real workers, the fake API with its meter on, on a
// development machine only.
//
// The first path, one walk on one page:
//   the card is there while the video is transcribed, with the month's
//   counter; a touched card waits when the transcript is ready, and no request
//   leaves; a reload comes back waiting, with the draft; "Make shorts" is one
//   request with the wish and an ask id, and the list holds at most what was
//   asked for; the counter has moved by one; on a second video an untouched
//   card starts by itself, with a request of today's shape and an id of its own.
//
// The words typed here are made up; no video's words are in this file.

import { expect, type Page, test } from "@playwright/test";

import { meterCopy } from "../src/copy/control";
import { messages } from "../src/copy/messages";
import { dropFile, genFixture, patient } from "./helpers/fixtures";
import { openLong, signedInCloud } from "./helpers/long-windows";
import { SHORTS_12MIN } from "./helpers/shorts";

const LONG = genFixture("long_12min.mp4");
const HEX64 = /^[0-9a-f]{64}$/u;
/** The month as the fake holds it at the start: 3 of 100 used. */
const USED = 3;
const LIMIT = 100;
/** What the card asks for: fewer than the six the fake's answer holds. */
const WANT = 3;
const TOPIC = "the made-up topic";
/** What today's request asks for: "Best moments, 8 shorts". */
const TODAY_WANT = 8;

/** From the drop to the card: the gate says what the plan gives, then Start. */
async function start(page: Page): Promise<void> {
  await dropFile(page, LONG);
  await expect(page.getByTestId("source-gate")).toHaveAttribute("data-reason", "ready", { timeout: 60_000 });
  // With the meter on the gate's line is the month's requests; the long videos' line has given way.
  await expect(page.getByTestId("gate-meter")).toHaveText(meterCopy.gate(3, 100));
  await expect(page.getByTestId("source-allowance")).toHaveCount(0);
  await page.getByTestId("source-start").click();
  await expect(page.getByTestId("wish-card")).toBeVisible({ timeout: 30_000 });
}

/** The list, after the page asked for the file where a reload lost it. */
async function list(page: Page, cards: number): Promise<void> {
  const shorts = page.getByTestId("shorts-page");
  const file = page.getByTestId("source-awaiting-file");
  await expect(shorts.or(file).first()).toBeVisible({ timeout: patient(600_000) });
  if (await file.isVisible()) {
    await dropFile(page, LONG);
  }
  await expect(shorts).toBeVisible({ timeout: patient(900_000) });
  await expect(page.getByTestId("short-card")).toHaveCount(cards, { timeout: patient(900_000) });
}

test("the card, the wait, a reload, one request with a wish, and the counter", async ({ page }) => {
  test.setTimeout(patient(2_400_000));
  // Each window of the transcription waits, so the card is met while the video is worked on.
  const api = await openLong(page, {
    ...signedInCloud(4000),
    shorts: { response: SHORTS_12MIN },
    meter: { requests: { used: USED, limit: LIMIT } },
  });
  const card = page.getByTestId("wish-card");
  const counter = page.getByTestId("meter-line");

  // 1. The card while the video is transcribed, untouched, with the counter.
  await start(page);
  await expect(card).toHaveAttribute("data-place", "transcribing", { timeout: patient(300_000) });
  await expect(page.getByTestId("source-transcript")).toHaveCount(0);
  await expect(page.getByTestId("wish-way-best").locator("input")).toBeChecked();
  // Way 3, "I will pick them myself", is offered since the picker exists (P447, `PICK_MYSELF`).
  await expect(page.getByTestId("wish-way-tell")).toHaveCount(1);
  await expect(page.getByTestId("wish-way-pick")).toHaveCount(1);
  await expect(counter).toHaveText(meterCopy.counter(LIMIT - USED, LIMIT));
  await expect(page.getByTestId("wish-uses")).toHaveText(meterCopy.uses);

  // 2. Touched: way 2, a count and a topic. From here nothing starts by itself.
  await page.getByTestId("wish-way-tell").locator("input").check();
  await expect(page.getByTestId("wish-tell")).toBeVisible();
  await page.getByTestId("wish-count").selectOption(String(WANT));
  await page.getByTestId("wish-topic").fill(TOPIC);
  await expect(page.getByTestId("wish-topic-used")).toHaveText(meterCopy.topicUsed);

  // 3. The transcript is ready: the page waits, and no request has left.
  await expect(page.getByTestId("source-transcript")).toBeVisible({ timeout: patient(900_000) });
  await expect(page.getByTestId("wish-waiting")).toBeVisible();
  await expect(card).toHaveAttribute("data-place", "waiting");
  await page.waitForTimeout(3_000);
  expect(api.shortsAsks).toEqual([]);
  expect(api.usage()?.requests.used).toBe(USED);

  // 4. A reload while waiting comes back waiting, with the draft and the counter where they were.
  await page.reload();
  await expect(page.getByTestId("wish-waiting")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("wish-way-tell").locator("input")).toBeChecked();
  await expect(page.getByTestId("wish-count")).toHaveValue(String(WANT));
  await expect(page.getByTestId("wish-topic")).toHaveValue(TOPIC);
  await expect(counter).toHaveText(meterCopy.counter(LIMIT - USED, LIMIT));
  await page.waitForTimeout(3_000);
  expect(api.shortsAsks).toEqual([]);

  // 5. "Make shorts": one request, with the wish and an ask id; the list holds what was asked for.
  await page.getByTestId("wish-make").click();
  await list(page, WANT);
  expect(api.shortsAsks).toHaveLength(1);
  const wished = api.shortsAsks[0];
  expect(wished?.ask).toMatch(HEX64);
  expect(wished?.want).toBe(WANT);
  expect(wished?.wish).toEqual({ kind: "moments", topic: TOPIC });
  // All that was asked for came: the list has no note.
  await expect(page.getByTestId("list-note")).toHaveCount(0);

  // 6. The counter moved by one, on the server and on the page.
  expect(api.usage()?.requests.used).toBe(USED + 1);
  await page.getByRole("button", { name: messages.editor.startOver, exact: true }).click();
  await expect(page.getByTestId("drop-zone")).toBeVisible({ timeout: 30_000 });

  // 7. A second video, its card untouched: it starts by itself, as today, with an id of its own.
  await start(page);
  await expect(counter).toHaveText(meterCopy.counter(LIMIT - USED - 1, LIMIT));
  await expect(page.getByTestId("wish-way-best").locator("input")).toBeChecked();
  await expect(page.getByTestId("wish-count")).toHaveCount(0);
  await list(page, SHORTS_12MIN.plan.shorts.length);
  expect(api.shortsAsks).toHaveLength(2);
  const untouched = api.shortsAsks[1];
  expect(untouched?.ask).toMatch(HEX64);
  expect(untouched?.ask).not.toBe(wished?.ask);
  // Today's body: today's eight, and no wish in it.
  expect(untouched?.wish).toBeUndefined();
  expect(untouched?.want).toBe(TODAY_WANT);
  expect(api.usage()?.requests.used).toBe(USED + 2);
});
