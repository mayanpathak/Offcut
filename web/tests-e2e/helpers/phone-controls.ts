// App (docs/app §9, M4; P494): the controls of the editor on a phone, by the rows of §9: each is reached by a finger at 360 px,
// and its first tap has an answer that can be seen. A row that fails is named and the next one is tried, so one run tells all.
// Rows that need a finished long video, a B-roll or a failure are walked where they are made (B7, B8, the unit tests).

import { expect as soon, type Locator, type Page } from "@playwright/test";

/** An answer has time to be seen on a machine that is busy with something else. */
const expect = soon.configure({ timeout: 20_000 });

type Row = readonly [name: string, walk: (page: Page) => Promise<void>];
type Spot = { x: number; y: number };

const id = (page: Page, name: string): Locator => page.getByTestId(name);
const place = async (page: Page): Promise<number> => Number(await id(page, "preview-scrub").getAttribute("aria-valuenow"));
/** The place once it stands: a scrub that has just ended still brings its last picture. */
async function stoodAt(page: Page): Promise<number> {
  let last = -1;
  await expect.poll(async () => { const before = last; last = await place(page); return last === before; }, { intervals: [300] }).toBe(true);
  return last;
}
const word = (page: Page, n: number): Locator => page.locator(`[data-word="${String(n)}"]`).first();
const field = (page: Page): Locator => id(page, "caption-editor").locator("input");
const captionAt = async (page: Page): Promise<number> => Number(await page.locator("[data-caption-position]").first().getAttribute("data-caption-position"));

export async function tab(page: Page, name: "captions" | "style" | "visuals" | "framing" | "cuts"): Promise<void> {
  const one = page.locator(`#phone-tab-${name}`);
  await one.tap();
  await expect(one).toHaveAttribute("aria-selected", "true");
}

/** A finger set down, moved and lifted, as Android sends it. `held` is asked while it is still down. */
async function finger(page: Page, from: Spot, to: Spot, held?: () => Promise<void>): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  const STEPS = 12;
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [from] });
  for (let i = 1; i <= STEPS; i++) {
    const k = i / STEPS;
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k }] });
    await page.waitForTimeout(16);
  }
  await held?.();
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  // Chrome makes no click of a tap that follows a drag within about 0.1 s; no hand is that quick (B7: 0 of 120 lost from 0.1 s on).
  await page.waitForTimeout(200);
  await cdp.detach();
}

async function spotIn(at: Locator, x: number, y: number): Promise<Spot> {
  const box = await at.boundingBox();
  if (box === null) throw new Error("what the finger goes to is not on the screen");
  return { x: box.x + box.width * x, y: box.y + box.height * y };
}

/** A switch answers its first tap, and goes back with the second. */
const switches = (name: string): Row[1] => async (page) => {
  const one = id(page, name);
  const before = await one.getAttribute("aria-checked");
  await one.tap();
  await expect(one).toHaveAttribute("aria-checked", before === "true" ? "false" : "true");
  await one.tap();
  await expect(one).toHaveAttribute("aria-checked", String(before));
};

/** Where the words stand on the video, as a share of its height. */
async function captionSpot(page: Page): Promise<Spot> {
  const said = page.locator("[data-caption-position]").first();
  await expect(said).toBeAttached();
  // The position's 0 to 1 runs between the two margins the captions keep (`preview-interact.ts`).
  return spotIn(id(page, "phone-video"), 0.5, (await captionAt(page)) * 0.476 + 0.203);
}

async function leaveWord(page: Page): Promise<void> {
  await page.goBack();
  await expect(id(page, "phone-word")).toHaveCount(0);
}

