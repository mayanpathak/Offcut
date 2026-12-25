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
// P449, the rest of the control, each one walk on one page:
//   "Ask for more" adds rows under the old ones and keeps them; a reload when
//   the batch starts its copy comes back to the same place and asks for the
//   file; the server refuses at the limit and the page says the limit's words;
//   the rules and the picker still work there; a short picked by hand is made
//   with no request at all (the fake counts every request); all of it
//   survives a reload.
//   The money stop: its own words, never the limit's, and the list still comes.
//   At 360 px wide: the empty ready list with its three buttons, then the
//   rules' shorts, a pick and a request, with nothing wider than the screen.
//   By keyboard only: the card, then the picker.
//
// P451 (the founder's answers at CP 1):
//   A pick's "no request at all" is counted after the page's queued analytics were sent: the queue's timing
//   event is not made for a short picked by hand. The summary: way 2 says that the AI may miss places; the tick
//   box with its words; one request for one short, of the kind `summary`.
//
// The words typed here are made up; no video's words are in this file.

import { expect, type Page, test } from "@playwright/test";

import { listNote, meterCopy, pickerCopy, wishCard } from "../src/copy/control";
import { messages } from "../src/copy/messages";
import type { FakeApi } from "./helpers/fake-api";
import { dropFile, genFixture, patient, sendQueuedAnalytics } from "./helpers/fixtures";
import { openLong, signedInCloud } from "./helpers/long-windows";
import { LOOP_SENTENCES, SHORTS_12MIN, storedShorts } from "./helpers/shorts";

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

// --- P449: more, by hand, the limits, a narrow screen, the keyboard ---------------------------------------------

/** A row of the shorts store, the members these walks read. */
type Row = { shortId: number; clipId: string; state: string; ask?: string; picked?: boolean; spec: { title: string; source: { kind: string } } };
const rowsOf = async (page: Page): Promise<Row[]> => (await storedShorts(page)) as unknown as Row[];
const brief = (rows: Row[]): string[] => rows.map((row) => `${String(row.shortId)} ${row.clipId} ${row.state}`);

const sentenceAt = (loop: number, sentence: number): number => loop * LOOP_SENTENCES + sentence;
const draft = (title: string, from: [number, number], to: [number, number]) => ({
  title,
  style: "story",
  parts: [{ sentences: { start: sentenceAt(...from), end: sentenceAt(...to) }, role: "body" }],
  why: "A made-up reason.",
});
/** A second answer of the fake: three places the first six do not use. */
const MORE = {
  plan: {
    format: 1,
    source: { kind: "model", provider: "deepseek", model: "deepseek-chat" },
    shorts: [draft("A later thought, made up", [0, 8], [0, 14]), draft("Another one, made up", [2, 0], [2, 6]), draft("A third one, made up", [6, 2], [6, 8])],
  },
  long_videos_remaining: 0,
};
const PICK_TITLE = "Picked by hand, made up";
const NARROW = { width: 360, height: 740 };

/** The gate, then Start. */
async function begin(page: Page): Promise<void> {
  await dropFile(page, LONG);
  await expect(page.getByTestId("source-gate")).toHaveAttribute("data-reason", "ready", { timeout: 60_000 });
  await page.getByTestId("source-start").click();
}

/** The list page, its status `shorts_ready`. */
async function listPage(page: Page): Promise<void> {
  await expect(page.getByTestId("shorts-page")).toHaveAttribute("data-status", "shorts_ready", { timeout: patient(1_500_000) });
}

/** Every short of the list is prepared, and there are `cards` of them. */
async function allReady(page: Page, cards: number): Promise<void> {
  await expect(page.locator('[data-testid="short-card"][data-state="ready"]')).toHaveCount(cards, { timeout: patient(900_000) });
  await expect(page.getByTestId("short-card")).toHaveCount(cards);
}

/** The later batch of the more card has ended, and every row of the list is prepared. */
async function batchEnded(page: Page): Promise<Row[]> {
  await expect(page.getByTestId("more-card")).toHaveAttribute("data-phase", /^(done|idle)$/u, { timeout: patient(600_000) });
  await expect.poll(async () => (await rowsOf(page)).every((row) => row.state === "ready"), { timeout: patient(900_000), intervals: [2_000] }).toBe(true);
  return rowsOf(page);
}