const PREVIEW: readonly Row[] = [
  ["play, and a tap on the video", async (page) => {
    await id(page, "play").tap();
    await expect(id(page, "play")).toHaveAccessibleName("Pause");
    await expect.poll(() => place(page), { timeout: 60_000 }).toBeGreaterThan(1_000);
    await id(page, "phone-video").tap({ position: { x: 20, y: 20 } });
    await expect(id(page, "play")).toHaveAccessibleName("Play");
    await expect(id(page, "preview-scrub")).not.toHaveAttribute("aria-disabled", "true");
  }],
  ["the scrub bar, tapped and dragged", async (page) => {
    const bar = id(page, "preview-scrub");
    const middle = await spotIn(bar, 0.5, 0.5);
    await page.touchscreen.tap(middle.x, middle.y);
    await expect.poll(() => place(page)).toBeGreaterThan(20_000);
    await finger(page, middle, await spotIn(bar, 0.1, 0.5));
    await expect.poll(() => place(page)).toBeLessThan(10_000);
  }],
  ["one frame, back and forward", async (page) => {
    const at = await stoodAt(page);
    await id(page, "step-forward").tap();
    await expect.poll(() => place(page)).toBeGreaterThan(at);
    await id(page, "step-back").tap();
    await expect.poll(() => place(page)).toBeLessThanOrEqual(at + 5);
  }],
  ["one frame, held: it repeats", async (page) => {
    const at = await stoodAt(page);
    const on = await spotIn(id(page, "step-forward"), 0.5, 0.5);
    await finger(page, on, on, () => page.waitForTimeout(1_500));
    await expect.poll(() => place(page)).toBeGreaterThan(at + 150);
  }],
  ["a word tapped on the video", async (page) => {
    const spot = await captionSpot(page);
    await page.touchscreen.tap(spot.x, spot.y);
    await expect(id(page, "phone-word")).toBeVisible();
    await expect(field(page)).toBeFocused();
    await leaveWord(page);
  }],
  ["the captions dragged up; undo, redo", async (page) => {
    const before = await captionAt(page);
    const from = await captionSpot(page);
    await finger(page, from, await spotIn(id(page, "phone-video"), 0.5, 0.36), async () => { await expect(id(page, "caption-ghost")).toBeVisible(); });
    await expect.poll(() => captionAt(page)).toBeLessThan(before - 0.1);
    const after = await captionAt(page);
    await id(page, "undo").tap();
    await expect.poll(() => captionAt(page)).toBeCloseTo(before, 2);
    await id(page, "redo").tap();
    await expect.poll(() => captionAt(page)).toBeCloseTo(after, 2);
    await id(page, "undo").tap();
    await expect.poll(() => captionAt(page)).toBeCloseTo(before, 2);
  }],
  ["a wide video dragged sideways", async (page) => {
    await tab(page, "framing");
    const before = await id(page, "crop-offset").inputValue();
    await finger(page, await spotIn(id(page, "phone-video"), 0.6, 0.2), await spotIn(id(page, "phone-video"), 0.3, 0.22), async () => { await expect(id(page, "frame-outline")).toBeVisible(); });
    await expect(id(page, "crop-offset")).not.toHaveValue(before);
  }],
];

const CAPTIONS: readonly Row[] = [
  ["Follow playback", async (page) => {
    await tab(page, "captions");
    const follow = page.locator("#phone-tab-panel").getByRole("switch").first();
    const before = await follow.getAttribute("aria-checked");
    await follow.tap();
    await expect(follow).not.toHaveAttribute("aria-checked", String(before));
  }],
  // A block's own time is not drawn on a phone (P483): the words are one text, and a word leads to its moment.
  ["a word goes to its moment", async (page) => {
    await word(page, 40).tap();
    await expect(id(page, "phone-word")).toBeVisible();
    await expect.poll(() => place(page)).toBeGreaterThan(10_000);
    const later = await stoodAt(page);
    await leaveWord(page);
    await word(page, 2).tap();
    await expect.poll(() => place(page)).toBeLessThan(later - 5_000);
    await leaveWord(page);
  }],
  ["a word left as it was", async (page) => {
    const before = await word(page, 3).innerText();
    await word(page, 3).tap();
    await expect(field(page)).toBeFocused();
    await page.keyboard.type("other");
    await leaveWord(page);
    await expect(word(page, 3)).toHaveText(before);
  }],
  ["Next word", async (page) => {
    await word(page, 3).tap();
    const next = await word(page, 4).innerText();
    await id(page, "word-next").tap();
    await expect(field(page)).toHaveValue(next);
    await leaveWord(page);
  }],
  ["Hide, its Undo, Show, Restore", async (page) => {
    const heard = await word(page, 5).innerText();
    const hides = async (): Promise<void> => {
      await word(page, 5).tap();
      await id(page, "word-hide").tap();
      await expect(id(page, "phone-word")).toHaveCount(0);
      await expect(id(page, "caption-editor").getByRole("button", { name: "Show", exact: true })).toHaveCount(1);
    };
    await hides();
    await id(page, "toasts").getByRole("button", { name: "Undo" }).first().tap();
    await expect(id(page, "caption-editor").getByRole("button", { name: "Show", exact: true })).toHaveCount(0);
    await hides();
    await id(page, "caption-editor").getByRole("button", { name: "Show", exact: true }).tap();
    await expect(id(page, "caption-editor").getByRole("button", { name: "Show", exact: true })).toHaveCount(0);
    await word(page, 5).tap();
    await page.keyboard.press("Control+A");
    await page.keyboard.type("changed");
    await id(page, "word-done").tap();
    await expect(word(page, 5)).toHaveText("changed");
    await word(page, 5).tap();
    await id(page, "word-restore").tap();
    await expect(word(page, 5)).toHaveText(heard);
  }],
  ["Change all of a word", async (page) => {
    const twice = await page.locator("[data-word]").evaluateAll((all) => {
      const said = all.map((e) => ({ n: Number(e.getAttribute("data-word")), text: e.textContent.toLowerCase() }));
      const one = said.find(({ n, text }) => /^[a-z]{4,}$/u.test(text) && said.some((other) => other.n > n && other.text === text));
      return one === undefined ? null : { first: one.n, last: said.filter(({ text }) => text === one.text).map(({ n }) => n).at(-1) ?? 0 };
    });
    if (twice === null) throw new Error("the clip says no word twice");
    await word(page, twice.first).tap();
    await page.keyboard.press("Control+A");
    await page.keyboard.type("banana");
    await id(page, "word-done").tap();
    await id(page, "toasts").getByRole("button", { name: /^Change all/u }).tap();
    await expect(word(page, twice.last)).toHaveText(/^banana$/iu);
  }],
  ["Add B-roll, from a word", async (page) => {
    await word(page, 30).tap();
    await id(page, "word-broll").tap();
    // The picker, or the reason why nothing can stand on this word.
    await expect(id(page, "broll-picker").or(id(page, "toasts").getByText(/\./u)).first()).toBeVisible();
    if (await id(page, "broll-picker").isVisible()) await id(page, "broll-picker").getByRole("button", { name: "Close", exact: true }).tap();
    await expect(id(page, "broll-picker")).toHaveCount(0);
  }],
];