/** Nothing on the page is wider than the screen. */
async function fitsTheScreen(page: Page): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
}

/** The requests for shorts that reached the fake since it last forgot. */
const shortsRequests = (api: FakeApi): string[] => api.requests.filter((request) => request.path.startsWith("/shorts")).map((request) => request.path);

/**
 * The picker by hand: from the middle word of one sentence to the middle word of another, about half a minute
 * on, a title, "Make this short". Ends when the picker has closed (the row is stored).
 */
async function pickByHand(page: Page, fromSeconds: number): Promise<void> {
  await page.getByTestId("more-pick").click();
  const picker = page.getByTestId("picker");
  await expect(picker.locator("[data-s]").first()).toBeVisible({ timeout: 30_000 });
  // The text as written, not as drawn: the browser does not draw a row far off screen (`content-visibility`).
  const clocks = await picker.locator("[data-s] > span:first-child").allTextContents();
  const seconds = clocks.map((text) => text.split(":").reduce((sum, part) => sum * 60 + Number(part), 0));
  const from = seconds.findIndex((second) => second >= fromSeconds);
  const to = seconds.findIndex((second) => second >= (seconds[from] ?? 0) + 28);
  expect(from).toBeGreaterThanOrEqual(0);
  expect(to).toBeGreaterThan(from);
  for (const index of [from, to]) {
    // A sentence opens on a click; then its middle word is the mark.
    const row = picker.locator(`[data-s="${String(index)}"]`);
    await row.locator("span").last().click();
    const words = row.locator("[data-w]");
    await expect(words.first()).toBeVisible();
    await words.nth(Math.floor((await words.count()) / 2)).click();
  }
  await expect(page.getByTestId("picker-length")).toHaveText(/\d+ s/u);
  await expect(page.getByTestId("picker-refused")).toHaveCount(0);
  await page.getByTestId("picker-title").fill(PICK_TITLE);
  await page.getByTestId("picker-make").click();
  await expect(picker).toHaveCount(0, { timeout: patient(300_000) });
}

/** The card of the short picked by hand: it says so, and not that the rules picked it. */
async function pickedCard(page: Page, rows: Row[]): Promise<void> {
  const picked = rows.filter((row) => row.picked === true);
  expect(picked).toHaveLength(1);
  expect(picked[0]?.spec.title).toBe(PICK_TITLE);
  expect(picked[0]?.spec.source.kind).toBe("rules");
  expect(picked[0]?.shortId).toBe(Math.max(...rows.map((row) => row.shortId)));
  const card = page.locator(`[data-testid="short-card"][data-short="${String(picked[0]?.shortId)}"]`);
  await expect(card.getByTestId("short-picked")).toHaveText(pickerCopy.onCard);
  await expect(card.getByTestId("short-rules")).toHaveCount(0);
}

test("ask for more, a reload in its copy, the limit, the rules and a short picked by hand", async ({ page }) => {
  test.setTimeout(patient(2_400_000));
  const api = await openLong(page, { ...signedInCloud(1500), shorts: { response: SHORTS_12MIN }, meter: { requests: { used: USED, limit: LIMIT } } });
  const card = page.getByTestId("more-card");
  const six = SHORTS_12MIN.plan.shorts.length;

  // 1. The first list, from an untouched card: six shorts, all prepared.
  await begin(page);
  await listPage(page);
  await allReady(page, six);
  const first = await rowsOf(page);
  expect(first.map((row) => row.shortId)).toEqual([0, 1, 2, 3, 4, 5]);
  expect(api.usage()?.requests.used).toBe(USED + 1);

  // 2. "Ask for more shorts": one request with a wish and the places the list has. The page is reloaded at the
  //    moment the batch starts its copy.
  api.setShorts({ response: MORE });
  await page.getByTestId("more-ask").click();
  await expect(page.getByTestId("more-form")).toBeVisible();
  await expect(page.getByTestId("meter-line")).toHaveText(meterCopy.counter(LIMIT - USED - 1, LIMIT));
  await page.getByTestId("wish-topic").fill(TOPIC);
  await page.evaluate(() => {
    const block = document.querySelector('[data-testid="more-card"]');
    if (block === null) throw new Error("no more card");
    const watch = new MutationObserver(() => {
      if (block.getAttribute("data-phase") === "copying") {
        watch.disconnect();
        location.reload();
      }
    });
    watch.observe(block, { attributes: true });
  });
  const loaded = page.waitForEvent("load", { timeout: patient(300_000) });
  await page.getByTestId("more-make").click();
  await loaded;
  expect(api.shortsAsks).toHaveLength(2);
  const more = api.shortsAsks[1];
  expect(more?.ask).toMatch(HEX64);
  expect(more?.ask).not.toBe(api.shortsAsks[0]?.ask);
  expect(more?.wish).toMatchObject({ kind: "moments", topic: TOPIC });
  expect((more?.wish as { have?: unknown[] }).have?.length).toBeGreaterThan(0);

  // 3. After the reload: the same place. The six as they were, the three new rows under them, waiting, and the
  //    block asks for the video again. Nothing is asked a second time.
  await listPage(page);
  await expect(page.getByTestId("more-file")).toBeVisible({ timeout: patient(60_000) });
  await expect(card).toHaveAttribute("data-phase", "need_file");
  const waiting = await rowsOf(page);
  expect(brief(waiting.slice(0, six))).toEqual(brief(first));
  expect(waiting.slice(six).map((row) => `${String(row.shortId)} ${row.state}`)).toEqual(["6 queued", "7 queued", "8 queued"]);
  await expect(page.getByTestId("short-card")).toHaveCount(six + 3);
  await page.waitForTimeout(3_000);
  expect(api.shortsAsks).toHaveLength(2);
  expect(api.usage()?.requests.used).toBe(USED + 2);

  // 4. The same file again: the three are cut and prepared, under the old ones, which are kept.
  await page.getByTestId("more-file-input").setInputFiles(LONG);
  const nine = await batchEnded(page);
  expect(brief(nine.slice(0, six))).toEqual(brief(first));
  expect(nine.map((row) => row.shortId)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  expect(nine.slice(six).every((row) => row.ask !== undefined)).toBe(true);
  await allReady(page, six + 3);
  const order = await page.getByTestId("short-card").evaluateAll((cards) => cards.map((element) => element.getAttribute("data-short")));
  expect(order).toEqual(["0", "1", "2", "3", "4", "5", "6", "7", "8"]);

  // 5. The limit is reached on the server, as from another device, after the form has read the count: the page
  //    still offers a request, the server refuses it (429 `shorts_quota`), nothing is counted, and the page says
  //    the limit's words. (A form opened after that reads the count itself and holds the request back.)
  await page.getByTestId("more-ask").click();
  await expect(page.getByTestId("meter-line")).toHaveAttribute("data-state", "left");
  api.setUsage({ requests: { used: LIMIT, limit: LIMIT } });
  await page.getByTestId("more-make").click();
  await expect(page.getByTestId("list-note")).toHaveAttribute("data-why", "limit", { timeout: patient(120_000) });
  await expect(page.getByTestId("list-note")).toContainText(listNote.limit(LIMIT));
  expect(api.shortsAsks).toHaveLength(3);
  expect(api.usage()?.requests.used).toBe(LIMIT);
  expect(brief(await rowsOf(page))).toEqual(brief(nine));
  await expect(page.getByTestId("more-ask")).toBeDisabled();

  // 6. The rules still work there: "Best moments without AI" asks no server.
  api.forget();
  await expect(page.getByTestId("more-rules")).toBeEnabled();
  await page.getByTestId("more-rules").click();
  const afterRules = await batchEnded(page);
  expect(shortsRequests(api)).toEqual([]);
  expect(brief(afterRules.slice(0, nine.length))).toEqual(brief(nine));
  expect(afterRules.slice(nine.length).every((row) => row.spec.source.kind === "rules" && row.picked !== true)).toBe(true);

  // 7. And the picker: a short picked by hand is made with no request to the server at all.
  await sendQueuedAnalytics(page);
  api.forget();
  await pickByHand(page, 200);
  const afterPick = await batchEnded(page);
  // P451: what the page had queued for its analytics is sent before the count, so the count is whole.
  await sendQueuedAnalytics(page);
  expect(api.requests).toEqual([]);
  expect(afterPick).toHaveLength(afterRules.length + 1);
  expect(brief(afterPick.slice(0, afterRules.length))).toEqual(brief(afterRules));
  await pickedCard(page, afterPick);

  // 8. A reload: the shorts asked for and the one picked by hand are there, prepared; nothing is asked again;
  //    the limit still holds the request back, and the picker is still offered.
  await page.reload();
  await listPage(page);
  await allReady(page, afterPick.length);
  const reloaded = await rowsOf(page);
  expect(brief(reloaded)).toEqual(brief(afterPick));
  await pickedCard(page, reloaded);
  await expect(page.getByTestId("more-ask")).toBeDisabled();
  await expect(page.getByTestId("more-pick")).toBeEnabled();
  await page.waitForTimeout(3_000);
  expect(shortsRequests(api)).toEqual([]);
  expect(api.usage()?.requests.used).toBe(LIMIT);
});

test("the money stop: its own words, and the list still comes", async ({ page }) => {
  test.setTimeout(patient(1_800_000));
  const api = await openLong(page, { ...signedInCloud(1500), shorts: { response: SHORTS_12MIN }, meter: { requests: { used: USED, limit: LIMIT }, stopped: true } });

  // The card says that the AI is paused, not that the requests are used; way 2 is not offered.
  await begin(page);
  await expect(page.getByTestId("wish-card")).toBeVisible({ timeout: 30_000 });
  const counter = page.getByTestId("meter-line");
  await expect(counter).toHaveAttribute("data-state", "stopped");
  await expect(counter).toHaveText(meterCopy.stopped);
  await expect(page.getByTestId("wish-way-tell").locator("input")).toBeDisabled();
  await expect(page.getByTestId("wish-uses")).toHaveCount(0);

  // Untouched, the video still gives its shorts: the rules pick them, and nothing is counted.
  await listPage(page);
  const rows = await rowsOf(page);
  expect(rows.length).toBeGreaterThan(0);
  expect(rows.every((row) => row.spec.source.kind === "rules")).toBe(true);
  expect(api.usage()?.requests.used).toBe(USED);
  await allReady(page, rows.length);

  // The list: asking is held back with the money stop's words; picking by hand is offered.
  await expect(page.getByTestId("more-ask")).toBeDisabled();
  await expect(page.getByTestId("more-pick")).toBeEnabled();
  await expect(page.getByTestId("more-card")).toContainText(meterCopy.stopped);
  await expect(page.getByText(meterCopy.limit(LIMIT))).toHaveCount(0);
  await expect(page.getByText(listNote.limit(LIMIT))).toHaveCount(0);
});

test("at 360 px wide: the empty list and its three buttons, the rules, a pick and a request", async ({ page }) => {
  test.setTimeout(patient(2_400_000));
  const api = await openLong(page, { ...signedInCloud(1500), shorts: { response: MORE }, meter: { requests: { used: USED, limit: LIMIT } } });
  // `openLong` opens the page at 1280 px: the narrow screen is set after it, before anything of the control is drawn.
  await page.setViewportSize(NARROW);
  expect(await page.evaluate(() => window.innerWidth)).toBe(NARROW.width);
  const { buttons } = listNote;

  // 1. The card, narrow: way 3, "I will pick them myself".
  await begin(page);
  await expect(page.getByTestId("wish-card")).toBeVisible({ timeout: 30_000 });
  await fitsTheScreen(page);
  await page.getByTestId("wish-way-pick").locator("input").check();
  await expect(page.getByTestId("wish-make")).toHaveText(wishCard.pick);
  await fitsTheScreen(page);
  await page.getByTestId("wish-make").click();

  // 2. The list page with no short: its note and its three buttons, and no request has left.
  await listPage(page);
  await expect(page.getByTestId("short-card")).toHaveCount(0);
  await expect(page.getByTestId("list-note")).toHaveAttribute("data-why", "picking");
  await expect(page.getByTestId("list-note")).toContainText(listNote.picking);
  await expect(page.getByTestId("more-ask")).toHaveText(buttons.askMore);
  await expect(page.getByTestId("more-pick")).toHaveText(buttons.pick);
  await expect(page.getByTestId("more-rules")).toHaveText(buttons.rules);
  for (const button of ["more-ask", "more-pick", "more-rules"]) {
    await expect(page.getByTestId(button)).toBeEnabled();
  }
  expect(await rowsOf(page)).toEqual([]);
  expect(api.shortsAsks).toEqual([]);
  expect(api.usage()?.requests.used).toBe(USED);
  await fitsTheScreen(page);

  // 3. "Best moments without AI": the rules' shorts, with no request.
  await page.getByTestId("more-rules").click();
  const ruled = await batchEnded(page);
  expect(ruled.length).toBeGreaterThan(0);
  expect(ruled.every((row) => row.spec.source.kind === "rules")).toBe(true);
  expect(api.shortsAsks).toEqual([]);
  await allReady(page, ruled.length);
  await expect(page.getByTestId("more-rules")).toHaveCount(0);
  await fitsTheScreen(page);

  // 4. The picker, narrow: a short picked by hand, with no request.
  await sendQueuedAnalytics(page);
  api.forget();
  await page.getByTestId("more-pick").scrollIntoViewIfNeeded();
  await pickByHand(page, 200);
  const picked = await batchEnded(page);
  await sendQueuedAnalytics(page);
  expect(api.requests).toEqual([]);
  expect(picked).toHaveLength(ruled.length + 1);
  await pickedCard(page, picked);
  await fitsTheScreen(page);

  // 5. "Ask for more shorts": the form, narrow; one request, counted once; the rows before it are kept.
  await page.getByTestId("more-ask").click();
  await expect(page.getByTestId("more-form")).toBeVisible();
  await fitsTheScreen(page);
  await page.getByTestId("wish-topic").fill(TOPIC);
  await page.getByTestId("more-make").click();
  const asked = await batchEnded(page);
  expect(api.shortsAsks).toHaveLength(1);
  expect(api.shortsAsks[0]?.wish).toMatchObject({ kind: "moments", topic: TOPIC });
  expect(api.usage()?.requests.used).toBe(USED + 1);
  expect(brief(asked.slice(0, picked.length))).toEqual(brief(picked));
  await fitsTheScreen(page);
});

/** Tab, until the control with this test id (or one inside it) has the focus. */
async function tabTo(page: Page, testId: string): Promise<void> {
  const there = (): Promise<boolean> =>
    page.evaluate((id) => {
      const active = document.activeElement;
      return active !== null && active !== document.body && active.closest(`[data-testid="${id}"]`) !== null;
    }, testId);
  for (let presses = 0; presses < 120; presses += 1) {
    if (await there()) return;
    await page.keyboard.press("Tab");
  }
  throw new Error(`Tab never reached ${testId}`);
}

test("by keyboard only: the card, then the picker", async ({ page }) => {
  test.setTimeout(patient(2_400_000));
  const api = await openLong(page, { ...signedInCloud(1500), shorts: { response: SHORTS_12MIN }, meter: { requests: { used: USED, limit: LIMIT } } });
  const six = SHORTS_12MIN.plan.shorts.length;
  await begin(page);
  await expect(page.getByTestId("wish-card")).toBeVisible({ timeout: 30_000 });

  // 1. The card: Tab to the ways, an arrow to "Tell us what you want", the topic typed, Enter on "Make shorts".
  await tabTo(page, "wish-way-best");
  await page.keyboard.press("ArrowDown");
  await expect(page.getByTestId("wish-way-tell").locator("input")).toBeChecked();
  await expect(page.getByTestId("wish-tell")).toBeVisible();
  await tabTo(page, "wish-topic");
  await page.keyboard.type(TOPIC);
  await expect(page.getByTestId("wish-topic")).toHaveValue(TOPIC);
  await expect(page.getByTestId("wish-waiting")).toBeVisible({ timeout: patient(900_000) });
  await page.waitForTimeout(1_000);
  expect(api.shortsAsks).toEqual([]);
  await tabTo(page, "wish-make");
  await page.keyboard.press("Enter");
  await listPage(page);
  await allReady(page, six);
  expect(api.shortsAsks).toHaveLength(1);
  expect(api.shortsAsks[0]?.wish).toEqual({ kind: "moments", topic: TOPIC });

  // 2. The picker: Tab to "Pick a short yourself", Enter; Tab to the transcript; Down to a sentence, Enter
  //    (its first word starts the pick); Down seven sentences, Enter (its last word ends it); the title; Enter
  //    on "Make this short". No request reaches the server.
  await sendQueuedAnalytics(page);
  api.forget();
  await tabTo(page, "more-pick");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("picker")).toBeVisible({ timeout: 30_000 });
  await tabTo(page, "picker-list");
  for (let down = 0; down < 40; down += 1) {
    await page.keyboard.press("ArrowDown");
  }
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("picker-from")).not.toHaveValue("");
  for (let down = 0; down < 7; down += 1) {
    await page.keyboard.press("ArrowDown");
  }
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("picker-to")).not.toHaveValue("");
  await expect(page.getByTestId("picker-length")).toHaveText(/\d+ s/u);
  await expect(page.getByTestId("picker-refused")).toHaveCount(0);
  await tabTo(page, "picker-title");
  await page.keyboard.type(PICK_TITLE);
  await tabTo(page, "picker-make");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("picker")).toHaveCount(0, { timeout: patient(300_000) });
  const rows = await batchEnded(page);
  await sendQueuedAnalytics(page);
  expect(api.requests).toEqual([]);
  expect(rows).toHaveLength(six + 1);
  await pickedCard(page, rows);
});