/** Two seconds of a tone, as a file of the phone's own. */
function tone(): { name: string; mimeType: string; buffer: Buffer } {
  const [RATE, SECONDS, HEAD] = [44_100, 12, 44];
  const wav = Buffer.alloc(HEAD + RATE * SECONDS * 2);
  wav.write("RIFF", 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write("WAVEfmt ", 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22); wav.writeUInt32LE(RATE, 24); wav.writeUInt32LE(RATE * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
  wav.write("data", 36); wav.writeUInt32LE(wav.length - HEAD, 40);
  for (let i = 0; i < RATE * SECONDS; i++) wav.writeInt16LE(Math.round(Math.sin(i / 16) * 6_000), HEAD + i * 2);
  return { name: "my-tone.wav", mimeType: "audio/wav", buffer: wav };
}

const STYLE: readonly Row[] = [
  ["a style's card", async (page) => {
    await tab(page, "style");
    const card = id(page, "style-cards").getByRole("button").nth(3);
    await card.tap();
    await expect(card).toHaveAttribute("aria-pressed", "true");
  }],
  ["Progress bar", switches("progress-bar")],
  ["Highlight numbers", switches("highlight-numbers")],
  ["Voice cleanup", switches("enhance-voice")],
  ["Motion", switches("enhance-motion")],
  ["Sound effects", switches("sound-effects")],
  ["Music", switches("sound-music")],
  ["another track; the list's two ways out", async (page) => {
    const now = await id(page, "sound-track").innerText();
    await id(page, "sound-change").tap();
    await expect(id(page, "phone-music")).toBeVisible();
    await page.goBack();
    await expect(id(page, "phone-music")).toHaveCount(0);
    await id(page, "sound-change").tap();
    await id(page, "music-close").tap();
    await expect(id(page, "phone-music")).toHaveCount(0);
    await id(page, "sound-change").tap();
    await id(page, "sound-list").locator('[data-testid^="sound-track-"]').last().tap();
    await expect(id(page, "sound-track")).not.toHaveText(now);
  }],
  ["your own music file", async (page) => {
    await id(page, "sound-change").tap();
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), id(page, "sound-own").tap()]);
    await chooser.setFiles(tone());
    await expect(id(page, "sound-track")).toContainText("Your track", { timeout: 60_000 });
  }],
  ["the brand: a colour, a font, a logo's file, this short's switch, away", async (page) => {
    await id(page, "phone-brand").tap();
    await expect(id(page, "phone-brand-top")).toBeVisible();
    const blue = id(page, "brand-main").getByRole("radio", { name: /blue/iu });
    await id(page, "brand-main").locator("label", { has: page.getByRole("radio", { name: /blue/iu }) }).tap();
    await expect(blue).toBeChecked();
    const heavy = id(page, "brand-font").getByRole("radio", { name: "Heavy" });
    await id(page, "brand-font").locator("label", { has: page.getByRole("radio", { name: "Heavy" }) }).tap();
    await expect(heavy).toBeChecked();
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), id(page, "brand-logo-choose").tap()]);
    expect(chooser.isMultiple()).toBe(false);
    await id(page, "brand-close").tap();
    await expect(id(page, "phone-brand-top")).toHaveCount(0);
    // Its own switch for this short stands in the tab, once there is a brand.
    await switches("use-my-brand")(page);
    await id(page, "phone-brand").tap();
    await id(page, "brand-remove").tap();
    await id(page, "brand-remove-yes").tap();
    await expect(blue).not.toBeChecked();
    await id(page, "brand-close").tap();
    await expect(id(page, "phone-brand-top")).toHaveCount(0);
  }],
];

const VISUALS: readonly Row[] = [
  ["a visual's time and its switch", async (page) => {
    await tab(page, "visuals");
    const row = id(page, "plan-items").locator("li").nth(2);
    const at = await stoodAt(page);
    await row.getByRole("button").first().tap();
    await expect.poll(() => place(page)).not.toBe(at);
    await row.getByRole("switch").tap();
    await expect(row.getByRole("switch")).toHaveAttribute("aria-checked", "false");
  }],
  ["Regenerate plan asks first", async (page) => {
    let asked = 0;
    const heard = (request: { url: () => string }): void => { if (new URL(request.url()).pathname.endsWith("/plan")) asked += 1; };
    page.on("request", heard);
    await id(page, "regenerate-plan").tap();
    await expect(id(page, "phone-ask")).toBeVisible();
    await id(page, "ask-no").tap();
    await expect(id(page, "phone-ask")).toHaveCount(0);
    await id(page, "regenerate-plan").tap();
    await expect(id(page, "phone-ask")).toBeVisible();
    // Asked for by the yes, and by nothing before it.
    expect(asked).toBe(0);
    await id(page, "ask-yes").tap();
    await expect.poll(() => asked).toBe(1);
    await expect(id(page, "regenerate-plan")).toBeEnabled();
    page.off("request", heard);
  }],
  ["the post's texts are copied", async (page) => {
    const copy = id(page, "text-extras").getByRole("button").first();
    await copy.tap();
    await expect(copy).toHaveText("Copied");
  }],
];

const FRAMING: readonly Row[] = [
  ["Top, Middle, Bottom", async (page) => {
    await tab(page, "framing");
    const panel = page.locator("#phone-tab-panel");
    const seen: number[] = [];
    for (const name of ["Top", "Middle", "Bottom"]) {
      const one = panel.getByRole("radio", { name, exact: true });
      await one.tap();
      await expect(one).toBeChecked();
      seen.push(await captionAt(page));
    }
    expect([...seen].sort((a, b) => a - b)).toEqual(seen);
  }],
  ["the framing slider", async (page) => {
    const slider = id(page, "crop-offset");
    const before = await slider.inputValue();
    await slider.scrollIntoViewIfNeeded();
    const to = await spotIn(slider, Number(before) < 0.5 ? 0.85 : 0.15, 0.5);
    await page.touchscreen.tap(to.x, to.y);
    await expect(slider).not.toHaveValue(before);
  }],
];

const CUTS: readonly Row[] = [
  ["a cut's time; keep it, cut it again", async (page) => {
    await tab(page, "cuts");
    const row = id(page, "cut-row").first();
    await row.getByRole("button").first().tap();
    const was = await row.getAttribute("data-cut");
    await row.getByRole("button").nth(1).tap();
    await expect(row).not.toHaveAttribute("data-cut", String(was));
    await row.getByRole("button").nth(1).tap();
    await expect(row).toHaveAttribute("data-cut", String(was));
  }],
  ["Remove filler words", switches("filler-switch")],
];

/** From Home: the settings a phone has, reached through the account. */
const SETTINGS: readonly Row[] = [
  ["the AI's switch, and Back to recommended", async (page) => {
    await page.goBack();
    await id(page, "home-account").tap();
    await page.getByRole("link", { name: "Settings" }).tap();
    await expect(id(page, "phone-chrome")).toHaveText("Settings");
    await switches("ai-plan-switch")(page);
    await id(page, "enhance-reset").tap();
    await expect(id(page, "enhance-setting").getByRole("status")).not.toBeEmpty();
    await id(page, "page-back").tap();
    await expect(id(page, "phone-account")).toBeVisible();
    await id(page, "page-back").tap();
    await expect(id(page, "home-continue")).toBeVisible();
  }],
];

/** In two halves, each on a clip of its own, so that they can run side by side. */
export const CONTROLS = {
  "the video and the captions": [...PREVIEW, ...CAPTIONS],
  "style, visuals, framing, cuts and Settings": [...STYLE, ...VISUALS, ...FRAMING, ...CUTS, ...SETTINGS],
} as const satisfies Record<string, readonly Row[]>;

const ESCAPES = new RegExp(`${String.fromCharCode(27)}\\[\\d+m`, "gu");
/** A finger's tap that finds nothing to hit has failed long before this. */
const STEP_MS = 8_000;

/** Every row on the clip that is open; answers what failed, each with its reason. */
export async function walkControls(page: Page, rows: readonly Row[]): Promise<string[]> {
  page.setDefaultTimeout(STEP_MS);
  const failed: string[] = [];
  for (const [name, walk] of rows) {
    try {
      await walk(page);
    } catch (e) {
      // What it opened must not stand in the way of the next row.
      for (const open of ["phone-brand-top", "phone-music", "phone-word", "phone-ask"]) if (await id(page, open).isVisible()) await page.goBack();
      failed.push(`${name}: ${e instanceof Error ? e.message.replaceAll(ESCAPES, "").slice(0, 700) : String(e)}`);
    }
  }
  return failed;
}