// --- P451: the summary short, offered since the founder would post 4 of TE-72's 5 ---------------------------------

/**
 * The fake's answer to a summary: one short of four places across the video. Together they are the talk's sixteen
 * sentences once, about a minute: inside the 45 to 90 s a summary is kept at (twelve sentences are under 45 s,
 * and the page then leaves the summary out, with its note).
 */
const SUMMARY = {
  plan: {
    format: 1,
    source: { kind: "model", provider: "deepseek", model: "deepseek-chat" },
    shorts: [
      {
        title: "The whole of it, made up",
        style: "story",
        parts: [
          { sentences: { start: sentenceAt(0, 0), end: sentenceAt(0, 4) }, role: "hook" },
          { sentences: { start: sentenceAt(2, 4), end: sentenceAt(2, 8) }, role: "body" },
          { sentences: { start: sentenceAt(4, 8), end: sentenceAt(4, 12) }, role: "body" },
          { sentences: { start: sentenceAt(6, 12), end: sentenceAt(6, 16) }, role: "payoff" },
        ],
        why: "A made-up reason.",
      },
    ],
  },
  long_videos_remaining: 0,
};

test("the summary: way 2's warning line, the tick box, and one request for one short", async ({ page }) => {
  test.setTimeout(patient(1_800_000));
  const api = await openLong(page, { ...signedInCloud(1500), shorts: { response: SUMMARY }, meter: { requests: { used: USED, limit: LIMIT } } });

  // 1. Way 2: the line that the AI may miss places, and the summary's choice with its two lines of words.
  await start(page);
  await page.getByTestId("wish-way-tell").locator("input").check();
  await expect(page.getByTestId("wish-may-miss")).toHaveText(wishCard.mayMiss);
  const choice = page.getByTestId("wish-summary");
  await expect(choice).toHaveText(`${wishCard.summary.name} · ${wishCard.summary.detail}`);
  await expect(page.getByTestId("wish-count")).toBeVisible();
  await expect(page.getByTestId("wish-summary-used")).toHaveCount(0);

  // 2. Chosen: "How many" and "How long" are not asked, and the card says that a summary that does not fit
  //    still uses the request.
  await choice.locator("input").check();
  await expect(page.getByTestId("wish-count")).toBeHidden();
  await expect(page.getByTestId("wish-length")).toBeHidden();
  await expect(page.getByTestId("wish-summary-used")).toHaveText(meterCopy.summaryUsed);

  // 3. The transcript is ready: the touched card waits. "Make shorts" is one request for one short of the kind
  //    `summary`, with no length in it; the list holds that one short, of four parts, and the counter moved.
  await expect(page.getByTestId("wish-waiting")).toBeVisible({ timeout: patient(900_000) });
  expect(api.shortsAsks).toEqual([]);
  await page.getByTestId("wish-make").click();
  await list(page, 1);
  expect(api.shortsAsks).toHaveLength(1);
  const asked = api.shortsAsks[0];
  expect(asked?.ask).toMatch(HEX64);
  expect(asked?.want).toBe(1);
  expect(asked?.wish).toEqual({ kind: "summary" });
  await expect(page.getByTestId("list-note")).toHaveCount(0);
  const rows = (await storedShorts(page)) as unknown as { spec: { title: string; ranges: unknown[] } }[];
  expect(rows).toHaveLength(1);
  expect(rows[0]?.spec.title).toBe("The whole of it, made up");
  expect(rows[0]?.spec.ranges).toHaveLength(4);
  expect(api.usage()?.requests.used).toBe(USED + 1);
});
